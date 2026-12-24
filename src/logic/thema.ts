// Erscheinungsbild: hell, dunkel oder wie das Gerät.

export const THEMEN = ['geraet', 'hell', 'dunkel'] as const;
export type Thema = (typeof THEMEN)[number];

/** Prüft einen gespeicherten Wert; Unbekanntes ergibt „wie Gerät“. */
export function pruefeThema(wert: unknown): Thema {
  return THEMEN.find((t) => t === wert) ?? 'geraet';
}

export function istDunkel(thema: Thema, geraetDunkel: boolean): boolean {
  return thema === 'geraet' ? geraetDunkel : thema === 'dunkel';
}
