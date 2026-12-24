import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { ladeBestand } from '../db/import';
import { ladeAlleSaisonStatus, ladeHain } from '../db/repo';
import { ladeSektoren } from '../db/sektoren';
import { useSprache } from '../i18n/kontext';
import {
  ALTER_AUSWAHL,
  baeumeNachErtrag,
  ernten,
  erntenNachAlter,
  ertragProAlterUndJahr,
  ertragProSektorUndJahr,
  ertragProSorteUndJahr,
  fuellstandGegenErtrag,
  type AlterAuswahl,
  type BaumErtrag,
  type Ernte,
  type JahresWert,
  type SektorZeile,
} from '../logic/auswertung';
import { istJungbaum } from '../logic/baum';
import { RING_OHNE_SORTE } from '../logic/farben';
import { formatiereKg, formatiereZahl } from '../logic/format';
import { ordneSektorenZu } from '../logic/sektoren';
import type { Baum, Sektor, Sorte } from '../model/typen';
import { Blatt } from './Blatt';
import { ErtragKurve, type KurvenReihe } from './ErtragKurve';

interface Props {
  /** Angezeigte Saison als Vorauswahl */
  saison: number;
  /** Baum in der Rangliste angetippt: Karte dorthin, Panel öffnen */
  beiBaum: (baum: Baum) => void;
  beiSchliessen: () => void;
  beiFehler: () => void;
}

const RANGLISTE_ANZAHL = 5;
/** So viele Kurvenfarben sind auch bei Farbfehlsichtigkeit unterscheidbar (--serie-1 … 8). */
const MAX_KURVEN = 8;

interface Daten {
  alleErnten: Ernte[];
  sorten: readonly Sorte[];
  sektoren: readonly Sektor[];
  /** Baum-ID → Sektor-ID */
  zuordnung: ReadonlyMap<string, string>;
  fuellstandMax: number;
}

