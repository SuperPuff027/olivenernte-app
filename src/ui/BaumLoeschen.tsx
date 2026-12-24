import { useMemo, useState } from 'preact/hooks';
import { loescheBaeume } from '../db/baeume';
import { useSprache } from '../i18n/kontext';
import { formatiereZahl } from '../logic/format';
import { planeNachruecken } from '../logic/nummern';
import type { Baum } from '../model/typen';
import { Blatt } from './Blatt';

interface Props {
  /** Zu löschende Bäume (mindestens einer) */
  auswahl: readonly Baum[];
  /** Alle Bäume, für die Vorschau der neuen Nummern */
  baeume: readonly Baum[];
  beiGeloescht: (umnummeriert: number) => void;
  beiAbbrechen: () => void;
  beiFehler: () => void;
}

/** Rückfrage vor dem Löschen: Nummern dahinter nachrücken lassen oder behalten. */
export function BaumLoeschen({ auswahl, baeume, beiGeloescht, beiAbbrechen, beiFehler }: Props) {
  const { t, sprache } = useSprache();
  const [laeuft, setLaeuft] = useState(false);
  const plan = useMemo(() => planeNachruecken(baeume, new Set(auswahl.map((b) => b.id))), [baeume, auswahl]);
  const erste = plan[0];
  const einzeln = auswahl.length === 1 ? auswahl[0] : undefined;
  const titel = einzeln
    ? t('baum.loeschen_frage', { nummer: einzeln.nummer })
    : t('loeschen.frage_mehrere', { n: formatiereZahl(auswahl.length, sprache) });

  async function loesche(nachruecken: boolean) {
    setLaeuft(true);
    try {
      const { umnummeriert } = await loescheBaeume(auswahl.map((b) => b.id), nachruecken);
      beiGeloescht(umnummeriert);
    } catch (e) {
      console.error(e);
      setLaeuft(false);
      beiFehler();
    }
  }

  return (
    <Blatt titel={titel} beiSchliessen={beiAbbrechen}>
      {!einzeln && (
        <p class="loeschen-nummern">
          {auswahl
            .map((b) => b.nummer)
            .sort((a, b) => a.localeCompare(b, sprache, { numeric: true }))
            .join(', ')}
        </p>
      )}
      {erste ? (
        <>
          <p>{t('loeschen.nachruecken_frage')}</p>
          <p class="info-kasten">
            {t('loeschen.vorschau', { alt: erste.alt, neu: erste.neu, n: formatiereZahl(plan.length, sprache) })}
          </p>
          <p class="panel-hilfe">{t('loeschen.schilder')}</p>
          <div class="wahl-liste">
            <button type="button" class="knopf knopf-gefahr-voll knopf-breit" disabled={laeuft} onClick={() => void loesche(true)}>
              {t('loeschen.mit_nachruecken')}
            </button>
            <button type="button" class="knopf knopf-gefahr knopf-breit" disabled={laeuft} onClick={() => void loesche(false)}>
              {t('loeschen.ohne_nachruecken')}
            </button>
            <button type="button" class="knopf knopf-breit" disabled={laeuft} onClick={beiAbbrechen}>
              {t('allgemein.abbrechen')}
            </button>
          </div>
        </>
      ) : (
        <div class="wahl-liste">
          <button type="button" class="knopf knopf-gefahr-voll knopf-breit" disabled={laeuft} onClick={() => void loesche(false)}>
            {t('allgemein.loeschen')}
          </button>
          <button type="button" class="knopf knopf-breit" disabled={laeuft} onClick={beiAbbrechen}>
            {t('allgemein.abbrechen')}
          </button>
        </div>
      )}
    </Blatt>
  );
}
