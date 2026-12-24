import { useEffect, useState } from 'preact/hooks';
import { setzeStatusFuerBaeume } from '../db/repo';
import { useSprache } from '../i18n/kontext';
import type { KartenSteuerung } from '../karte/kartenSteuerung';
import { formatiereZahl } from '../logic/format';
import { ERNTE_STATUS, type Baum, type ErnteStatus, type Sorte } from '../model/typen';
import { SorteFuerMehrere } from './SorteFuerMehrere';

interface Props {
  steuerung: KartenSteuerung;
  auswahl: readonly Baum[];
  sorten: readonly Sorte[];
  saison: number;
  /** Status gespeichert: Karte neu zeichnen und Auswahl leeren. */
  beiStatusGesetzt: () => void;
  /** Sorte gespeichert: Karte neu zeichnen; die Auswahl bleibt, um z. B. noch den Status zu setzen. */
  beiSorteGesetzt: () => void;
  beiLoeschen: () => void;
  beiFertig: () => void;
  beiFehler: () => void;
}

/** Modus „Mehrere auswählen“: Bäume antippen, dann gemeinsam markieren oder löschen. */
export function MehrfachAuswahl({
  steuerung,
  auswahl,
  sorten,
  saison,
  beiStatusGesetzt,
  beiSorteGesetzt,
  beiLoeschen,
  beiFertig,
  beiFehler,
}: Props) {
  const { t, sprache } = useSprache();
  const [meldung, setMeldung] = useState<string | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  const [sorteOffen, setSorteOffen] = useState(false);
  const leer = auswahl.length === 0;

  // Zwei Bäume schnell nacheinander antippen soll nicht zoomen.
  useEffect(() => {
    steuerung.karte.doubleClickZoom.disable();
    return () => void steuerung.karte.doubleClickZoom.enable();
  }, [steuerung]);

  // Die Meldung gehört zur vorigen Auswahl.
  useEffect(() => {
    if (!leer) setMeldung(null);
  }, [auswahl.length]);

  async function setzeStatus(status: ErnteStatus) {
    setLaeuft(true);
    try {
      await setzeStatusFuerBaeume(auswahl.map((b) => b.id), saison, status);
      setMeldung(t('mehrfach.gesetzt', { n: formatiereZahl(auswahl.length, sprache), status: t(`status.${status}`) }));
      beiStatusGesetzt();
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
          <button type="button" class="knopf" disabled={leer || laeuft} onClick={() => setSorteOffen(true)}>
            {t('baum.sorte')}
          </button>
          <button type="button" class="knopf knopf-primaer" onClick={beiFertig}>
            {t('allgemein.fertig')}
          </button>
        </div>
      </div>
      {sorteOffen && !leer && (
        <SorteFuerMehrere
          auswahl={auswahl}
          sorten={sorten}
          beiGesetzt={(sorte) => {
            setSorteOffen(false);
            setMeldung(t('mehrfach.sorte_gesetzt', { n: formatiereZahl(auswahl.length, sprache), sorte }));
            beiSorteGesetzt();
          }}
          beiSchliessen={() => setSorteOffen(false)}
          beiFehler={beiFehler}
        />
      )}
    </>
  );
}
