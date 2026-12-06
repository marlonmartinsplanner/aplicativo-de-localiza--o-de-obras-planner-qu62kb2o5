// Regras puras da Fase 2 (Gestão) — parte 2: conferência de fatura do locador,
// KPIs (seção 10), alertas de contratos de locação e relação para licitação.
// Sem I/O e sem React.

import type { Ativo, ContratoLocacao, DocumentoAtivo, ParteDiaria } from '@/types/equipamentos'
import type { MedicaoEquipFatura } from '@/types/gestao'
import { arred1, arred2, num2 } from './regrasGestao'

// ---------------------------- conferência de fatura ----------------------------
export type StatusDivergencia = 'OK' | 'Divergente'

export const TOLERANCIA_PADRAO_PCT = 1

export function statusDivergencia(
  faturado: number | null,
  medido: number,
  toleranciaPct: number,
): StatusDivergencia {
  if (faturado == null || !isFinite(faturado) || medido <= 0) return 'OK'
  return Math.abs(faturado - medido) / medido > toleranciaPct / 100 ? 'Divergente' : 'OK'
}

export function valorDivergencia(faturado: number | null, medido: number): number | null {
  if (faturado == null || !isFinite(faturado)) return null
  return arred2(faturado - medido)
}

export type MedicaoComFatura = MedicaoEquipFatura

export interface PendenciaFatura {
  medicaoId: string
  contratoNumero: string
  locador: string
  periodo: string
  medido: number
  faturado: number | null
  divergencia: number | null
  status: StatusDivergencia
}

/** Medições com divergência faturado × medido acima da tolerância. */
export function pendenciasFatura(
  medicoes: MedicaoComFatura[],
  contratos: ContratoLocacao[],
  toleranciaPct: number,
): PendenciaFatura[] {
  return medicoes
    .map((m) => {
      const c = contratos.find((x) => x.id === m.contrato)
      const faturado = m.valor_faturado ?? null
      return {
        medicaoId: m.id,
        contratoNumero: c ? c.numero || '—' : '—',
        locador: c ? c.locador : '—',
        periodo: `${(m.periodo_inicio || '').slice(0, 10)} a ${(m.periodo_fim || '').slice(0, 10)}`,
        medido: Number(m.valor) || 0,
        faturado,
        divergencia: valorDivergencia(faturado, Number(m.valor) || 0),
        status: statusDivergencia(faturado, Number(m.valor) || 0, toleranciaPct),
      }
    })
    .filter((p) => p.status === 'Divergente')
    .sort((a, b) => Math.abs(b.divergencia || 0) - Math.abs(a.divergencia || 0))
}

// ---------------------------- KPIs (seção 10) ----------------------------
export interface OciosoLocado {
  contratoId: string
  numero: string
  diasOciosos: number
  custoDia: number
  custoTotal: number
}

export interface KpisPeriodo {
  horasCalendario: number
  horasProdutivas: number
  horasParadasManutencao: number
  disponibilidadeFisica: number | null
  utilizacao: number | null
  mtbf: number | null
  mttr: number | null
  preventivasPlanejadas: number
  preventivasConcluidas: number
  cumprimentoPreventivo: number | null
  custoManutencao: number
  custoManutencaoValorAtivo: number | null
  ociosidade: OciosoLocado[]
  custoOciosidadeTotal: number
  desvioMedicaoFatura: number | null
  custoPorObra: { obraId: string; valor: number }[]
  custoTotalProprios: number
}

export interface EntradaKpi {
  ativos: Ativo[]
  partes: ParteDiaria[]
  ordens: {
    tipo: string
    status: string
    horas: number | null
    custo: number | null
    ativo: string
  }[]
  contratos: ContratoLocacao[]
  medicoes: MedicaoComFatura[]
  diasCorridos: number
  diasUteis: number
  chpDe: Map<string, number> // ativoId → CHP
  chiDe: Map<string, number> // ativoId → CHI
}

