/** AbaDashboard — SST: painel VISUAL de indicadores (complemento da AbaIndicadores).
 *  Somente LEITURA (sem migração): usa os mesmos services/coleções da AbaIndicadores —
 *  ocorrências (sst_fase3_ocorrencias, diasPerdidos como fonte primária da TG com
 *  fallback para atestados de afastamento), efetivo diário (homem-hora), DDS
 *  (sst_dds), inspeções de canteiro (sst_inspecao_canteiro) e treinamentos
 *  (sst_fase3_turmas). Gráficos com recharts (mesma biblioteca do Painel).
 *  PRIVACIDADE: só contagens e taxas — nenhum dado clínico ou nome de envolvido. */
import { useEffect, useMemo, useState } from 'react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
} from 'recharts'
import { toast } from '@/hooks/use-toast'
import { listarObras } from '@/services/obras'
import { listarDdsSst, listarEfetivo, itensDe } from '@/services/seguranca'
import { listarInspecoesCanteiro } from '@/services/seguranca2'
import {
  listarOcorrencias,
  listarAtestados,
  listarTurmas,
  itensPresencaDe,
  hojeISO,
} from '@/services/seguranca3'
import type { Ocorrencia, Atestado, TurmaTreinamento } from '@/types/seguranca3'
import type { DdsSst, EfetivoDiario } from '@/types/seguranca'
import type { InspecaoCanteiro } from '@/types/seguranca2'
import {
  CartaoEquip,
  Carregando,
  numeroBR,
  dataBR,
  AZUL_SST,
  VERMELHO_SST,
  VERDE_SST,
  AMBAR_SST,
} from './uiSst'
import { useAlcadas } from '@/contexts/AlcadasContext'
import { useAuth } from '@/contexts/AuthContext'
import type { Usuario } from '@/types'
import { podeGravar, ehMaster } from '@/lib/alcadas'
import { AssinaturaRascunho } from '@/components/AssinaturaRascunho'
import { CabecalhoImpressao } from '@/components/CabecalhoImpressao'
import { ImagemAssinaturaImpressa } from '@/components/ImagemAssinaturaImpressa'
import DialogMetasSst from './DialogMetasSst'
import { listarMetasSst, metaAplicavel, type MetaSst } from '@/services/metasSst'
import SecaoComparativoMetas from './ComparativoMetasObras'
import type { DadosComparativo } from '@/services/comparativoMetasSst'

const MESES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
]
const HH_FATOR = 1_000_000

/** id da obra de um registro (relação pode vir expandida ou como id cru). */
function idObra(r: { obra: unknown }): string {
  if (r.obra && typeof r.obra === 'object') return (r.obra as { id?: string }).id || ''
  return (r.obra as string) || ''
}

/** Status do KPI contra a meta. Menor é melhor (TF, TG, ocorrências, dias perdidos):
 *  verde se realizado ≤ meta, amarelo até 20% acima, vermelho acima disso.
 *  Maior é melhor (inspeções, DDS, treinamentos): verde se realizado ≥ meta,
 *  amarelo até 20% abaixo, vermelho abaixo. */
type StatusMeta = 'ok' | 'atencao' | 'critico'

function statusMeta(realizado: number, meta: number, menorEhMelhor: boolean): StatusMeta {
  if (meta <= 0) return realizado <= 0 ? 'ok' : 'critico'
  const desvio = ((realizado - meta) / meta) * 100
  if (menorEhMelhor) {
    if (realizado <= meta) return 'ok'
    return desvio <= 20 ? 'atencao' : 'critico'
  }
  if (realizado >= meta) return 'ok'
  return desvio >= -20 ? 'atencao' : 'critico'
}

const COR_STATUS: Record<StatusMeta, string> = {
  ok: VERDE_SST,
  atencao: AMBAR_SST,
  critico: VERMELHO_SST,
}

const ROTULO_STATUS: Record<StatusMeta, string> = {
  ok: 'Na meta',
  atencao: 'Atenção (até 20% fora)',
  critico: 'Fora da meta',
}

/** Rótulos curtos para a coluna Status da folha impressa. */
const ROTULO_FOLHA_STATUS: Record<StatusMeta, string> = {
  ok: '✔ Na meta',
  atencao: '⚠ Atenção',
  critico: '✖ Fora da meta',
}

