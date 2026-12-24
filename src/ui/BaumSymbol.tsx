interface Props {
  jungbaum: boolean;
  /** Statusfarbe; ohne Angabe nur die Form (für Wahl und Filter nach Baumalter) */
  innen?: string;
  /** Sortenfarbe */
  ring?: string;
}

// Gleichseitige Dreiecke um denselben Schwerpunkt (13, 16), wie das Symbol auf der Karte.
const DREIECK_AUSSEN = 'M13 1.5L25.6 23.3H.4z';
const DREIECK_RING = 'M13 4.8L22.7 21.6H3.3z';
const DREIECK_INNEN = 'M13 10.6L17.7 18.7H8.3z';

/** Baumsymbol wie auf der Karte: Kreis, bei Jungbäumen Dreieck. */
export function BaumSymbol({ jungbaum, innen, ring }: Props) {
  if (innen === undefined || ring === undefined) {
    return (
      <svg viewBox="0 0 26 26" aria-hidden="true" class="baum-form" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round">
        {jungbaum ? <path d="M13 4L23 21.3H3z" /> : <circle cx="13" cy="13" r="9" />}
      </svg>
    );
  }
  if (!jungbaum) return <span class="baum-symbol" style={{ background: innen, borderColor: ring }} aria-hidden="true" />;
  return (
    <svg viewBox="0 0 26 26" aria-hidden="true" class="baum-dreieck">
      <path d={DREIECK_AUSSEN} fill="var(--farbe-text)" />
      <path d={DREIECK_RING} fill={ring} />
      <path d={DREIECK_INNEN} fill={innen} />
    </svg>
  );
}
