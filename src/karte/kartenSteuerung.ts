import { GeolocateControl, Map as MapLibreMap, Marker, setWorkerUrl, type MapMouseEvent, type MapOptions } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { pruefeAnsicht, type Ansicht } from '../logic/ansicht';
import type { Bereich } from '../logic/bereich';
import type { BaumPunkte } from '../logic/farben';
import type { GeoJsonPolygon, Position, Sektor } from '../model/typen';
import { baumAnPunkt, legeBaumEbeneAn, markiereBaumAuswahl, setzeBaumDaten, versteckeBaum, zeigeBaumEbenen } from './baumEbene';
import { starteBereichZeichnen } from './bereichZeichnen';
import { legeGrundstueckEbeneAn, setzeGrundstueckDaten, zeigeGrundstueckEbene } from './grundstueckEbene';
import { legeSektorEbeneAn, setzeSektorDaten } from './sektorEbene';
import { AKTIVE_BESCHRIFTUNG, AKTIVE_KARTENQUELLE, type Kartenquelle } from './quelle';

// MapLibre lädt seinen Worker als eigene Datei; Vite bündelt sie und liefert die URL.
setWorkerUrl(maplibreWorkerUrl);

type Stil = Exclude<MapOptions['style'], string | undefined>;

const ANSICHT_SCHLUESSEL = 'olivenernte.ansicht';
/** Ohne gespeicherte Ansicht: ganze Welt, bis ein Grundstück existiert. */
const START_ANSICHT: Ansicht = { lon: 0, lat: 20, zoom: 1 };
/** Über maxZoom der Quelle hinaus wird vergrößert, damit einzelne Bäume antippbar sind. */
const MAX_ZOOM = 21;
/** Beim Zoomen auf einen Bereich nicht über die letzte Stufe mit echten Luftbildern hinaus. */
const BEREICH_MAX_ZOOM = AKTIVE_KARTENQUELLE.maxZoom;
const ANIMATION_AB_ZOOM = 12;
/** Mindestabstand eines hervorgehobenen Punkts vom Rand des sichtbaren Bereichs */
const RAND_PX = 40;
/** Zoom, auf den beim Springen zu einem Baum mindestens gezoomt wird */
const BAUM_ZOOM = 17.5;
/** Anteil der Kartenhöhe, den das Baum-Panel höchstens verdeckt (siehe .panel max-height) */
const PANEL_ANTEIL = 0.62;
/** Höhe der Knöpfe am oberen Rand samt Anzeige des gewählten Sektors */
const OBERE_LEISTE_PX = 146;
/** Anleitung oben sowie Knöpfe und Namensnennung unten beim Zeichnen einer Grenze */
const ZEICHNEN_OBEN_PX = 205;
const ZEICHNEN_UNTEN_PX = 275;
/** Klick direkt nach einer gezeichneten Linie (Ende nahe am Anfang) nicht als Tipp werten */
const TIPP_SPERRE_MS = 300;

export interface KartenSteuerung {
  karte: MapLibreMap;
  /** false beim allerersten Start: dann soll die App auf das Grundstück zoomen. */
  hatteGespeicherteAnsicht: boolean;
  /** Zeigt und verfolgt die eigene Position (inkl. Genauigkeitskreis). */
  zeigeStandort(): void;
  /** neben: Bedienelemente, die dabei nichts verdecken sollen (unteres Panel oder die Leisten beim Zeichnen) */
  zeigeBereich(bereich: Bereich, animiert?: boolean, neben?: 'panel' | 'zeichnen'): void;
  /** Führt fn aus, sobald die Karte (einmalig) geladen ist; danach sofort. */
  beiGeladen(fn: () => void): void;
  setzeGrundstueck(polygon: GeoJsonPolygon | null): void;
  zeigeGrundstueck(sichtbar: boolean): void;
  /** Zeichnet die Grenzen dieser Sektoren. */
  setzeSektoren(sektoren: readonly Sektor[]): void;
  setzeBaeume(punkte: BaumPunkte): void;
  zeigeBaeume(sichtbar: boolean): void;
  /** Meldet jeden Tipp auf die Karte; Doppeltipp-Zoom ist solange aus. Rückgabe beendet den Modus. */
  starteTippModus(beiTipp: (punkt: Position) => void): () => void;
  /** Freihändig Bereiche zeichnen; meldet jede fertige Linie. Rückgabe beendet den Modus. */
  starteBereichModus(beiBereich: (linie: Position[]) => void): () => void;
  /** Meldet jeden Tipp auf die Karte mit dem getroffenen Baum (oder null). */
  beiBaumTipp(fn: (baumId: string | null) => void): void;
  /** Hebt die ausgewählten Bäume hervor (leer = keine). */
  markiereBaeume(ids: readonly string[]): void;
  /** Verschiebt die Karte, falls der Punkt unter einem unten eingeblendeten Panel läge. */
  haltePunktSichtbar(punkt: Position, verdecktUntenPx: number): void;
  /** Springt zu einem Baum (mindestens nah genug gezoomt), sodass er über dem Baum-Panel liegt. */
  zeigeBaum(punkt: Position): void;
  /** Zeigt den aktuellen Messpunkt der GPS-Mittelung (null blendet ihn aus). */
  zeigeMesspunkt(punkt: Position | null): void;
  /** Macht einen Baum ziehbar; meldet jede neue Position. Rückgabe beendet das Verschieben. */
  verschiebeBaum(id: string, start: Position, jungbaum: boolean, beiBewegt: (punkt: Position) => void): () => void;
  entferne(): void;
}

