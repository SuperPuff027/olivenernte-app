import type { GeoJSONSource, Map as MapLibreMap, PointLike } from 'maplibre-gl';
import type { BaumPunkte } from '../logic/farben';

const QUELLE = 'baeume';
export const BAUM_EBENE = 'baeume';
/** Jungbäume als Dreiecke */
const JUNG_EBENE = 'baeume-jung';

// Je Zoomstufe: Radius des Innenkreises und Ringbreite; dazwischen linear.
// Bewusst klein (bei Zoom 18 rund 3 m Durchmesser), damit dicht stehende Bäume sich nicht
// überdecken und das Luftbild sichtbar bleibt. Antippbar sind sie über eine größere Trefferfläche.
const STUFEN = [
  { zoom: 14, radius: 1.5, ring: 1 },
  { zoom: 16, radius: 2.5, ring: 1.5 },
  { zoom: 18, radius: 4, ring: 2 },
  { zoom: 20, radius: 7, ring: 2.5 },
];
const SCHATTEN_EXTRA = 1;
// Dreieck bei Zoom 18: Abstand vom Schwerpunkt (= Baumposition) zu den Kanten in px. Etwa gleich
// große Fläche wie der Kreis; wächst mit dem Zoom im selben Verhältnis.
const DREIECK = { innen: 2.7, ring: 4.5, schatten: 5.4 };
/** Kantenlänge des Dreieck-Bilds in px bei Zoom 18 */
const DREIECK_BILD = 24;
/** Auflösung des Bilds über Zoom 18 hinaus, damit es bei Zoom 20 scharf bleibt */
const DREIECK_SCHAERFE = 1.5;
/** Die Spitzen ragen weiter heraus als der Kreis: Auswahlring etwas größer */
const AUSWAHL_EXTRA_JUNG = 3;
/** Abstand der Auswahlmarkierung vom Punkt */
const AUSWAHL_ABSTAND = 5;
/** Halbe Kantenlänge der Trefferfläche beim Antippen (ca. 44 px, auch mit Handschuhen). */
const TREFFER_PX = 22;
const AUSWAHL_EBENEN = ['baeume-auswahl-schatten', 'baeume-auswahl'];

// zoom ist nur als Eingabe eines interpolate auf oberster Ebene erlaubt, daher je Wert ein eigener Ausdruck.
// Die Stützwerte werden mit der Eigenschaft „groesse“ jedes Baums (Sortenfilter) multipliziert.
function nachZoom(wert: (stufe: (typeof STUFEN)[number]) => number, extraJung = 0) {
  return [
    'interpolate',
    ['linear'],
    ['zoom'],
    ...STUFEN.flatMap((st) => [st.zoom, ['*', ['+', wert(st), ['case', ['get', 'jung'], extraJung, 0]], ['get', 'groesse']]]),
  ] as unknown as number;
}
const DECKKRAFT = ['get', 'deckkraft'] as unknown as number;
/** Gefilterte (größere) Bäume über den durchsichtigen zeichnen */
const REIHENFOLGE = ['get', 'groesse'] as unknown as number;

const IST_JUNG = ['==', ['get', 'jung'], true];
const NICHT_JUNG = ['!=', ['get', 'jung'], true];
type Filter = Parameters<MapLibreMap['setFilter']>[1];
/** Grundfilter der Baumebenen (ohne Auswahlmarkierung) */
const EBENEN_FILTER = [
  ['baeume-schatten', NICHT_JUNG],
  [BAUM_EBENE, NICHT_JUNG],
  [JUNG_EBENE, IST_JUNG],
] as const;

const aussenRadius = (st: (typeof STUFEN)[number]) => st.radius + st.ring + SCHATTEN_EXTRA;
const RADIUS_ZOOM_18 = 7;

const dreieckName = (innen: string, ring: string) => `dreieck-${innen}-${ring}`;

/** Zeichnet das Dreieck mit Schatten, Ring und Füllung; der Schwerpunkt liegt in der Bildmitte. */
function dreieckBild(innen: string, ring: string, faktor: number): ImageData | null {
  const seite = Math.round(DREIECK_BILD * faktor);
  const leinwand = document.createElement('canvas');
  leinwand.width = leinwand.height = seite;
  const stift = leinwand.getContext('2d');
  if (!stift) return null;
  stift.translate(seite / 2, seite / 2);
  stift.scale(faktor, faktor);
  for (const [abstand, farbe] of [
    [DREIECK.schatten, 'rgb(0 0 0 / 70%)'],
    [DREIECK.ring, ring],
    [DREIECK.innen, innen],
  ] as const) {
    stift.fillStyle = farbe;
    stift.beginPath();
    stift.moveTo(0, -2 * abstand);
    stift.lineTo(Math.sqrt(3) * abstand, abstand);
    stift.lineTo(-Math.sqrt(3) * abstand, abstand);
    stift.fill();
  }
  return stift.getImageData(0, 0, seite, seite);
}

/** Legt für jede vorkommende Farbkombination von Jungbäumen einmal ein Bild an. */
function legeDreieckeAn(karte: MapLibreMap, punkte: BaumPunkte) {
  const faktor = DREIECK_SCHAERFE * Math.max(1, window.devicePixelRatio || 1);
  for (const { properties: p } of punkte.features) {
    if (!p.jung || karte.hasImage(dreieckName(p.innen, p.ring))) continue;
    const bild = dreieckBild(p.innen, p.ring, faktor);
    if (bild) karte.addImage(dreieckName(p.innen, p.ring), bild, { pixelRatio: bild.width / DREIECK_BILD });
  }
}

