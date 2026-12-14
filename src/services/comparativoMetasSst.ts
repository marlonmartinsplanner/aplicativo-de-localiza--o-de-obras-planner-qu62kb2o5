/** Comparativo de metas entre obras — Dashboard SST.
 *  Agregação POR OBRA dos mesmos números dos cartões KPI da AbaDashboard
 *  (ocorrências com diasPerdidos como fonte primária da TG e fallback para
 *  atestados de afastamento, efetivo diário para homem-hora, DDS, inspeções de
 *  canteiro e turmas de treinamento). Só leitura: nada de novo no banco — as
 *  listas já vêm carregadas do pai. Meta de cada célula = metaAplicavel
 *  (meta própria da obra; senão a geral do ano; senão null = "sem meta"). */
import { itensDe } from './seguranca'
import { metaAplicavel, type MetaSst } from './metasSst'
import type { Ocorrencia, Atestado, TurmaTreinamento } from '@/types/seguranca3'
import type { DdsSst, EfetivoDiario } from '@/types/seguranca'
import type { InspecaoCanteiro } from '@/types/seguranca2'

export interface DadosComparativo {
  ano: string
  mes: string // '01'..'12' ou 'todos' (ano completo)
  /** Filtro de obra do dashboard ('todas' quando não filtrado) — usado para a
   *  meta de referência do gráfico de evolução (obra filtrada senão geral). */
  obraId: string
  obras: { id: string; nome: string }[]
  ocorrencias: Ocorrencia[]
  atestados: Atestado[]
  efetivo: EfetivoDiario[]
  dds: DdsSst[]
  inspecoes: InspecaoCanteiro[]
  turmas: TurmaTreinamento[]
  metas: MetaSst[]
}

export type ChaveKpi = 'tf' | 'tg' | 'ocorrencias' | 'dias' | 'inspecoes' | 'dds' | 'treinamentos'

export interface KpiComparativo {
  chave: ChaveKpi
  titulo: string
  curto: string
  /** TF/TG/ocorrências/dias perdidos: menor é melhor. Inspeções/DDS/treinamentos: maior é melhor. */
  menorEhMelhor: boolean
}

export const KPIS_COMPARATIVO: KpiComparativo[] = [
  { chave: 'tf', titulo: 'Taxa de Frequência (TF)', curto: 'TF', menorEhMelhor: true },
  { chave: 'tg', titulo: 'Taxa de Gravidade (TG)', curto: 'TG', menorEhMelhor: true },
  { chave: 'ocorrencias', titulo: 'Ocorrências', curto: 'Ocorr.', menorEhMelhor: true },
  { chave: 'dias', titulo: 'Dias perdidos', curto: 'Dias perd.', menorEhMelhor: true },
  { chave: 'inspecoes', titulo: 'Inspeções', curto: 'Insp.', menorEhMelhor: false },
  { chave: 'dds', titulo: 'DDS', curto: 'DDS', menorEhMelhor: false },
  { chave: 'treinamentos', titulo: 'Treinamentos', curto: 'Trein.', menorEhMelhor: false },
]

const CAMPO_META: Record<
  ChaveKpi,
  keyof Pick<
    MetaSst,
    | 'meta_tf'
    | 'meta_tg'
    | 'meta_ocorrencias'
    | 'meta_dias_perdidos'
    | 'meta_inspecoes'
    | 'meta_dds'
    | 'meta_treinamentos'
  >
> = {
  tf: 'meta_tf',
  tg: 'meta_tg',
  ocorrencias: 'meta_ocorrencias',
  dias: 'meta_dias_perdidos',
  inspecoes: 'meta_inspecoes',
  dds: 'meta_dds',
  treinamentos: 'meta_treinamentos',
}

const HH_FATOR = 1_000_000

export interface CelulaComparativo {
  kpi: KpiComparativo
  realizado: number | null
  meta: number | null
}

export interface LinhaComparativo {
  obra: { id: string; nome: string }
  celulas: CelulaComparativo[]
  temMetaPropria: boolean
}