const tooltipCls = {
  contentStyle: {
    background: '#0f172a',
    color: '#fff',
    border: 'none',
    borderRadius: 8,
    fontSize: 12,
  },
  labelStyle: { color: '#fff' },
  itemStyle: { color: '#e2e8f0' },
}

function Kpi({
  titulo,
  valor,
  realizado,
  formula,
  cor,
  meta,
  status,
  menorEhMelhor,
  anoMeta,
}: {
  titulo: string
  valor: string
  realizado: number
  formula: string
  cor?: string
  meta?: number | null
  status?: StatusMeta
  menorEhMelhor?: boolean
  anoMeta?: string
}) {
  const temMeta = meta != null && meta > 0
  const corStatus = status ? COR_STATUS[status] : null
  const pct = temMeta && meta! > 0 ? Math.max(2, Math.min(100, (realizado / meta!) * 100)) : null
  return (
    <div
      className="rounded-xl border border-slate-200 p-3 shadow-sm"
      style={cor ? { backgroundColor: cor, color: '#fff' } : { backgroundColor: '#fff' }}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium uppercase tracking-wide opacity-80">{titulo}</p>
        {status && (
          <span
            className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white print:border print:border-slate-400 print:bg-white print:text-slate-900"
            style={{ backgroundColor: corStatus! }}
            title={ROTULO_STATUS[status]}
          >
            {ROTULO_STATUS[status]}
          </span>
        )}
      </div>
      <p className="mt-1 text-2xl font-bold leading-tight">{valor}</p>
      {temMeta && (
        <p className="text-[11px] font-semibold opacity-95">
          Meta {anoMeta}: {numeroBR(meta!, meta! % 1 !== 0 ? 2 : 0)}
        </p>
      )}
      {temMeta && pct != null && (
        <div
          className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-black/15"
          role="img"
          aria-label={`Realizado ${valor} contra meta de ${numeroBR(meta!, 2)} — ${
            status ? ROTULO_STATUS[status] : 'sem status'
          }`}
        >
          <div
            className="h-full rounded-full"
            style={{ width: `${pct}%`, backgroundColor: corStatus || '#fff' }}
          />
        </div>
      )}
      <p className="mt-1 text-[11px] leading-snug opacity-80">{formula}</p>
      {temMeta && (
        <p className="text-[10px] opacity-70">
          {menorEhMelhor ? 'Menor é melhor' : 'Maior é melhor'} contra a meta
        </p>
      )}
    </div>
  )
}

