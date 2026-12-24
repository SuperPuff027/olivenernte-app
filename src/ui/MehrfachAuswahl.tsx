import { useEffect, useRef, useState } from 'preact/hooks';
import { setzeJungbaumFuerBaeume } from '../db/baeume';
import { setzeStatusFuerBaeume } from '../db/repo';
import { useSprache } from '../i18n/kontext';
import type { KartenSteuerung } from '../karte/kartenSteuerung';
import { istJungbaum } from '../logic/baum';
import { baeumeImBereich } from '../logic/bereichAuswahl';
import { formatiereZahl } from '../logic/format';
import { ERNTE_STATUS, type Baum, type ErnteStatus, type Position, type Sorte } from '../model/typen';
import { SorteFuerMehrere } from './SorteFuerMehrere';

interface Props {
  steuerung: KartenSteuerung;
  auswahl: readonly Baum[];
  /** Alle Bäume (für die Auswahl per Bereich) */
  baeume: readonly Baum[];
  sorten: readonly Sorte[];
  saison: number;
  /** Bäume zur Auswahl hinzufügen */
  beiHinzufuegen: (ids: string[]) => void;
  /** Status gespeichert: Karte neu zeichnen und Auswahl leeren. */
  beiStatusGesetzt: () => void;
  /** Sorte gespeichert: Karte neu zeichnen; die Auswahl bleibt, um z. B. noch den Status zu setzen. */
  beiSorteGesetzt: () => void;
  /** Jungbaum gesetzt oder aufgehoben: Karte neu zeichnen; die Auswahl bleibt. */
  beiJungbaumGesetzt: () => void;
  beiLoeschen: () => void;
  beiFertig: () => void;
  beiFehler: () => void;
}

/** Modus „Mehrere auswählen“: Bäume antippen, dann gemeinsam markieren oder löschen. */
export function MehrfachAuswahl({
  steuerung,
  auswahl,
  baeume,
  sorten,
  saison,
  beiHinzufuegen,
  beiStatusGesetzt,
  beiSorteGesetzt,
  beiJungbaumGesetzt,
  beiLoeschen,
  beiFertig,
  beiFehler,
}: Props) {
  const { t, sprache } = useSprache();
  const [meldung, setMeldung] = useState<string | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  const [sorteOffen, setSorteOffen] = useState(false);
  const [zeichnen, setZeichnen] = useState(false);
  const leer = auswahl.length === 0;
  const alleJung = !leer && auswahl.every(istJungbaum);

  // Zwei Bäume schnell nacheinander antippen soll nicht zoomen.
  useEffect(() => {
    steuerung.karte.doubleClickZoom.disable();
    return () => void steuerung.karte.doubleClickZoom.enable();
  }, [steuerung]);

  // Die Meldung gehört zur vorigen Auswahl.
  useEffect(() => {
    if (!leer) setMeldung(null);
  }, [auswahl.length]);

  // Rückruf über Ref, weil der Zeichenmodus ihn nur einmal bekommt.
  const beiBereich = useRef<(linie: Position[]) => void>(() => undefined);
  beiBereich.current = (linie) => {
    const ids = baeumeImBereich(baeume, linie);
    // Ohne Treffer im Zeichenmodus bleiben, damit man es gleich noch einmal versuchen kann.
    if (ids.length === 0) return setMeldung(t('mehrfach.bereich_leer'));
    setMeldung(null);
    setZeichnen(false);
    beiHinzufuegen(ids);
  };
  useEffect(() => {
    if (zeichnen) return steuerung.starteBereichModus((linie) => beiBereich.current(linie));
    return undefined;
  }, [steuerung, zeichnen]);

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

  /** Alle schon Jungbäume: aufheben, sonst alle als Jungbaum markieren. */
  async function schalteJungbaum() {
    setLaeuft(true);
    try {
      await setzeJungbaumFuerBaeume(auswahl.map((b) => b.id), !alleJung);
      setMeldung(
        t(alleJung ? 'mehrfach.ausgewachsen_gesetzt' : 'mehrfach.jung_gesetzt', { n: formatiereZahl(auswahl.length, sprache) }),
      );
      beiJungbaumGesetzt();
    } catch (e) {
      console.error(e);
      beiFehler();
    } finally {
      setLaeuft(false);
    }
  }

  return (
    <>
      <div class="bearbeitung-kopf mehrfach-kopf">
        <div class="mehrfach-text">
          <strong>{t('mehrfach.anzahl', { n: formatiereZahl(auswahl.length, sprache) })}</strong>
          <span role="status">
            {meldung ?? (zeichnen ? t('mehrfach.bereich_anleitung') : t('mehrfach.anleitung', { jahr: saison }))}
          </span>
        </div>
        <button
          type="button"
          class="knopf wahl-knopf bereich-knopf"
          aria-pressed={zeichnen}
          aria-label={t('mehrfach.bereich_einzeichnen')}
          onClick={() => {
            setMeldung(null);
            setZeichnen(!zeichnen);
          }}
        >
          {/* Gestrichelte, freihändig umfahrene Fläche */}
          <svg viewBox="0 0 24 24" aria-hidden="true" class="knopf-symbol" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="3.2 3.4">
            <path d="M12 3.5c5-.5 9 2 9 6.5s-2 5-3 8-5 3.5-8 2-7-3-7-9 4-7 9-7.5z" />
          </svg>
          <span>{t('mehrfach.bereich')}</span>
        </button>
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
        <div class="bearbeitung-zeile auswahl-reihe">
          <button
            type="button"
            class="knopf knopf-gefahr knopf-nur-symbol"
            disabled={leer || laeuft}
            onClick={beiLoeschen}
            aria-label={t('allgemein.loeschen')}
            title={t('allgemein.loeschen')}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" class="knopf-symbol" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">
              <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
            </svg>
          </button>
          <button type="button" class="knopf knopf-schmal" disabled={leer || laeuft} onClick={() => setSorteOffen(true)}>
            {t('baum.sorte')}
          </button>
          <button
            type="button"
            class="knopf knopf-schmal jungbaum-knopf"
            aria-pressed={alleJung}
            disabled={leer || laeuft}
            onClick={() => void schalteJungbaum()}
          >
            {t('alter.jungbaum')}
          </button>
          <button type="button" class="knopf knopf-primaer knopf-schmal" onClick={beiFertig}>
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
