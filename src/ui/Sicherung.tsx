import { useEffect, useState } from 'preact/hooks';
import {
  beobachteSicherung,
  erlaubeZugriff,
  schalteSicherungAus,
  sichere,
  waehleOrdner,
  type SicherungsStand,
} from '../db/sicherung';
import { useSprache } from '../i18n/kontext';
import { formatiereZahl } from '../logic/format';
import { SICHERUNG_TAGE } from '../logic/sicherung';
import { Blatt } from './Blatt';

export function useSicherung(): SicherungsStand | null {
  const [stand, setStand] = useState<SicherungsStand | null>(null);
  useEffect(() => beobachteSicherung(setStand), []);
  return stand;
}

interface Props {
  beiExport: () => void;
  beiSchliessen: () => void;
}

export function Sicherung({ beiExport, beiSchliessen }: Props) {
  const { t, sprache } = useSprache();
  const stand = useSicherung();
  const [laeuft, setLaeuft] = useState(false);
  if (!stand) return null;
  const { zustand, ordner, letzte, vergleich } = stand;

  async function fuehreAus(aktion: () => Promise<void>) {
    setLaeuft(true);
    try {
      await aktion();
    } catch (e) {
      console.error(e);
    } finally {
      setLaeuft(false);
    }
  }
  const knopf = (text: string, aktion: () => Promise<void>, primaer = false) => (
    <button
      type="button"
      class={`knopf knopf-breit panel-knopf${primaer ? ' knopf-primaer' : ''}`}
      disabled={laeuft}
      onClick={() => void fuehreAus(aktion)}
    >
      {text}
    </button>
  );

  return (
    <Blatt titel={t('sicherung.titel')} beiSchliessen={beiSchliessen}>
      {zustand === 'nicht_unterstuetzt' ? (
        <>
          <p>{t('sicherung.nicht_unterstuetzt')}</p>
          <button type="button" class="knopf knopf-breit knopf-primaer panel-knopf" onClick={beiExport}>
            {t('sicherung.von_hand')}
          </button>
        </>
      ) : (
        <>
          <p>{t('sicherung.beschreibung', { tage: SICHERUNG_TAGE })}</p>
          {ordner && (
            <p>
              <strong>{t('sicherung.ordner', { ordner })}</strong>
            </p>
          )}
          {letzte && (
            <p class="gps-erreicht">
              {t('sicherung.letzte', {
                zeit: letzte.zeit.toLocaleTimeString(sprache, { hour: '2-digit', minute: '2-digit' }),
                n: formatiereZahl(letzte.baeume, sprache),
                datei: letzte.datei,
              })}
            </p>
          )}
          {zustand === 'leer' && <p class="panel-hilfe">{t('sicherung.leer')}</p>}
          {zustand === 'fehler' && <p class="text-fehler">{t('sicherung.fehler')}</p>}
          {zustand === 'erlaubnis' && (
            <>
              <p class="speicher-hinweis">{t('sicherung.erlaubnis_text')}</p>
              {knopf(t('sicherung.erlauben'), erlaubeZugriff, true)}
            </>
          )}
          {zustand === 'weniger' && vergleich && (
            <>
              <p class="speicher-hinweis">
                {t('sicherung.weniger_text', {
                  jetzt: formatiereZahl(vergleich.jetzt, sprache),
                  zuletzt: formatiereZahl(vergleich.zuletzt, sprache),
                })}
              </p>
              {knopf(t('sicherung.trotzdem'), () => sichere(true))}
            </>
          )}
          {!ordner && knopf(t('sicherung.waehlen'), waehleOrdner, true)}
          {ordner && (
            <>
              {(zustand === 'ok' || zustand === 'fehler' || zustand === 'leer') &&
                knopf(t('sicherung.jetzt'), () => sichere(), true)}
              {knopf(t('sicherung.aendern'), waehleOrdner)}
              {knopf(t('sicherung.aus'), async () => {
                if (confirm(t('sicherung.aus_frage'))) await schalteSicherungAus();
              })}
            </>
          )}
          <p class="panel-hilfe">{t('sicherung.wiederherstellen')}</p>
        </>
      )}
      <p class="panel-hilfe">{t('sicherung.tipp')}</p>
    </Blatt>
  );
}
