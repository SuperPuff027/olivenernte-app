import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { alsPolygon } from '../logic/polygon';
import { aendereBaum, ladeBaum, legeBaumAn, loescheBaeume, loescheBaum, setzeJungbaumFuerBaeume, setzeSorteFuerBaeume, verschiebeBaum } from './baeume';
import { db } from './datenbank';
import { speichereGrundstueck } from './grundstueck';
import { ladeAktive } from './repo';

// Beliebige Testkoordinaten
const QUADRAT = alsPolygon([
  [10, 20],
  [10.01, 20],
  [10.01, 20.01],
  [10, 20.01],
]);

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

describe('legeBaumAn', () => {
  it('nummeriert fortlaufend, auch bei gleichzeitigen Aufrufen', async () => {
    const neu = await Promise.all([legeBaumAn([10.001, 20.001]), legeBaumAn([10.002, 20.002]), legeBaumAn([10.003, 20.003])]);
    expect(neu.map((n) => n.baum.nummer).sort()).toEqual(['B-1', 'B-2', 'B-3']);
    expect(await ladeAktive(db.baeume)).toHaveLength(3);
  });

  it('ordnet dem Grundstück zu und meldet Punkte außerhalb', async () => {
    const g = await speichereGrundstueck(QUADRAT, null, 'Test');
    const innen = await legeBaumAn([10.005, 20.005], 4);
    const aussen = await legeBaumAn([10.02, 20.005]);
    expect(innen).toMatchObject({ ausserhalb: false, baum: { grundstueck_id: g.id, gps_genauigkeit_m: 4 } });
    expect(aussen).toMatchObject({ ausserhalb: true, baum: { grundstueck_id: g.id } });
  });

  it('gelöschter Baum mit höchster Nummer: Nummer wird wieder frei', async () => {
    await legeBaumAn([10.001, 20.001]);
    const zweiter = await legeBaumAn([10.002, 20.002]);
    await loescheBaum(zweiter.baum.id);
    expect((await legeBaumAn([10.003, 20.003])).baum.nummer).toBe('B-2');
    expect((await db.baeume.get(zweiter.baum.id))?.geloescht).toBe(true);
  });
});

describe('aendereBaum', () => {
  it('ändert Sorte und Notiz und setzt aktualisiert_am', async () => {
    const { baum } = await legeBaumAn([10.001, 20.001]);
    await db.baeume.put({ ...baum, aktualisiert_am: '2000-01-01T00:00:00.000Z' });
    const ergebnis = await aendereBaum(baum.id, { sorte_id: 's1', notiz: 'Schnitt nötig' }, 'de');
    expect(ergebnis).toMatchObject({ ok: true, baum: { sorte_id: 's1', notiz: 'Schnitt nötig', nummer: 'B-1' } });
    const gespeichert = await ladeBaum(baum.id);
    expect(gespeichert?.notiz).toBe('Schnitt nötig');
    expect(gespeichert?.aktualisiert_am).not.toBe('2000-01-01T00:00:00.000Z');
  });

  it('vereinheitlicht die Nummer und lehnt vergebene ab, ohne zu speichern', async () => {
    const eins = await legeBaumAn([10.001, 20.001]);
    const zwei = await legeBaumAn([10.002, 20.002]);
    expect(await aendereBaum(zwei.baum.id, { nummer: ' b_1 ', notiz: 'x' }, 'de')).toEqual({ ok: false, fehler: 'doppelt' });
    expect(await aendereBaum(zwei.baum.id, { nummer: '  ' }, 'de')).toEqual({ ok: false, fehler: 'leer' });
    expect((await ladeBaum(zwei.baum.id))?.notiz).toBe('');
    expect(await aendereBaum(zwei.baum.id, { nummer: 'b20' }, 'de')).toMatchObject({ ok: true, baum: { nummer: 'B-20' } });
    // Die eigene Nummer in anderer Schreibweise ist erlaubt.
    expect(await aendereBaum(eins.baum.id, { nummer: 'B_1' }, 'de')).toMatchObject({ ok: true, baum: { nummer: 'B-1' } });
  });

  it('ändert gelöschte Bäume nicht', async () => {
    const { baum } = await legeBaumAn([10.001, 20.001]);
    await loescheBaum(baum.id);
    expect(await aendereBaum(baum.id, { notiz: 'x' }, 'de')).toEqual({ ok: false, fehler: 'nicht_gefunden' });
    expect(await ladeBaum(baum.id)).toBeNull();
  });
});

