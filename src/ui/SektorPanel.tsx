import { useSprache } from '../i18n/kontext';
import { innenfarbe, RING_OHNE_SORTE } from '../logic/farben';
import { formatiereKg, formatiereZahl } from '../logic/format';
import type { SektorWerte } from '../logic/sektoren';
import type { Sektor } from '../model/typen';
import { BaumSymbol } from './BaumSymbol';

interface Props {
  sektor: Sektor;
  werte: SektorWerte;
  saison: number;
  beiUmbenennen: () => void;
  beiGrenze: () => void;
  beiLoeschen: () => void;
  beiSchliessen: () => void;
}

/** Daten eines Sektors in der angezeigten Saison. Nicht modal: Die Karte darüber bleibt bedienbar. */
export function SektorPanel({ sektor, werte, saison, beiUmbenennen, beiGrenze, beiLoeschen, beiSchliessen }: Props) {
  const { t, sprache } = useSprache();
  const zahl = (n: number, stellen?: number) => formatiereZahl(n, sprache, stellen);
  const anteil = (n: number) => (werte.gesamt > 0 ? Math.round((n / werte.gesamt) * 100) : 0);
  const kacheln = [
    { name: t('statistik.gesamt'), wert: zahl(werte.gesamt), hilfe: null },
    {
      name: t('ernte.ertrag_gesamt'),
      wert: formatiereKg(werte.ertrag.kg, sprache),
      hilfe:
        werte.ertrag.ohneMenge > 0 ? t('ernte.ohne_menge_anzahl', { n: zahl(werte.ertrag.ohneMenge) }) : null,
    },
    {
      name: t('sektoren.mittel_fuellstand'),
      wert: werte.mittelFuellstand === null ? '–' : zahl(werte.mittelFuellstand, 1),
      hilfe: t('sektoren.aus_baeumen', { n: zahl(werte.anzahlFuellstand) }),
    },
    {
      name: t('sektoren.mittel_ertrag'),
      wert: werte.mittelErtragKg === null ? '–' : formatiereKg(werte.mittelErtragKg, sprache),
      hilfe: t('sektoren.aus_baeumen', { n: zahl(werte.anzahlErtrag) }),
    },
  ];

  return (
    <section class="panel" aria-label={sektor.name}>
      <header class="blatt-kopf">
        <h2>{sektor.name}</h2>
        <button type="button" class="knopf knopf-schliessen" onClick={beiSchliessen} aria-label={t('allgemein.schliessen')}>
          <svg viewBox="0 0 24 24" aria-hidden="true" class="knopf-symbol">
            <path d="M5 5l14 14M19 5L5 19" stroke="currentColor" stroke-width="3" stroke-linecap="round" />
          </svg>
        </button>
      </header>
      <div class="blatt-inhalt">
        <p class="panel-hilfe sektor-saison">{t('sektoren.saison', { jahr: saison })}</p>
        <dl class="kacheln">
          {kacheln.map((k) => (
            <div key={k.name} class="kachel">
              <dt>{k.name}</dt>
              <dd>{k.wert}</dd>
              {k.hilfe && <dd class="kachel-hilfe">{k.hilfe}</dd>}
            </div>
          ))}
        </dl>

        <h3>{t('statistik.pro_status')}</h3>
        <ul class="statistik-liste">
          {werte.proStatus.map(({ status, anzahl }) => (
            <li key={status} class="sektor-zeile">
              <span class="status-punkt" style={{ background: innenfarbe(status) }} aria-hidden="true" />
              <span class="statistik-name">{t(`status.${status}`)}</span>
              <span>{t('sektoren.prozent', { n: zahl(anteil(anzahl)) })}</span>
              <strong>{zahl(anzahl)}</strong>
            </li>
          ))}
        </ul>

        {werte.gesamt > 0 && (
          <>
            <h3>{t('statistik.pro_alter')}</h3>
            <ul class="statistik-liste">
              {werte.proAlter.map(({ jungbaum, anzahl, ertragKg }) => (
                <li key={String(jungbaum)} class="sektor-zeile">
                  <BaumSymbol jungbaum={jungbaum} />
                  <span class="statistik-name">
                    {t(jungbaum ? 'alter.jungbaeume' : 'alter.ausgewachsene')}
                    {ertragKg > 0 && <small>{formatiereKg(ertragKg, sprache)}</small>}
                  </span>
                  <span>{t('sektoren.prozent', { n: zahl(anteil(anzahl)) })}</span>
                  <strong>{zahl(anzahl)}</strong>
                </li>
              ))}
            </ul>

            <h3>{t('statistik.pro_sorte')}</h3>
            <ul class="statistik-liste">
              {werte.proSorte
                .filter((s) => s.anzahl > 0)
                .map(({ sorte, anzahl, ertragKg }) => (
                  <li key={sorte?.id ?? ''} class="sektor-zeile">
                    <span class="sorte-punkt" style={{ borderColor: sorte?.ringfarbe ?? RING_OHNE_SORTE }} aria-hidden="true" />
                    <span class="statistik-name">
                      {sorte?.name ?? t('sorten.ohne_sorte')}
                      {ertragKg > 0 && <small>{formatiereKg(ertragKg, sprache)}</small>}
                    </span>
                    <strong>{zahl(anzahl)}</strong>
                  </li>
                ))}
            </ul>
          </>
        )}

        <button type="button" class="knopf knopf-breit panel-knopf" onClick={beiUmbenennen}>
          {t('sektoren.umbenennen')}
        </button>
        <button type="button" class="knopf knopf-breit panel-knopf" onClick={beiGrenze}>
          {t('sektoren.grenze_bearbeiten')}
        </button>
        <button type="button" class="knopf knopf-breit knopf-gefahr" onClick={beiLoeschen}>
          {t('sektoren.loeschen')}
        </button>
      </div>
    </section>
  );
}
