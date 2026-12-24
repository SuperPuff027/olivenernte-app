import { useState } from 'preact/hooks';
import { setzeSorteFuerBaeume } from '../db/baeume';
import { legeSorteAn } from '../db/sorten';
import { useSprache } from '../i18n/kontext';
import { formatiereZahl } from '../logic/format';
import { RING_OHNE_SORTE } from '../logic/farben';
import { sortiereSorten } from '../logic/sorten';
import type { Baum, Sorte } from '../model/typen';
import { Blatt } from './Blatt';
import { NeueSorte } from './NeueSorte';

interface Props {
  auswahl: readonly Baum[];
  sorten: readonly Sorte[];
  beiGesetzt: (sorteName: string) => void;
  beiSchliessen: () => void;
  beiFehler: () => void;
}

/** Alle ausgewählten Bäume auf eine Sorte setzen (vorhandene, neue oder ohne). */
export function SorteFuerMehrere({ auswahl, sorten, beiGesetzt, beiSchliessen, beiFehler }: Props) {
  const { t, sprache } = useSprache();
  const [neu, setNeu] = useState(false);
  const [laeuft, setLaeuft] = useState(false);
  const aktive = sortiereSorten(sorten.filter((s) => !s.geloescht), sprache);
  const wahl = [
    ...aktive.map((s) => ({ id: s.id, name: s.name, farbe: s.ringfarbe })),
    { id: null, name: t('sorten.ohne_sorte'), farbe: RING_OHNE_SORTE },
  ];

  async function setze(ermittle: () => Promise<{ id: string | null; name: string }>) {
    setLaeuft(true);
    try {
      const { id, name } = await ermittle();
      await setzeSorteFuerBaeume(auswahl.map((b) => b.id), id);
      beiGesetzt(name);
    } catch (e) {
      console.error(e);
      setLaeuft(false);
      beiFehler();
    }
  }

  return (
    <Blatt titel={t('mehrfach.sorte_titel', { n: formatiereZahl(auswahl.length, sprache) })} beiSchliessen={beiSchliessen}>
      {neu ? (
        <NeueSorte
          sorten={aktive}
          beiAnlegen={(name, farbe) => void setze(() => legeSorteAn(name, farbe))}
          beiAbbrechen={() => setNeu(false)}
        />
      ) : (
        <div class="wahl-liste">
          {wahl.map((s) => (
            <button
              key={s.id ?? ''}
              type="button"
              class="knopf knopf-breit sorte-zeile"
              disabled={laeuft}
              onClick={() => void setze(() => Promise.resolve(s))}
            >
              <span class="sorte-punkt" style={{ borderColor: s.farbe }} aria-hidden="true" />
              {s.name}
            </button>
          ))}
          <button type="button" class="knopf knopf-breit sorte-zeile" disabled={laeuft} onClick={() => setNeu(true)}>
            {t('sorten.neue_sorte')}
          </button>
        </div>
      )}
    </Blatt>
  );
}
