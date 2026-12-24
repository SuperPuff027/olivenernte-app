import type { Baum, Position } from '../model/typen';

/**
 * Liegt der Punkt in der umfahrenen Fläche? Windungszahl statt Gerade/Ungerade: Überlappt sich die
 * freihändige Linie (z. B. am Schluss), zählt auch der doppelt umfahrene Teil als innen.
 */
export function istUmfahren(punkt: Position, linie: readonly Position[]): boolean {
  const [x, y] = punkt;
  let windungen = 0;
  for (let i = 0; i < linie.length; i++) {
    const [ax, ay] = linie[i]!;
    const [bx, by] = linie[(i + 1) % linie.length]!;
    const seite = (bx - ax) * (y - ay) - (x - ax) * (by - ay);
    if (ay <= y && by > y && seite > 0) windungen++;
    else if (ay > y && by <= y && seite < 0) windungen--;
  }
  return windungen !== 0;
}

/** IDs aller aktiven Bäume in der gezeichneten Fläche; die Linie wird automatisch geschlossen. */
export function baeumeImBereich(baeume: readonly Baum[], linie: readonly Position[]): string[] {
  if (linie.length < 3) return [];
  return baeume.filter((b) => !b.geloescht && istUmfahren([b.lon, b.lat], linie)).map((b) => b.id);
}
