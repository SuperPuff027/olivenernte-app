import type { ExportDaten } from '../logic/exportGeojson';
import { db } from './datenbank';
import { ladeAktive } from './repo';

/** Alle aktiven Daten für den Export, inkl. Saisonstatus aller Jahre. */
export async function ladeExportDaten(): Promise<ExportDaten> {
  const [grundstuecke, sektoren, baeume, sorten, saisonStatus] = await Promise.all([
    ladeAktive(db.grundstuecke),
    ladeAktive(db.sektoren),
    ladeAktive(db.baeume),
    ladeAktive(db.sorten),
    db.saison_status.toArray().then((alle) => alle.filter((s) => !s.geloescht)),
  ]);
  return { grundstuecke, sektoren, baeume, sorten, saisonStatus };
}
