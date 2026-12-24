import { useState } from 'preact/hooks';
import { useSprache } from '../i18n/kontext';
import { formatiereKg, formatiereZahl } from '../logic/format';
import { achsenWerte, quadratischerPfad, type Punkt } from '../logic/kurve';

export interface KurvenReihe {
  id: string;
  name: string;
  /** Jahr → kg; fehlende Jahre haben keine Messung */
  werte: ReadonlyMap<number, number>;
}

interface Props {
  /** Höchstens 8 Reihen (so viele Farben sind sicher unterscheidbar), feste Reihenfolge = feste Farbe */
  reihen: readonly KurvenReihe[];
  /** Jahre mit Erträgen */
  jahre: readonly number[];
  beschriftung: string;
}

const BREITE = 340;
const HOEHE = 230;
const RAND = { links: 46, rechts: 16, oben: 24, unten: 28 };

/** Ertrag je Reihe über die Jahre als geschwungene (quadratische) Kurve; ein Jahr antippen zeigt seine Werte. */
export function ErtragKurve({ reihen, jahre, beschriftung }: Props) {
  const { t, sprache } = useSprache();
  const erstes = Math.min(...jahre);
  const letztes = Math.max(...jahre);
  const [gewaehlt, setGewaehlt] = useState(letztes);
  const alleJahre = Array.from({ length: letztes - erstes + 1 }, (_, i) => erstes + i);
  const achse = achsenWerte(Math.max(0, ...reihen.flatMap((r) => [...r.werte.values()])));
  const oberste = achse[achse.length - 1]!;
  const innen = BREITE - RAND.links - RAND.rechts;
  const x = (jahr: number) =>
    RAND.links + (alleJahre.length === 1 ? innen / 2 : ((jahr - erstes) / (letztes - erstes)) * innen);
  const y = (kg: number) => HOEHE - RAND.unten - (kg / oberste) * (HOEHE - RAND.oben - RAND.unten);
  const spalte = innen / Math.max(1, alleJahre.length - 1);
  // Bei vielen Jahren nur so viele beschriften, wie nebeneinander passen; das neueste immer.
  const jahrSchritt = Math.ceil(alleJahre.length / 7);
  const farbe = (i: number) => `var(--serie-${i + 1})`;

  /** Zusammenhängende Abschnitte: Fehlt ein Jahr, wird die Linie unterbrochen statt erfunden. */
  const abschnitte = (werte: ReadonlyMap<number, number>) => {
    const teile: Punkt[][] = [[]];
    for (const jahr of alleJahre) {
      const kg = werte.get(jahr);
      if (kg === undefined) teile.push([]);
      else teile[teile.length - 1]!.push({ x: x(jahr), y: y(kg) });
    }
    return teile.filter((teil) => teil.length > 1);
  };

  return (
    <figure class="kurve">
      <svg viewBox={`0 0 ${BREITE} ${HOEHE}`} role="img" aria-label={beschriftung}>
        <text x={RAND.links - 8} y={12} class="kurve-text" text-anchor="end">
          kg
        </text>
        {achse.map((wert) => (
          <g key={wert}>
            <line x1={RAND.links} x2={BREITE - RAND.rechts} y1={y(wert)} y2={y(wert)} class="kurve-raster" />
            <text x={RAND.links - 8} y={y(wert) + 4} class="kurve-text" text-anchor="end">
              {formatiereZahl(wert, sprache, Number.isInteger(wert) ? 0 : 1)}
            </text>
          </g>
        ))}
        <line x1={x(gewaehlt)} x2={x(gewaehlt)} y1={RAND.oben} y2={HOEHE - RAND.unten} class="kurve-marke" />
        {alleJahre.map(
          (jahr) =>
            (letztes - jahr) % jahrSchritt === 0 && (
              <text
                key={jahr}
                x={x(jahr)}
                y={HOEHE - 8}
                class={jahr === gewaehlt ? 'kurve-text kurve-jahr' : 'kurve-text'}
                text-anchor="middle"
              >
                {jahr}
              </text>
            ),
        )}
        {reihen.map((reihe, i) =>
          abschnitte(reihe.werte).map((teil, j) => (
            <path key={`${reihe.id}-${j}`} d={quadratischerPfad(teil)} class="kurve-linie" style={{ stroke: farbe(i) }} />
          )),
        )}
        {reihen.map((reihe, i) =>
          [...reihe.werte].map(([jahr, kg]) => (
            <circle
              key={`${reihe.id}-${jahr}`}
              cx={x(jahr)}
              cy={y(kg)}
              r={jahr === gewaehlt ? 5.5 : 4}
              class="kurve-punkt"
              style={{ fill: farbe(i) }}
            />
          )),
        )}
        {alleJahre.map((jahr) => (
          <rect
            key={jahr}
            x={x(jahr) - spalte / 2}
            y={0}
            width={spalte}
            height={HOEHE}
            fill="transparent"
            onClick={() => setGewaehlt(jahr)}
            onPointerEnter={(e) => e.pointerType === 'mouse' && setGewaehlt(jahr)}
          />
        ))}
      </svg>
      <figcaption>
        <strong>{gewaehlt}</strong>
        <ul class="kurve-legende">
          {reihen.map((reihe, i) => {
            const kg = reihe.werte.get(gewaehlt);
            return (
              <li key={reihe.id}>
                <span class="kurve-farbe" style={{ background: farbe(i) }} aria-hidden="true" />
                <span>{reihe.name}</span>
                <strong>{kg === undefined ? '–' : formatiereKg(kg, sprache)}</strong>
              </li>
            );
          })}
        </ul>
        {alleJahre.length > 1 && <p class="panel-hilfe">{t('auswertung.kurve_hinweis')}</p>}
        {alleJahre.length === 1 && <p class="panel-hilfe">{t('auswertung.kurve_ein_jahr')}</p>}
      </figcaption>
    </figure>
  );
}
