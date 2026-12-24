import { useEffect, useRef, useState } from 'preact/hooks';
import { aendereBaum, ladeBaum, type BaumAenderung } from '../db/baeume';
import { ladeBestand } from '../db/import';
import { ladeSorten } from '../db/sorten';
import {
  aendereSaisonStatus,
  ladeHain,
  ladeSaisonStatus,
  ladeSaisonStatusBaum,
  markiereGeerntet,
  type SaisonAenderung,
} from '../db/repo';
import type { Schluessel } from '../i18n';
import { useSprache } from '../i18n/kontext';
import type { KartenSteuerung } from '../karte/kartenSteuerung';
import { fuellstandOptionen, istJungbaum, letzteAenderung } from '../logic/baum';
import { STANDARD_FUELLSTAND_MAX, STANDARD_STATUS } from '../logic/datensatz';
import { innenfarbe } from '../logic/farben';
import { formatiereDatum, formatiereGrad, formatiereKg, formatiereMeter, formatiereZeitpunkt } from '../logic/format';
import { normiereNummer, pruefeNummer, type NummernFehler } from '../logic/nummern';
import { sortiereSorten } from '../logic/sorten';
import { baumVerlauf } from '../logic/verlauf';
import { ERNTE_STATUS, type Baum, type SaisonStatus, type Sorte } from '../model/typen';
import { BaumSymbol } from './BaumSymbol';
import { BaumVerschieben } from './BaumVerschieben';
import { ErnteEingabe } from './ErnteEingabe';
import { SortenWahl } from './SortenWahl';

interface Props {
  baumId: string;
  /** Saison, in die Status, Füllstand und Ertrag geschrieben werden */
  saison: number;
  steuerung: KartenSteuerung;
  beiSchliessen: () => void;
  /** Nach jeder gespeicherten Änderung, damit die Karte neu zeichnet. */
  beiGeaendert: () => void;
  /** Löschen gewünscht; die Rückfrage kommt von außen. */
  beiLoeschen: (id: string) => void;
  beiFehler: () => void;
  /** Verschiebe-Modus an/aus: solange öffnet ein Tipp auf die Karte keinen anderen Baum. */
  beiVerschiebeModus: (aktiv: boolean) => void;
  /** Weiter zum nächsten zum Filter passenden Baum (Bezug: dieser Baum) */
  beiNaechsterBaum: (von: Baum) => void;
}

/** Notiz wird kurz nach dem letzten Tastendruck gespeichert (und sofort beim Verlassen des Felds). */
const NOTIZ_VERZOEGERUNG_MS = 600;

/**
 * Panel eines Baums: zeigt alle Werte und speichert jede Änderung sofort.
 * Nicht modal: die Karte darüber bleibt bedienbar (anderer Baum antippen wechselt).
 */
