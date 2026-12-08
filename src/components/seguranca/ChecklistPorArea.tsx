// Checklist da inspeção de canteiro agrupado por Área (01..24) — os códigos
// SST-001..SST-288 são semeados com distribuição de áreas; cada item do
// catálogo mostra o grupo da sua área. Marcação SIM/NÃO/N.A. por item.

import { useMemo } from 'react'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import type { ItemCatalogoSst } from '@/services/catalogoSst'

export type Atende = 'SIM' | 'NÃO' | 'NA'

export interface ItemChecklistArea {
  itemCatalogo: ItemCatalogoSst
  atende: Atende
}

/** Área normalizada para ordenar/rotular: '01'..'24' (cobre '1', 'Area 03'…). */
export function areaNormalizada(area?: string): string {
  const m = (area || '').match(/\d+/)
  return m ? String(Number(m[0])).padStart(2, '0') : '—'
}

/** Agrupa itens marcados por área (01..24), na ordem numérica. Função PURA:
 * nunca chamar hooks aqui — quem precisar de memoização usa useMemo no próprio
 * componente (rules-of-hooks: era chamada dentro de JSX condicional). */
export function agruparPorArea(itens: ItemChecklistArea[]) {
  const mapa = new Map<string, ItemChecklistArea[]>()
  for (const it of itens) {
    const area = areaNormalizada(it.itemCatalogo.area)
    const lista = mapa.get(area) || []
    lista.push(it)
    mapa.set(area, lista)
  }
  return [...mapa.entries()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
}

export function CabecaArea({ area, total }: { area: string; total: number }) {
  return (
    <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-3 py-1.5">
      <Badge className="border-sky-300 bg-sky-100 text-sky-800">Área {area}</Badge>
      <span className="text-xs text-slate-500">
        {total} item{total === 1 ? '' : 's'}
      </span>
    </div>
  )
}

export function LinhaItemChecklist({
  it,
  idx,
  uid,
  onAtende,
  children,
}: {
  it: ItemChecklistArea
  idx: number
  uid: string
  onAtende: (atende: Atende) => void
  /** extras (observação, NC…), renderizados abaixo da linha do item */
  children?: React.ReactNode
}) {
  const { itemCatalogo: cat, atende } = it
  return (
    <div
      className={cn(
        'rounded-lg border p-3',
        atende === 'NÃO' ? 'border-red-300 bg-red-50' : 'border-slate-200 bg-white',
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-xs font-semibold text-slate-600">{cat.codigo}</span>
        <span className="flex-1 text-sm font-medium text-slate-800">
          {cat.descricao || '(sem descrição)'}
        </span>
        <div className="flex items-center gap-1">
          {(['SIM', 'NÃO', 'NA'] as Atende[]).map((op) => (
            <label
              key={op}
              className={cn(
                'cursor-pointer rounded-full border px-2 py-0.5 text-[11px] font-semibold',
                atende === op
                  ? op === 'SIM'
                    ? 'border-green-500 bg-green-100 text-green-800'
                    : op === 'NÃO'
                      ? 'border-red-500 bg-red-100 text-red-800'
                      : 'border-slate-400 bg-slate-100 text-slate-700'
                  : 'border-slate-200 text-slate-500',
              )}
            >
              <input
                type="radio"
                id={op === 'SIM' ? `${uid}-${idx}` : undefined}
                name={`${uid}-${idx}-atende`}
                className="sr-only"
                checked={atende === op}
                onChange={() => onAtende(op)}
              />
              {op === 'NA' ? 'N.A.' : op}
            </label>
          ))}
        </div>
      </div>
      {children}
    </div>
  )
}
