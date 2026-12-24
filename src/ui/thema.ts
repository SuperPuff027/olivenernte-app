import { istDunkel, pruefeThema, type Thema } from '../logic/thema';

// In localStorage statt IndexedDB: sofort lesbar, damit die App nicht erst hell aufblitzt. Gilt nur für dieses Gerät.
const SCHLUESSEL = 'olivenernte.thema';
const STATUSLEISTE = { hell: '#2e4a1f', dunkel: '#141712' };

const geraetDunkel = matchMedia('(prefers-color-scheme: dark)');
let aktuell: Thema = 'geraet';

function wendeAn() {
  const modus = istDunkel(aktuell, geraetDunkel.matches) ? 'dunkel' : 'hell';
  document.documentElement.dataset.thema = modus;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', STATUSLEISTE[modus]);
}

/** Beim Start vor dem ersten Zeichnen aufrufen; folgt danach auch Änderungen am Gerät. */
export function starteThema() {
  try {
    aktuell = pruefeThema(localStorage.getItem(SCHLUESSEL));
  } catch {
    // Ohne Speicher gilt das Gerät.
  }
  wendeAn();
  geraetDunkel.addEventListener('change', wendeAn);
}

export function ladeThema(): Thema {
  return aktuell;
}

export function setzeThema(thema: Thema) {
  aktuell = thema;
  wendeAn();
  try {
    localStorage.setItem(SCHLUESSEL, thema);
  } catch {
    // Merken ist nur Komfort.
  }
}