export function BaumPanel({
  baumId,
  saison,
  steuerung,
  beiSchliessen,
  beiGeaendert,
  beiLoeschen,
  beiFehler,
  beiVerschiebeModus,
  beiNaechsterBaum,
}: Props) {
  const { t, sprache } = useSprache();
  const jahr = saison;
  const [baum, setBaum] = useState<Baum | null>(null);
  const [status, setStatus] = useState<SaisonStatus | null>(null);
  /** Saisonstatus aller Jahre beim Öffnen; die angezeigte Saison kommt aus `status`. */
  const [verlauf, setVerlauf] = useState<SaisonStatus[]>([]);
  const [sorten, setSorten] = useState<Sorte[]>([]);
  const [baeume, setBaeume] = useState<readonly Baum[]>([]);
  const [fuellstandMax, setFuellstandMax] = useState(STANDARD_FUELLSTAND_MAX);
  const [nummer, setNummer] = useState('');
  const [nummerFehler, setNummerFehler] = useState<NummernFehler | null>(null);
  const [notiz, setNotiz] = useState('');
  const panel = useRef<HTMLElement>(null);
  const notizZeitgeber = useRef<ReturnType<typeof setTimeout> | null>(null);
  const offeneNotiz = useRef<string | null>(null);
  const [verschieben, setVerschieben] = useState(false);
  /** kg-Eingabe beim Markieren als geerntet (oder beim Ändern des Ertrags) */
  const [ernteOffen, setErnteOffen] = useState(false);
  const [positionMeldung, setPositionMeldung] = useState<{ schluessel: Schluessel; warnung: boolean } | null>(null);

  useEffect(() => {
    beiVerschiebeModus(verschieben);
  }, [verschieben]);
  useEffect(() => () => beiVerschiebeModus(false), []);

  useEffect(() => {
    let aktiv = true;
    void (async () => {
      const [b, s, bestand, hain, alle] = await Promise.all([
        ladeBaum(baumId),
        ladeSaisonStatus(baumId, jahr),
        ladeBestand(),
        ladeHain(),
        ladeSaisonStatusBaum(baumId),
      ]);
      if (!aktiv) return;
      if (!b) return beiSchliessen();
      setBaum(b);
      setStatus(s);
      setVerlauf(alle);
      setSorten(sortiereSorten(bestand.sorten, sprache));
      setBaeume(bestand.baeume);
      setFuellstandMax(hain.fuellstand_max);
      setNummer(b.nummer);
      setNotiz(b.notiz);
    })().catch((e: unknown) => {
      console.error(e);
      beiFehler();
    });
    return () => {
      aktiv = false;
    };
    // Nur beim Öffnen laden; das Panel wird pro Baum neu erzeugt (key).
  }, []);

  // Den Baum oberhalb des Panels sichtbar halten.
  useEffect(() => {
    if (baum && panel.current) steuerung.haltePunktSichtbar([baum.lon, baum.lat], panel.current.offsetHeight);
  }, [baum?.id]);

  // Beim Schließen oder Wechseln eine noch nicht gespeicherte Notiz sichern.
  useEffect(
    () => () => {
      if (notizZeitgeber.current) clearTimeout(notizZeitgeber.current);
      const offen = offeneNotiz.current;
      if (offen !== null) void speichereBaum({ notiz: offen });
    },
    [],
  );

  async function speichereBaum(aenderung: BaumAenderung) {
    try {
      const ergebnis = await aendereBaum(baumId, aenderung, sprache);
      if (!ergebnis.ok) {
        if (ergebnis.fehler === 'nicht_gefunden') beiSchliessen();
        else setNummerFehler(ergebnis.fehler);
        return;
      }
      setBaum(ergebnis.baum);
      setBaeume((alt) => alt.map((b) => (b.id === baumId ? ergebnis.baum : b)));
      beiGeaendert();
    } catch (e) {
      console.error(e);
      beiFehler();
    }
  }

  async function speichereSaison(aenderung: SaisonAenderung) {
    try {
      setStatus(await aendereSaisonStatus(baumId, jahr, aenderung));
      beiGeaendert();
    } catch (e) {
      console.error(e);
      beiFehler();
    }
  }

  async function ernteSpeichern(kg: number | null, erntedatum: string) {
    try {
      let neu = await markiereGeerntet(baumId, jahr, kg);
      if (neu.erntedatum !== erntedatum) neu = await aendereSaisonStatus(baumId, jahr, { erntedatum });
      setStatus(neu);
      setErnteOffen(false);
      beiGeaendert();
    } catch (e) {
      console.error(e);
      beiFehler();
    }
  }

  function nummerUebernehmen() {
    if (!baum || nummerFehler) return;
    if (normiereNummer(nummer) === baum.nummer) return setNummer(baum.nummer);
    void speichereBaum({ nummer }).then(() => setNummer((n) => normiereNummer(n)));
  }

  function notizGeaendert(text: string) {
    setNotiz(text);
    offeneNotiz.current = text;
    if (notizZeitgeber.current) clearTimeout(notizZeitgeber.current);
    notizZeitgeber.current = setTimeout(notizSpeichern, NOTIZ_VERZOEGERUNG_MS);
  }

  function notizSpeichern() {
    if (notizZeitgeber.current) clearTimeout(notizZeitgeber.current);
    notizZeitgeber.current = null;
    const offen = offeneNotiz.current;
    offeneNotiz.current = null;
    if (offen !== null) void speichereBaum({ notiz: offen });
  }

  const aktuellerStatus = status?.status ?? STANDARD_STATUS;
  const fuellstand = status?.fuellstand ?? null;

  if (baum && verschieben) {
    return (
      <BaumVerschieben
        baum={baum}
        steuerung={steuerung}
        beiGespeichert={({ baum: neu, ausserhalb }) => {
          setBaum(neu);
          setBaeume((alt) => alt.map((b) => (b.id === neu.id ? neu : b)));
          setVerschieben(false);
          setPositionMeldung(
            ausserhalb
              ? { schluessel: 'baum.position_ausserhalb', warnung: true }
              : { schluessel: 'baum.position_gespeichert', warnung: false },
          );
          beiGeaendert();
        }}
        beiAbbrechen={() => setVerschieben(false)}
        beiFehler={beiFehler}
      />
    );
  }

  return (
    <section class="panel" ref={panel} aria-label={baum ? t('baum.panel_titel', { nummer: baum.nummer }) : undefined}>
      <header class="blatt-kopf">
        <h2>{baum ? t('baum.panel_titel', { nummer: baum.nummer }) : ' '}</h2>
        <button type="button" class="knopf knopf-schliessen" onClick={beiSchliessen} aria-label={t('allgemein.schliessen')}>
          <svg viewBox="0 0 24 24" aria-hidden="true" class="knopf-symbol">
            <path d="M5 5l14 14M19 5L5 19" stroke="currentColor" stroke-width="3" stroke-linecap="round" />
          </svg>
        </button>
      </header>

      {baum && (
        <div class="blatt-inhalt">
          <h3>{t('baum.status_saison', { jahr })}</h3>
          <div class="auswahl-reihe" role="group" aria-label={t('baum.status_saison', { jahr })}>
            {ERNTE_STATUS.map((s) => (
              <button
                key={s}
                type="button"
                class={`knopf status-knopf status-${s}`}
                aria-pressed={aktuellerStatus === s}
                onClick={() => {
                  // „Geerntet“ fragt erst nach der Menge; die anderen Status speichern sofort.
                  if (s === 'geerntet') {
                    if (aktuellerStatus !== s) setErnteOffen(true);
                    return;
                  }
                  setErnteOffen(false);
                  if (aktuellerStatus !== s) void speichereSaison({ status: s });
                }}
              >
                {t(`status.${s}`)}
              </button>
            ))}
          </div>

          {ernteOffen ? (
            <ErnteEingabe
              vorher={status}
              beiSpeichern={(kg, datum) => void ernteSpeichern(kg, datum)}
              beiAbbrechen={() => setErnteOffen(false)}
            />
          ) : (
            aktuellerStatus === 'geerntet' &&
            status?.erntedatum && (
              <div class="ernte-anzeige">
                <p>
                  {status.ertrag_kg === null
                    ? t('ernte.anzeige_ohne_menge', { datum: formatiereDatum(status.erntedatum, sprache) })
                    : t('ernte.anzeige', {
                        kg: formatiereKg(status.ertrag_kg, sprache),
                        datum: formatiereDatum(status.erntedatum, sprache),
                      })}
                </p>
                <button
                  type="button"
                  class="knopf knopf-primaer knopf-breit panel-knopf"
                  onClick={() => baum && beiNaechsterBaum(baum)}
                >
                  {t('naechste.naechster_baum')}
                </button>
                <button type="button" class="knopf knopf-breit panel-knopf" onClick={() => setErnteOffen(true)}>
                  {t('ernte.aendern')}
                </button>
              </div>
            )
          )}

          <h3>{t('baum.fuellstand')}</h3>
          <div class="auswahl-reihe" role="group" aria-label={t('baum.fuellstand')}>
            {fuellstandOptionen(fuellstandMax, fuellstand).map((n) => (
              <button
                key={n}
                type="button"
                class="knopf wahl-knopf"
                aria-pressed={fuellstand === n}
                onClick={() => fuellstand !== n && void speichereSaison({ fuellstand: n })}
              >
                {n}
              </button>
            ))}
            <button
              type="button"
              class="knopf wahl-knopf"
              aria-pressed={fuellstand === null}
              aria-label={t('baum.fuellstand_keine')}
              title={t('baum.fuellstand_keine')}
              onClick={() => fuellstand !== null && void speichereSaison({ fuellstand: null })}
            >
              –
            </button>
          </div>
          <p class="panel-hilfe">{t('baum.fuellstand_erklaerung', { max: fuellstandMax })}</p>

          <SortenWahl
            sorteId={baum.sorte_id}
            sorten={sorten}
            beiWahl={(sorteId) => speichereBaum({ sorte_id: sorteId })}
            beiSortenGeaendert={async () => {
              setSorten(sortiereSorten(await ladeSorten(), sprache));
              beiGeaendert();
            }}
            beiFehler={beiFehler}
          />

          <h3>{t('alter.titel')}</h3>
          <div class="auswahl-reihe" role="group" aria-label={t('alter.titel')}>
            {[false, true].map((jung) => (
              <button
                key={String(jung)}
                type="button"
                class="knopf wahl-knopf alter-knopf"
                aria-pressed={istJungbaum(baum) === jung}
                onClick={() => istJungbaum(baum) !== jung && void speichereBaum({ jungbaum: jung })}
              >
                <BaumSymbol jungbaum={jung} />
                {t(jung ? 'alter.jungbaum' : 'alter.ausgewachsen')}
              </button>
            ))}
          </div>

          <label class="feld panel-feld">
            <span>{t('baum.nummer')}</span>
            <input
              class="eingabe"
              value={nummer}
              autocomplete="off"
              enterKeyHint="done"
              onInput={(e) => {
                const wert = e.currentTarget.value;
                setNummer(wert);
                setNummerFehler(pruefeNummer(wert, baeume, sprache, baumId));
              }}
              onBlur={nummerUebernehmen}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            />
            {nummerFehler && (
              <span class="text-fehler" role="alert">
                {nummerFehler === 'leer'
                  ? t('baum.fehler.nummer_leer')
                  : t('baum.fehler.nummer_doppelt', { nummer: normiereNummer(nummer) })}
              </span>
            )}
          </label>

          <label class="feld panel-feld">
            <span>{t('baum.notiz')}</span>
            <textarea
              class="eingabe eingabe-mehrzeilig"
              rows={2}
              value={notiz}
              onInput={(e) => notizGeaendert(e.currentTarget.value)}
              onBlur={notizSpeichern}
            />
          </label>

          <h3>{t('verlauf.titel')}</h3>
          {(() => {
            const eintraege = baumVerlauf(verlauf, status);
            if (eintraege.length === 0) return <p class="panel-hilfe">{t('verlauf.leer')}</p>;
            return (
              <ul class="verlauf-liste">
                {eintraege.map((e) => (
                  <li key={e.jahr} class={e.jahr === jahr ? 'verlauf-gezeigt' : undefined}>
                    <strong>{e.jahr}</strong>
                    <span class="verlauf-status">
                      <span class="status-punkt" style={{ background: innenfarbe(e.status) }} aria-hidden="true" />
                      {t(`status.${e.status}`)}
                    </span>
                    <small>
                      {[
                        e.fuellstand === null ? null : t('verlauf.fuellstand', { wert: e.fuellstand }),
                        e.status === 'geerntet' && e.ertrag_kg !== null ? formatiereKg(e.ertrag_kg, sprache) : null,
                        e.status === 'geerntet' && e.erntedatum ? formatiereDatum(e.erntedatum, sprache) : null,
                      ]
                        .filter((teil): teil is string => teil !== null)
                        .join(' · ')}
                    </small>
                  </li>
                ))}
              </ul>
            );
          })()}

          <dl class="panel-info">
            <dt>{t('baum.position')}</dt>
            <dd>
              {formatiereGrad(baum.lat, sprache)}, {formatiereGrad(baum.lon, sprache)}
            </dd>
            <dt>{t('baum.genauigkeit')}</dt>
            <dd>
              {baum.gps_genauigkeit_m === null
                ? t('baum.genauigkeit_unbekannt')
                : t('baum.genauigkeit_wert', { wert: formatiereMeter(baum.gps_genauigkeit_m, sprache) })}
            </dd>
            {baum.hoehe_m !== null && (
              <>
                <dt>{t('baum.hoehe')}</dt>
                <dd>{formatiereMeter(baum.hoehe_m, sprache)}</dd>
              </>
            )}
          </dl>
          <button
            type="button"
            class="knopf knopf-breit panel-knopf"
            onClick={() => {
              notizSpeichern();
              setPositionMeldung(null);
              setVerschieben(true);
            }}
          >
            {t('baum.verschieben')}
          </button>
          {positionMeldung && (
            <p class={positionMeldung.warnung ? 'text-fehler' : 'panel-hilfe'} role="status">
              {t(positionMeldung.schluessel)}
            </p>
          )}
          <p class="panel-hilfe">
            {t('baum.zuletzt_geaendert', { zeit: formatiereZeitpunkt(letzteAenderung(baum, status), sprache) })}
          </p>

          <button type="button" class="knopf knopf-breit knopf-gefahr" onClick={() => beiLoeschen(baum.id)}>
            {t('baum.loeschen')}
          </button>
        </div>
      )}
    </section>
  );
}
