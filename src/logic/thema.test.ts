import { describe, expect, it } from 'vitest';
import { istDunkel, pruefeThema } from './thema';

describe('Erscheinungsbild', () => {
  it('prüft gespeicherte Werte', () => {
    expect(pruefeThema('dunkel')).toBe('dunkel');
    expect(pruefeThema('hell')).toBe('hell');
    for (const wert of [null, undefined, '', 'blau', 1]) expect(pruefeThema(wert)).toBe('geraet');
  });

  it('folgt dem Gerät nur ohne eigene Wahl', () => {
    expect(istDunkel('geraet', true)).toBe(true);
    expect(istDunkel('geraet', false)).toBe(false);
    expect(istDunkel('hell', true)).toBe(false);
    expect(istDunkel('dunkel', false)).toBe(true);
  });
});