/** id da obra de um registro (relação pode vir expandida ou como id cru). */
export function idObraDe(r: { obra: unknown }): string {
  if (r.obra && typeof r.obra === 'object') return (r.obra as { id?: string }).id || ''
  return (r.obra as string) || ''
}

export function rotuloPeriodoComparativo(mes: string, ano: string): string {
  return mes === 'todos' ? `Ano completo ${ano}` : `${Number(mes)}/${ano}`
}

/** Realizado de UM KPI — mesma matemática dos cartões KPI. `dentro` filtra a
 *  obra (um id, ou uma função para agregar todas as obras). */
function realizadoKpi(
  dados: DadosComparativo,
  noPeriodo: (iso?: string | null) => boolean,
  dentro: (r: { obra: unknown }) => boolean,
  kpi: ChaveKpi,
): number | null {
  const oc = dados.ocorrencias.filter((o) => noPeriodo(o.dataHora) && dentro(o))
  const diasOc = oc.reduce((s, o) => s + (o.diasPerdidos == null ? 0 : o.diasPerdidos), 0)
  // Fonte primária: diasPerdidos da ocorrência; atestados SÓ quando nenhuma
  // ocorrência do período/obra tem o campo preenchido (regra da AbaIndicadores).
  const temCampo = oc.some((o) => o.diasPerdidos != null)
  const diasAt = temCampo
    ? 0
    : dados.atestados
        .filter((a) => a.tipo === 'afastamento' && noPeriodo(a.inicio) && dentro(a))
        .reduce((s, a) => s + (a.diasPerdidos || 0), 0)
  const diasPerdidos = temCampo ? diasOc : diasAt

  const homemHora = dados.efetivo
    .filter((r) => noPeriodo(r.data) && dentro(r))
    .reduce(
      (s, r) =>
        s +
        itensDe(r).reduce(
          (acc, i) => acc + ((i.proprio || 0) + (i.terceiro || 0)) * (i.horas || 8),
          0,
        ),
      0,
    )

  switch (kpi) {
    case 'tf':
      return homemHora > 0
        ? (oc.filter((o) => o.tipo === 'acidente_com_afastamento').length * HH_FATOR) / homemHora
        : null
    case 'tg':
      return homemHora > 0 ? (diasPerdidos * HH_FATOR) / homemHora : null
    case 'ocorrencias':
      return oc.length
    case 'dias':
      return diasPerdidos
    case 'inspecoes':
      return dados.inspecoes.filter((i) => noPeriodo(i.data) && dentro(i)).length
    case 'dds':
      return dados.dds.filter((d) => !d.cancelado && noPeriodo(d.data) && dentro(d)).length
    case 'treinamentos':
      return dados.turmas.filter((t) => noPeriodo(t.inicio) && dentro(t)).length
  }
}

export interface PontoEvolucao {
  /** '01'..'12' */
  mes: string
  /** Rótulo curto do eixo X: jan, fev… dez. */
  rotulo: string
  /** Mês por extenso para o tooltip: "Março/2026". */
  rotuloCompleto: string
  realizado: number | null
  meta: number | null
}

