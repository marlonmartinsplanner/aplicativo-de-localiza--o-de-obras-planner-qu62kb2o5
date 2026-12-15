// Chip discreto de obra para cartões de plano de manutenção e OS da aba
// Manutenção (acompanhamento do ativo, mig 0046/0047). Mostra a obra pelo
// expand do PocketBase; quando não há obra (Almoxarifado central), mostra
// "Almoxarifado central" em estilo neutro.
export function ChipObraEquip({
  idObra,
  nomeObra,
}: {
  idObra: string | '' | undefined
  nomeObra?: string
}) {
  // sem obra e sem id: Almoxarifado central (obra vazia — o ativo está lá)
  if (!idObra) {
    return (
      <span className="inline-flex items-center rounded-full border border-slate-300 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
        Almoxarifado central
      </span>
    )
  }
  return (
    <span className="inline-flex max-w-full items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-800">
      <span aria-hidden="true">📍</span>
      <span className="truncate">{nomeObra || 'Obra'}</span>
    </span>
  )
}
