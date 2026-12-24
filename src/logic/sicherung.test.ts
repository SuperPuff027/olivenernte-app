import { describe, expect, it } from 'vitest';
import { baeumeInSicherung, SICHERUNG_TAGE, sicherungenSortiert, veraltet, vielWeniger, zielDatei } from './sicherung';

const jetzt = new Date(2026, 11, 24, 14, 5, 9);

describe('Sicherungsdateien', () => {
  it('schreibt eine Datei pro Tag', () => {
    expect(zielDatei([], jetzt, false)).toBe('HRVST_2026-12-24.geojson');
    expect(zielDatei(['HRVST_2026-12-23.geojson'], jetzt, false)).toBe('HRVST_2026-12-24.geojson');
  });

  it('getrennte Sicherung lässt die Tagesdatei stehen und wird danach fortgeführt', () => {
    const getrennt = zielDatei(['HRVST_2026-12-24.geojson'], jetzt, true);
    expect(getrennt).toBe('HRVST_2026-12-24_140509.geojson');
    expect(zielDatei(['HRVST_2026-12-24.geojson', getrennt], jetzt, false)).toBe(getrennt);
  });

  it('ignoriert fremde Dateien, auch beim Aufräumen', () => {
    expect(sicherungenSortiert(['LA.pdf', 'hrvst-2026-01-01.geojson', 'HRVST_2026-01-01.geojson'])).toEqual([
      'HRVST_2026-01-01.geojson',
    ]);
    expect(veraltet(['LA.pdf'])).toEqual([]);
  });

  it('behält die letzten Tage', () => {
    const namen = Array.from({ length: SICHERUNG_TAGE + 1 }, (_, i) => `HRVST_2026-${i < 28 ? '01' : '02'}-${String((i % 28) + 1).padStart(2, '0')}.geojson`);
    expect(veraltet(namen)).toEqual(['HRVST_2026-01-01.geojson']);
  });
});

describe('vielWeniger', () => {
  it('schützt vor leerem oder stark geschrumpftem Bestand', () => {
    expect(vielWeniger(0, 1)).toBe(true);
    expect(vielWeniger(70, 100)).toBe(true);
    expect(vielWeniger(80, 100)).toBe(false);
    expect(vielWeniger(6, 10)).toBe(false);
    expect(vielWeniger(5, 10)).toBe(true);
    expect(vielWeniger(0, 0)).toBe(false);
    expect(vielWeniger(20, 10)).toBe(false);
  });
});

describe('baeumeInSicherung', () => {
  it('zählt nur Bäume und erkennt kaputte Dateien', () => {
    expect(baeumeInSicherung('{"features":[{"properties":{"typ":"baum"}},{"properties":{"typ":"sektor"}}]}')).toBe(1);
    expect(baeumeInSicherung('{"features":[{"prop')).toBeNull();
    expect(baeumeInSicherung('')).toBeNull();
  });
});
