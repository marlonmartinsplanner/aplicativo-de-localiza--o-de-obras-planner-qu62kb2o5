// Editor de checklist simples (recebimento/devolução de locação) — marca
// CONFORME/NÃO CONFORME por item, com observação opcional por item.
import { useState } from 'react'
import { Rotulo, inputCls } from './uiEquip'

export interface ItemCheckLoc {
  texto: string
  ok: boolean
  obs?: string
}

const ITENS_PADRAO_RECEB = [
  'Equipamento conferido (modelo/série confere com o contrato)',
  'Horímetro/hodômetro registrado na foto',
  'Níveis de óleo, água e combustível verificados',
  'Pneus/esteiras sem danos aparentes',
  'Cabine/carenagem sem danos aparentes',
  'Documentação e manual do operador presentes',
]

const ITENS_PADRAO_DEVOL = [
  'Equipamento devolvido limpo',
  'Sem danos além do desgaste natural (conferir fotos)',
  'Horímetro/hodômetro registrado na foto de devolução',
  'Implementos/acessórios completos',
  'Combustível conforme contrato',
  'Documentação e manual devolvidos',
]

export const itensRecebimentoPadrao = () => ITENS_PADRAO_RECEB.map((t) => ({ texto: t, ok: true }))
export const itensDevolucaoPadrao = () => ITENS_PADRAO_DEVOL.map((t) => ({ texto: t, ok: true }))

export function EditorChecklistLoc({
  titulo,
  itens,
  aoMudar,
}: {
  titulo: string
  itens: ItemCheckLoc[]
  aoMudar: (novos: ItemCheckLoc[]) => void
}) {
  const [aberto, setAberto] = useState(false)

  const setItem = (i: number, patch: Partial<ItemCheckLoc>) => {
    const novos = itens.map((it, idx) => (idx === i ? { ...it, ...patch } : it))
    aoMudar(novos)
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-white/95">
      <button
        type="button"
        onClick={() => setAberto((a) => !a)}
        aria-expanded={aberto}
        className="flex w-full items-center justify-between px-3 py-2.5 text-left text-sm font-medium text-slate-800 min-h-11"
      >
        <span>
          {titulo}{' '}
          <span className="text-slate-500">
            ({itens.filter((i) => i.ok).length}/{itens.length} conformes)
          </span>
        </span>
        <span aria-hidden>{aberto ? '▲' : '▼'}</span>
      </button>
      {aberto && (
        <div className="space-y-2 border-t border-slate-200 px-3 py-3">
          {itens.map((it, i) => (
            <div key={i} className="flex flex-col gap-1 rounded-md border border-slate-100 p-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm text-slate-700">{it.texto}</span>
                <label className="flex shrink-0 items-center gap-1 text-xs text-slate-600">
                  <input
                    type="checkbox"
                    checked={it.ok}
                    onChange={(e) => setItem(i, { ok: e.target.checked })}
                    className="h-5 w-5"
                  />
                  Conforme
                </label>
              </div>
              {!it.ok && (
                <input
                  className={inputCls}
                  placeholder="Observação da não conformidade (opcional)"
                  value={it.obs ?? ''}
                  onChange={(e) => setItem(i, { obs: e.target.value })}
                  aria-label={`Observação do item ${i + 1}`}
                />
              )}
            </div>
          ))}
        </div>
      )}
      <span className="sr-only">{titulo} — checklist</span>
      <Rotulo>
        <span className="sr-only">Checklist {titulo}</span>
      </Rotulo>
    </div>
  )
}
