import { describe, expect, it } from 'vitest';
import type { Baum, Position, SaisonStatus, Sektor } from '../model/typen';
import { alsPolygon } from './polygon';
import { fangePunkt, kreisAnteil, ordneSektorenZu, sektorWerte } from './sektoren';

const basis = { aktualisiert_am: '2026-01-01T00:00:00.000Z', geloescht: false };
/** Meter → Grad am Äquator, damit die Beispiele in Metern lesbar sind (beliebiger Testort) */
const m = (meter: number) => meter / 111_320;

const baum = (id: string, x: number, y: number, weitere: Partial<Baum> = {}): Baum => ({
  id,
  nummer: id,
  grundstueck_id: null,
  sorte_id: null,
  lon: m(x),
  lat: m(y),
  gps_genauigkeit_m: null,
  hoehe_m: null,
  notiz: '',
  ...basis,
  ...weitere,
});
const rechteck = (id: string, x0: number, y0: number, x1: number, y1: number): Sektor => ({
  id,
  name: id,
  polygon: alsPolygon([[m(x0), m(y0)], [m(x1), m(y0)], [m(x1), m(y1)], [m(x0), m(y1)]]),
  ...basis,
});
const WEST = rechteck('west', 0, 0, 50, 50);
const OST = rechteck('ost', 50, 0, 100, 50);

describe('ordneSektorenZu', () => {
  const sektor = (b: Baum, sektoren = [WEST, OST]) => ordneSektorenZu([b], sektoren).get(b.id);

  it('klar innerhalb und außerhalb', () => {
    expect(sektor(baum('a', 10, 10))).toBe('west');
    expect(sektor(baum('b', 90, 10))).toBe('ost');
    expect(sektor(baum('c', 200, 10))).toBeUndefined();
    expect(sektor(baum('d', 10, 10, { geloescht: true }))).toBeUndefined();
  });

  it('auf der Grenze zählt der größere Teil des Kreises', () => {
    expect(sektor(baum('a', 49.7, 25))).toBe('west');
    expect(sektor(baum('b', 50.3, 25))).toBe('ost');
  });

  it('an einer Ecke zählt die Fläche, nicht der Mittelpunkt', () => {
    // Mittelpunkt knapp in der schmalen Spitze von „spitze“, der meiste Kreis liegt in „rest“.
    const spitze: Sektor = { id: 'a-spitze', name: 's', ...basis, polygon: alsPolygon([[m(0), m(0)], [m(-20), m(1)], [m(-20), m(-1)]]) };
    const rest: Sektor = {
      id: 'b-rest', name: 'r', ...basis,
      polygon: alsPolygon([[m(0), m(0)], [m(-20), m(-1)], [m(-20), m(-20)], [m(20), m(-20)], [m(20), m(20)], [m(-20), m(20)], [m(-20), m(1)]]),
    };
    const b = baum('x', -0.2, 0);
    expect(kreisAnteil(b, spitze.polygon)).toBeLessThan(0.2);
    expect(sektor(b, [spitze, rest])).toBe('b-rest');
  });

  it('ein Baum im schmalen Spalt gehört zum Sektor mit dem größeren Anteil', () => {
    expect(sektor(baum('a', 50.8, 25), [WEST, rechteck('ost', 52, 0, 100, 50)])).toBe('west');
  });

  it('überlappende Sektoren: jeder Baum genau einmal, unabhängig von der Reihenfolge', () => {
    const a = rechteck('a', 0, 0, 60, 50);
    const b = rechteck('b', 40, 0, 100, 50);
    expect(sektor(baum('x', 50, 25), [a, b])).toBe(sektor(baum('x', 50, 25), [b, a]));
  });

  it('gelöschte Sektoren zählen nicht', () => {
    expect(sektor(baum('a', 10, 10), [{ ...WEST, geloescht: true }])).toBeUndefined();
  });
});

describe('sektorWerte', () => {
  const status = (baum_id: string, weitere: Partial<SaisonStatus>): SaisonStatus => ({
    baum_id, jahr: 2026, status: 'nicht_bereit', fuellstand: null, ertrag_kg: null, erntedatum: null, ...basis, ...weitere,
  });

  it('Mittelwerte nur über Bäume mit Angabe', () => {
    const w = sektorWerte([baum('a', 1, 1), baum('b', 2, 2), baum('c', 3, 3), baum('d', 4, 4)], [], 'de', [
      status('a', { status: 'geerntet', fuellstand: 5, ertrag_kg: 40 }),
      status('b', { status: 'geerntet', fuellstand: 2, ertrag_kg: 25 }),
      status('c', { status: 'geerntet' }),
      status('fremd', { status: 'geerntet', fuellstand: 1, ertrag_kg: 999 }),
    ]);
    expect(w).toMatchObject({
      gesamt: 4, mittelFuellstand: 3.5, anzahlFuellstand: 2, mittelErtragKg: 32.5, anzahlErtrag: 2,
      ertrag: { kg: 65, geerntet: 3, ohneMenge: 1 },
    });
  });

  it('ohne Angaben kein Mittelwert', () => {
    expect(sektorWerte([baum('a', 1, 1)], [], 'de', [])).toMatchObject({ mittelFuellstand: null, mittelErtragKg: null });
  });
});

describe('fangePunkt', () => {
  const ring: Position[] = [[0, 0], [100, 0], [100, 100], [0, 100]];
  const px = (p: Position) => ({ x: p[0], y: p[1] });

  it('rastet zuerst an Ecken, dann an Kanten ein, sonst bleibt der Punkt', () => {
    expect(fangePunkt([110, 8], [ring], px)).toEqual([100, 0]);
    expect(fangePunkt([110, 50], [ring], px)).toEqual([100, 50]);
    expect(fangePunkt([150, 50], [ring], px)).toEqual([150, 50]);
    expect(fangePunkt([1, 1], [], px)).toEqual([1, 1]);
  });
});
