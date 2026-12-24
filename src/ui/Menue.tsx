import type { ComponentChildren } from 'preact';
import { useSprache } from '../i18n/kontext';
import { Blatt } from './Blatt';

interface Props {
  hatGrundstueck: boolean;
  beiSchliessen: () => void;
  beiGrenzeBearbeiten: () => void;
  beiOfflineKarte: () => void;
  beiSorten: () => void;
  beiSektoren: () => void;
  beiImportDatei: (datei: File) => void;
  beiEinstellungen: () => void;
  beiExport: () => void;
  beiSicherung: () => void;
  beiAuswertung: () => void;
}

function Symbol({ children }: { children: ComponentChildren }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" class="knopf-symbol" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      {children}
    </svg>
  );
}

export function Menue(props: Props) {
  const {
    hatGrundstueck,
    beiSchliessen,
    beiGrenzeBearbeiten,
    beiOfflineKarte,
    beiSorten,
    beiSektoren,
    beiImportDatei,
    beiEinstellungen,
    beiExport,
    beiSicherung,
    beiAuswertung,
  } = props;
  const { t } = useSprache();
  return (
    <Blatt titel={t('menue.oeffnen')} beiSchliessen={beiSchliessen}>
      <div class="menue-eintraege">
        <button type="button" class="knopf knopf-breit" onClick={beiSorten}>
          <Symbol><circle cx="8" cy="9" r="5" /><circle cx="16" cy="15" r="5" /></Symbol>
          {t('sorten.titel')}
        </button>
        <button type="button" class="knopf knopf-breit" onClick={beiSektoren}>
          <Symbol><path d="M4 5h16v14H4zM11 5v14M11 11h9" /></Symbol>
          {t('sektoren.titel')}
        </button>
        <button type="button" class="knopf knopf-breit" onClick={beiGrenzeBearbeiten}>
          <Symbol><path d="M5 6l13-2 2 13-12 3z" /></Symbol>
          {t(hatGrundstueck ? 'grundstueck.bearbeiten' : 'grundstueck.zeichnen')}
        </button>
        <button type="button" class="knopf knopf-breit" onClick={beiOfflineKarte}>
          <Symbol><path d="M9 4L3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5zM9 4v13.5M15 6.5V20" /></Symbol>
          {t('offline.titel')}
        </button>
        {/* Label statt Button: öffnet die Dateiauswahl direkt aus der Nutzeraktion (nötig für iOS).
            Ohne accept-Filter, weil iOS .geojson sonst oft ausgraut; der Inhalt wird geprüft. */}
        <label class="knopf knopf-breit">
          <Symbol><path d="M12 4v11M8 11l4 4 4-4M5 14v6h14v-6" /></Symbol>
          {t('import.knopf')}
          <input
            type="file"
            class="versteckt"
            onChange={(e) => {
              const eingabe = e.currentTarget;
              const datei = eingabe.files?.[0];
              eingabe.value = ''; // dieselbe Datei erneut wählbar
              if (datei) beiImportDatei(datei);
            }}
          />
        </label>
        <button type="button" class="knopf knopf-breit" onClick={beiAuswertung}>
          <Symbol><path d="M5 20v-7M12 20V4M19 20v-11" /></Symbol>
          {t('auswertung.titel')}
        </button>
        <button type="button" class="knopf knopf-breit" onClick={beiExport}>
          <Symbol><path d="M12 15V4M8 8l4-4 4 4M5 14v6h14v-6" /></Symbol>
          {t('export.knopf')}
        </button>
        <button type="button" class="knopf knopf-breit" onClick={beiSicherung}>
          <Symbol><path d="M3 6h6l2 2h10v11H3zM9 13.5l2.2 2.2 4-4.4" /></Symbol>
          {t('sicherung.titel')}
        </button>
        <button type="button" class="knopf knopf-breit" onClick={beiEinstellungen}>
          <Symbol><path d="M4 7h9M19 7h1M4 17h1M11 17h9" /><circle cx="16" cy="7" r="3" /><circle cx="8" cy="17" r="3" /></Symbol>
          {t('einstellungen.titel')}
        </button>
      </div>
    </Blatt>
  );
}