describe('verschiebeBaum', () => {
  it('speichert die neue Position ohne GPS-Genauigkeit und meldet außerhalb', async () => {
    await speichereGrundstueck(QUADRAT, null, 'Test');
    const { baum } = await legeBaumAn([10.005, 20.005], 3);
    expect(await verschiebeBaum(baum.id, [10.006, 20.006])).toMatchObject({ ausserhalb: false });
    expect(await ladeBaum(baum.id)).toMatchObject({ lon: 10.006, lat: 20.006, gps_genauigkeit_m: null, nummer: 'B-1' });
    expect(await verschiebeBaum(baum.id, [10.02, 20.006])).toMatchObject({ ausserhalb: true });
  });

  it('gelöschte Bäume werden nicht verschoben', async () => {
    const { baum } = await legeBaumAn([10.005, 20.005]);
    await loescheBaum(baum.id);
    expect(await verschiebeBaum(baum.id, [10.006, 20.006])).toBeNull();
  });
});

describe('loescheBaeume', () => {
  async function fuenfBaeume() {
    const neu = [];
    for (let i = 1; i <= 5; i++) neu.push((await legeBaumAn([10 + i / 1000, 20])).baum);
    return neu;
  }
  const nummern = async (baeume: { id: string }[]) =>
    Promise.all(baeume.map(async (b) => (await ladeBaum(b.id))?.nummer ?? null));

  it('mit Nachrücken: Nummern dahinter sinken, die Bäume bleiben dieselben', async () => {
    const b = await fuenfBaeume();
    expect(await loescheBaeume([b[1]!.id, b[3]!.id], true)).toEqual({ geloescht: 2, umnummeriert: 2 });
    expect(await nummern(b)).toEqual(['B-1', null, 'B-2', null, 'B-3']);
    expect((await legeBaumAn([10.009, 20])).baum.nummer).toBe('B-4');
  });

  it('ohne Nachrücken bleiben alle Nummern', async () => {
    const b = await fuenfBaeume();
    expect(await loescheBaeume([b[1]!.id], false)).toEqual({ geloescht: 1, umnummeriert: 0 });
    expect(await nummern(b)).toEqual(['B-1', null, 'B-3', 'B-4', 'B-5']);
    expect((await db.baeume.get(b[1]!.id))?.geloescht).toBe(true);
  });

  it('unbekannte oder schon gelöschte Bäume ändern nichts', async () => {
    const b = await fuenfBaeume();
    await loescheBaum(b[0]!.id);
    expect(await loescheBaeume([b[0]!.id, 'gibt-es-nicht'], true)).toEqual({ geloescht: 0, umnummeriert: 0 });
    expect(await nummern(b)).toEqual([null, 'B-2', 'B-3', 'B-4', 'B-5']);
  });
});

describe('setzeSorteFuerBaeume', () => {
  it('ändert nur ausgewählte, aktive Bäume mit anderer Sorte', async () => {
    const a = (await legeBaumAn([10.001, 20])).baum;
    const b = (await legeBaumAn([10.002, 20])).baum;
    const c = (await legeBaumAn([10.003, 20])).baum;
    const weg = (await legeBaumAn([10.004, 20])).baum;
    await loescheBaum(weg.id);
    await aendereBaum(b.id, { sorte_id: 's1' }, 'de');
    expect(await setzeSorteFuerBaeume([a.id, b.id, weg.id], 's1')).toBe(1);
    expect((await ladeBaum(a.id))?.sorte_id).toBe('s1');
    expect((await ladeBaum(c.id))?.sorte_id).toBeNull();
    expect((await db.baeume.get(weg.id))?.sorte_id).toBeNull();
    expect(await setzeSorteFuerBaeume([a.id, b.id], null)).toBe(2);
    expect((await ladeBaum(b.id))?.sorte_id).toBeNull();
  });
});

describe('Jungbaum', () => {
  it('beim Anlegen, einzeln und für mehrere setzen; Datensätze ohne das Feld gelten als nein', async () => {
    const jung = (await legeBaumAn([10.001, 20], null, true)).baum;
    const alt = (await legeBaumAn([10.002, 20])).baum;
    expect([jung.jungbaum, alt.jungbaum]).toEqual([true, false]);
    // Datensatz aus einer älteren App-Version
    await db.baeume.update(alt.id, { jungbaum: undefined });
    expect(await setzeJungbaumFuerBaeume([jung.id, alt.id], true)).toBe(1);
    expect((await ladeBaum(alt.id))?.jungbaum).toBe(true);
    expect(await setzeJungbaumFuerBaeume([jung.id, alt.id], false)).toBe(2);
    await aendereBaum(jung.id, { jungbaum: true }, 'de');
    expect((await ladeBaum(jung.id))?.jungbaum).toBe(true);
  });
});
