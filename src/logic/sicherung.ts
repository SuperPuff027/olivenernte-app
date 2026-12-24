// Tägliche Sicherung: Dateinamen, Aufräumen und der Schutz davor, gute Stände zu überschreiben.

/** So viele Tage bleiben Sicherungen im Ordner. */
export const SICHERUNG_TAGE = 30;
/** Sicherung nur, wenn mindestens dieser Anteil der zuletzt gesicherten Bäume noch da ist … */
const MINDEST_ANTEIL = 0.8;
/** … oder höchstens so viele fehlen (kleine Haine, einzelne gelöschte Bäume). */
const MAX_FEHLEND = 4;

const NAME = /^HRVST_(\d{4}-\d{2}-\d{2})(?:_\d{6})?\.geojson$/;

const zwei = (n: number) => String(n).padStart(2, '0');

/** Lokales Datum, z. B. „2026-12-24“. */
export function tagVon(zeit: Date): string {
  return `${zeit.getFullYear()}-${zwei(zeit.getMonth() + 1)}-${zwei(zeit.getDate())}`;
}

/** Nur eigene Sicherungen, neueste zuerst; andere Dateien im Ordner bleiben unberührt. */
export function sicherungenSortiert(namen: readonly string[]): string[] {
  return namen.filter((n) => NAME.test(n)).sort().reverse();
}

/**
 * Datei für die nächste Sicherung: eine pro Tag. getrennt = true legt eine zusätzliche Datei mit
 * Uhrzeit an, damit der vorherige Stand des Tages erhalten bleibt; danach gilt diese für den Tag.
 */
export function zielDatei(namen: readonly string[], jetzt: Date, getrennt: boolean): string {
  const tag = tagVon(jetzt);
  if (getrennt) {
    return `HRVST_${tag}_${zwei(jetzt.getHours())}${zwei(jetzt.getMinutes())}${zwei(jetzt.getSeconds())}.geojson`;
  }
  return sicherungenSortiert(namen).find((n) => NAME.exec(n)?.[1] === tag) ?? `HRVST_${tag}.geojson`;
}

/** Sicherungen, die älter sind als die letzten SICHERUNG_TAGE Tage mit Sicherung. */
export function veraltet(namen: readonly string[]): string[] {
  const sortiert = sicherungenSortiert(namen);
  const tage = [...new Set(sortiert.map((n) => NAME.exec(n)![1]!))].slice(0, SICHERUNG_TAGE);
  return sortiert.filter((n) => !tage.includes(NAME.exec(n)![1]!));
}

/** Verdächtig wenige Bäume gegenüber der letzten Sicherung? */
export function vielWeniger(neu: number, zuletzt: number): boolean {
  if (neu === 0) return zuletzt > 0;
  return zuletzt - neu > MAX_FEHLEND && neu < zuletzt * MINDEST_ANTEIL;
}

/** Anzahl der Bäume in einer Sicherungsdatei; null = Datei unlesbar (z. B. abgebrochen geschrieben). */
export function baeumeInSicherung(text: string): number | null {
  try {
    const json = JSON.parse(text) as { features?: { properties?: { typ?: unknown } | null }[] };
    if (!Array.isArray(json.features)) return null;
    return json.features.filter((f) => f.properties?.typ === 'baum').length;
  } catch {
    return null;
  }
}