const LEER: BaumPunkte = { type: 'FeatureCollection', features: [] };

/** Legt Quelle und Ebenen an (einmal nach dem Laden der Karte, über der Grundstücksebene). */
export function legeBaumEbeneAn(karte: MapLibreMap) {
  karte.addSource(QUELLE, { type: 'geojson', data: LEER });
  // Dunkler Schatten unter Ring und Füllung: Kontrast auf hellem wie dunklem Luftbild.
  karte.addLayer({
    id: 'baeume-schatten',
    type: 'circle',
    source: QUELLE,
    filter: NICHT_JUNG as Filter & {},
    layout: { 'circle-sort-key': REIHENFOLGE },
    paint: {
      'circle-color': '#000000',
      'circle-opacity': ['*', 0.7, ['get', 'deckkraft']] as unknown as number,
      'circle-radius': nachZoom(aussenRadius),
    },
  });
  karte.addLayer({
    id: BAUM_EBENE,
    type: 'circle',
    source: QUELLE,
    filter: NICHT_JUNG as Filter & {},
    layout: { 'circle-sort-key': REIHENFOLGE },
    paint: {
      'circle-color': ['get', 'innen'],
      'circle-opacity': DECKKRAFT,
      'circle-stroke-opacity': DECKKRAFT,
      'circle-radius': nachZoom((st) => st.radius),
      'circle-stroke-color': ['get', 'ring'],
      'circle-stroke-width': nachZoom((st) => st.ring),
    },
  });
  // Jungbäume als Dreieck in denselben Farben. Bilder statt Text, daher keine Glyph-Dateien nötig.
  karte.addLayer({
    id: JUNG_EBENE,
    type: 'symbol',
    source: QUELLE,
    filter: IST_JUNG as Filter & {},
    layout: {
      'icon-image': ['concat', 'dreieck-', ['get', 'innen'], '-', ['get', 'ring']],
      'icon-size': nachZoom((st) => aussenRadius(st) / RADIUS_ZOOM_18),
      // Alle Bäume zeigen, auch wenn sie sich überdecken.
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
      'symbol-sort-key': REIHENFOLGE,
    },
    paint: { 'icon-opacity': DECKKRAFT },
  });
  // Auswahl: weißer Ring mit dunklem Rand um den gewählten Baum. Filter über die Eigenschaft id,
  // weil MapLibre Text-IDs von Features nicht behält.
  const auswahlRadius = nachZoom((st) => st.radius + st.ring + AUSWAHL_ABSTAND, AUSWAHL_EXTRA_JUNG);
  karte.addLayer({
    id: 'baeume-auswahl-schatten',
    type: 'circle',
    source: QUELLE,
    filter: ['==', ['get', 'id'], ''],
    paint: { 'circle-opacity': 0, 'circle-radius': auswahlRadius, 'circle-stroke-color': '#000000', 'circle-stroke-width': 6 },
  });
  karte.addLayer({
    id: 'baeume-auswahl',
    type: 'circle',
    source: QUELLE,
    filter: ['==', ['get', 'id'], ''],
    paint: { 'circle-opacity': 0, 'circle-radius': auswahlRadius, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 3 },
  });
}

export function markiereBaumAuswahl(karte: MapLibreMap, ids: readonly string[]) {
  for (const ebene of AUSWAHL_EBENEN) karte.setFilter(ebene, ['in', ['get', 'id'], ['literal', [...ids]]]);
}

/** Der Baum, der einem Tipp am nächsten liegt (innerhalb der Trefferfläche), sonst null. */
export function baumAnPunkt(karte: MapLibreMap, x: number, y: number): string | null {
  const flaeche: [PointLike, PointLike] = [
    [x - TREFFER_PX, y - TREFFER_PX],
    [x + TREFFER_PX, y + TREFFER_PX],
  ];
  let bester: { id: string; abstand: number } | null = null;
  for (const f of karte.queryRenderedFeatures(flaeche, { layers: [BAUM_EBENE, JUNG_EBENE] })) {
    const id: unknown = f.properties.id;
    if (typeof id !== 'string' || f.geometry.type !== 'Point') continue;
    const [lon, lat] = f.geometry.coordinates;
    if (lon === undefined || lat === undefined) continue;
    const p = karte.project([lon, lat]);
    const abstand = Math.hypot(p.x - x, p.y - y);
    if (!bester || abstand < bester.abstand) bester = { id, abstand };
  }
  return bester?.id ?? null;
}

export function setzeBaumDaten(karte: MapLibreMap, punkte: BaumPunkte) {
  legeDreieckeAn(karte, punkte);
  karte.getSource<GeoJSONSource>(QUELLE)?.setData(punkte);
}

/** Blendet alle Bäume samt Auswahlmarkierung aus oder ein (z. B. beim Einzeichnen eines Sektors). */
export function zeigeBaumEbenen(karte: MapLibreMap, sichtbar: boolean) {
  for (const ebene of [...EBENEN_FILTER.map(([name]) => name), ...AUSWAHL_EBENEN]) {
    karte.setLayoutProperty(ebene, 'visibility', sichtbar ? 'visible' : 'none');
  }
}

/** Blendet einen Baum aus (z. B. während er als ziehbarer Marker verschoben wird); null zeigt alle. */
export function versteckeBaum(karte: MapLibreMap, id: string | null) {
  for (const [ebene, filter] of EBENEN_FILTER) {
    karte.setFilter(ebene, (id ? ['all', filter, ['!=', ['get', 'id'], id]] : filter) as Filter);
  }
}
