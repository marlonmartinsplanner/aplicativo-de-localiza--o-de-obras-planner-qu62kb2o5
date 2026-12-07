/** AbaPainelSst — Fase 3 SST: dashboard de KPIs do módulo Segurança do Trabalho
 *  e caixa centralizada de pendências com alertas de vencimento 7/15/30 dias
 *  (ASO, treinamento, CA de EPI, documentos da obra, CAT). Layout de cartões
 *  no padrão do Painel do módulo Qualidade. */
import { useEffect, useMemo, useState } from 'react'
import { toast } from '@/hooks/use-toast'
import { listarObras } from '@/services/obras'
import {
  listarColaboradoresSst,
  listarEntregas,
  listarCatalogo,
  listarDdsSst,
  statusAptidao,
  diasAte,
} from '@/services/seguranca'
import type { CatalogoEpi, DdsSst, EntregaEpi } from '@/types/seguranca'
import type {
  Treinamento,
  TurmaTreinamento,
  Aso,
  Ocorrencia,
  ItemDocLegal,
} from '@/types/seguranca3'
import {
  listarTreinamentos,
  listarTurmas,
  listarAsos,
  listarOcorrencias,
  listarDocs,
  hojeISO,
  dataBR,
  diasRestantes,
} from '@/services/seguranca3'
import { itensPresencaDe } from '@/services/seguranca3'
import { validadeDaTurma } from './AbaTreinamentos'
import type { KpiAlerta } from '@/types/seguranca3'
import { CartaoEquip, Carregando, Vazio } from './uiSst'
import { AZUL_SST, VERMELHO_SST, VERDE_SST, AMBAR_SST } from './uiSst'

interface IndicadorProps {
  titulo: string
  valor: string
  destaque?: 'azul' | 'vermelho' | 'verde' | 'ambar' | 'neutro'
  ajuda?: string
}

function Indicador({ titulo, valor, destaque = 'neutro', ajuda }: IndicadorProps) {
  const cor = {
    azul: { backgroundColor: AZUL_SST, color: '#fff' },
    vermelho: { backgroundColor: VERMELHO_SST, color: '#fff' },
    verde: { backgroundColor: VERDE_SST, color: '#fff' },
    ambar: { backgroundColor: AMBAR_SST, color: '#fff' },
    neutro: { backgroundColor: '#fff', color: '#0f172a' },
  }[destaque]
  return (
    <div className="rounded-xl border border-slate-200 p-4 shadow-sm" style={cor}>
      <p className="text-xs font-medium uppercase tracking-wide opacity-80">{titulo}</p>
      <p
        className="mt-1 text-2xl font-bold leading-tight"
        style={{ fontFamily: '"Barlow Condensed", sans-serif' }}
      >
        {valor}
      </p>
      {ajuda && <p className="mt-0.5 text-[11px] opacity-75">{ajuda}</p>}
    </div>
  )
}

function Barras({
  dados,
  cor = AZUL_SST,
}: {
  dados: { m: string; total: number }[]
  cor?: string
}) {
  const max = Math.max(1, ...dados.map((d) => d.total))
  return (
    <div className="space-y-1.5" role="img" aria-label="Gráfico de barras">
      {dados.map((d) => (
        <div key={d.m} className="flex items-center gap-2">
          <span className="w-40 shrink-0 truncate text-xs text-slate-600">{d.m}</span>
          <div className="h-5 flex-1 rounded bg-slate-100">
            <div
              className="h-5 rounded transition-all"
              style={{
                width: `${(d.total / max) * 100}%`,
                backgroundColor: cor,
                minWidth: d.total > 0 ? '6px' : 0,
              }}
            />
          </div>
          <span className="w-6 text-right text-xs font-semibold text-slate-700">{d.total}</span>
        </div>
      ))}
    </div>
  )
}

const CLS_JANELA: Record<number, string> = {
  7: 'border-red-300 bg-red-100 text-red-800',
  15: 'border-amber-300 bg-amber-100 text-amber-800',
  30: 'border-sky-300 bg-sky-100 text-sky-800',
}

