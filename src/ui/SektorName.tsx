import { useState } from 'preact/hooks';
import { useSprache } from '../i18n/kontext';
import { pruefeSortenname, type NamensFehler } from '../logic/sorten';
import type { Sektor } from '../model/typen';
import { Blatt } from './Blatt';

interface Props {
  /** Umzubenennender Sektor; null = neuer Sektor */
  sektor: Sektor | null;
  sektoren: readonly Sektor[];
  beiSpeichern: (name: string) => Promise<void>;
  beiAbbrechen: () => void;
}

/** Name eines Sektors eingeben (nach dem Einzeichnen oder beim Umbenennen). */
export function SektorName({ sektor, sektoren, beiSpeichern, beiAbbrechen }: Props) {
  const { t, sprache } = useSprache();
  const [name, setName] = useState(sektor?.name ?? '');
  const [fehler, setFehler] = useState<NamensFehler | null>(null);
  const [speichert, setSpeichert] = useState(false);

  function speichern(e: Event) {
    e.preventDefault();
    const gefunden = pruefeSortenname(name, sektoren, sprache, sektor?.id ?? null);
    if (gefunden) return setFehler(gefunden);
    setSpeichert(true);
    void beiSpeichern(name).finally(() => setSpeichert(false));
  }

  return (
    <Blatt titel={t(sektor ? 'sektoren.umbenennen' : 'sektoren.name_titel')} beiSchliessen={beiAbbrechen}>
      <form class="wahl-liste" onSubmit={speichern}>
        <label class="feld">
          <span>{t('sektoren.name')}</span>
          <input
            class="eingabe"
            value={name}
            placeholder={t('sektoren.name_platzhalter')}
            autocomplete="off"
            enterKeyHint="done"
            autoFocus
            onInput={(e) => {
              setName(e.currentTarget.value);
              setFehler(null);
            }}
          />
          {fehler && (
            <span class="text-fehler" role="alert">
              {t(`sektoren.fehler.${fehler}`)}
            </span>
          )}
        </label>
        <button type="submit" class="knopf knopf-primaer knopf-breit" disabled={speichert}>
          {t('allgemein.speichern')}
        </button>
        <button type="button" class="knopf knopf-breit" onClick={beiAbbrechen}>
          {t('allgemein.abbrechen')}
        </button>
      </form>
    </Blatt>
  );
}
