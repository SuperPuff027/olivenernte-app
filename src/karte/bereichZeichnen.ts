import type { Map as MapLibreMap } from 'maplibre-gl';
import type { Position } from '../model/typen';

/** Neuer Punkt der Linie erst ab diesem Abstand */
const PUNKT_ABSTAND_PX = 4;
/** Kleinere Bewegungen gelten als Tipp, nicht als Bereich. */
const MIN_AUSDEHNUNG_PX = 16;
const SVG = 'http://www.w3.org/2000/svg';

/**
 * Freihändig einen Bereich zeichnen. Ein Finger zeichnet (statt die Karte zu verschieben); ein zweiter
 * Finger bricht die Linie ab, damit Zoomen mit zwei Fingern möglich bleibt. Rückgabe beendet den Modus.
 */
export function starteBereichZeichnen(karte: MapLibreMap, beiBereich: (linie: Position[]) => void): () => void {
  const flaeche = karte.getCanvasContainer();
  const canvas = karte.getCanvas();
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'bereich-linie');
  const linien = ['bereich-linie-rand', 'bereich-linie-innen'].map((klasse) => {
    const linie = document.createElementNS(SVG, 'polygon');
    linie.setAttribute('class', klasse);
    svg.append(linie);
    return linie;
  });
  karte.getContainer().append(svg);

  const finger = new Set<number>();
  let zeichner: number | null = null;
  let punkte: [number, number][] = [];

  const zeichne = () => {
    const text = punkte.map((p) => p.join(',')).join(' ');
    for (const linie of linien) linie.setAttribute('points', text);
  };
  const verwirf = () => {
    zeichner = null;
    punkte = [];
    zeichne();
  };
  const ort = (e: PointerEvent): [number, number] => {
    const rahmen = flaeche.getBoundingClientRect();
    return [e.clientX - rahmen.left, e.clientY - rahmen.top];
  };

  const beiStart = (e: PointerEvent) => {
    if (e.button !== 0) return;
    // Der erste Finger einer neuen Geste: Reste einer nicht sauber beendeten vergessen.
    if (e.isPrimary) finger.clear();
    finger.add(e.pointerId);
    if (finger.size > 1) return verwirf();
    zeichner = e.pointerId;
    punkte = [ort(e)];
  };
  const beiBewegung = (e: PointerEvent) => {
    if (e.pointerId !== zeichner) return;
    const neu = ort(e);
    const letzter = punkte[punkte.length - 1];
    if (letzter && Math.hypot(neu[0] - letzter[0], neu[1] - letzter[1]) < PUNKT_ABSTAND_PX) return;
    punkte.push(neu);
    zeichne();
  };
  const beiEnde = (e: PointerEvent) => {
    finger.delete(e.pointerId);
    if (e.pointerId !== zeichner) return;
    const fertig = punkte;
    verwirf();
    const xs = fertig.map((p) => p[0]);
    const ys = fertig.map((p) => p[1]);
    const ausdehnung = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    if (fertig.length < 3 || ausdehnung < MIN_AUSDEHNUNG_PX) return;
    beiBereich(
      fertig.map((p) => {
        const { lng, lat } = karte.unproject(p);
        return [lng, lat];
      }),
    );
  };
  const beiAbbruch = (e: PointerEvent) => {
    finger.delete(e.pointerId);
    if (e.pointerId === zeichner) verwirf();
  };

  karte.dragPan.disable();
  // Ohne Karten-Verschieben gäbe MapLibre die Geste sonst an den Browser ab (Scrollen bricht die Linie ab).
  canvas.style.touchAction = 'none';
  canvas.style.cursor = 'crosshair';
  flaeche.addEventListener('pointerdown', beiStart);
  // Am Fenster, damit die Linie auch über Knöpfen und am Rand weiterläuft.
  window.addEventListener('pointermove', beiBewegung);
  window.addEventListener('pointerup', beiEnde);
  window.addEventListener('pointercancel', beiAbbruch);

  return () => {
    flaeche.removeEventListener('pointerdown', beiStart);
    window.removeEventListener('pointermove', beiBewegung);
    window.removeEventListener('pointerup', beiEnde);
    window.removeEventListener('pointercancel', beiAbbruch);
    canvas.style.touchAction = '';
    canvas.style.cursor = '';
    karte.dragPan.enable();
    svg.remove();
  };
}