export default function AbaPainelSst() {
  const [carregando, setCarregando] = useState(true)
  const [colabs, setColabs] = useState<
    ReturnType<typeof listarColaboradoresSst> extends Promise<infer U> ? U : never
  >([])
  const [entregas, setEntregas] = useState<EntregaEpi[]>([])
  const [catalogo, setCatalogo] = useState<CatalogoEpi[]>([])
  const [dds, setDds] = useState<DdsSst[]>([])
  const [treins, setTreins] = useState<Treinamento[]>([])
  const [turmas, setTurmas] = useState<TurmaTreinamento[]>([])
  const [asos, setAsos] = useState<Aso[]>([])
  const [ocorrencias, setOcorrencias] = useState<Ocorrencia[]>([])
  const [docs, setDocs] = useState<ItemDocLegal[]>([])
  const [obras, setObras] = useState<{ id: string; nome: string }[]>([])

  useEffect(() => {
    void (async () => {
      setCarregando(true)
      try {
        const [cs, en, cat, dd, tr, tu, as, oc, dc, ob] = await Promise.all([
          listarColaboradoresSst(),
          listarEntregas(),
          listarCatalogo(),
          listarDdsSst(),
          listarTreinamentos(),
          listarTurmas(),
          listarAsos(),
          listarOcorrencias(),
          listarDocs(),
          listarObras(),
        ])
        setColabs(cs)
        setEntregas(en)
        setCatalogo(cat)
        setDds(dd)
        setTreins(tr)
        setTurmas(tu)
        setAsos(as)
        setOcorrencias(oc)
        setDocs(dc)
        setObras(ob.map((o) => ({ id: o.id, nome: o.nome })))
      } catch (e) {
        toast({
          title: 'Erro ao carregar o painel SST',
          description: String((e as Error).message || e),
          variant: 'destructive',
        })
      } finally {
        setCarregando(false)
      }
    })()
  }, [])

  // % aptos — reusa o semáforo (statusAptidao) da AbaColaboradores
  const pctAptos = useMemo(() => {
    if (colabs.length === 0) return 0
    const ativos = colabs.filter((c) => c.situacao === 'Ativo')
    if (ativos.length === 0) return 0
    const entregasAtivas = entregas.filter((e) => e.status === 'Ativa')
    const aptos = ativos.filter((c) => statusAptidao(c, { entregasAtivas }).nivel === 'apto').length
    return Math.round((aptos / ativos.length) * 100)
  }, [colabs, entregas])

  // % dias com DDS (últimos 90 dias por obra — média geral)
  const pctDds = useMemo(() => {
    if (obras.length === 0) return 0
    const limite = new Date(Date.now() - 90 * 86_400_000).toISOString().slice(0, 10)
    const ddsRecentes = dds.filter((d) => d.data >= limite && !d.cancelado)
    const diasPorObra = new Map<string, Set<string>>()
    for (const d of ddsRecentes) {
      const obraId = typeof d.obra === 'object' ? d.obra?.id || '' : d.obra
      if (!obraId) continue
      if (!diasPorObra.has(obraId)) diasPorObra.set(obraId, new Set())
      diasPorObra.get(obraId)!.add(d.data)
    }
    if (diasPorObra.size === 0) return 0
    const totalDiasUteis = 66 // ~22 dias úteis × 3 meses
    let soma = 0
    for (const dias of diasPorObra.values()) {
      soma += Math.min(100, Math.round((dias.size / totalDiasUteis) * 100))
    }
    return Math.round(soma / diasPorObra.size)
  }, [dds, obras])

  const porTipo = useMemo(() => {
    const t: Record<string, number> = {}
    for (const o of ocorrencias) t[o.tipo] = (t[o.tipo] || 0) + 1
    const rotulos: Record<string, string> = {
      quase_acidente: 'Quase-acidente',
      incidente: 'Incidente',
      acidente_sem_afastamento: 'Acidente s/ afastamento',
      acidente_com_afastamento: 'Acidente c/ afastamento',
      doenca_ocupacional: 'Doença ocupacional',
    }
    return Object.keys(rotulos).map((k) => ({ m: rotulos[k], total: t[k] || 0 }))
  }, [ocorrencias])

  const docsEmDia = useMemo(() => {
    if (docs.length === 0) return { pct: 0, ok: 0, total: 0 }
    const ok = docs.filter((d) => {
      const dias = diasRestantes(d.vencimento)
      return Number.isFinite(dias) && dias >= 0
    }).length
    return { pct: Math.round((ok / docs.length) * 100), ok, total: docs.length }
  }, [docs])

  const acidentesAfast = ocorrencias.filter((o) => o.tipo === 'acidente_com_afastamento').length
  const quaseAcidentes = ocorrencias.filter((o) => o.tipo === 'quase_acidente').length

  // ---------- Caixa de pendências: janelas 7 / 15 / 30 dias ----------
  const alertas = useMemo<KpiAlerta[]>(() => {
    const lista: KpiAlerta[] = []
    const janelaDe = (dias: number): 7 | 15 | 30 => (dias <= 7 ? 7 : dias <= 15 ? 15 : 30)

    // ASOs dos colaboradores
    for (const c of colabs) {
      if (c.situacao !== 'Ativo') continue
      const dias = diasAte(c.aso_validade)
      if (dias !== null && dias >= 0 && dias <= 30)
        lista.push({
          tipo: 'aso',
          mensagem: `ASO de ${c.nome} vence em ${dias}d (${dataBR(c.aso_validade)})`,
          janela: janelaDe(dias),
          colaborador: c.nome,
        })
    }

    // Treinamentos — validade da última turma concluída por colaborador
    const validadePorColab = new Map<string, string>()
    for (const tu of turmas) {
      if (!tu.concluida) continue
      const per = treins.find((t) => t.id === tu.treinamento)
      const val = validadeDaTurma(tu, per?.periodicidadeMeses || 0)
      const presencas = itensPresencaDe(tu).filter((p) => p.status !== 'falta')
      for (const p of presencas) {
        const id = p.colaborador
        if (!id) continue
        const atual = validadePorColab.get(id)
        if (!atual || val > atual) validadePorColab.set(id, val)
      }
    }
    for (const c of colabs) {
      if (c.situacao !== 'Ativo') continue
      const val = validadePorColab.get(c.id) || c.treinamento_validade
      if (!val) continue
      const dias = diasAte(val)
      if (dias !== null && dias >= 0 && dias <= 30)
        lista.push({
          tipo: 'treinamento',
          mensagem: `Treinamento de ${c.nome} vence em ${dias}d (${dataBR(val)})`,
          janela: janelaDe(dias),
          colaborador: c.nome,
        })
    }

    // CA de EPI
    for (const cat of catalogo) {
      const dias = diasAte(cat.ca_validade)
      if (dias !== null && dias >= 0 && dias <= 30)
        lista.push({
          tipo: 'ca',
          mensagem: `CA ${cat.ca} (${cat.descricao}) vence em ${dias}d`,
          janela: janelaDe(dias),
        })
    }

    // Documentos da obra
    for (const d of docs) {
      const dias = diasRestantes(d.vencimento)
      if (Number.isFinite(dias) && dias >= 0 && dias <= 30) {
        const obraNome = typeof d.obra === 'object' ? d.obra?.nome || '' : ''
        lista.push({
          tipo: 'documento',
          mensagem: `${d.documento} — ${obraNome} vence em ${dias}d`,
          janela: janelaDe(dias),
          obra: obraNome,
        })
      }
    }
    return lista.sort((a, b) => a.janela - b.janela)
  }, [colabs, turmas, treins, catalogo, docs])

  if (carregando) return <Carregando />

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Indicador
          titulo="Colaboradores aptos"
          valor={`${pctAptos}%`}
          destaque={pctAptos >= 90 ? 'verde' : pctAptos >= 70 ? 'ambar' : 'vermelho'}
          ajuda={`${colabs.filter((c) => c.situacao === 'Ativo').length} ativos`}
        />
        <Indicador
          titulo="Dias com DDS (90d)"
          valor={`${pctDds}%`}
          destaque={pctDds >= 80 ? 'verde' : 'ambar'}
          ajuda={`${dds.length} DDS registrados`}
        />
        <Indicador
          titulo="Acidentes c/ afastamento"
          valor={String(acidentesAfast)}
          destaque={acidentesAfast > 0 ? 'vermelho' : 'verde'}
          ajuda={`${quaseAcidentes} quase-acidentes notificados`}
        />
        <Indicador
          titulo="Documentos da obra em dia"
          valor={`${docsEmDia.pct}%`}
          destaque={docsEmDia.pct >= 90 ? 'verde' : 'ambar'}
          ajuda={`${docsEmDia.ok} de ${docsEmDia.total} válidos`}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <CartaoEquip titulo="Ocorrências por tipo">
          <Barras dados={porTipo} />
        </CartaoEquip>

        <CartaoEquip titulo="Caixa de pendências — vencimentos 7 / 15 / 30 dias">
          {alertas.length === 0 ? (
            <Vazio>Nenhuma pendência nos próximos 30 dias. 👍</Vazio>
          ) : (
            <ul className="max-h-72 space-y-1.5 overflow-y-auto">
              {alertas.map((a, i) => (
                <li
                  key={i}
                  className={
                    'flex flex-wrap items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium ' +
                    CLS_JANELA[a.janela]
                  }
                >
                  <span className="rounded bg-white/70 px-1.5 py-0.5 text-[10px] font-bold uppercase">
                    {a.janela}d
                  </span>
                  <span className="rounded bg-white/70 px-1.5 py-0.5 text-[10px] font-semibold uppercase">
                    {a.tipo === 'aso'
                      ? 'ASO'
                      : a.tipo === 'treinamento'
                        ? 'Treinamento'
                        : a.tipo === 'ca'
                          ? 'CA'
                          : a.tipo === 'cat'
                            ? 'CAT'
                            : 'Documento'}
                  </span>
                  {a.mensagem}
                </li>
              ))}
            </ul>
          )}
        </CartaoEquip>
      </div>

      <CartaoEquip titulo="Resumo do módulo">
        <div className="grid grid-cols-2 gap-3 text-sm lg:grid-cols-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Treinamentos cadastrados
            </p>
            <p className="text-lg font-bold text-slate-800">{treins.length}</p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Turmas concluídas
            </p>
            <p className="text-lg font-bold text-slate-800">
              {turmas.filter((t) => t.concluida).length}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              ASOs registrados
            </p>
            <p className="text-lg font-bold text-slate-800">{asos.length}</p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Ocorrências registradas
            </p>
            <p className="text-lg font-bold text-slate-800">{ocorrencias.length}</p>
          </div>
        </div>
      </CartaoEquip>

      <p className="text-right text-[10px] text-slate-400">
        Atualizado em {hojeISO()} — dados em tempo real das coleções SST.
      </p>
    </div>
  )
}
