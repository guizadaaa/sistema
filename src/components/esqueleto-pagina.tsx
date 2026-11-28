/** Esqueleto de carregamento: blocos cinza no lugar do título, dos filtros e da lista. */
export function EsqueletoPagina() {
  return (
    <div className="flex animate-pulse flex-col gap-4" aria-busy="true" aria-label="Carregando" data-testid="esqueleto">
      <div className="flex items-center justify-between">
        <div className="bg-muted h-7 w-56 rounded-md" />
        <div className="bg-muted h-9 w-36 rounded-md" />
      </div>
      <div className="bg-card flex flex-wrap gap-3 rounded-xl border p-4">
        {[72, 48, 56, 40, 64].map((w, i) => (
          <div key={i} className="flex flex-col gap-2">
            <div className="bg-muted h-3 w-16 rounded" />
            <div className="bg-muted h-9 rounded-md" style={{ width: `${w * 4}px` }} />
          </div>
        ))}
      </div>
      <div className="bg-card flex flex-col gap-3 rounded-xl border p-4">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="bg-muted h-6 rounded" style={{ width: `${90 - (i % 3) * 12}%` }} />
        ))}
      </div>
    </div>
  );
}