function rasterQuelle(quelle: Kartenquelle) {
  return {
    type: 'raster' as const,
    tiles: [quelle.kachelUrl],
    tileSize: quelle.kachelGroesse,
    minzoom: quelle.minZoom,
    maxzoom: quelle.maxZoom,
    attribution: quelle.namensnennung,
  };
}

function stil(quelle: Kartenquelle, beschriftung: Kartenquelle | null): Stil {
  // Bewusst ohne glyphs/sprite: keine Netzabhängigkeit außer den Kacheln.
  // Grundstück und Bäume kommen nach dem Laden darüber.
  return {
    version: 8,
    sources: {
      [quelle.id]: rasterQuelle(quelle),
      ...(beschriftung ? { [beschriftung.id]: rasterQuelle(beschriftung) } : {}),
    },
    layers: [
      { id: 'hintergrund', type: 'background', paint: { 'background-color': '#1b1f17' } },
      { id: 'luftbild', type: 'raster', source: quelle.id },
      ...(beschriftung
        ? [
            {
              id: 'ortsnamen',
              type: 'raster' as const,
              source: beschriftung.id,
              ...(beschriftung.sichtbarBisZoom === undefined ? {} : { maxzoom: beschriftung.sichtbarBisZoom }),
            },
          ]
        : []),
    ],
  };
}

function ladeAnsicht(): Ansicht | null {
  try {
    const roh = localStorage.getItem(ANSICHT_SCHLUESSEL);
    return roh ? pruefeAnsicht(JSON.parse(roh)) : null;
  } catch {
    return null;
  }
}

function speichereAnsicht(karte: MapLibreMap) {
  const { lng, lat } = karte.getCenter();
  const ansicht: Ansicht = { lon: lng, lat, zoom: karte.getZoom() };
  try {
    localStorage.setItem(ANSICHT_SCHLUESSEL, JSON.stringify(ansicht));
  } catch {
    // Speichern der Ansicht ist nur Komfort.
  }
}