/** Auswertungen über alle Saisons (nur geerntete Bäume mit Menge). */
export function Auswertung({ saison, beiBaum, beiSchliessen, beiFehler }: Props) {
  const { t, sprache } = useSprache();
  const [daten, setDaten] = useState<Daten | null>(null);
  /** Jahr für Rangliste und Füllstand; null = alle Jahre (nur Füllstand) */
  const [jahr, setJahr] = useState<number | null>(saison);
  /** Alle Bäume, ohne Jungbäume oder nur Jungbäume; gilt für die ganze Auswertung */
  const [alter, setAlter] = useState<AlterAuswahl>('alle');

  useEffect(() => {
    void Promise.all([ladeBestand(), ladeAlleSaisonStatus(), ladeHain(), ladeSektoren()])
      .then(([bestand, status, hain, sektoren]) =>
        setDaten({
          alleErnten: ernten(bestand.baeume, bestand.sorten, status),
          sorten: bestand.sorten,
          sektoren,
          zuordnung: ordneSektorenZu(bestand.baeume, sektoren),
          fuellstandMax: hain.fuellstand_max,
        }),
      )
      .catch((e: unknown) => {
        console.error(e);
        beiFehler();
      });
  }, []);

  const gezaehlt = useMemo(() => erntenNachAlter(daten?.alleErnten ?? [], alter), [daten, alter]);
  const tabelle = useMemo(
    () => (daten ? ertragProSorteUndJahr(gezaehlt, daten.sorten, sprache) : null),
    [daten, gezaehlt, sprache],
  );

  // Vorauswahl: angezeigte Saison, sonst die neueste mit Erträgen.
  useEffect(() => {
    if (tabelle && jahr !== null && !tabelle.jahre.includes(jahr)) setJahr(tabelle.jahre[0] ?? saison);
  }, [tabelle]);

  if (!daten || !tabelle) return <Blatt titel={t('auswertung.titel')} beiSchliessen={beiSchliessen}>{null}</Blatt>;

  const kg = (wert: number) => formatiereKg(wert, sprache);
  const anzahlBaeume = (n: number) =>
    n === 1 ? t('auswertung.ein_baum') : t('auswertung.baeume_anzahl', { n: formatiereZahl(n, sprache) });

  if (daten.alleErnten.length === 0) {
    return (
      <Blatt titel={t('auswertung.titel')} beiSchliessen={beiSchliessen}>
        <p>{t('auswertung.leer')}</p>
      </Blatt>
    );
  }

  // Die Auswahl erscheint erst, wenn es Jungbäume mit Ertrag gibt.
  const alterWahl = daten.alleErnten.some((e) => istJungbaum(e.baum)) && (
    <div class="saison-wahl" role="group" aria-label={t('alter.titel')}>
      {ALTER_AUSWAHL.map((a) => (
        <button key={a} type="button" class="knopf wahl-knopf alter-knopf" aria-pressed={alter === a} onClick={() => setAlter(a)}>
          {t(`auswertung.alter_${a}`)}
        </button>
      ))}
    </div>
  );

  if (tabelle.jahre.length === 0) {
    return (
      <Blatt titel={t('auswertung.titel')} beiSchliessen={beiSchliessen}>
        {alterWahl}
        <p>{t('auswertung.auswahl_leer')}</p>
      </Blatt>
    );
  }

  const rangliste = jahr === null ? null : baeumeNachErtrag(gezaehlt, jahr, RANGLISTE_ANZAHL);
  const stufen = fuellstandGegenErtrag(gezaehlt, jahr, daten.fuellstandMax);
  const hoechsterMittelwert = Math.max(0, ...stufen.map((s) => s.mittelKg ?? 0));

  const baumListe = (liste: BaumErtrag[], groesster: number) => (
    <ul class="statistik-liste">
      {liste.map(({ baum, kg: menge }) => (
        <li key={baum.id}>
          <button type="button" class="statistik-zeile" onClick={() => beiBaum(baum)}>
            <span class="statistik-name">
              {baum.nummer}
              {istJungbaum(baum) && <small>{t('alter.jungbaum')}</small>}
              <span class="balken" style={{ width: `${groesster > 0 ? (menge / groesster) * 100 : 0}%` }} />
            </span>
            <strong>{kg(menge)}</strong>
          </button>
        </li>
      ))}
    </ul>
  );

  const sektorZeilen = ertragProSektorUndJahr(gezaehlt, daten.sektoren, daten.zuordnung, sprache);
  const summe = (z: SektorZeile) => [...z.proJahr.values()].reduce((a, w) => a + w.kg, 0);
  const mitErtrag = sektorZeilen.filter((z) => z.sektor !== null && z.proJahr.size > 0);
  // Mehr Farben wären nicht sicher unterscheidbar: dann die ertragreichsten, in Namensreihenfolge.
  const gezeigt = new Set([...mitErtrag].sort((a, b) => summe(b) - summe(a)).slice(0, MAX_KURVEN));
  const kurven: KurvenReihe[] = mitErtrag
    .filter((z) => gezeigt.has(z))
    .map((z) => ({
      id: z.sektor?.id ?? '',
      name: z.sektor?.name ?? '',
      werte: new Map([...z.proJahr].map(([j, w]) => [j, w.kg])),
    }));

  const ertragTabelle = (
    kopf: string,
    zeilen: { id: string; kopf: ComponentChildren; proJahr: ReadonlyMap<number, JahresWert> }[],
  ) => {
    const zelle = (w: JahresWert | undefined) =>
      w ? (
        <>
          {kg(w.kg)}
          <small>{anzahlBaeume(w.baeume)}</small>
        </>
      ) : (
        '–'
      );
    return (
      <div class="tabelle-rahmen">
        <table class="auswertung-tabelle">
          <thead>
            <tr>
              <th scope="col">{kopf}</th>
              {tabelle.jahre.map((j) => (
                <th key={j} scope="col">
                  {j}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {zeilen.map((z) => (
              <tr key={z.id}>
                <th scope="row">{z.kopf}</th>
                {tabelle.jahre.map((j) => (
                  <td key={j}>{zelle(z.proJahr.get(j))}</td>
                ))}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">{t('auswertung.gesamt')}</th>
              {tabelle.jahre.map((j) => (
                <td key={j}>{zelle(tabelle.summeProJahr.get(j))}</td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
    );
  };

  return (
    <Blatt titel={t('auswertung.titel')} beiSchliessen={beiSchliessen}>
      <p class="panel-hilfe">{t('auswertung.hinweis')}</p>
      {alterWahl}

      <h3>{t('auswertung.pro_sorte')}</h3>
      {ertragTabelle(
        t('baum.sorte'),
        tabelle.zeilen.map((z) => ({
          id: z.sorte?.id ?? '',
          kopf: (
            <>
              <span
                class="sorte-punkt klein"
                style={{ borderColor: z.sorte?.ringfarbe ?? RING_OHNE_SORTE }}
                aria-hidden="true"
              />
              {z.sorte?.name ?? t('sorten.ohne_sorte')}
            </>
          ),
          proJahr: z.proJahr,
        })),
      )}

      {alterWahl && alter === 'alle' && (
        <>
          <h3>{t('auswertung.pro_alter')}</h3>
          {ertragTabelle(
            t('alter.titel'),
            ertragProAlterUndJahr(gezaehlt).map((z) => ({
              id: String(z.jungbaum),
              kopf: t(z.jungbaum ? 'alter.jungbaeume' : 'alter.ausgewachsen'),
              proJahr: z.proJahr,
            })),
          )}
        </>
      )}

      <h3>{t('auswertung.pro_sektor')}</h3>
      {daten.sektoren.length === 0 ? (
        <p class="panel-hilfe">{t('auswertung.keine_sektoren')}</p>
      ) : (
        <>
          {kurven.length > 0 && (
            <ErtragKurve reihen={kurven} jahre={tabelle.jahre} beschriftung={t('auswertung.pro_sektor')} />
          )}
          {mitErtrag.length > kurven.length && (
            <p class="panel-hilfe">{t('auswertung.kurve_auswahl', { n: MAX_KURVEN })}</p>
          )}
          {ertragTabelle(
            t('sektoren.sektor'),
            sektorZeilen.map((z) => ({
              id: z.sektor?.id ?? '',
              kopf: z.sektor?.name ?? t('sektoren.ohne_sektor'),
              proJahr: z.proJahr,
            })),
          )}
        </>
      )}

      <div class="saison-wahl" role="group" aria-label={t('saison.titel')}>
        {tabelle.jahre.map((j) => (
          <button key={j} type="button" class="knopf wahl-knopf" aria-pressed={jahr === j} onClick={() => setJahr(j)}>
            {j}
          </button>
        ))}
        <button type="button" class="knopf wahl-knopf" aria-pressed={jahr === null} onClick={() => setJahr(null)}>
          {t('auswertung.alle_jahre')}
        </button>
      </div>

      {rangliste && jahr !== null && (
        <>
          <h3>{t('auswertung.staerkste', { jahr })}</h3>
          {baumListe(rangliste.staerkste, rangliste.staerkste[0]?.kg ?? 0)}
          {rangliste.schwaechste.length > 0 && (
            <>
              <h3>{t('auswertung.schwaechste', { jahr })}</h3>
              {baumListe(rangliste.schwaechste, rangliste.staerkste[0]?.kg ?? 0)}
            </>
          )}
        </>
      )}

      <h3>
        {jahr === null
          ? t('auswertung.fuellstand_alle')
          : t('auswertung.fuellstand_jahr', { jahr })}
      </h3>
      <p class="panel-hilfe">{t('auswertung.fuellstand_hinweis')}</p>
      <ul class="statistik-liste">
        {stufen.map((s) => (
          <li key={s.stufe} class="fuellstand-zeile">
            <span class="statistik-name">
              {t('verlauf.fuellstand', { wert: s.stufe })}
              {s.mittelKg !== null && (
                <span class="balken" style={{ width: `${hoechsterMittelwert > 0 ? (s.mittelKg / hoechsterMittelwert) * 100 : 0}%` }} />
              )}
            </span>
            <span class="fuellstand-wert">
              {s.mittelKg === null ? (
                t('auswertung.keine_daten')
              ) : (
                <>
                  <strong>{t('auswertung.mittel', { kg: kg(s.mittelKg) })}</strong>
                  <small>
                    {anzahlBaeume(s.anzahl)}
                    {s.anzahl > 1 && s.minKg !== null && s.maxKg !== null && ` · ${kg(s.minKg)}–${kg(s.maxKg)}`}
                  </small>
                </>
              )}
            </span>
          </li>
        ))}
      </ul>
    </Blatt>
  );
}
