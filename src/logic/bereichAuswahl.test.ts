import { describe, expect, it } from 'vitest';
import type { Baum, Position } from '../model/typen';
import { baeumeImBereich, istUmfahren } from './bereichAuswahl';

// Beliebige Testpositionen
const baum = (id: string, lon: number, lat: number, geloescht = false): Baum => ({
  id,
  nummer: id,
  grundstueck_id: null,
  sorte_id: null,
  lat,
  lon,
  gps_genauigkeit_m: null,
  hoehe_m: null,
  notiz: '',
  aktualisiert_am: '2026-01-01T00:00:00.000Z',
  geloescht,
});
const QUADRAT: Position[] = [
  [0, 0],
  [4, 0],
  [4, 4],
  [0, 4],
];

describe('baeumeImBereich', () => {
  it('wählt nur aktive Bäume innerhalb, in beiden Zeichenrichtungen', () => {
    const baeume = [baum('innen', 2, 2), baum('aussen', 5, 2), baum('weg', 1, 1, true)];
    expect(baeumeImBereich(baeume, QUADRAT)).toEqual(['innen']);
    expect(baeumeImBereich(baeume, [...QUADRAT].reverse())).toEqual(['innen']);
  });

  it('beachtet Einbuchtungen', () => {
    const u: Position[] = [[0, 0], [6, 0], [6, 6], [4, 6], [4, 2], [2, 2], [2, 6], [0, 6]];
    expect(baeumeImBereich([baum('links', 1, 5), baum('luecke', 3, 5), baum('rechts', 5, 5)], u)).toEqual(['links', 'rechts']);
  });

  it('zu kurze Linie wählt nichts', () => {
    expect(baeumeImBereich([baum('a', 0, 0)], [[0, 0], [1, 1]])).toEqual([]);
  });
});

describe('istUmfahren', () => {
  it('doppelt umfahrene Fläche zählt als innen', () => {
    expect(istUmfahren([2, 2], [...QUADRAT, ...QUADRAT])).toBe(true);
  });
});
