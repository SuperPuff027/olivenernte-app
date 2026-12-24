import { useSprache } from '../i18n/kontext';
import { formatiereZahl } from '../logic/format';
import type { SektorWerte } from '../logic/sektoren';
import type { Sektor } from '../model/typen';
import { Blatt } from './Blatt';

interface Props {
  /** Sektoren nach Namen mit ihren Kennzahlen der angezeigten Saison */
  sektoren: readonly { sektor: Sektor; werte: SektorWerte }[];
  aktiv: string | null;
  /** Bäume, die in keinem Sektor liegen */
  anzahlOhne: number;
  beiWahl: (id: string | null) => void;
  beiNeu: () => void;
  beiSchliessen: () => void;
}

/** Menüpunkt „Sektoren“: Sektor wählen (Karte und Daten nur dafür) oder einen neuen einzeichnen. */
export function SektorenListe({ sektoren, aktiv, anzahlOhne, beiWahl, beiNeu, beiSchliessen }: Props) {
  const { t, sprache } = useSprache();
  const zahl = (n: number) => formatiereZahl(n, sprache);
  return (
    <Blatt titel={t('sektoren.titel')} beiSchliessen={beiSchliessen}>
      {sektoren.length === 0 && <p>{t('sektoren.leer')}</p>}
      <div class="wahl-liste">
        {sektoren.map(({ sektor, werte }) => (
          <button
            key={sektor.id}
            type="button"
            class="knopf wahl-eintrag"
            aria-pressed={aktiv === sektor.id}
            onClick={() => beiWahl(sektor.id)}
          >
            <span>{sektor.name}</span>
            <small>
              {[
                t('statistik.knopf', { n: zahl(werte.gesamt) }),
                ...werte.proStatus
                  .filter((s) => s.status !== 'nicht_bereit')
                  .map((s) => `${t(`status.${s.status}`)}: ${zahl(s.anzahl)}`),
              ].join(' · ')}
            </small>
          </button>
        ))}
        {aktiv !== null && (
          <button type="button" class="knopf knopf-breit" onClick={() => beiWahl(null)}>
            {t('sektoren.alle_zeigen')}
          </button>
        )}
        <button type="button" class="knopf knopf-primaer knopf-breit" onClick={beiNeu}>
          {t('sektoren.zeichnen')}
        </button>
      </div>
      {sektoren.length > 0 && anzahlOhne > 0 && (
        <p class="panel-hilfe">{t('sektoren.ohne_anzahl', { n: zahl(anzahlOhne) })}</p>
      )}
    </Blatt>
  );
}
