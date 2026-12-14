/** Diálogo de edição das metas de SST do dashboard.
 *  Um formulário por ano/obra — obra vazia = meta geral do ano.
 *  Campos opcionais: deixe em branco para o KPI ficar sem meta. */
import { useEffect, useState } from 'react'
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
import { salvarMetaSst, type MetaSst } from '@/services/metasSst'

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
  obraId: string
  nomeObra: string
  metaAtual: MetaSst | null
  aoSalvar: () => void
}

export default function DialogMetasSst({
  aberto,
  onOpenChange,
  ano,
  obraId,
  nomeObra,
  metaAtual,
  aoSalvar,
}: Props) {
  const [form, setForm] = useState<MetaForm>(BRANCO)
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (aberto) setForm(formDeMeta(metaAtual))
  }, [aberto, metaAtual])

  const numeroDe = (v: string, decimais: boolean): number | null => {
    const txt = v.replace(',', '.').trim()
    if (txt === '') return null
    const n = Number(txt)
    if (!Number.isFinite(n) || n < 0) return null
    if (!decimais) return Math.round(n)
    return Math.round(n * 100) / 100
  }

  const salvar = async () => {
    setSalvando(true)
    try {
      await salvarMetaSst({
        ano: Number(ano),
        obra: obraId === 'todas' ? '' : obraId,
        meta_tf: numeroDe(form.meta_tf, true),
        meta_tg: numeroDe(form.meta_tg, true),
        meta_ocorrencias: numeroDe(form.meta_ocorrencias, false),
        meta_dias_perdidos: numeroDe(form.meta_dias_perdidos, false),
        meta_inspecoes: numeroDe(form.meta_inspecoes, false),
        meta_dds: numeroDe(form.meta_dds, false),
        meta_treinamentos: numeroDe(form.meta_treinamentos, false),
      })
      toast({ title: 'Metas salvas', description: `Metas de SST de ${ano} atualizadas.` })
      onOpenChange(false)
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

  const inputCls =
    'min-h-11 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-base text-slate-900'

  return (
    <Dialog open={aberto} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Metas de SST — {ano}</DialogTitle>
          <DialogDescription>
            {obraId === 'todas'
              ? 'Metas gerais do ano, válidas quando não houver meta específica da obra.'
              : `Metas específicas da obra ${nomeObra}. Se uma obra não tiver metas, vale a geral do ano.`}{' '}
            Deixe em branco o KPI que não deve ter meta.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void salvar()
          }}
          className="grid gap-3"
        >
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
          <DialogFooter className="mt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={salvando}>
              {salvando ? 'Salvando…' : 'Salvar metas'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
