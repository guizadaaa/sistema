const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;

/** "25/12/2026" ou "2026-12-25" -> "2026-12-25"; qualquer outra coisa (ou data inexistente) -> null. */
export function dataDaBusca(termo: string): string | null {
  const limpo = termo.trim();
  const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(limpo);
  const iso = br ? `${br[3]}-${br[2]}-${br[1]}` : limpo;
  if (!DATA_ISO.test(iso)) return null;
  const d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso ? iso : null;
}