const NOMES_MESES = [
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

/** Evolução MENSAL de UM KPI no ano filtrado, a partir das MESMAS listas que
 *  alimentam os cartões (mesma segmentação por mês/obra e mesma matemática de
 *  realizadoKpi). Meta de referência = metaAplicavel (obra do filtro quando o
 *  dashboard está filtrado por uma obra, senão a geral do ano) — a MESMA da
 *  tabela. Cada ponto é o valor DO MÊS; quem quiser a curva acumulada soma
 *  em evolucaoKpiComparativo (abaixo) conforme o filtro. */
function serieMensalBruta(
  dados: DadosComparativo,
  kpi: ChaveKpi,
  dentro: (r: { obra: unknown }) => boolean,
): PontoEvolucao[] {
  return NOMES_MESES.map((nome, i) => {
    const mesStr = String(i + 1).padStart(2, '0')
    const prefixo = `${dados.ano}-${mesStr}`
    const noMes = (iso?: string | null) => !!iso && iso.slice(0, prefixo.length) === prefixo
    return {
      mes: mesStr,
      rotulo: nome.slice(0, 3).toLowerCase(),
      rotuloCompleto: `${nome}/${dados.ano}`,
      realizado: realizadoKpi(dados, noMes, dentro, kpi),
      meta: null,
    }
  })
}

/** Série para o gráfico de evolução do comparativo: jan–dez do ano filtrado.
 *  Ano completo → valor de CADA mês; mês específico → ACUMULADO de janeiro até
 *  o mês filtrado (corte no mês). `obraId` escolhe o escopo da série: uma obra
 *  específica (realizado calculado SÓ com os dados dela; meta = metaAplicavel
 *  da obra — a própria quando existe, senão a geral do ano, MESMA regra da
 *  tabela) ou 'todas' (agregado de todas as obras do filtro, comportamento
 *  original). Meta repetida em todos os pontos (linha de referência). */
export function evolucaoKpiComparativo(
  dados: DadosComparativo,
  kpi: ChaveKpi,
  obraId = 'todas',
): PontoEvolucao[] {
  const dentro = obraId === 'todas' ? () => true : (r: { obra: unknown }) => idObraDe(r) === obraId
  const serie = serieMensalBruta(dados, kpi, dentro)
  const metaRegistro = metaAplicavel(
    dados.metas,
    Number(dados.ano),
    obraId === 'todas' ? (dados.obraId === 'todas' ? '' : dados.obraId) : obraId,
  )
  const bruto = metaRegistro ? metaRegistro[CAMPO_META[kpi]] : null
  const meta = bruto == null || Number(bruto) <= 0 ? null : Number(bruto)

  if (dados.mes === 'todos') {
    return serie.map((p) => ({ ...p, meta }))
  }
  // Acumulado do realizado de janeiro até o mês filtrado. TF/TG dependem de
  // homem-hora, então NÃO podem ser somadas mês a mês — recalcula o agregado
  // do intervalo (mesma regra dos cartões: soma dos numeradores ÷ soma dos
  // denominadores do período acumulado).
  if (kpi === 'tf' || kpi === 'tg') {
    const prefixo = `${dados.ano}-${dados.mes}`
    const noAcumulado = (iso?: string | null) =>
      !!iso && iso >= `${dados.ano}-01` && iso.slice(0, prefixo.length) <= prefixo
    const acumulado = realizadoKpi(dados, noAcumulado, dentro, kpi)
    return serie.map((p) => ({
      ...p,
      realizado: p.mes <= dados.mes ? acumulado : null,
      meta,
    }))
  }
  let soma = 0
  return serie.map((p) => {
    if (p.realizado != null) soma += p.realizado
    return {
      ...p,
      realizado: p.mes <= dados.mes ? soma : null,
      meta,
    }
  })
}

/** Uma linha por obra (ordenadas por nome) com realizado/meta de cada KPI. */
export function linhasComparativo(dados: DadosComparativo): LinhaComparativo[] {
  const prefixo = dados.mes === 'todos' ? dados.ano : `${dados.ano}-${dados.mes}`
  const noPeriodo = (iso?: string | null) => !!iso && iso.slice(0, prefixo.length) === prefixo
  const ano = Number(dados.ano)

  return [...dados.obras]
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
    .map((obra) => {
      const metaRegistro = metaAplicavel(dados.metas, ano, obra.id)
      const celulas = KPIS_COMPARATIVO.map((kpi) => {
        const bruto = metaRegistro ? metaRegistro[CAMPO_META[kpi.chave]] : null
        const meta = bruto == null || Number(bruto) <= 0 ? null : Number(bruto)
        return {
          kpi,
          realizado: realizadoKpi(dados, noPeriodo, (r) => idObraDe(r) === obra.id, kpi.chave),
          meta,
        }
      })
      return {
        obra,
        celulas,
        temMetaPropria: dados.metas.some((m) => Number(m.ano) === ano && m.obra === obra.id),
      }
    })
}
