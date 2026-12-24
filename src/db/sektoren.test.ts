import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { alsPolygon } from '../logic/polygon';
import { legeBaumAn } from './baeume';
import { db } from './datenbank';
import { ladeAktive } from './repo';
import { aendereSektor, ladeSektoren, legeSektorAn, loescheSektor } from './sektoren';

// Beliebige Testkoordinaten
const DREIECK = alsPolygon([[10, 20], [10.01, 20], [10, 20.01]]);

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

describe('Sektoren', () => {
  it('anlegen, umbenennen, Grenze ändern', async () => {
    const s = await legeSektorAn(' Nordhang ', DREIECK);
    expect(s.name).toBe('Nordhang');
    await aendereSektor(s.id, { name: 'Oben' });
    const groesser = alsPolygon([[10, 20], [10.02, 20], [10, 20.02]]);
    await aendereSektor(s.id, { polygon: groesser });
    expect(await ladeSektoren()).toMatchObject([{ id: s.id, name: 'Oben', polygon: groesser }]);
  });

  it('löschen lässt die Bäume unberührt', async () => {
    const { baum } = await legeBaumAn([10.001, 20.001]);
    const s = await legeSektorAn('A', DREIECK);
    await loescheSektor(s.id);
    expect(await ladeSektoren()).toEqual([]);
    expect(await aendereSektor(s.id, { name: 'B' })).toBeNull();
    expect(await ladeAktive(db.baeume)).toEqual([baum]);
  });
});
