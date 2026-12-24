import { useEffect, useRef, useState } from 'preact/hooks';
import { legeBaumAn, loescheBaum } from '../db/baeume';
import type { Schluessel } from '../i18n';
import { useSprache } from '../i18n/kontext';
import type { KartenSteuerung } from '../karte/kartenSteuerung';
import { istJungbaum } from '../logic/baum';
import type { Baum } from '../model/typen';
import { BaumSymbol } from './BaumSymbol';

interface Props {
  steuerung: KartenSteuerung;
  /** Bäume haben sich geändert: Karte neu zeichnen. */
  beiGeaendert: () => void;
  /** Fertig, mit den IDs der in diesem Durchgang eingetragenen Bäume */
  beiFertig: (ids: string[]) => void;
  beiFehler: () => void;
}

interface Meldung {
  schluessel: Schluessel;
  nummer: string;
  warnung: boolean;
}

/** Modus „Baum eintragen“: jeder Tipp auf die Karte legt einen Baum an. */
export function BaumEintragen({ steuerung, beiGeaendert, beiFertig, beiFehler }: Props) {
  const { t } = useSprache();
  const [eingetragen, setEingetragen] = useState<Baum[]>([]);
  const [meldung, setMeldung] = useState<Meldung | null>(null);

  /** Neue Bäume als Jungbaum anlegen; lässt sich zwischendurch umschalten. */
  const [jungbaum, setJungbaum] = useState(false);

  // Rückrufe und Schalter über Ref, weil der Tippmodus sie nur einmal bekommt.
  const rueckrufe = useRef({ beiGeaendert, beiFehler });
  rueckrufe.current = { beiGeaendert, beiFehler };
  const jungbaumRef = useRef(jungbaum);
  jungbaumRef.current = jungbaum;

  useEffect(() => {
    return steuerung.starteTippModus((punkt) => {
      legeBaumAn(punkt, null, jungbaumRef.current)
        .then(({ baum, ausserhalb }) => {
          setEingetragen((alt) => [...alt, baum]);
          setMeldung({
            schluessel: ausserhalb ? 'baum.ausserhalb' : 'baum.eingetragen',
            nummer: baum.nummer,
            warnung: ausserhalb,
          });
          rueckrufe.current.beiGeaendert();
        })
        .catch((e: unknown) => {
          console.error(e);
          rueckrufe.current.beiFehler();
        });
    });
  }, [steuerung]);

  // Neue Bäume hervorheben, damit man sieht, welche schon gesetzt sind.
  useEffect(() => {
    steuerung.markiereBaeume(eingetragen.map((b) => b.id));
    return () => steuerung.markiereBaeume([]);
  }, [steuerung, eingetragen]);

  async function rueckgaengig() {
    const letzter = eingetragen[eingetragen.length - 1];
    if (!letzter) return;
    try {
      await loescheBaum(letzter.id);
    } catch (e) {
      console.error(e);
      return beiFehler();
    }
    setEingetragen(eingetragen.slice(0, -1));
    setMeldung({ schluessel: 'baum.entfernt', nummer: letzter.nummer, warnung: false });
    beiGeaendert();
  }

  return (
    <>
      <div class="bearbeitung-kopf mehrfach-kopf">
        <div class="mehrfach-text">
          <strong>{t('baum.mehrere_eintragen')}</strong>
          {/* Nach dem ersten Baum ausblenden: mehr freie Karte zum Antippen */}
          {eingetragen.length === 0 && !jungbaum && <span>{t('baum.tippen_anleitung')}</span>}
          {jungbaum && <span>{t('alter.eintragen_hilfe')}</span>}
          <span>
            {t('baum.eingetragen_anzahl', { n: eingetragen.length })}
            {eingetragen.some(istJungbaum) && ` · ${t('alter.jungbaeume')}: ${eingetragen.filter(istJungbaum).length}`}
          </span>
          {meldung && (
            <span class={meldung.warnung ? 'bearbeitung-fehler' : undefined} role="status">
              {t(meldung.schluessel, { nummer: meldung.nummer })}
            </span>
          )}
        </div>
        <button
          type="button"
          class="knopf wahl-knopf bereich-knopf"
          aria-pressed={jungbaum}
          onClick={() => setJungbaum(!jungbaum)}
        >
          <BaumSymbol jungbaum />
          <span>{t('alter.jungbaum')}</span>
        </button>
      </div>

      <div class="bearbeitung-leiste">
        <div class="bearbeitung-zeile">
          <button type="button" class="knopf" onClick={() => void rueckgaengig()} disabled={eingetragen.length === 0}>
            {t('allgemein.rueckgaengig')}
          </button>
          <button type="button" class="knopf knopf-primaer" onClick={() => beiFertig(eingetragen.map((b) => b.id))}>
            {t('allgemein.fertig')}
          </button>
        </div>
      </div>
    </>
  );
}