export default function AbaDashboard() {
  const { nivel } = useAlcadas()
  // usuario.papel ('gerente') não existe no tipo Usuario do app — cast no
  // padrão de AbaDds/AbaOcorrencias até o tipo expor o papel.
  const { usuario } = useAuth() as { usuario?: (Usuario & { papel?: string }) | null }
  const podeAssinarImpressao = podeGravar(nivel('Segurança'))
  // Metas: visíveis para todos (leitura); salvar exige papel "gerente" do
  // usuário (masters Marlon/Carla já são gerentes — mig 0034) — mesma regra
  // da coleção sst_metas (mig 0041).
  const podeEditarMetas = !!usuario && (ehMaster(usuario.email) || usuario.papel === 'gerente')
  const [assinaturaRascunho, setAssinaturaRascunho] = useState('')
  const [carregando, setCarregando] = useState(true)
  const [mes, setMes] = useState<string>(String(new Date().getMonth() + 1).padStart(2, '0'))
  const [ano, setAno] = useState<string>(String(new Date().getFullYear()))
  const [obraId, setObraId] = useState<string>('todas')
  const [obras, setObras] = useState<{ id: string; nome: string }[]>([])
  const [ocorrencias, setOcorrencias] = useState<Ocorrencia[]>([])
  const [atestados, setAtestados] = useState<Atestado[]>([])
  const [efetivo, setEfetivo] = useState<EfetivoDiario[]>([])
  const [dds, setDds] = useState<DdsSst[]>([])
  const [inspecoes, setInspecoes] = useState<InspecaoCanteiro[]>([])
  const [turmas, setTurmas] = useState<TurmaTreinamento[]>([])
  const [metas, setMetas] = useState<MetaSst[]>([])
  const [dialogoMetas, setDialogoMetas] = useState(false)

  const carregarMetas = async (anoAlvo: number) => {
    try {
      const lista = await listarMetasSst(anoAlvo)
      setMetas(lista)
    } catch {
      setMetas([]) // sem metas cadastradas (ou sem acesso) — cartões ficam como estão
    }
  }

  useEffect(() => {
    void (async () => {
      setCarregando(true)
      try {
        const [ob, oc, at, ef, dd, ins, tu] = await Promise.all([
          listarObras(),
          listarOcorrencias(),
          listarAtestados(),
          listarEfetivo(),
          listarDdsSst(),
          listarInspecoesCanteiro(),
          listarTurmas(),
        ])
        setObras(ob.map((o) => ({ id: o.id, nome: o.nome })))
        setOcorrencias(oc)
        setAtestados(at)
        setEfetivo(ef)
        setDds(dd)
        setInspecoes(ins)
        setTurmas(tu)
        await carregarMetas(new Date().getFullYear())
      } catch (e) {
        toast({
          title: 'Erro ao carregar o dashboard',
          description: String((e as Error).message || e),
          variant: 'destructive',
        })
      } finally {
        setCarregando(false)
      }
    })()
  }, [])

  const anos = useMemo(() => {
    const atual = new Date().getFullYear()
    return Array.from({ length: 6 }, (_, i) => String(atual - i))
  }, [])

  // Metas seguem o ano filtrado (a troca de ano recarrega a lista de metas).
  useEffect(() => {
    void carregarMetas(Number(ano))
  }, [ano])

  const noPeriodo = useMemo(() => {
    const prefixo = mes === 'todos' ? ano : `${ano}-${mes}`
    return (iso?: string | null) => !!iso && iso.slice(0, prefixo.length) === prefixo
  }, [mes, ano])

  const naObra = useMemo(
    () => (r: { obra: unknown }) => obraId === 'todas' || idObra(r) === obraId,
    [obraId],
  )

  // ---------- Agregados do período ----------
  const agg = useMemo(() => {
    const oc = ocorrencias.filter((o) => noPeriodo(o.dataHora) && naObra(o))
    const acidentesAfast = oc.filter((o) => o.tipo === 'acidente_com_afastamento').length
    const diasOcorrencias = oc.reduce(
      (s, o) => s + (o.diasPerdidos == null ? 0 : o.diasPerdidos),
      0,
    )
    const algumaTemDias = oc.some((o) => o.diasPerdidos != null)
    const diasAtestados = atestados
      .filter((a) => a.tipo === 'afastamento' && noPeriodo(a.inicio) && naObra(a))
      .reduce((s, a) => s + (a.diasPerdidos || 0), 0)
    // Fonte primária: diasPerdidos da ocorrência; atestados SÓ quando nenhuma
    // ocorrência do período tem o campo preenchido (mesma regra da AbaIndicadores).
    const diasPerdidos = algumaTemDias ? diasOcorrencias : diasAtestados
    const fonteDias: 'ocorrencias' | 'atestados' | 'nenhuma' = algumaTemDias
      ? 'ocorrencias'
      : diasAtestados > 0
        ? 'atestados'
        : 'nenhuma'
    const homemHora = efetivo
      .filter((r) => noPeriodo(r.data) && naObra(r))
      .reduce(
        (s, r) =>
          s +
          itensDe(r).reduce(
            (acc, i) => acc + ((i.proprio || 0) + (i.terceiro || 0)) * (i.horas || 8),
            0,
          ),
        0,
      )
    const tf = homemHora > 0 ? (acidentesAfast * HH_FATOR) / homemHora : null
    const tg = homemHora > 0 ? (diasPerdidos * HH_FATOR) / homemHora : null
    const ddsRealizados = dds.filter((d) => !d.cancelado && noPeriodo(d.data) && naObra(d)).length
    const insp = inspecoes.filter((i) => noPeriodo(i.data) && naObra(i))
    let ncAbertas = 0
    for (const i of insp) {
      const itens = (i as unknown as { itens?: unknown }).itens
      const lista: { conforme?: boolean; verificado_em?: string }[] = Array.isArray(itens)
        ? (itens as { conforme?: boolean; verificado_em?: string }[])
        : (() => {
            try {
              return JSON.parse(String(itens || '[]'))
            } catch {
              return []
            }
          })()
      for (const it of lista) if (!it.conforme && !it.verificado_em) ncAbertas += 1
    }
    const turmasPeriodo = turmas.filter((t) => noPeriodo(t.inicio) && naObra(t))
    const participantes = turmasPeriodo.reduce((s, t) => s + itensPresencaDe(t).length, 0)
    return {
      totalOcorrencias: oc.length,
      acidentesAfast,
      diasPerdidos,
      fonteDias,
      homemHora,
      tf,
      tg,
      ddsRealizados,
      inspecoes: insp.length,
      ncAbertas,
      treinamentos: turmasPeriodo.length,
      participantes,
    }
  }, [ocorrencias, atestados, efetivo, dds, inspecoes, turmas, noPeriodo, naObra])

  // ---------- Comparativo de metas entre obras (mesmas fontes, sem obraId) ----------
  const dadosComparativo: DadosComparativo = useMemo(
    () => ({
      ano,
      mes,
      obraId,
      obras,
      ocorrencias,
      atestados,
      efetivo,
      dds,
      inspecoes,
      turmas,
      metas,
    }),
    [ano, mes, obraId, obras, ocorrencias, atestados, efetivo, dds, inspecoes, turmas, metas],
  )

  // ---------- Gráfico 1: evolução mensal do ano (ocorrências × dias perdidos) ----------
  const evolucao = useMemo(() => {
    return MESES.map((nome, i) => {
      const prefixo = `${ano}-${String(i + 1).padStart(2, '0')}`
      const doMes = ocorrencias.filter((o) => o.dataHora.slice(0, 7) === prefixo && naObra(o))
      const diasOc = doMes.reduce((s, o) => s + (o.diasPerdidos == null ? 0 : o.diasPerdidos), 0)
      const temCampo = doMes.some((o) => o.diasPerdidos != null)
      const diasAt = temCampo
        ? 0
        : atestados
            .filter(
              (a) => a.tipo === 'afastamento' && a.inicio.slice(0, 7) === prefixo && naObra(a),
            )
            .reduce((s, a) => s + (a.diasPerdidos || 0), 0)
      return {
        mes: nome.slice(0, 3),
        ocorrencias: doMes.length,
        diasPerdidos: temCampo ? diasOc : diasAt,
      }
    })
  }, [ocorrencias, atestados, ano, naObra])

  // ---------- Gráfico 2: distribuição de ocorrências por obra ----------
  const porObra = useMemo(() => {
    const contagem = new Map<string, number>()
    for (const o of ocorrencias) {
      if (!noPeriodo(o.dataHora)) continue
      const id = idObra(o)
      contagem.set(id, (contagem.get(id) || 0) + 1)
    }
    return Array.from(contagem.entries())
      .map(([id, valor]) => ({
        obra: obras.find((o) => o.id === id)?.nome || 'Obra removida',
        ocorrencias: valor,
      }))
      .sort((a, b) => b.ocorrencias - a.ocorrencias)
      .slice(0, 10)
  }, [ocorrencias, obras, noPeriodo])

  // ---------- Gráfico 3: reativos × proativos ----------
  const reativoProativo = useMemo(() => {
    const reativo = agg.totalOcorrencias
    const proativo = agg.inspecoes + agg.ddsRealizados + agg.treinamentos
    return [
      { nome: 'Reativos (ocorrências)', valor: reativo, cor: VERMELHO_SST },
      {
        nome: 'Proativos (insp. + DDS + trein.)',
        valor: proativo,
        cor: VERDE_SST,
      },
    ]
  }, [agg])

  if (carregando) return <Carregando />

  const rotuloPeriodo = mes === 'todos' ? `Ano ${ano}` : `${MESES[Number(mes) - 1]}/${ano}`
  const nomeObraFiltro =
    obraId === 'todas' ? 'Todas as obras' : obras.find((o) => o.id === obraId)?.nome || '—'

  // ---------- Metas aplicáveis ao filtro (obra específica senão geral do ano) ----------
  const metaAplic = metaAplicavel(metas, Number(ano), obraId === 'todas' ? '' : obraId)
  const statusDe = (realizado: number | null, meta: number | null, menorEhMelhor: boolean) =>
    meta == null || meta <= 0 || realizado == null
      ? undefined
      : statusMeta(realizado, meta, menorEhMelhor)
  const totalAcoes = reativoProativo[0].valor + reativoProativo[1].valor
  const pctReativo = totalAcoes > 0 ? Math.round((reativoProativo[0].valor / totalAcoes) * 100) : 0

  // Dados da folha impressa (mesmos números da tela), com coluna de meta
  const fmtNum = (n: number): string => numeroBR(n, n % 1 !== 0 ? 2 : 0)
  const linhaMeta = (
    titulo: string,
    realizado: number,
    meta: number | null | undefined,
    menorEhMelhor: boolean,
    sufixo = '',
  ): { titulo: string; valor: string; meta: string; status?: StatusMeta } => {
    const m = meta == null || meta <= 0 ? null : meta
    return {
      titulo,
      valor: `${realizado}${sufixo}`,
      meta: m == null ? '—' : fmtNum(m),
      status: m == null ? undefined : statusMeta(realizado, m, menorEhMelhor),
    }
  }
  const kpisFolha: { titulo: string; valor: string; meta: string; status?: StatusMeta }[] = [
    linhaMeta('Ocorrências no período', agg.totalOcorrencias, metaAplic?.meta_ocorrencias, true),
    { titulo: 'Acidentes c/ afastamento', valor: String(agg.acidentesAfast), meta: '—' },
    {
      titulo: 'Dias perdidos',
      valor: `${agg.diasPerdidos} (fonte: ${agg.fonteDias})`,
      meta: metaAplic?.meta_dias_perdidos == null ? '—' : fmtNum(metaAplic.meta_dias_perdidos),
    },
    { titulo: 'Homem-hora (h.h)', valor: numeroBR(agg.homemHora, 0), meta: '—' },
    linhaMeta('Taxa de Frequência (TF)', agg.tf ?? 0, metaAplic?.meta_tf, true),
    linhaMeta('Taxa de Gravidade (TG)', agg.tg ?? 0, metaAplic?.meta_tg, true),
    linhaMeta('Inspeções de canteiro', agg.inspecoes, metaAplic?.meta_inspecoes, false),
    linhaMeta('DDS realizados', agg.ddsRealizados, metaAplic?.meta_dds, false),
    linhaMeta('Treinamentos (turmas)', agg.treinamentos, metaAplic?.meta_treinamentos, false),
    { titulo: 'Participantes em treinamentos', valor: String(agg.participantes), meta: '—' },
    { titulo: 'Índice reativo × proativo', valor: `${pctReativo}% reativos`, meta: '—' },
  ]

  return (
    <div className="space-y-4">
      {/* ---------------- Filtros ---------------- */}
      <CartaoEquip titulo="Filtros do dashboard">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="dash-mes" className="mb-1 block text-sm font-medium text-slate-700">
              Mês
            </label>
            <select
              id="dash-mes"
              value={mes}
              onChange={(e) => setMes(e.target.value)}
              className="min-h-11 rounded-md border border-slate-300 bg-white px-3 py-2 text-base text-slate-900"
            >
              <option value="todos">Ano completo</option>
              {MESES.map((m, i) => (
                <option key={m} value={String(i + 1).padStart(2, '0')}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="dash-ano" className="mb-1 block text-sm font-medium text-slate-700">
              Ano
            </label>
            <select
              id="dash-ano"
              value={ano}
              onChange={(e) => setAno(e.target.value)}
              className="min-h-11 rounded-md border border-slate-300 bg-white px-3 py-2 text-base text-slate-900"
            >
              {anos.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="dash-obra" className="mb-1 block text-sm font-medium text-slate-700">
              Obra
            </label>
            <select
              id="dash-obra"
              value={obraId}
              onChange={(e) => setObraId(e.target.value)}
              className="min-h-11 max-w-64 rounded-md border border-slate-300 bg-white px-3 py-2 text-base text-slate-900"
            >
              <option value="todas">Todas as obras</option>
              {obras.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.nome}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-11 rounded-md border border-slate-400 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-sky-600"
          >
            Imprimir dashboard
          </button>
          {podeEditarMetas && (
            <button
              type="button"
              onClick={() => setDialogoMetas(true)}
              className="min-h-11 rounded-md border border-slate-400 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-sky-600"
            >
              Metas
            </button>
          )}
          <p className="text-xs text-slate-500">
            Período: {rotuloPeriodo} · {nomeObraFiltro}
            {metaAplic && ' · metas carregadas'}
            {!metaAplic && podeEditarMetas && ' · sem metas — clique em "Metas" para cadastrar'}
          </p>
        </div>
      </CartaoEquip>

      <DialogMetasSst
        aberto={dialogoMetas}
        onOpenChange={setDialogoMetas}
        ano={ano}
        obras={obras}
        metas={metas}
        aoSalvar={() => {
          void carregarMetas(Number(ano))
        }}
      />

      {/* ---------------- KPIs ---------------- */}
      <h2 className="text-sm font-bold uppercase tracking-wide text-slate-700">
        KPIs de segurança ({rotuloPeriodo})
      </h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi
          titulo="Ocorrências"
          valor={String(agg.totalOcorrencias)}
          realizado={agg.totalOcorrencias}
          meta={metaAplic?.meta_ocorrencias}
          status={statusDe(agg.totalOcorrencias, metaAplic?.meta_ocorrencias ?? null, true)}
          menorEhMelhor
          anoMeta={ano}
          formula="Total de ocorrências no período/obra filtrados"
          cor={agg.totalOcorrencias > 0 ? VERMELHO_SST : VERDE_SST}
        />
        <Kpi
          titulo="Dias perdidos"
          valor={String(agg.diasPerdidos)}
          realizado={agg.diasPerdidos}
          meta={metaAplic?.meta_dias_perdidos}
          status={statusDe(agg.diasPerdidos, metaAplic?.meta_dias_perdidos ?? null, true)}
          menorEhMelhor
          anoMeta={ano}
          formula={
            agg.fonteDias === 'ocorrencias'
              ? 'Soma de diasPerdidos das ocorrências (fonte primária)'
              : agg.fonteDias === 'atestados'
                ? 'Nenhuma ocorrência com o campo — soma dos atestados de afastamento'
                : 'Sem dias perdidos apurados no período'
          }
          cor={agg.diasPerdidos > 0 ? AMBAR_SST : VERDE_SST}
        />
        <Kpi
          titulo="Taxa de Frequência (TF)"
          valor={agg.tf === null ? '—' : numeroBR(agg.tf, 2)}
          realizado={agg.tf ?? 0}
          meta={metaAplic?.meta_tf}
          status={statusDe(agg.tf, metaAplic?.meta_tf ?? null, true)}
          menorEhMelhor
          anoMeta={ano}
          formula="Acidentes c/ afastamento × 1.000.000 ÷ homem-hora"
          cor={AZUL_SST}
        />
        <Kpi
          titulo="Taxa de Gravidade (TG)"
          valor={agg.tg === null ? '—' : numeroBR(agg.tg, 2)}
          realizado={agg.tg ?? 0}
          meta={metaAplic?.meta_tg}
          status={statusDe(agg.tg, metaAplic?.meta_tg ?? null, true)}
          menorEhMelhor
          anoMeta={ano}
          formula="Dias perdidos × 1.000.000 ÷ homem-hora"
          cor={AZUL_SST}
        />
        <Kpi
          titulo="Inspeções de canteiro"
          valor={String(agg.inspecoes)}
          realizado={agg.inspecoes}
          meta={metaAplic?.meta_inspecoes}
          status={statusDe(agg.inspecoes, metaAplic?.meta_inspecoes ?? null, false)}
          menorEhMelhor={false}
          anoMeta={ano}
          formula={`${agg.ncAbertas} não conformidade(s) em aberto`}
        />
        <Kpi
          titulo="DDS realizados"
          valor={String(agg.ddsRealizados)}
          realizado={agg.ddsRealizados}
          meta={metaAplic?.meta_dds}
          status={statusDe(agg.ddsRealizados, metaAplic?.meta_dds ?? null, false)}
          menorEhMelhor={false}
          anoMeta={ano}
          formula="DDS não cancelados no período"
          cor={VERDE_SST}
        />
        <Kpi
          titulo="Treinamentos"
          valor={String(agg.treinamentos)}
          realizado={agg.treinamentos}
          meta={metaAplic?.meta_treinamentos}
          status={statusDe(agg.treinamentos, metaAplic?.meta_treinamentos ?? null, false)}
          menorEhMelhor={false}
          anoMeta={ano}
          formula={`${agg.participantes} participação(ões) registrada(s) nas turmas`}
          cor={VERDE_SST}
        />
        <Kpi
          titulo="Reativo × proativo"
          valor={`${pctReativo}% / ${100 - pctReativo}%`}
          realizado={pctReativo}
          formula={`${reativoProativo[0].valor} reativos × ${reativoProativo[1].valor} proativos no período`}
          cor={pctReativo > 50 ? VERMELHO_SST : VERDE_SST}
        />
      </div>

      {/* ---------------- Gráficos ---------------- */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <CartaoEquip titulo={`Evolução mensal — ocorrências e dias perdidos em ${ano}`}>
          <div
            role="img"
            aria-label="Gráfico de barras: ocorrências e dias perdidos por mês"
            className="h-64 w-full"
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={evolucao} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <XAxis
                  dataKey="mes"
                  stroke="#888"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  stroke="#888"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  allowDecimals={false}
                />
                <Tooltip {...tooltipCls} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar
                  dataKey="ocorrencias"
                  name="Ocorrências"
                  fill={VERMELHO_SST}
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="diasPerdidos"
                  name="Dias perdidos"
                  fill={AMBAR_SST}
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CartaoEquip>

        <CartaoEquip titulo={`Distribuição de ocorrências por obra — ${rotuloPeriodo}`}>
          {porObra.length === 0 ? (
            <p className="py-16 text-center text-sm text-slate-500">
              Nenhuma ocorrência no período filtrado.
            </p>
          ) : (
            <div
              role="img"
              aria-label="Gráfico de barras: ocorrências por obra"
              className="h-64 w-full"
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={porObra}
                  layout="vertical"
                  margin={{ top: 8, right: 16, left: 8, bottom: 0 }}
                >
                  <XAxis
                    type="number"
                    stroke="#888"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    allowDecimals={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="obra"
                    width={140}
                    stroke="#888"
                    fontSize={10}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip {...tooltipCls} />
                  <Bar
                    dataKey="ocorrencias"
                    name="Ocorrências"
                    fill={AZUL_SST}
                    radius={[0, 4, 4, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CartaoEquip>

        <CartaoEquip titulo="Proporção reativo × proativo — ações do período">
          <div
            role="img"
            aria-label="Gráfico de pizza: ações reativas versus proativas"
            className="h-64 w-full"
          >
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={reativoProativo}
                  dataKey="valor"
                  nameKey="nome"
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={80}
                  paddingAngle={4}
                >
                  {reativoProativo.map((entry) => (
                    <Cell key={entry.nome} fill={entry.cor} />
                  ))}
                </Pie>
                <Tooltip {...tooltipCls} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-1 text-center text-xs text-slate-600">
            {reativoProativo[0].valor} reativos × {reativoProativo[1].valor} proativos ({pctReativo}
            % reativos)
          </p>
        </CartaoEquip>

        <CartaoEquip titulo="Resumo por obra — dados da tabela da AbaIndicadores">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] text-sm">
              <caption className="sr-only">Ocorrências por obra no período filtrado</caption>
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                  <th scope="col" className="py-2 pr-3 font-semibold">
                    Obra
                  </th>
                  <th scope="col" className="py-2 pr-3 text-right font-semibold">
                    Ocorrências
                  </th>
                </tr>
              </thead>
              <tbody>
                {porObra.length === 0 ? (
                  <tr>
                    <td colSpan={2} className="py-3 text-center text-sm text-slate-500">
                      Sem dados no período.
                    </td>
                  </tr>
                ) : (
                  porObra.map((l) => (
                    <tr key={l.obra} className="border-b border-slate-100">
                      <th scope="row" className="py-2 pr-3 text-left font-medium text-slate-800">
                        {l.obra}
                      </th>
                      <td className="py-2 pr-3 text-right text-slate-700">{l.ocorrencias}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-[11px] text-slate-500">
            Tabela completa (TF/TG por obra) e CSV: aba Indicadores.
          </p>
        </CartaoEquip>
      </div>

      <p className="text-[11px] text-slate-500">
        Privacidade: apenas contagens e taxas — nenhum CID, laudo ou nome de envolvido é exibido.
        Dias perdidos usam o campo das ocorrências como fonte primária; atestados de afastamento só
        entram quando nenhuma ocorrência do período tem o campo preenchido.
      </p>

      {/* ---------------- Comparativo de metas entre obras ---------------- */}
      <SecaoComparativoMetas dados={dadosComparativo} podeAssinar={podeAssinarImpressao} />

      {/* Assinatura no ato da impressão (EFÊMERA — nada vai para o banco). */}
      <section aria-label="Assinatura do relatório" className="print:hidden">
        <CartaoEquip titulo="Assinatura da impressão">
          <AssinaturaRascunho
            papel="Responsável pelo dashboard de SST"
            podeAssinar={podeAssinarImpressao}
            avisoSemAlcada="Sem alçada de gravação em Segurança: você pode imprimir o dashboard, mas a área de assinatura sai em branco."
            aoDesenhar={setAssinaturaRascunho}
          />
        </CartaoEquip>
      </section>

      {/* Folha de impressão (id #impressao-dashboard-sst) com logo Planner. */}
      <div id="impressao-dashboard-sst" className="hidden print:block">
        <CabecalhoImpressao
          titulo="Dashboard de Indicadores SST"
          subtitulo={`${rotuloPeriodo} · ${nomeObraFiltro}`}
        />
        <h2 className="mt-4 text-[13px] font-bold uppercase tracking-wide text-slate-900">
          KPIs do período
        </h2>
        <table className="mt-1 w-full text-[12px] text-slate-900">
          <caption className="sr-only">KPIs de segurança do período</caption>
          <thead>
            <tr className="border-b border-slate-300 text-left">
              <th scope="col" className="py-1 pr-3 font-medium">
                Indicador
              </th>
              <th scope="col" className="py-1 text-right font-medium">
                Realizado
              </th>
              <th scope="col" className="py-1 text-right font-medium">
                Meta {ano}
              </th>
              <th scope="col" className="py-1 text-right font-medium">
                Status
              </th>
            </tr>
          </thead>
          <tbody>
            {kpisFolha.map((k) => (
              <tr key={k.titulo} className="border-b border-slate-200">
                <th scope="row" className="py-1 pr-3 text-left font-medium">
                  {k.titulo}
                </th>
                <td className="py-1 text-right font-semibold">{k.valor}</td>
                <td className="py-1 text-right">{k.meta}</td>
                <td className="py-1 text-right">
                  {k.status ? ROTULO_FOLHA_STATUS[k.status] : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <h2 className="mt-4 text-[13px] font-bold uppercase tracking-wide text-slate-900">
          Ocorrências por obra
        </h2>
        <table className="mt-1 w-full text-[12px] text-slate-900">
          <caption className="sr-only">Ocorrências por obra</caption>
          <tbody>
            {porObra.length === 0 ? (
              <tr>
                <td className="py-1 text-slate-500">Sem dados no período.</td>
              </tr>
            ) : (
              porObra.map((l) => (
                <tr key={l.obra} className="border-b border-slate-200">
                  <th scope="row" className="py-1 pr-3 text-left font-medium">
                    {l.obra}
                  </th>
                  <td className="py-1 text-right font-semibold">{l.ocorrencias}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        <div className="mt-8 flex justify-end">
          <ImagemAssinaturaImpressa
            registro={{ assinatura_risco: assinaturaRascunho }}
            rotulo="Assinatura do responsável (risco — não registrada)"
            legenda={`Assinado na emissão em ${dataBR(hojeISO())}`}
          />
        </div>
        <p className="mt-3 text-[8px] text-slate-400">
          Documento controlado pelo PGR da Construtora Planner Engenharia · Emitido em{' '}
          {dataBR(hojeISO())}
        </p>
      </div>
      <style>{`
        @media print {
          body * { visibility: hidden; }
          #impressao-dashboard-sst, #impressao-dashboard-sst * { visibility: visible; }
          #impressao-dashboard-sst {
            position: absolute;
            inset: 0 auto auto 0;
            width: 100%;
            margin: 0;
            padding: 8mm;
            background: #fff !important;
            color: #0f172a !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          body { background: #fff !important; }
        }
      `}</style>
    </div>
  )
}
