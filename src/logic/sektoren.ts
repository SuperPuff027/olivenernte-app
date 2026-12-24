import type { Baum, GeoJsonPolygon, Position, SaisonStatus, Sektor, Sorte } from '../model/typen';
import { istUmfahren } from './bereichAuswahl';
import { offenerRing } from './polygon';
import type { Sprache } from './sprache';
import { zaehleBaeume, type BaumStatistik } from './statistik';
import { vergleiche } from './text';

/** Radius des Baumkreises in m; entspricht dem Punkt auf der Karte bei Zoom 18. */
export const BAUM_RADIUS_M = 1.5;
const METER_PRO_GRAD = 111_320;
/** Gleichmäßig im Einheitskreis verteilte Punkte, mit denen der Kreisanteil bestimmt wird */
const KREIS_PUNKTE = 97;
const KREIS: readonly [number, number][] = Array.from({ length: KREIS_PUNKTE }, (_, i) => {
  const radius = Math.sqrt(i / (KREIS_PUNKTE - 1));
  const winkel = i * Math.PI * (3 - Math.sqrt(5));
  return [radius * Math.cos(winkel), radius * Math.sin(winkel)];
});

export function sortiereSektoren(sektoren: readonly Sektor[], sprache: Sprache): Sektor[] {
  return sektoren.filter((s) => !s.geloescht).sort((a, b) => vergleiche(a.name, b.name, sprache));
}

/** Anteil (0 … 1) des Baumkreises, der in der Fläche liegt */
export function kreisAnteil(baum: Pick<Baum, 'lon' | 'lat'>, polygon: GeoJsonPolygon): number {
  return anteilImRing(baum, offenerRing(polygon));
}

function anteilImRing({ lon, lat }: Pick<Baum, 'lon' | 'lat'>, ring: readonly Position[]): number {
  const dLat = BAUM_RADIUS_M / METER_PRO_GRAD;
  const dLon = dLat / Math.max(0.01, Math.cos((lat * Math.PI) / 180));
  // Schnell aussortieren, was sicher daneben liegt.
  let west = Infinity, ost = -Infinity, sued = Infinity, nord = -Infinity;
  for (const [x, y] of ring) {
    west = Math.min(west, x);
    ost = Math.max(ost, x);
    sued = Math.min(sued, y);
    nord = Math.max(nord, y);
  }
  if (lon + dLon < west || lon - dLon > ost || lat + dLat < sued || lat - dLat > nord) return 0;
  return KREIS.filter(([x, y]) => istUmfahren([lon + x * dLon, lat + y * dLat], ring)).length / KREIS_PUNKTE;
}

/**
 * Ordnet jeden aktiven Baum höchstens einem Sektor zu: dem, in dem der größte Teil seines Kreises
 * liegt. So zählt kein Baum doppelt, auch wenn sich gezeichnete Sektoren überlappen, und ein Baum in
 * einem schmalen Spalt zwischen zwei Sektoren geht nicht verloren. Ergebnis: Baum-ID → Sektor-ID.
 */
export function ordneSektorenZu(baeume: readonly Baum[], sektoren: readonly Sektor[]): Map<string, string> {
  const ringe = sektoren.filter((s) => !s.geloescht).map((s) => ({ id: s.id, ring: offenerRing(s.polygon) }));
  // Feste Reihenfolge, damit ein Gleichstand auf allen Geräten gleich ausgeht.
  ringe.sort((a, b) => (a.id < b.id ? -1 : 1));
  const zuordnung = new Map<string, string>();
  for (const baum of baeume) {
    if (baum.geloescht) continue;
    let bester = 0;
    for (const { id, ring } of ringe) {
      const anteil = anteilImRing(baum, ring);
      if (anteil > bester) {
        bester = anteil;
        zuordnung.set(baum.id, id);
      }
    }
  }
  return zuordnung;
}

export interface SektorWerte extends BaumStatistik {
  /** Mittlerer geschätzter Füllstand; null ohne Schätzung */
  mittelFuellstand: number | null;
  /** Bäume mit geschätztem Füllstand */
  anzahlFuellstand: number;
  /** Mittlerer Ertrag pro geerntetem Baum mit Menge in kg; null ohne Menge */
  mittelErtragKg: number | null;
  /** Geerntete Bäume mit Menge */
  anzahlErtrag: number;
}

const runde = (wert: number) => Math.round(wert * 10) / 10;

/** Kennzahlen der Bäume eines Sektors in einer Saison (saisonStatus = Einträge dieser Saison). */
export function sektorWerte(
  baeume: readonly Baum[],
  sorten: readonly Sorte[],
  sprache: Sprache,
  saisonStatus: readonly SaisonStatus[],
): SektorWerte {
  const statistik = zaehleBaeume(baeume, sorten, sprache, saisonStatus);
  const ids = new Set(baeume.filter((b) => !b.geloescht).map((b) => b.id));
  const fuellstaende = saisonStatus.flatMap((s) =>
    !s.geloescht && ids.has(s.baum_id) && s.fuellstand !== null ? [s.fuellstand] : [],
  );
  const anzahlErtrag = statistik.ertrag.geerntet - statistik.ertrag.ohneMenge;
  return {
    ...statistik,
    mittelFuellstand:
      fuellstaende.length > 0 ? runde(fuellstaende.reduce((a, b) => a + b, 0) / fuellstaende.length) : null,
    anzahlFuellstand: fuellstaende.length,
    mittelErtragKg: anzahlErtrag > 0 ? runde(statistik.ertrag.kg / anzahlErtrag) : null,
    anzahlErtrag,
  };
}

/** Maximaler Abstand, in dem ein gesetzter Eckpunkt an einer Nachbargrenze einrastet */
const FANG_ECKE_PX = 24;
const FANG_KANTE_PX = 16;

/**
 * Lässt einen Eckpunkt an vorhandenen Grenzen einrasten (Ecken vor Kanten), damit benachbarte
 * Sektoren ohne Spalt und Überlappung aneinanderliegen. projiziere: Position → Bildschirmpixel.
 */
export function fangePunkt(
  punkt: Position,
  ringe: readonly (readonly Position[])[],
  projiziere: (p: Position) => { x: number; y: number },
): Position {
  const ziel = projiziere(punkt);
  const abstand = (p: { x: number; y: number }) => Math.hypot(p.x - ziel.x, p.y - ziel.y);
  let ecke: Position | null = null;
  let besteEcke = FANG_ECKE_PX;
  let kante: Position | null = null;
  let besteKante = FANG_KANTE_PX;
  for (const ring of ringe) {
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length]!;
      const pa = projiziere(a);
      const pb = projiziere(b);
      if (abstand(pa) <= besteEcke) {
        besteEcke = abstand(pa);
        ecke = [a[0], a[1]];
      }
      const dx = pb.x - pa.x;
      const dy = pb.y - pa.y;
      const laenge2 = dx * dx + dy * dy;
      if (laenge2 === 0) return;
      const t = Math.max(0, Math.min(1, ((ziel.x - pa.x) * dx + (ziel.y - pa.y) * dy) / laenge2));
      const d = abstand({ x: pa.x + t * dx, y: pa.y + t * dy });
      if (d <= besteKante) {
        besteKante = d;
        kante = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
      }
    });
  }
  return ecke ?? kante ?? punkt;
}
