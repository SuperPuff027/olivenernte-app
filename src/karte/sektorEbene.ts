import type { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import type { Sektor } from '../model/typen';

const QUELLE = 'sektoren';

function daten(sektoren: readonly Sektor[]) {
  return {
    type: 'FeatureCollection' as const,
    features: sektoren.map((s) => ({ type: 'Feature' as const, properties: { id: s.id }, geometry: s.polygon })),
  };
}

/** Grenzen der Sektoren: dünner und in anderer Farbe als die gelbe Grundstücksgrenze */
export function legeSektorEbeneAn(karte: MapLibreMap) {
  karte.addSource(QUELLE, { type: 'geojson', data: daten([]) });
  karte.addLayer({
    id: 'sektoren-rand-schatten',
    type: 'line',
    source: QUELLE,
    layout: { 'line-join': 'round' },
    paint: { 'line-color': '#000000', 'line-width': 4.5, 'line-opacity': 0.55 },
  });
  karte.addLayer({
    id: 'sektoren-rand',
    type: 'line',
    source: QUELLE,
    layout: { 'line-join': 'round' },
    paint: { 'line-color': '#7fe3ff', 'line-width': 2 },
  });
}

export function setzeSektorDaten(karte: MapLibreMap, sektoren: readonly Sektor[]) {
  karte.getSource<GeoJSONSource>(QUELLE)?.setData(daten(sektoren));
}
