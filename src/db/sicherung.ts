import { liveQuery } from 'dexie';
import { erstelleExport } from '../logic/exportGeojson';
import { baeumeInSicherung, sicherungenSortiert, tagVon, veraltet, vielWeniger, zielDatei } from '../logic/sicherung';
import { ladeExportDaten } from './export';
import { ladeHain } from './repo';

// Automatische Sicherung in einen Ordner auf dem Gerät (File System Access API: Chrome auf Android
// und am PC, nicht Safari/Firefox). Läuft beim Öffnen und kurz nach jeder Änderung.

type Erlaubnis = { mode: 'readwrite' };
interface OrdnerZugriff extends FileSystemDirectoryHandle {
  queryPermission(e: Erlaubnis): Promise<PermissionState>;
  requestPermission(e: Erlaubnis): Promise<PermissionState>;
}
type OrdnerWahl = (optionen: { id: string; mode: 'readwrite'; startIn: 'documents' }) => Promise<OrdnerZugriff>;

/**
 * - aus: noch kein Ordner gewählt
 * - erlaubnis: der Browser will den Zugriff erneut bestätigt haben
 * - leer: noch keine Bäume, nichts zu sichern
 * - weniger: angehalten, weil viel weniger Bäume da sind als in der letzten Sicherung
 */
export type SicherungsZustand =
  | 'laedt' | 'nicht_unterstuetzt' | 'aus' | 'erlaubnis' | 'leer' | 'ok' | 'weniger' | 'fehler';

export interface SicherungsStand {
  zustand: SicherungsZustand;
  ordner: string | null;
  /** Letzte erfolgreiche Sicherung in dieser Sitzung */
  letzte: { datei: string; zeit: Date; baeume: number } | null;
  /** Nur bei „weniger“ */
  vergleich: { jetzt: number; zuletzt: number } | null;
}

const WARTEZEIT_MS = 3000;
const ZUGRIFF: Erlaubnis = { mode: 'readwrite' };

let stand: SicherungsStand = { zustand: 'laedt', ordner: null, letzte: null, vergleich: null };
let ordner: OrdnerZugriff | null = null;
const zuhoerer = new Set<(s: SicherungsStand) => void>();

function setze(aenderung: Partial<SicherungsStand>) {
  stand = { ...stand, vergleich: null, ...aenderung };
  zuhoerer.forEach((f) => f(stand));
}

export function beobachteSicherung(f: (s: SicherungsStand) => void): () => void {
  zuhoerer.add(f);
  f(stand);
  return () => zuhoerer.delete(f);
}

// Eigene kleine Datenbank für den Ordner: So bleibt das Schema der Erntedaten unverändert.
function ablage<T>(modus: IDBTransactionMode, aktion: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((ok, fehler) => {
    const oeffnen = indexedDB.open('hrvst-sicherung', 1);
    oeffnen.onupgradeneeded = () => oeffnen.result.createObjectStore('ablage');
    oeffnen.onerror = () => fehler(oeffnen.error);
    oeffnen.onsuccess = () => {
      const datenbank = oeffnen.result;
      const tx = datenbank.transaction('ablage', modus);
      const anfrage = aktion(tx.objectStore('ablage'));
      tx.oncomplete = () => {
        datenbank.close();
        ok(anfrage.result);
      };
      tx.onabort = () => {
        datenbank.close();
        fehler(tx.error);
      };
    };
  });
}

async function schreibe(ziel: OrdnerZugriff, getrennt: boolean): Promise<void> {
  const [daten, hain] = await Promise.all([ladeExportDaten(), ladeHain()]);
  const namen: string[] = [];
  for await (const name of ziel.keys()) namen.push(name);

  // Vergleich mit der neuesten lesbaren Datei im Ordner, nicht mit Browserdaten: Die könnten weg sein.
  let zuletzt = 0;
  for (const name of sicherungenSortiert(namen)) {
    const anzahl = baeumeInSicherung(await (await (await ziel.getFileHandle(name)).getFile()).text());
    if (anzahl === null) continue;
    zuletzt = anzahl;
    break;
  }
  const anzahl = daten.baeume.length;
  if (!getrennt && vielWeniger(anzahl, zuletzt)) {
    return setze({ zustand: 'weniger', vergleich: { jetzt: anzahl, zuletzt } });
  }
  if (anzahl === 0 && !getrennt) return setze({ zustand: 'leer' });

  const jetzt = new Date();
  const datei = zielDatei(namen, jetzt, getrennt);
  const inhalt = new Blob([JSON.stringify(erstelleExport(daten, jetzt, hain.aktuelle_saison), null, 2)], {
    type: 'application/json',
  });
  const griff = await ziel.getFileHandle(datei, { create: true });
  const strom = await griff.createWritable();
  await strom.write(inhalt);
  await strom.close();
  // Nachprüfen, ob wirklich alles in der Datei steht.
  if ((await griff.getFile()).size !== inhalt.size) throw new Error('Sicherung unvollständig');
  for (const alt of veraltet([...namen, datei])) await ziel.removeEntry(alt);
  setze({ zustand: 'ok', letzte: { datei, zeit: jetzt, baeume: anzahl } });
}

