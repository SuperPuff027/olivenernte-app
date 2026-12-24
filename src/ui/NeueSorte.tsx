import { useState } from 'preact/hooks';
import { useSprache } from '../i18n/kontext';
import { naechsteRingfarbe, pruefeSortenname, type NamensFehler } from '../logic/sorten';
import type { Sorte } from '../model/typen';
import { FarbAuswahl } from './FarbAuswahl';

interface Props {
  /** Vorhandene Sorten (für Namensprüfung und Farbvorschlag) */
  sorten: readonly Sorte[];
  beiAnlegen: (name: string, farbe: string) => void;
  beiAbbrechen: () => void;
}

/** Formular für eine neue Sorte mit Ringfarbe. */
export function NeueSorte({ sorten, beiAnlegen, beiAbbrechen }: Props) {
  const { t, sprache } = useSprache();
  const [neu, setNeu] = useState<{ name: string; farbe: string; fehler: NamensFehler | null }>(() => ({
    name: '',
    farbe: naechsteRingfarbe(sorten),
    fehler: null,
  }));

  function anlegen(e: Event) {
    e.preventDefault();
    const fehler = pruefeSortenname(neu.name, sorten, sprache);
    if (fehler) setNeu({ ...neu, fehler });
    else beiAnlegen(neu.name, neu.farbe);
  }

  return (
    <form class="sorte-anlegen" onSubmit={anlegen}>
      <input
        class="eingabe"
        value={neu.name}
        placeholder={t('sorten.neu_platzhalter')}
        aria-label={t('sorten.neu_platzhalter')}
        autoFocus
        onInput={(e) => setNeu({ ...neu, name: e.currentTarget.value, fehler: null })}
      />
      {neu.fehler && <span class="text-fehler">{t(`sorten.fehler.${neu.fehler}`)}</span>}
      <span>{t('sorten.farbe')}</span>
      <FarbAuswahl wert={neu.farbe} beschriftung={t('sorten.farbe')} beiWahl={(farbe) => setNeu({ ...neu, farbe })} />
      <div class="sorte-umbenennen-knoepfe">
        <button type="button" class="knopf" onClick={beiAbbrechen}>
          {t('allgemein.abbrechen')}
        </button>
        <button type="submit" class="knopf knopf-primaer">
          {t('sorten.anlegen')}
        </button>
      </div>
    </form>
  );
}
