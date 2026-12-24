import { bbox } from '@turf/bbox';
import type { Baum, GeoJsonPolygon } from '../model/typen';

/** [West, Süd, Ost, Nord] in Grad */
export type Bereich = [number, number, number, number];

/** Bereich, der Grundstück (oder Sektor) und Bäume umfasst; null, wenn es nichts zu zeigen gibt. */
export function bereichVon(grundstueck: { polygon: GeoJsonPolygon } | null, baeume: readonly Baum[]): Bereich | null {
  const geometrien = [
    ...(grundstueck ? [grundstueck.polygon] : []),
    ...baeume.map((b) => ({ type: 'Point' as const, coordinates: [b.lon, b.lat] })),
  ];
  if (geometrien.length === 0) return null;
  const [west, sued, ost, nord] = bbox({ type: 'GeometryCollection', geometries: geometrien });
  return [west, sued, ost, nord];
}
