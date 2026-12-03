// Una factura con cara que acompaña al formulario. Parpadea, y cuando se muestra la contraseña se tapa los ojos
// con las manos para «no mirarla». Es decorativa (aria-hidden): el botón de mostrar sigue siendo el control real.
// Las animaciones están en globals.css (clases mascota-*).
export function MascotaFactura({ tapandoOjos }: { tapandoOjos: boolean }) {
  const mano = (x: number, y: number, dx: number, dy: number) => (
    <g className="mascota-mano" style={{ transform: tapandoOjos ? `translate(${dx}px, ${dy}px)` : "translate(0, 0)" }}>
      <ellipse cx={x} cy={y} rx="12" ry="10" fill="var(--color-paper)" stroke="var(--color-accent)" strokeWidth="3" />
      <path d={`M${x - 6} ${y - 3}v6M${x} ${y - 4}v8M${x + 6} ${y - 3}v6`} stroke="var(--color-accent)" strokeWidth="2" strokeLinecap="round" opacity="0.55" />
    </g>
  );
  return (
    <svg viewBox="0 0 100 112" width="84" height="94" aria-hidden="true" className="mascota overflow-visible">
      {/* La hoja de la factura, con la esquina doblada */}
      <path
        d="M20 8H64L84 28V98a8 8 0 0 1-8 8H20a8 8 0 0 1-8-8V16a8 8 0 0 1 8-8Z"
        fill="var(--color-surface)"
        stroke="var(--color-accent)"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      <path d="M64 8V28H84" fill="var(--color-accent-soft)" stroke="var(--color-accent)" strokeWidth="3.5" strokeLinejoin="round" />
      {/* Ojos */}
      <g className="mascota-ojos">
        <circle cx="38" cy="50" r="9" fill="#fff" stroke="var(--color-text-soft)" strokeWidth="2" />
        <circle cx="60" cy="50" r="9" fill="#fff" stroke="var(--color-text-soft)" strokeWidth="2" />
        <circle cx="40" cy="52" r="4" fill="var(--color-text)" />
        <circle cx="62" cy="52" r="4" fill="var(--color-text)" />
      </g>
      {/* Boca y renglones, como el texto de una factura */}
      <path d={tapandoOjos ? "M42 72h14" : "M42 70q7 7 14 0"} fill="none" stroke="var(--color-text-soft)" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M26 88h44M26 96h28" stroke="var(--color-border-strong)" strokeWidth="3" strokeLinecap="round" opacity="0.5" />
      {/* Manos: en reposo a los lados; al mostrar la contraseña suben a los ojos */}
      {mano(10, 84, 28, -34)}
      {mano(88, 84, -28, -34)}
    </svg>
  );
}