/** getrennt = true: trotz weniger Bäumen sichern, in eine eigene Datei. */
export async function sichere(getrennt = false): Promise<void> {
  const ziel = ordner;
  if (!ziel) return;
  try {
    if ((await ziel.queryPermission(ZUGRIFF)) !== 'granted') return setze({ zustand: 'erlaubnis' });
    // Nur ein Fenster schreibt gleichzeitig.
    await navigator.locks.request('hrvst-sicherung', () => schreibe(ziel, getrennt));
  } catch (e) {
    console.error('Sicherung fehlgeschlagen', e);
    if (ordner === ziel) setze({ zustand: 'fehler' });
  }
}

/** Nur direkt aus einem Tipp aufrufen (der Browser verlangt das). */
export async function waehleOrdner(): Promise<void> {
  const wahl = (window as Window & { showDirectoryPicker?: OrdnerWahl }).showDirectoryPicker;
  if (!wahl) return;
  let neu: OrdnerZugriff;
  try {
    neu = await wahl.call(window, { id: 'hrvst', mode: 'readwrite', startIn: 'documents' });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return;
    console.error(e);
    return setze({ zustand: 'fehler' });
  }
  ordner = neu;
  setze({ ordner: neu.name, letzte: null });
  try {
    await ablage('readwrite', (s) => s.put(neu, 'ordner'));
  } catch (e) {
    console.error(e);
    return setze({ zustand: 'fehler' });
  }
  await erlaubeZugriff();
}

/** Nur direkt aus einem Tipp aufrufen. */
export async function erlaubeZugriff(): Promise<void> {
  try {
    if (ordner && (await ordner.requestPermission(ZUGRIFF)) !== 'granted') return setze({ zustand: 'erlaubnis' });
  } catch (e) {
    console.error(e);
    return setze({ zustand: 'erlaubnis' });
  }
  await sichere();
}

/** Schaltet die Sicherung aus; vorhandene Dateien bleiben im Ordner. */
export async function schalteSicherungAus(): Promise<void> {
  await ablage('readwrite', (s) => s.delete('ordner'));
  ordner = null;
  setze({ zustand: 'aus', ordner: null, letzte: null });
}

/** Einmal beim Start: gemerkten Ordner laden und danach bei jeder Datenänderung sichern. */
export async function starteSicherung(): Promise<void> {
  if (!('showDirectoryPicker' in window)) return setze({ zustand: 'nicht_unterstuetzt' });
  try {
    ordner = ((await ablage('readonly', (s) => s.get('ordner'))) as OrdnerZugriff | undefined) ?? null;
  } catch (e) {
    console.error(e);
    return setze({ zustand: 'fehler' });
  }
  if (!ordner) setze({ zustand: 'aus' });
  else setze({ ordner: ordner.name });

  let zeitgeber: ReturnType<typeof setTimeout> | undefined;
  const jetztSichern = () => {
    if (zeitgeber === undefined) return;
    clearTimeout(zeitgeber);
    zeitgeber = undefined;
    void sichere();
  };
  // Meldet sich erst, wenn die Datenbank wirklich offen ist, und dann bei jeder Änderung.
  liveQuery(() => Promise.all([ladeExportDaten(), ladeHain()])).subscribe({
    next: () => {
      clearTimeout(zeitgeber);
      zeitgeber = setTimeout(jetztSichern, WARTEZEIT_MS);
    },
    error: (e: unknown) => {
      console.error(e);
      if (ordner) setze({ zustand: 'fehler' });
    },
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') jetztSichern();
  });
}

// Erinnerung an die Sicherung von Hand (iPhone) bzw. ans Einrichten: höchstens einmal am Tag.
const ERINNERT_SCHLUESSEL = 'olivenernte.sicherung_erinnert';

export function heuteErledigt(): boolean {
  try {
    return localStorage.getItem(ERINNERT_SCHLUESSEL) === tagVon(new Date());
  } catch {
    return false;
  }
}

/** Nach einem Export von Hand oder wenn die Erinnerung weggetippt wurde. */
export function merkeErledigt() {
  try {
    localStorage.setItem(ERINNERT_SCHLUESSEL, tagVon(new Date()));
  } catch {
    // Dann erscheint die Erinnerung eben noch einmal.
  }
}