export function calcularKpis(e: EntradaKpi): KpisPeriodo {
  const ativos = e.ativos.filter((a) => !a.deletado && a.classe !== 'A')
  const flota = ativos.length
  const hCalendario = e.diasCorridos * 24

  let horasProd = 0
  let horasParadasManut = 0
  let horasImprod = 0
  const custoPorObra = new Map<string, number>()
  for (const p of e.partes) {
    if (p.status === 'Estornada') continue
    const hp = (p.minutos_produtivos || 0) / 60
    horasProd += hp
    const minParados = (p.minutos_parados || []).reduce((s, m) => s + (Number(m.minutos) || 0), 0)
    const hi = minParados / 60
    for (const mp of p.minutos_parados || []) {
      if ((mp.motivo || '').toLowerCase().includes('manuten')) {
        horasParadasManut += (Number(mp.minutos) || 0) / 60
      }
    }
    const ativo = e.ativos.find((a) => a.id === p.ativo)
    if (ativo && ativo.origem === 'Próprio') {
      const chp = e.chpDe.get(ativo.id) || 0
      const chi = e.chiDe.get(ativo.id) || 0
      if (chp > 0 || chi > 0) {
        custoPorObra.set(p.obra, arred2((custoPorObra.get(p.obra) || 0) + hp * chp + hi * chi))
      }
    }
    horasImprod += hi
  }

  const corretivas = e.ordens.filter((o) => o.tipo === 'Corretiva' && o.status === 'Concluída')
  const falhas = corretivas.length
  const mtbf = falhas > 0 ? arred1(horasProd / falhas) : null
  const horasReparo = corretivas.reduce((s, o) => s + (Number(o.horas) || 0), 0)
  const mttr = falhas > 0 ? arred1(horasReparo / falhas) : null

  const preventivasPlanejadas = e.ordens.filter((o) => o.tipo === 'Preventiva')
  const preventivasConcluidas = preventivasPlanejadas.filter((o) => o.status === 'Concluída')
  const cumprimento =
    preventivasPlanejadas.length > 0
      ? (preventivasConcluidas.length / preventivasPlanejadas.length) * 100
      : null

  const disp = hCalendario > 0 ? ((hCalendario - horasParadasManut) / hCalendario) * 100 : null
  const utilizacao =
    flota > 0 && e.diasUteis > 0 ? (horasProd / (flota * e.diasUteis * 8)) * 100 : null

  const custoManut = e.ordens
    .filter((o) => o.status !== 'Cancelada')
    .reduce((s, o) => s + (Number(o.custo) || 0), 0)
  const valorFlota = ativos.reduce((s, a) => s + (Number(a.valor_aquisicao) || 0), 0)
  const custoManutPct = valorFlota > 0 ? (custoManut / valorFlota) * 100 : null

  // ociosidade de locados ativos: dias úteis desde o início do contrato sem parte produtiva
  const ociosidade: OciosoLocado[] = []
  for (const c of e.contratos) {
    if (c.status !== 'Ativo') continue
    const diasComProd = new Set(
      e.partes
        .filter(
          (p) => p.contrato === c.id && p.status !== 'Estornada' && (p.minutos_produtivos || 0) > 0,
        )
        .map((p) => p.data.slice(0, 10)),
    )
    const inicio = c.data_inicio || ''
    const fim = hojeISO()
    if (!inicio) continue
    const diasOciosos = diasUteisSemProd(inicio, fim, diasComProd, 62)
    if (diasOciosos <= 0) continue
    const custoDia =
      c.unidade === 'mês'
        ? (Number(c.tarifa) || 0) / 22
        : c.unidade === 'semana'
          ? (Number(c.tarifa) || 0) / 5
          : Number(c.tarifa) || 0
    ociosidade.push({
      contratoId: c.id,
      numero: c.numero || '—',
      diasOciosos,
      custoDia: arred2(custoDia),
      custoTotal: arred2(diasOciosos * custoDia),
    })
  }

  const comFat = e.medicoes.filter((m) => m.valor_faturado != null && (Number(m.valor) || 0) > 0)
  let desvio: number | null = null
  if (comFat.length) {
    const medido = comFat.reduce((s, m) => s + (Number(m.valor) || 0), 0)
    const faturado = comFat.reduce((s, m) => s + (Number(m.valor_faturado) || 0), 0)
    desvio = medido > 0 ? arred1(((faturado - medido) / medido) * 100) : null
  }

  return {
    horasCalendario: hCalendario,
    horasProdutivas: arred1(horasProd),
    horasParadasManutencao: arred1(horasParadasManut),
    disponibilidadeFisica: disp == null ? null : arred1(disp),
    utilizacao: utilizacao == null ? null : arred1(utilizacao),
    mtbf,
    mttr,
    preventivasPlanejadas: preventivasPlanejadas.length,
    preventivasConcluidas: preventivasConcluidas.length,
    cumprimentoPreventivo: cumprimento == null ? null : arred1(cumprimento),
    custoManutencao: arred2(custoManut),
    custoManutencaoValorAtivo: custoManutPct == null ? null : arred1(custoManutPct),
    ociosidade,
    custoOciosidadeTotal: arred2(ociosidade.reduce((s, o) => s + o.custoTotal, 0)),
    desvioMedicaoFatura: desvio,
    custoPorObra: [...custoPorObra.entries()]
      .map(([obraId, valor]) => ({ obraId, valor }))
      .sort((a, b) => b.valor - a.valor),
    custoTotalProprios: arred2([...custoPorObra.values()].reduce((s, v) => s + v, 0)),
  }
}

