import { istJungbaum, neuerBaum, verschobenerBaum, type NeuerBaum } from '../logic/baum';
import { alsGeloescht, geaendert, neueId } from '../logic/datensatz';
import { normiereNummer, planeNachruecken, pruefeNummer, type NummernFehler } from '../logic/nummern';
import type { Sprache } from '../logic/sprache';
import type { Baum, Position } from '../model/typen';
import { db } from './datenbank';
import { ladeGrundstueck } from './grundstueck';
import { ladeAktive, loescheWeich } from './repo';

/**
 * Legt einen Baum an der Position an. Nummer und Speichern in einer Transaktion,
 * damit schnelle Tipps hintereinander keine Nummer doppelt vergeben.
 */
export async function legeBaumAn(
  punkt: Position,
  gps_genauigkeit_m: number | null = null,
  jungbaum = false,
): Promise<NeuerBaum> {
  return db.transaction('rw', db.baeume, db.grundstuecke, async () => {
    const neu = neuerBaum(
      punkt,
      await ladeAktive(db.baeume),
      await ladeGrundstueck(),
      gps_genauigkeit_m,
      new Date(),
      neueId(),
      jungbaum,
    );
    await db.baeume.put(neu.baum);
    return neu;
  });
}

export function loescheBaum(id: string): Promise<void> {
  return loescheWeich(db.baeume, id);
}

/**
 * Löscht mehrere Bäume (Soft-Delete) und lässt auf Wunsch die Nummern dahinter nachrücken.
 * Alles in einer Transaktion: entweder ganz oder gar nicht.
 */
export async function loescheBaeume(
  ids: readonly string[],
  nachruecken: boolean,
): Promise<{ geloescht: number; umnummeriert: number }> {
  return db.transaction('rw', db.baeume, async () => {
    const jetzt = new Date();
    const aktive = await ladeAktive(db.baeume);
    const weg = new Set(ids);
    const geloescht = aktive.filter((b) => weg.has(b.id)).map((b) => alsGeloescht(b, jetzt));
    const neueNummern = new Map(
      nachruecken ? planeNachruecken(aktive, weg).map((a) => [a.id, a.neu] as const) : [],
    );
    const umnummeriert = aktive.flatMap((b) => {
      const nummer = neueNummern.get(b.id);
      return nummer === undefined ? [] : [geaendert({ ...b, nummer }, jetzt)];
    });
    await db.baeume.bulkPut([...geloescht, ...umnummeriert]);
    return { geloescht: geloescht.length, umnummeriert: umnummeriert.length };
  });
}

export type BaumAenderung = Partial<Pick<Baum, 'nummer' | 'sorte_id' | 'jungbaum' | 'notiz'>>;

export type BaumAenderungsErgebnis =
  | { ok: true; baum: Baum }
  | { ok: false; fehler: NummernFehler | 'nicht_gefunden' };

/**
 * Ändert Nummer, Sorte, Jungbaum oder Notiz. Eine neue Nummer wird vereinheitlicht und in derselben
 * Transaktion gegen alle aktiven Bäume geprüft; ist sie ungültig, wird nichts gespeichert.
 */
export async function aendereBaum(id: string, aenderung: BaumAenderung, sprache: Sprache): Promise<BaumAenderungsErgebnis> {
  return db.transaction('rw', db.baeume, async () => {
    const vorhanden = await db.baeume.get(id);
    if (!vorhanden || vorhanden.geloescht) return { ok: false, fehler: 'nicht_gefunden' };
    const neu = { ...vorhanden, ...aenderung };
    if (aenderung.nummer !== undefined) {
      const fehler = pruefeNummer(aenderung.nummer, await ladeAktive(db.baeume), sprache, id);
      if (fehler) return { ok: false, fehler };
      neu.nummer = normiereNummer(aenderung.nummer);
    }
    const gespeichert = geaendert(neu, new Date());
    await db.baeume.put(gespeichert);
    return { ok: true, baum: gespeichert };
  });
}

/** Setzt die Sorte mehrerer Bäume (null = ohne Sorte) in einer Transaktion; gibt die Anzahl geänderter zurück. */
export async function setzeSorteFuerBaeume(ids: readonly string[], sorte_id: string | null): Promise<number> {
  return db.transaction('rw', db.baeume, async () => {
    const jetzt = new Date();
    const gewaehlt = new Set(ids);
    const neu = (await ladeAktive(db.baeume))
      .filter((b) => gewaehlt.has(b.id) && b.sorte_id !== sorte_id)
      .map((b) => geaendert({ ...b, sorte_id }, jetzt));
    await db.baeume.bulkPut(neu);
    return neu.length;
  });
}

/** Markiert mehrere Bäume als Jungbaum (oder hebt es auf) in einer Transaktion; gibt die Anzahl geänderter zurück. */
export async function setzeJungbaumFuerBaeume(ids: readonly string[], jungbaum: boolean): Promise<number> {
  return db.transaction('rw', db.baeume, async () => {
    const jetzt = new Date();
    const gewaehlt = new Set(ids);
    const neu = (await ladeAktive(db.baeume))
      .filter((b) => gewaehlt.has(b.id) && istJungbaum(b) !== jungbaum)
      .map((b) => geaendert({ ...b, jungbaum }, jetzt));
    await db.baeume.bulkPut(neu);
    return neu.length;
  });
}

/** Ein aktiver Baum oder null. */
export async function ladeBaum(id: string): Promise<Baum | null> {
  const baum = await db.baeume.get(id);
  return baum && !baum.geloescht ? baum : null;
}

/** Neue Position von Hand (Drag); null, wenn der Baum nicht (mehr) existiert. */
export async function verschiebeBaum(id: string, punkt: Position): Promise<NeuerBaum | null> {
  return db.transaction('rw', db.baeume, db.grundstuecke, async () => {
    const vorhanden = await db.baeume.get(id);
    if (!vorhanden || vorhanden.geloescht) return null;
    const neu = verschobenerBaum(vorhanden, punkt, await ladeGrundstueck(), new Date());
    await db.baeume.put(neu.baum);
    return neu;
  });
}
