// Geschwungene Kurve durch Messpunkte aus Parabelstücken (quadratischer Spline).

export interface Punkt {
  x: number;
  y: number;
}

/** Steigung am Rand aus den ersten beiden Sekanten, begrenzt, damit die Kurve nicht überschwingt */
function randSteigung(h0: number, h1: number, s0: number, s1: number): number {
  const d = ((2 * h0 + h1) * s0 - h0 * s1) / (h0 + h1);
  if (d * s0 <= 0) return 0;
  return Math.abs(d) > 2 * Math.abs(s0) ? 2 * s0 : d;
}

function steigungen(punkte: readonly Punkt[]): number[] {
  const h = punkte.slice(1).map((p, i) => p.x - punkte[i]!.x);
  const s = punkte.slice(1).map((p, i) => (p.y - punkte[i]!.y) / h[i]!);
  // Zwei Punkte legen keine Krümmung fest: weich anfahren und auslaufen.
  if (punkte.length < 3) return punkte.map(() => 0);
  return punkte.map((_, i) => {
    if (i === 0) return randSteigung(h[0]!, h[1]!, s[0]!, s[1]!);
    const n = s.length;
    if (i === n) return randSteigung(h[n - 1]!, h[n - 2]!, s[n - 1]!, s[n - 2]!);
    const links = s[i - 1]!;
    const rechts = s[i]!;
    // Hoch- und Tiefpunkte liegen genau auf den Messpunkten.
    return links * rechts <= 0 ? 0 : (2 * links * rechts) / (links + rechts);
  });
}

/**
 * SVG-Pfad durch alle Punkte (aufsteigend nach x). Zwischen zwei Punkten liegen zwei Parabeln, die sich
 * in der Mitte ohne Knick treffen. Die Kurve bleibt zwischen den Werten benachbarter Punkte, täuscht
 * also keine höheren oder niedrigeren Erträge vor als gemessen.
 */
export function quadratischerPfad(punkte: readonly Punkt[]): string {
  const erster = punkte[0];
  if (!erster) return '';
  const d = steigungen(punkte);
  const z = (wert: number) => String(Math.round(wert * 100) / 100);
  let pfad = `M${z(erster.x)} ${z(erster.y)}`;
  for (let i = 0; i + 1 < punkte.length; i++) {
    const a = punkte[i]!;
    const b = punkte[i + 1]!;
    const h = b.x - a.x;
    const k1 = a.y + (d[i]! * h) / 4;
    const k2 = b.y - (d[i + 1]! * h) / 4;
    pfad += ` Q${z(a.x + h / 4)} ${z(k1)} ${z(a.x + h / 2)} ${z((k1 + k2) / 2)}`;
    pfad += ` Q${z(b.x - h / 4)} ${z(k2)} ${z(b.x)} ${z(b.y)}`;
  }
  return pfad;
}

/** Runde Achsenwerte von 0 bis mindestens max (3 bis 6 Werte) */
export function achsenWerte(max: number): number[] {
  if (!(max > 0)) return [0, 1];
  const roh = max / 4;
  const zehner = 10 ** Math.floor(Math.log10(roh));
  const schritt = [1, 2, 2.5, 5, 10].map((f) => f * zehner).find((s) => s >= roh) ?? 10 * zehner;
  const anzahl = Math.ceil(max / schritt - 1e-9);
  return Array.from({ length: anzahl + 1 }, (_, i) => Number((i * schritt).toFixed(6)));
}
