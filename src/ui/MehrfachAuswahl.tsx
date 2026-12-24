import { useEffect, useState } from 'preact/hooks';
import { setzeStatusFuerBaeume } from '../db/repo';
import { useSprache } from '../i18n/kontext';
import type { KartenSteuerung } from '../karte/kartenSteuerung';
import { formatiereZahl } from '../logic/format';
import { ERNTE_STATUS, type Baum, type ErnteStatus } from '../model/typen';

interface Props {
  steuerung: KartenSteuerung;
  auswahl: readonly Baum[];
  saison: number;
  /** Status gespeichert: Karte neu zeichnen und Auswahl leeren. */
  beiGeaendert: () => void;
  beiLoeschen: () => void;
  beiFertig: () => void;
  beiFehler: () => void;
}

/** Modus „Mehrere auswählen“: Bäume antippen, dann gemeinsam markieren oder löschen. */
export function MehrfachAuswahl({ steuerung, auswahl, saison, beiGeaendert, beiLoeschen, beiFertig, beiFehler }: Props) {
  const { t, sprache } = useSprache();
  const [meldung, setMeldung] = useState<string | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  const leer = auswahl.length === 0;

  // Zwei Bäume schnell nacheinander antippen soll nicht zoomen.
  useEffect(() => {
    steuerung.karte.doubleClickZoom.disable();
    return () => void steuerung.karte.doubleClickZoom.enable();
  }, [steuerung]);

  // Die Meldung gehört zur vorigen Auswahl.
  useEffect(() => {
    if (!leer) setMeldung(null);
  }, [leer]);

  async function setzeStatus(status: ErnteStatus) {
    setLaeuft(true);
    try {
      await setzeStatusFuerBaeume(auswahl.map((b) => b.id), saison, status);
      setMeldung(t('mehrfach.gesetzt', { n: formatiereZahl(auswahl.length, sprache), status: t(`status.${status}`) }));
      beiGeaendert();
    } catch (e) {
      console.error(e);
      beiFehler();
    } finally {
      setLaeuft(false);
    }
  }

  return (
    <>
      <div class="bearbeitung-kopf">
        <strong>{t('mehrfach.anzahl', { n: formatiereZahl(auswahl.length, sprache) })}</strong>
        <span role="status">{meldung ?? t('mehrfach.anleitung', { jahr: saison })}</span>
      </div>
      <div class="bearbeitung-leiste">
        <div class="bearbeitung-zeile auswahl-reihe" role="group" aria-label={t('baum.status_saison', { jahr: saison })}>
          {ERNTE_STATUS.map((s) => (
            <button
              key={s}
              type="button"
              class={`knopf status-knopf status-${s}`}
              disabled={leer || laeuft}
              onClick={() => void setzeStatus(s)}
            >
              {t(`status.${s}`)}
            </button>
          ))}
        </div>
        <div class="bearbeitung-zeile">
          <button type="button" class="knopf knopf-gefahr" disabled={leer || laeuft} onClick={beiLoeschen}>
            {t('allgemein.loeschen')}
          </button>
          <button type="button" class="knopf knopf-primaer" onClick={beiFertig}>
            {t('allgemein.fertig')}
          </button>
        </div>
      </div>
    </>
  );
}
