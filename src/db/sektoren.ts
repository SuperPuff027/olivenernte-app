import { geaendert, neueId } from '../logic/datensatz';
import type { GeoJsonPolygon, Sektor } from '../model/typen';
import { db } from './datenbank';
import { ladeAktive, loescheWeich } from './repo';

export function ladeSektoren(): Promise<Sektor[]> {
  return ladeAktive(db.sektoren);
}

export async function legeSektorAn(name: string, polygon: GeoJsonPolygon): Promise<Sektor> {
  const sektor: Sektor = {
    id: neueId(),
    name: name.trim(),
    polygon,
    aktualisiert_am: new Date().toISOString(),
    geloescht: false,
  };
  await db.sektoren.put(sektor);
  return sektor;
}

export async function aendereSektor(
  id: string,
  aenderung: Partial<Pick<Sektor, 'name' | 'polygon'>>,
): Promise<Sektor | null> {
  return db.transaction('rw', db.sektoren, async () => {
    const vorhanden = await db.sektoren.get(id);
    if (!vorhanden || vorhanden.geloescht) return null;
    const neu = geaendert(
      { ...vorhanden, ...aenderung, name: (aenderung.name ?? vorhanden.name).trim() },
      new Date(),
    );
    await db.sektoren.put(neu);
    return neu;
  });
}

/** Löscht nur den Sektor; Bäume und ihre Daten bleiben unverändert. */
export function loescheSektor(id: string): Promise<void> {
  return loescheWeich(db.sektoren, id);
}
