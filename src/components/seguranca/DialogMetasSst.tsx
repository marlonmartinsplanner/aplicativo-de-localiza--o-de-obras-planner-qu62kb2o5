/** Diálogo de edição das metas de SST do dashboard.
 *  Um formulário por ano/obra — "Geral (todas as obras)" = meta do ano sem
 *  obra (obra vazia), válida para as obras que não têm meta própria.
 *  Campos opcionais: deixe em branco para o KPI ficar sem meta. */
import { useEffect, useMemo, useState } from 'react'
import { toast } from '@/hooks/use-toast'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { salvarMetaSst, type MetaSst, type DadosMetaSst } from '@/services/metasSst'
import pb from '@/lib/pocketbase/client'

export interface MetaForm {
  meta_tf: string
  meta_tg: string
  meta_ocorrencias: string
  meta_dias_perdidos: string
  meta_inspecoes: string
  meta_dds: string
  meta_treinamentos: string
}

const CAMPOS: { campo: keyof MetaForm; rotulo: string; decimais: boolean; dica: string }[] = [
  {
    campo: 'meta_tf',
    rotulo: 'Meta TF (Taxa de Frequência)',
    decimais: true,
    dica: 'Acidentes c/ afastamento × 1.000.000 ÷ homem-hora — menor é melhor',
  },
  {
    campo: 'meta_tg',
    rotulo: 'Meta TG (Taxa de Gravidade)',
    decimais: true,
    dica: 'Dias perdidos × 1.000.000 ÷ homem-hora — menor é melhor',
  },
  {
    campo: 'meta_ocorrencias',
    rotulo: 'Meta de ocorrências no período',
    decimais: false,
    dica: 'Contagem total — menor é melhor',
  },
  {
    campo: 'meta_dias_perdidos',
    rotulo: 'Meta de dias perdidos',
    decimais: false,
    dica: 'Soma no período — menor é melhor',
  },
  {
    campo: 'meta_inspecoes',
    rotulo: 'Meta de inspeções de canteiro',
    decimais: false,
    dica: 'Quantidade no período — maior é melhor',
  },
  {
    campo: 'meta_dds',
    rotulo: 'Meta de DDS realizados',
    decimais: false,
    dica: 'Quantidade no período — maior é melhor',
  },
  {
    campo: 'meta_treinamentos',
    rotulo: 'Meta de treinamentos (turmas)',
    decimais: false,
    dica: 'Quantidade no período — maior é melhor',
  },
]

const BRANCO: MetaForm = {
  meta_tf: '',
  meta_tg: '',
  meta_ocorrencias: '',
  meta_dias_perdidos: '',
  meta_inspecoes: '',
  meta_dds: '',
  meta_treinamentos: '',
}

/** Preenche o formulário a partir do registro de meta aplicável (ou em branco). */
export function formDeMeta(meta: MetaSst | null): MetaForm {
  if (!meta) return { ...BRANCO }
  return {
    meta_tf: meta.meta_tf == null ? '' : String(meta.meta_tf),
    meta_tg: meta.meta_tg == null ? '' : String(meta.meta_tg),
    meta_ocorrencias: meta.meta_ocorrencias == null ? '' : String(meta.meta_ocorrencias),
    meta_dias_perdidos: meta.meta_dias_perdidos == null ? '' : String(meta.meta_dias_perdidos),
    meta_inspecoes: meta.meta_inspecoes == null ? '' : String(meta.meta_inspecoes),
    meta_dds: meta.meta_dds == null ? '' : String(meta.meta_dds),
    meta_treinamentos: meta.meta_treinamentos == null ? '' : String(meta.meta_treinamentos),
  }
}

interface Props {
  aberto: boolean
  onOpenChange: (v: boolean) => void
  ano: string
  /** Todas as obras cadastradas (mesma fonte do filtro do dashboard). */
  obras: { id: string; nome: string }[]
  /** Metas do ano já carregadas (geral + por obra) — alimenta o formulário. */
  metas: MetaSst[]
  aoSalvar: () => void
}

