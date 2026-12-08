// Checklists individuais por ativo (PARTE 1, item 2) — aplica modelos NR
// (gravados no banco) ou checklist livre, salva em equip_checklists_ativo
// e lista o histórico de checklists do ativo.

import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { CartaoEquip, Rotulo, dataHoraBR, inputCls, Vazio } from '@/components/equipamentos/uiEquip'
import {
  listarChecklistsAtivo,
  criarChecklistAtivo,
  removerChecklistAtivo,
  modelosParaAtivo,
  itensDeModelo,
} from '@/services/checklistsAtivo'
import type {
  Ativo,
  ChecklistAtivo,
  ModeloChecklist,
  RespostaChecklistAtivo,
} from '@/types/equipamentos'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/hooks/use-toast'

export function ChecklistsAtivo({ ativo }: { ativo: Ativo }) {
  const { usuario } = useAuth()
  const { toast } = useToast()
  const [modelos, setModelos] = useState<ModeloChecklist[]>([])
  const [checklists, setChecklists] = useState<ChecklistAtivo[]>([])
  const [modeloId, setModeloId] = useState('')
  const [nomeLivre, setNomeLivre] = useState('')
  const [itens, setItens] = useState<RespostaChecklistAtivo[]>([])
  const [carregando, setCarregando] = useState(false)
  const [processando, setProcessando] = useState(false)

  async function recarregar() {
    try {
      setChecklists(await listarChecklistsAtivo(ativo.id))
    } catch {
      setChecklists([])
    }
  }

  useEffect(() => {
    if (!ativo?.id) return
    setCarregando(true)
    Promise.all([modelosParaAtivo(ativo), recarregar()])
      .then(([ms]) => setModelos(ms))
      .catch(() => setModelos([]))
      .finally(() => setCarregando(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ativo?.id])

  function escolherModelo(id: string) {
    setModeloId(id)
    const m = modelos.find((x) => x.id === id)
    setItens(m ? itensDeModelo(m) : [])
  }

  function setItem(i: number, patch: Partial<RespostaChecklistAtivo>) {
    setItens((prev) => prev.map((it, idx) => (idx === i ? { ...it, ...patch } : it)))
  }

  async function salvar() {
    const modelo = modelos.find((m) => m.id === modeloId)
    const nome = modelo?.nome || nomeLivre.trim()
    if (!nome) {
      toast({ title: 'Escolha um modelo NR ou dê um nome ao checklist.', variant: 'destructive' })
      return
    }
    if (itens.length === 0) {
      toast({ title: 'O checklist está sem itens.', variant: 'destructive' })
      return
    }
    setProcessando(true)
    try {
      await criarChecklistAtivo({
        ativo: ativo.id,
        nome,
        norma: modelo?.nome || nome,
        itens,
        criado_por: usuario?.id || '',
      })
      toast({ title: 'Checklist salvo no ativo.' })
      setModeloId('')
      setNomeLivre('')
      setItens([])
      await recarregar()
    } catch (e) {
      toast({
        title: 'Erro ao salvar checklist.',
        description: (e as Error).message,
        variant: 'destructive',
      })
    } finally {
      setProcessando(false)
    }
  }

  async function remover(id: string) {
    try {
      await removerChecklistAtivo(id)
      toast({ title: 'Checklist removido.' })
      await recarregar()
    } catch (e) {
      toast({
        title: 'Erro ao remover.',
        description: (e as Error).message,
        variant: 'destructive',
      })
    }
  }

  const okCount = itens.filter((i) => i.ok).length

  return (
    <CartaoEquip className="space-y-3">
      <h3 className="font-semibold text-slate-800">Checklists do ativo (NR)</h3>

      {/* Aplicar novo checklist */}
      <div className="grid gap-2 sm:grid-cols-2">
        <div>
          <Rotulo htmlFor="ck-modelo">Modelo NR</Rotulo>
          <select
            id="ck-modelo"
            className={inputCls}
            value={modeloId}
            onChange={(e) => escolherModelo(e.target.value)}
          >
            <option value="">—</option>
            {modelos.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nome}
                {m.aplicavel_classe ? ` (classe ${m.aplicavel_classe})` : ''}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Rotulo htmlFor="ck-nome">Ou checklist livre (nome)</Rotulo>
          <input
            id="ck-nome"
            className={inputCls}
            value={nomeLivre}
            onChange={(e) => setNomeLivre(e.target.value)}
            placeholder="Ex.: Inspeção mensal específica"
            autoComplete="off"
          />
        </div>
      </div>

      {itens.length > 0 && (
        <div className="space-y-1.5">
          {itens.map((it, i) => (
            <div
              key={i}
              className="flex flex-col gap-1.5 rounded-lg border border-slate-200 bg-slate-50 p-2 sm:flex-row sm:items-center"
            >
              <span className="flex-1 text-sm text-slate-700">{it.texto}</span>
              <div className="flex items-center gap-2">
                <label className="flex items-center gap-1 text-xs font-medium">
                  <input
                    type="checkbox"
                    className="h-5 w-5 accent-emerald-600"
                    checked={it.ok}
                    onChange={(e) => setItem(i, { ok: e.target.checked })}
                  />
                  OK
                </label>
                <input
                  className={inputCls + ' w-full sm:w-48'}
                  value={it.obs}
                  onChange={(e) => setItem(i, { obs: e.target.value })}
                  placeholder="Obs."
                  aria-label={`Observação do item: ${it.texto}`}
                  autoComplete="off"
                />
              </div>
            </div>
          ))}
          <p className="text-xs text-slate-500">
            {okCount}/{itens.length} itens conformes
          </p>
          <div className="flex justify-end gap-2">
            <Button
              variant="ghost"
              size="sm"
              className="min-h-11"
              onClick={() => {
                setItens([])
                setModeloId('')
              }}
            >
              Descartar
            </Button>
            <Button size="sm" className="min-h-11" disabled={processando} onClick={salvar}>
              {processando ? 'Salvando…' : 'Salvar checklist'}
            </Button>
          </div>
        </div>
      )}

      {/* Histórico de checklists */}
      <div>
        <h4 className="mb-1.5 text-sm font-semibold text-slate-700">Checklists aplicados</h4>
        {carregando ? (
          <p className="text-sm text-slate-500">Carregando…</p>
        ) : checklists.length === 0 ? (
          <Vazio>Nenhum checklist aplicado a este ativo ainda.</Vazio>
        ) : (
          <ol className="space-y-1.5">
            {checklists.map((ck) => {
              const arr = Array.isArray(ck.itens) ? ck.itens : []
              const oks = arr.filter((i) => i.ok).length
              return (
                <li
                  key={ck.id}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-slate-800">{ck.nome}</span>
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">
                        {oks}/{arr.length} OK
                      </span>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="min-h-9 text-red-600"
                        aria-label={'Remover checklist ' + ck.nome}
                        onClick={() => remover(ck.id)}
                      >
                        Remover
                      </Button>
                    </div>
                  </div>
                  <ul className="mt-1 space-y-0.5 text-xs text-slate-600">
                    {arr.map((i, idx) => (
                      <li key={idx}>
                        {i.ok ? '✓' : '✗'} {i.texto}
                        {i.obs ? ` — ${i.obs}` : ''}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-0.5 text-[11px] text-slate-400">{dataHoraBR(ck.created)}</p>
                </li>
              )
            })}
          </ol>
        )}
      </div>
    </CartaoEquip>
  )
}