function hojeISO(): string {
  const d = new Date()
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

/** Dias úteis (seg–sex) do período em que NÃO houve horas produtivas. */
export function diasUteisSemProd(
  inicio: string,
  fim: string,
  diasComProd: Set<string>,
  limiteDias = 62,
): number {
  if (!inicio || !fim || inicio > fim) return 0
  let n = 0
  const d = new Date(inicio + 'T12:00:00')
  const f = new Date(fim + 'T12:00:00')
  while (d <= f && n < limiteDias * 2 + 5) {
    const dia = d.getDay()
    const iso = d.toISOString().slice(0, 10)
    if (dia !== 0 && dia !== 6 && !diasComProd.has(iso)) n++
    d.setDate(d.getDate() + 1)
  }
  return n
}

// ---------------------------- alertas de contratos ----------------------------
export type TipoAlertaContrato =
  | 'Devolução D-3'
  | 'Devolução D-1'
  | 'Contrato vencido'
  | 'Locado ocioso'
  | 'Franquia em risco'

export interface AlertaContrato {
  contratoId: string
  numero: string
  locador: string
  tipo: TipoAlertaContrato
  severidade: 'alta' | 'media' | 'baixa'
  mensagem: string
}

export function alertasContratos(
  contratos: ContratoLocacao[],
  partes: ParteDiaria[],
  hojeISOStr: string,
  diasOciosoPadrao = 5,
): AlertaContrato[] {
  const alertas: AlertaContrato[] = []
  const hoje = new Date(hojeISOStr + 'T12:00:00')

  for (const c of contratos) {
    if (c.status !== 'Ativo') continue

    if (c.data_fim) {
      const fim = new Date(c.data_fim + 'T12:00:00')
      const dias = Math.round((fim.getTime() - hoje.getTime()) / 86400000)
      if (dias === 3) {
        alertas.push({
          contratoId: c.id,
          numero: c.numero || '—',
          locador: c.locador,
          tipo: 'Devolução D-3',
          severidade: 'media',
          mensagem: `Devolução prevista em 3 dias (${dataBRde(c.data_fim)}) — planejar logística.`,
        })
      } else if (dias === 1) {
        alertas.push({
          contratoId: c.id,
          numero: c.numero || '—',
          locador: c.locador,
          tipo: 'Devolução D-1',
          severidade: 'alta',
          mensagem: `Devolução prevista amanhã (${dataBRde(c.data_fim)}) — acionar locador.`,
        })
      } else if (dias < 0) {
        alertas.push({
          contratoId: c.id,
          numero: c.numero || '—',
          locador: c.locador,
          tipo: 'Contrato vencido',
          severidade: 'alta',
          mensagem: `Vencido desde ${dataBRde(c.data_fim)} — renovar ou encerrar.`,
        })
      }
    }

    const partesDoContrato = partes.filter((p) => p.contrato === c.id && p.status !== 'Estornada')
    const ultProd = partesDoContrato
      .filter((p) => (p.minutos_produtivos || 0) > 0)
      .sort((a, b) => (a.data < b.data ? 1 : -1))[0]
    if (ultProd) {
      const diasOciosos = diasUteisSemProd(ultProd.data.slice(0, 10), hojeISOStr, new Set(), 40)
      if (diasOciosos >= diasOciosoPadrao) {
        const custoDia =
          c.unidade === 'mês'
            ? (Number(c.tarifa) || 0) / 22
            : c.unidade === 'semana'
              ? (Number(c.tarifa) || 0) / 5
              : Number(c.tarifa) || 0
        const custo = arred2(diasOciosos * custoDia)
        alertas.push({
          contratoId: c.id,
          numero: c.numero || '—',
          locador: c.locador,
          tipo: 'Locado ocioso',
          severidade: diasOciosos >= diasOciosoPadrao * 2 ? 'alta' : 'media',
          mensagem: `${diasOciosos} dias úteis sem horas produtivas — ociosidade ≈ ${custo.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}.`,
        })
      }
    }

    if (c.franquia_horas_mes && c.franquia_horas_mes > 0) {
      const mesHoje = hojeISOStr.slice(0, 7)
      const horasMes = partesDoContrato
        .filter((p) => p.data.slice(0, 7) === mesHoje)
        .reduce((s, p) => {
          const prod = (p.minutos_produtivos || 0) / 60
          const paradas = (p.minutos_parados || []).reduce(
            (s2, m) => s2 + (Number(m.minutos) || 0),
            0,
          )
          return s + prod + paradas / 60
        }, 0)
      const dia = Number(hojeISOStr.slice(8, 10)) || 1
      const diasNoMes = new Date(
        Number(mesHoje.slice(0, 4)),
        Number(mesHoje.slice(5, 7)),
        0,
      ).getDate()
      const fracaoRestante = Math.max(0, (diasNoMes - dia) / diasNoMes)
      const consumoPrevisto = dia > 0 ? horasMes / (dia / diasNoMes) : 0
      if (fracaoRestante < 0.4 && consumoPrevisto < c.franquia_horas_mes * 0.8) {
        alertas.push({
          contratoId: c.id,
          numero: c.numero || '—',
          locador: c.locador,
          tipo: 'Franquia em risco',
          severidade: 'baixa',
          mensagem: `Consumo previsto ${num2(consumoPrevisto, 0)} h × franquia ${num2(c.franquia_horas_mes, 0)} h — risco de pagar franquia sem consumir.`,
        })
      }
    }
  }

  return alertas
}

function dataBRde(iso: string): string {
  if (!iso || iso.length < 10) return iso || '—'
  const [a, m, d] = iso.slice(0, 10).split('-')
  return `${d}/${m}/${a}`
}

// ---------------------------- relação para licitação ----------------------------
export interface LinhaLicitacao {
  ativoId: string
  codigo: string
  descricao: string
  classe: string
  categoria: string
  marca: string
  modelo: string
  ano: number | null
  estado: string
  placa: string
  fotos: string[]
  documentos: string[]
}

export function relacaoLicitacao(
  ativos: Ativo[],
  documentos: DocumentoAtivo[],
  filtro: { classe?: string; tipo?: string; disponivelNaData?: boolean },
): LinhaLicitacao[] {
  return ativos
    .filter((a) => !a.deletado && a.classe !== 'A')
    .filter((a) => (filtro.classe ? a.classe === filtro.classe : true))
    .filter((a) => (filtro.tipo ? a.origem === filtro.tipo : true))
    .filter((a) =>
      filtro.disponivelNaData ? a.status === 'Disponível' || a.status === 'Em uso' : true,
    )
    .sort((a, b) => a.codigo_caf.localeCompare(b.codigo_caf))
    .map((a) => ({
      ativoId: a.id,
      codigo: a.codigo_caf,
      descricao: a.descricao,
      classe: a.classe,
      categoria: a.categoria_expanded ? a.categoria_expanded.nome : '',
      marca: a.fabricante,
      modelo: a.modelo,
      ano: a.ano,
      estado: a.status,
      placa: a.placa,
      fotos: a.fotos || [],
      documentos: documentos
        .filter((d) => d.ativo === a.id)
        .map((d) => `${d.tipo}${d.validade ? ` (val. ${dataBRde(d.validade)})` : ''}`),
    }))
}

export function csvLicitacao(linhas: LinhaLicitacao[]): string {
  const esc = (v: string | number | null) => {
    const s = v == null ? '' : String(v)
    return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s
  }
  const head = [
    'Código',
    'Descrição',
    'Classe',
    'Categoria',
    'Marca',
    'Modelo',
    'Ano',
    'Estado',
    'Placa',
    'Documentos',
  ]
  const corpo = linhas.map((l) =>
    [
      l.codigo,
      l.descricao,
      l.classe,
      l.categoria,
      l.marca,
      l.modelo,
      l.ano ?? '',
      l.estado,
      l.placa,
      l.documentos.join(' | '),
    ]
      .map(esc)
      .join(';'),
  )
  return '\uFEFF' + [head.join(';'), ...corpo].join('\r\n')
}