export function erstelleKarte(
  container: HTMLElement,
  beiStandortFehler: (code: number) => void,
): KartenSteuerung {
  const gespeichert = ladeAnsicht();
  const ansicht = gespeichert ?? START_ANSICHT;
  const karte = new MapLibreMap({
    container,
    style: stil(AKTIVE_KARTENQUELLE, AKTIVE_BESCHRIFTUNG),
    center: [ansicht.lon, ansicht.lat],
    zoom: ansicht.zoom,
    maxZoom: MAX_ZOOM,
    // Drehen/Kippen abgeschaltet: im Feld verwirrend und leicht versehentlich ausgelöst.
    dragRotate: false,
    pitchWithRotate: false,
    touchPitch: false,
    attributionControl: { compact: true },
  });
  karte.touchZoomRotate.disableRotation();
  karte.on('moveend', () => speichereAnsicht(karte));

  // Eigener großer Knopf löst die Standortanzeige aus; der kleine MapLibre-Knopf ist per CSS versteckt.
  const standort = new GeolocateControl({
    positionOptions: { enableHighAccuracy: true },
    trackUserLocation: true,
    showAccuracyCircle: true,
    fitBoundsOptions: { maxZoom: 18 },
  });
  karte.addControl(standort);
  standort.on('error', (e) => beiStandortFehler(e.code));

  // Eigenes Signal statt loaded()/isStyleLoaded(): die sind auch nach dem Start zeitweise false
  // (Kacheln oder GeoJSON laden), und ein once('load') danach feuert nie mehr.
  let geladen = false;
  const wartende: (() => void)[] = [];
  const beiGeladen = (fn: () => void) => (geladen ? fn() : wartende.push(fn));
  karte.once('load', () => {
    legeGrundstueckEbeneAn(karte);
    legeSektorEbeneAn(karte);
    legeBaumEbeneAn(karte);
    geladen = true;
    for (const fn of wartende.splice(0)) fn();
  });

  let messpunkt: Marker | null = null;

  let baumTipp: ((baumId: string | null) => void) | null = null;
  let bereichFertigUm = -Infinity;
  karte.on('click', (e) => {
    if (performance.now() - bereichFertigUm < TIPP_SPERRE_MS) return;
    baumTipp?.(geladen ? baumAnPunkt(karte, e.point.x, e.point.y) : null);
  });

  return {
    karte,
    hatteGespeicherteAnsicht: gespeichert !== null,
    zeigeStandort: () => beiGeladen(() => standort.trigger()),
    zeigeBereich: (bereich, animiert = true, neben) => {
      // Aus weiter Entfernung (z. B. Weltansicht) springen statt sekundenlang zu fliegen.
      const nah = karte.getZoom() >= ANIMATION_AB_ZOOM;
      const padding = { top: 40, bottom: 40, left: 40, right: 40 };
      if (neben === 'panel') {
        padding.top = OBERE_LEISTE_PX;
        padding.bottom = karte.getContainer().clientHeight * PANEL_ANTEIL + 20;
      } else if (neben === 'zeichnen') {
        padding.top = ZEICHNEN_OBEN_PX;
        padding.bottom = ZEICHNEN_UNTEN_PX;
      }
      karte.fitBounds(bereich, { padding, maxZoom: BEREICH_MAX_ZOOM, animate: animiert && nah });
    },
    beiGeladen,
    setzeGrundstueck: (polygon) => beiGeladen(() => setzeGrundstueckDaten(karte, polygon)),
    zeigeGrundstueck: (sichtbar) => beiGeladen(() => zeigeGrundstueckEbene(karte, sichtbar)),
    setzeSektoren: (sektoren) => beiGeladen(() => setzeSektorDaten(karte, sektoren)),
    zeigeBaeume: (sichtbar) => beiGeladen(() => zeigeBaumEbenen(karte, sichtbar)),
    setzeBaeume: (punkte) => beiGeladen(() => setzeBaumDaten(karte, punkte)),
    starteTippModus: (beiTipp) => {
      // Sonst würde ein Doppeltipp zwei Tipps melden und zusätzlich zoomen.
      karte.doubleClickZoom.disable();
      karte.getCanvas().style.cursor = 'crosshair';
      const beiKlick = (e: MapMouseEvent) => beiTipp([e.lngLat.lng, e.lngLat.lat]);
      karte.on('click', beiKlick);
      return () => {
        karte.off('click', beiKlick);
        karte.getCanvas().style.cursor = '';
        karte.doubleClickZoom.enable();
      };
    },
    starteBereichModus: (beiBereich) =>
      starteBereichZeichnen(karte, (linie) => {
        bereichFertigUm = performance.now();
        beiBereich(linie);
      }),
    beiBaumTipp: (fn) => (baumTipp = fn),
    markiereBaeume: (ids) => beiGeladen(() => markiereBaumAuswahl(karte, ids)),
    haltePunktSichtbar: (punkt, verdecktUntenPx) => {
      const p = karte.project([punkt[0], punkt[1]]);
      const { clientWidth: breite, clientHeight: hoehe } = karte.getContainer();
      const sichtbarBis = hoehe - verdecktUntenPx - RAND_PX;
      // Liegt der Punkt verdeckt oder am Rand, in die Mitte des frei bleibenden oberen Bereichs schieben.
      const dx = p.x < RAND_PX || p.x > breite - RAND_PX ? p.x - breite / 2 : 0;
      const dy = p.y > sichtbarBis || p.y < RAND_PX ? p.y - (hoehe - verdecktUntenPx) / 2 : 0;
      if (dx !== 0 || dy !== 0) karte.panBy([dx, dy]);
    },
    zeigeBaum: (punkt) =>
      beiGeladen(() => {
        const verdeckt = karte.getContainer().clientHeight * PANEL_ANTEIL;
        // Ohne Animation: das Panel prüft gleich danach, ob der Baum sichtbar ist.
        karte.easeTo({
          center: [punkt[0], punkt[1]],
          zoom: Math.max(karte.getZoom(), BAUM_ZOOM),
          offset: [0, -verdeckt / 2],
          duration: 0,
        });
      }),
    zeigeMesspunkt: (punkt) => {
      if (!punkt) {
        messpunkt?.remove();
        messpunkt = null;
        return;
      }
      if (!messpunkt) {
        const element = document.createElement('div');
        element.className = 'messpunkt';
        messpunkt = new Marker({ element }).setLngLat([punkt[0], punkt[1]]).addTo(karte);
      } else {
        messpunkt.setLngLat([punkt[0], punkt[1]]);
      }
    },
    verschiebeBaum: (id, start, jungbaum, beiBewegt) => {
      versteckeBaum(karte, id);
      markiereBaumAuswahl(karte, []);
      const element = document.createElement('div');
      element.className = jungbaum ? 'eckpunkt baum-ziehen-jung' : 'eckpunkt baum-ziehen';
      const marker = new Marker({ element, draggable: true }).setLngLat([start[0], start[1]]).addTo(karte);
      marker.on('dragend', () => {
        const { lng, lat } = marker.getLngLat();
        beiBewegt([lng, lat]);
      });
      return () => {
        marker.remove();
        versteckeBaum(karte, null);
        markiereBaumAuswahl(karte, [id]);
      };
    },
    entferne: () => karte.remove(),
  };
}