export default function DialogMetasSst({
  aberto,
  onOpenChange,
  ano,
  obras,
  metas,
  aoSalvar,
}: Props) {
  const [obraSel, setObraSel] = useState<string>('') // '' = meta geral do ano
  const [form, setForm] = useState<MetaForm>(BRANCO)
  const [salvando, setSalvando] = useState(false)

  const doAno = useMemo(() => metas.filter((m) => Number(m.ano) === Number(ano)), [metas, ano])
  const metaGeral = useMemo(() => doAno.find((m) => !m.obra) || null, [doAno])
  const metaDaObra = useMemo(
    () => (obraSel ? doAno.find((m) => m.obra === obraSel) || null : null),
    [doAno, obraSel],
  )
  const obrasComMeta = useMemo(() => doAno.filter((m) => m.obra).map((m) => m.obra), [doAno])
  const nomeObraSel = obras.find((o) => o.id === obraSel)?.nome || 'Obra'

  // Ao abrir (ou trocar de obra/ano), carrega as metas gravadas daquele alvo.
  useEffect(() => {
    if (!aberto) return
    setObraSel('')
  }, [aberto])

  useEffect(() => {
    setForm(formDeMeta(obraSel ? metaDaObra : metaGeral))
  }, [obraSel, metaDaObra, metaGeral])

  const numeroDe = (v: string, decimais: boolean): number | null => {
    const txt = v.replace(',', '.').trim()
    if (txt === '') return null
    const n = Number(txt)
    if (!Number.isFinite(n) || n < 0) return null
    if (!decimais) return Math.round(n)
    return Math.round(n * 100) / 100
  }

  const corpoDe = (): DadosMetaSst => ({
    ano: Number(ano),
    obra: obraSel, // '' = geral; upsert ano+obra em salvarMetaSst cuida do resto
    meta_tf: numeroDe(form.meta_tf, true),
    meta_tg: numeroDe(form.meta_tg, true),
    meta_ocorrencias: numeroDe(form.meta_ocorrencias, false),
    meta_dias_perdidos: numeroDe(form.meta_dias_perdidos, false),
    meta_inspecoes: numeroDe(form.meta_inspecoes, false),
    meta_dds: numeroDe(form.meta_dds, false),
    meta_treinamentos: numeroDe(form.meta_treinamentos, false),
  })

  const salvar = async () => {
    setSalvando(true)
    try {
      await salvarMetaSst(corpoDe())
      toast({
        title: 'Metas salvas',
        description: obraSel
          ? `Metas de SST de ${ano} da obra ${nomeObraSel} atualizadas.`
          : `Metas gerais de SST de ${ano} atualizadas.`,
      })
      aoSalvar()
    } catch (e) {
      toast({
        title: 'Erro ao salvar as metas',
        description: String((e as Error).message || e),
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }

  const remover = async () => {
    const alvo = obraSel ? metaDaObra : metaGeral
    if (!alvo) return
    if (!window.confirm('Remover as metas deste alvo? A obra volta a usar a meta geral do ano.'))
      return
    setSalvando(true)
    try {
      await pb.collection('sst_metas').delete(alvo.id)
      toast({
        title: 'Metas removidas',
        description: obraSel
          ? `Metas da obra ${nomeObraSel} removidas — volta a valer a meta geral de ${ano}.`
          : `Metas gerais de ${ano} removidas — os cartões ficam sem meta.`,
      })
      aoSalvar()
    } catch (e) {
      toast({
        title: 'Erro ao remover as metas',
        description: String((e as Error).message || e),
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }

  const inputCls =
    'min-h-11 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-base text-slate-900'

  return (
    <Dialog open={aberto} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Metas de SST — {ano}</DialogTitle>
          <DialogDescription>
            Escolha o alvo: a meta geral do ano (vale quando a obra não tem meta própria) ou uma
            obra específica. Deixe em branco o KPI que não deve ter meta.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void salvar()
          }}
          className="grid gap-3"
        >
          <div className="grid gap-1">
            <Label htmlFor="metas-obra">Editar metas de</Label>
            <select
              id="metas-obra"
              value={obraSel}
              onChange={(e) => setObraSel(e.target.value)}
              className={inputCls}
            >
              <option value="">Geral (todas as obras)</option>
              {obras.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.nome}
                  {obrasComMeta.includes(o.id) ? ' ★' : ''}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-slate-500">
              {obraSel
                ? `Editando as metas da obra ${nomeObraSel} em ${ano}.`
                : `Editando a meta geral de ${ano} — vale para as obras sem meta própria.`}{' '}
              {obrasComMeta.length > 0
                ? `★ = já tem metas próprias em ${ano} (${obrasComMeta.length} obra(s)).`
                : `Nenhuma obra tem metas próprias em ${ano}.`}
            </p>
          </div>
          <p className="rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-600">
            {obraSel ? (
              <>
                <span className="font-semibold">Obra: {nomeObraSel}</span> — se um campo ficar em
                branco, o KPI da obra fica sem meta (a geral só vale para os KPIs que a obra não
                define).
              </>
            ) : (
              <>
                <span className="font-semibold">Geral (todas as obras)</span> — usada por qualquer
                obra que não tenha metas específicas.
              </>
            )}
          </p>
          {CAMPOS.map((c) => (
            <div key={c.campo} className="grid gap-1">
              <Label htmlFor={`meta-${c.campo}`}>{c.rotulo}</Label>
              <input
                id={`meta-${c.campo}`}
                type="number"
                inputMode="decimal"
                step={c.decimais ? '0.01' : '1'}
                min="0"
                value={form[c.campo]}
                onChange={(e) => setForm((f) => ({ ...f, [c.campo]: e.target.value }))}
                className={inputCls}
                placeholder="Sem meta"
              />
              <p className="text-[11px] text-slate-500">{c.dica}</p>
            </div>
          ))}
          <DialogFooter className="mt-2 gap-2 sm:gap-0">
            <div className="flex w-full flex-col gap-2 sm:flex-row sm:justify-between">
              <Button
                type="button"
                variant="outline"
                onClick={() => void remover()}
                disabled={salvando}
                className="border-red-300 text-red-700 hover:bg-red-50"
              >
                Remover metas deste alvo
              </Button>
              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={salvando}>
                  {salvando ? 'Salvando…' : 'Salvar metas'}
                </Button>
              </div>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
