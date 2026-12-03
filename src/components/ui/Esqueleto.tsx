// Lo que se ve mientras una pantalla carga (loading.tsx de cada ruta). Imita el armazón real —menú a la izquierda,
// encabezado, cifras y tabla— para que la página no «salte» cuando llegan los datos. Sin datos ni consultas.
// La animación se apaga sola con «reducir movimiento» (globals.css).

export function Bloque({ className = "" }: { className?: string }) {
  return <div aria-hidden="true" className={`animate-pulse rounded-control bg-border ${className}`} />;
}

function MenuEsqueleto() {
  return (
    <div className="flex w-full flex-col gap-5 border-b border-border bg-surface px-4 py-4 md:sticky md:top-0 md:h-screen md:w-64 md:shrink-0 md:border-r md:border-b-0 md:px-5 md:py-5">
      <div className="flex items-center gap-2.5">
        <Bloque className="h-7 w-7" />
        <Bloque className="h-4 w-32" />
      </div>
      <div className="hidden flex-col gap-3 md:flex">
        {[0, 1, 2, 3, 4, 5, 6].map((i) => (
          <Bloque key={i} className={`h-9 ${i % 3 === 0 ? "w-full" : "w-5/6"}`} />
        ))}
      </div>
    </div>
  );
}

function TarjetaCifraEsqueleto() {
  return (
    <div className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4 shadow-card">
      <Bloque className="h-3 w-24" />
      <Bloque className="h-8 w-20" />
      <Bloque className="h-3 w-32" />
    </div>
  );
}

function TablaEsqueleto({ filas }: { filas: number }) {
  return (
    <div className="overflow-hidden rounded-card border border-border bg-surface shadow-card">
      <div className="flex gap-4 border-b border-border bg-surface-muted px-5 py-3.5">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex-1">
            <Bloque className="h-3 w-2/3" />
          </div>
        ))}
      </div>
      {Array.from({ length: filas }, (_, i) => (
        <div key={i} className="flex items-center gap-4 border-t border-border-row px-5 py-4 first:border-t-0">
          <div className="flex flex-[2] flex-col gap-2">
            <Bloque className="h-4 w-3/4" />
            <Bloque className="h-3 w-1/2" />
          </div>
          <div className="flex-1"><Bloque className="h-4 w-4/5" /></div>
          <div className="flex-1"><Bloque className="h-4 w-3/5" /></div>
          <div className="flex-1"><Bloque className="h-8 w-24" /></div>
        </div>
      ))}
    </div>
  );
}

// Pantalla completa de carga: `cifras` tarjetas de números, `filas` de tabla y, si `tarjetas`, bloques de tarjeta en su lugar.
export function EsqueletoApp({
  cifras = 0,
  filas = 6,
  tarjetas = 0,
  ancho = "normal",
}: {
  cifras?: number;
  filas?: number;
  tarjetas?: number;
  ancho?: "normal" | "completo";
}) {
  return (
    <div className="flex min-h-screen w-full flex-col md:flex-row" role="status" aria-busy="true" aria-live="polite">
      <span className="sr-only">Cargando…</span>
      <MenuEsqueleto />
      <div className="flex min-w-0 flex-1 flex-col">
        <div
          className={`mx-auto flex w-full flex-1 flex-col gap-6 px-4 py-6 md:px-8 md:py-8 ${
            ancho === "completo" ? "" : "max-w-[1240px]"
          }`}
        >
          <div className="flex flex-col gap-2.5">
            <Bloque className="h-3 w-40" />
            <Bloque className="h-8 w-72 max-w-full" />
            <Bloque className="h-4 w-full max-w-xl" />
          </div>
          {cifras > 0 && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: cifras }, (_, i) => (
                <TarjetaCifraEsqueleto key={i} />
              ))}
            </div>
          )}
          {tarjetas > 0 &&
            Array.from({ length: tarjetas }, (_, i) => (
              <div key={i} className="flex flex-col gap-3 rounded-card border border-border bg-surface p-5 shadow-card">
                <Bloque className="h-5 w-48" />
                <Bloque className="h-4 w-full max-w-2xl" />
                <Bloque className="h-10 w-full max-w-md" />
              </div>
            ))}
          {filas > 0 && <TablaEsqueleto filas={filas} />}
        </div>
      </div>
    </div>
  );
}
