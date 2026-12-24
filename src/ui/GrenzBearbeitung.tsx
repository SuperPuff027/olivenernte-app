import { useEffect, useRef, useState } from 'preact/hooks';
import type { Schluessel } from '../i18n';
import { useSprache } from '../i18n/kontext';
import { starteGrenzEditor, type GrenzEditor } from '../karte/grenzEditor';
import type { KartenSteuerung } from '../karte/kartenSteuerung';
import { alsPolygon, entfernePunkt, fuegePunktEin, offenerRing, pruefeRing, verschiebePunkt } from '../logic/polygon';
import { fangePunkt } from '../logic/sektoren';
import type { GeoJsonPolygon, Position } from '../model/typen';
import { GpsMessung } from './GpsMessung';

interface Props {
  steuerung: KartenSteuerung;
  titel: string;
  anleitung: Schluessel;
  gpsTitel: Schluessel;
  gpsAnleitung: Schluessel;
  /** Vorhandene Grenze zum Bearbeiten; null = neu zeichnen */
  vorhanden: GeoJsonPolygon | null;
  /** Beim Einzeichnen auszublenden: die alte Grundstücksgrenze oder die Bäume */
  verstecke: 'grundstueck' | 'baeume';
  /** Grenzen, an denen gesetzte Punkte einrasten */
  fangGrenzen?: readonly GeoJsonPolygon[];
  beiSpeichern: (polygon: GeoJsonPolygon) => Promise<void>;
  beiAbbruch: () => void;
  beiFehler: () => void;
}

/** Zeichnen und Bearbeiten einer Grenze (Grundstück oder Sektor) mit ziehbaren Eckpunkten. */
export function GrenzBearbeitung({
  steuerung,
  titel,
  anleitung,
  gpsTitel,
  gpsAnleitung,
  vorhanden,
  verstecke,
  fangGrenzen = [],
  beiSpeichern,
  beiAbbruch,
  beiFehler,
}: Props) {
  const { t } = useSprache();
  const [ring, setRing] = useState<Position[]>(() => (vorhanden ? offenerRing(vorhanden) : []));
  const [verlauf, setVerlauf] = useState<Position[][]>([]);
  const [ausgewaehlt, setAusgewaehlt] = useState<number | null>(null);
  const [speichert, setSpeichert] = useState(false);
  /** GPS-Messung läuft; ersetzt = Index des Punkts, der ersetzt wird (null = neuer Punkt) */
  const [messung, setMessung] = useState<{ ersetzt: number | null } | null>(null);
  const editor = useRef<GrenzEditor | null>(null);

  // Ringänderung mit Verlauf für „Rückgängig“; Rückrufe über Ref, weil der Editor sie einmal bekommt.
  const aendere = (neu: Position[]) => {
    setVerlauf((v) => [...v, ring]);
    setRing(neu);
    setAusgewaehlt(null);
  };
  const fange = (punkt: Position) =>
    fangePunkt(punkt, fangGrenzen.map(offenerRing), (p) => steuerung.karte.project([p[0], p[1]]));
  const aktionen = useRef({ aendere, ring, setAusgewaehlt, fange, misst: false });
  aktionen.current = { aendere, ring, setAusgewaehlt, fange, misst: messung !== null };

  useEffect(() => {
    const zeigeVerstecktes = (sichtbar: boolean) =>
      verstecke === 'baeume' ? steuerung.zeigeBaeume(sichtbar) : steuerung.zeigeGrundstueck(sichtbar);
    zeigeVerstecktes(false);
    steuerung.beiGeladen(() => {
      editor.current = starteGrenzEditor(steuerung.karte, {
        // Während der GPS-Messung setzen Tipps keine Punkte.
        beiTipp: (p) => !aktionen.current.misst && aktionen.current.aendere(fuegePunktEin(aktionen.current.ring, aktionen.current.fange(p))),
        beiVerschieben: (i, p) => aktionen.current.aendere(verschiebePunkt(aktionen.current.ring, i, aktionen.current.fange(p))),
        beiAuswahl: (i) => !aktionen.current.misst && aktionen.current.setAusgewaehlt((alt) => (alt === i ? null : i)),
      });
      editor.current.zeige(aktionen.current.ring, null);
    });
    return () => {
      editor.current?.beende();
      editor.current = null;
      zeigeVerstecktes(true);
    };
  }, [steuerung]);

  useEffect(() => {
    editor.current?.zeige(ring, ausgewaehlt);
  }, [ring, ausgewaehlt]);

  const fehler = pruefeRing(ring);
  const geaendert = verlauf.length > 0;

  function rueckgaengig() {
    const vorher = verlauf[verlauf.length - 1];
    if (!vorher) return;
    setVerlauf(verlauf.slice(0, -1));
    setRing(vorher);
    setAusgewaehlt(null);
  }

  function abbrechen() {
    if (!geaendert || confirm(t('grundstueck.verwerfen_frage'))) beiAbbruch();
  }

  async function speichern() {
    if (fehler || speichert) return;
    setSpeichert(true);
    try {
      await beiSpeichern(alsPolygon(ring));
    } catch (e) {
      console.error(e);
      beiFehler();
    } finally {
      setSpeichert(false);
    }
  }

  return (
    <>
      <div class="bearbeitung-kopf">
        <strong>{titel}</strong>
        {ring.length < 3 && <span>{t(anleitung)}</span>}
        <span class={fehler && ring.length > 0 ? 'bearbeitung-fehler' : undefined}>
          {t('grundstueck.punkte', { n: ring.length })}
          {fehler && ring.length > 0 && ` · ${t(`grundstueck.fehler.${fehler}`)}`}
        </span>
      </div>

      {messung && (
        <GpsMessung
          steuerung={steuerung}
          titel={gpsTitel}
          anleitung={gpsAnleitung}
          beiAbbrechen={() => setMessung(null)}
          beiUebernehmen={([lon, lat]) => {
            const punkt: Position = [lon, lat];
            setMessung(null);
            aendere(messung.ersetzt === null ? fuegePunktEin(ring, punkt) : verschiebePunkt(ring, messung.ersetzt, punkt));
          }}
        />
      )}

      <div class="bearbeitung-leiste" hidden={messung !== null}>
        <div class="bearbeitung-zeile">
          <button type="button" class="knopf" onClick={() => setMessung({ ersetzt: ausgewaehlt })}>
            {t(ausgewaehlt === null ? 'grundstueck.gps_punkt' : 'grundstueck.gps_punkt_verschieben')}
          </button>
        </div>
        <div class="bearbeitung-zeile">
          <button type="button" class="knopf" onClick={rueckgaengig} disabled={!geaendert}>
            {t('allgemein.rueckgaengig')}
          </button>
          <button
            type="button"
            class="knopf"
            onClick={() => ausgewaehlt !== null && aendere(entfernePunkt(ring, ausgewaehlt))}
            disabled={ausgewaehlt === null}
          >
            {t('grundstueck.punkt_loeschen')}
          </button>
        </div>
        <div class="bearbeitung-zeile">
          <button type="button" class="knopf" onClick={abbrechen}>
            {t('allgemein.abbrechen')}
          </button>
          <button
            type="button"
            class="knopf knopf-primaer"
            onClick={() => void speichern()}
            disabled={fehler !== null || speichert}
          >
            {t('allgemein.speichern')}
          </button>
        </div>
      </div>
    </>
  );
}
