import { describe, expect, it } from 'vitest';
import { achsenWerte, quadratischerPfad, type Punkt } from './kurve';

/** Zerlegt den Pfad in Parabelstücke [Start, Kontrollpunkt, Ende] */
function stuecke(pfad: string): [Punkt, Punkt, Punkt][] {
  const zahlen = pfad.match(/-?[\d.]+/g)!.map(Number);
  const p: Punkt[] = [];
  for (let i = 0; i < zahlen.length; i += 2) p.push({ x: zahlen[i]!, y: zahlen[i + 1]! });
  const liste: [Punkt, Punkt, Punkt][] = [];
  for (let i = 0; i + 2 < p.length; i += 2) liste.push([p[i]!, p[i + 1]!, p[i + 2]!]);
  return liste;
}

describe('quadratischerPfad', () => {
  const punkte = [100, 20, 180, 170, 171, 0].map((y, i) => ({ x: i * 400, y }));
  const teile = stuecke(quadratischerPfad(punkte));

  it('besteht nur aus Parabeln und geht durch alle Messpunkte', () => {
    expect(quadratischerPfad(punkte)).toMatch(/^M[\d. ]+( Q[\d. ]+)+$/);
    expect([teile[0]![0], ...teile.filter((_, i) => i % 2 === 1).map((t) => t[2])]).toEqual(punkte);
  });

  it('hat keine Knicke', () => {
    for (let i = 0; i + 1 < teile.length; i++) {
      const [, k1, ende] = teile[i]!;
      const [, k2] = teile[i + 1]!;
      expect((ende.y - k1.y) / (ende.x - k1.x)).toBeCloseTo((k2.y - ende.y) / (k2.x - ende.x), 2);
    }
  });

  it('schwingt nicht über die Messwerte hinaus', () => {
    teile.forEach(([a, k, b], i) => {
      const [links, rechts] = [punkte[Math.floor(i / 2)]!.y, punkte[Math.floor(i / 2) + 1]!.y];
      for (const y of [a.y, k.y, b.y]) {
        expect(y).toBeGreaterThanOrEqual(Math.min(links, rechts) - 0.01);
        expect(y).toBeLessThanOrEqual(Math.max(links, rechts) + 0.01);
      }
    });
  });

  it('ist auch bei zwei Punkten geschwungen; ein Punkt ergibt keine Linie', () => {
    const [[a, k]] = stuecke(quadratischerPfad([{ x: 0, y: 0 }, { x: 100, y: 100 }])) as [[Punkt, Punkt, Punkt]];
    expect(k!.y).toBe(a!.y);
    expect(quadratischerPfad([{ x: 1, y: 2 }])).toBe('M1 2');
    expect(quadratischerPfad([])).toBe('');
  });
});

describe('achsenWerte', () => {
  it('runde Schritte bis über das Maximum', () => {
    expect(achsenWerte(87)).toEqual([0, 25, 50, 75, 100]);
    expect(achsenWerte(400)).toEqual([0, 100, 200, 300, 400]);
    expect(achsenWerte(1830)).toEqual([0, 500, 1000, 1500, 2000]);
    expect(achsenWerte(0)).toEqual([0, 1]);
  });
});
