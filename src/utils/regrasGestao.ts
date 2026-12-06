// Regras puras da Fase 2 (Gestão) — parte 1: custo horário (9.4) e apropriação.
// Sem I/O e sem React. Formato numérico já vem de uiEquip (numeroBR etc.).
// Parte 2 (KPIs, fatura, alertas) está em regrasGestaoKpi.ts, que importa daqui.
import type { MedicaoEquipFatura } from '@/types/gestao'

export function arred2(v: number): number {
  return Math.round((Number(v) || 0) * 100) / 100
}
export function arred1(v: number): number {
  return Math.round((Number(v) || 0) * 10) / 10
}
export function num2(v: number, dec: number): string {
  return Number(v).toLocaleString('pt-BR', {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec,
  })
}
export function competenciaDe(iso: string): string {
  return (iso || '').slice(0, 7)
}

export interface CustoHorarioEntrada {
  valor_aquisicao: number // Va
  valor_residual_pct: number // R (% de Va)
  vida_util_anos: number // n
  horas_ano: number // HTA
  taxa_juros_anual_pct: number // i (% a.a.)
  coef_manutencao: number // K
  consumo_h: number // consumo de combustível (L/h)
  preco_combustivel: number // R$/L
  custo_operador_h: number // R$/h
  operador_fixo: boolean // operador à disposição → CHI com mão de obra
}

export interface LinhaCalc {
  rotulo: string
  formula: string
  valor: number
}

export interface CustoHorarioResultado {
  D: number
  J: number
  M: number
  MO: number
  MODireta: number
  CHP: number
  CHI: number
  linhas: LinhaCalc[]
}

export function calcularCustoHorario(e: CustoHorarioEntrada): CustoHorarioResultado {
  const Va = Math.max(0, e.valor_aquisicao)
  const R = Math.min(100, Math.max(0, e.valor_residual_pct))
  const n = Math.max(0, e.vida_util_anos)
  const HTA = Math.max(0, e.horas_ano)
  const i = Math.min(200, Math.max(0, e.taxa_juros_anual_pct)) / 100
  const K = Math.max(0, e.coef_manutencao)

  const den = n * HTA
  const D = den > 0 ? (Va * (1 - R / 100)) / den : 0
  const J = den > 0 ? (((Va * (n + 1)) / (2 * n)) * i) / HTA : 0
  const M = den > 0 ? (Va * K) / den : 0
  const MO = e.consumo_h * e.preco_combustivel
  const MODireta = e.custo_operador_h

  const CHP = D + J + M + MO + MODireta
  const CHI = D + J + (e.operador_fixo ? MODireta : 0)

  return {
    D: arred2(D),
    J: arred2(J),
    M: arred2(M),
    MO: arred2(MO),
    MODireta: arred2(MODireta),
    CHP: arred2(CHP),
    CHI: arred2(CHI),
    linhas: [
      {
        rotulo: 'Depreciação (D)',
        formula: `Va × (1 − R) ÷ (n × HTA) = ${fmtMoeda(Va)} × (1 − ${num2(R, 0)}%) ÷ (${num2(n, 0)} × ${num2(HTA, 0)} h)`,
        valor: arred2(D),
      },
      {
        rotulo: 'Juros (J)',
        formula: `Va × (n+1) ÷ (2n) × i ÷ HTA = ${fmtMoeda(Va)} × ${num2(n + 1, 0)} ÷ ${num2(2 * n, 0)} × ${num2(i * 100, 0)}% ÷ ${num2(HTA, 0)} h`,
        valor: arred2(J),
      },
      {
        rotulo: 'Manutenção (M)',
        formula: `Va × K ÷ (n × HTA) = ${fmtMoeda(Va)} × ${num2(K, 2)} ÷ (${num2(n, 0)} × ${num2(HTA, 0)} h)`,
        valor: arred2(M),
      },
      {
        rotulo: 'Materiais (MO — combustível/lubrificante)',
        formula: `consumo × preço = ${num2(e.consumo_h, 2)} L/h × ${fmtMoeda(e.preco_combustivel)}`,
        valor: arred2(MO),
      },
      {
        rotulo: 'Mão de obra de operação',
        formula: `custo do operador = ${fmtMoeda(e.custo_operador_h)}/h`,
        valor: arred2(MODireta),
      },
      {
        rotulo: 'CHP — custo horário produtivo',
        formula: 'D + J + M + MO + mão de obra',
        valor: arred2(CHP),
      },
      {
        rotulo: 'CHI — custo horário improdutivo',
        formula: `D + J${e.operador_fixo ? ' + mão de obra (operador à disposição)' : ''}`,
        valor: arred2(CHI),
      },
    ],
  }
}

function fmtMoeda(v: number): string {
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 2 })
}
// ====================================================================
// Apropriação de custos por obra/centro de custo (competência = mês)
// ====================================================================
export interface ApropriacaoLinhaObra {
  obraId: string
  obraNome: string
  centroCusto: string
  proprios_produtivas: number // R$ (CHP × h produtivas)
  proprios_improdutivas: number // R$ (CHI × h improdutivas)
  locados: number // R$ (valor da medição do contrato)
  manutencao: number // R$ (custo das OS dos ativos na obra)
  combustivel: number // R$ (abastecimentos dos ativos na obra)
  total: number
}

export interface ApropriacaoLinhaAtivo {
  ativoId: string
  codigo: string
  descricao: string
  obraId: string
  obraNome: string
  horasProdutivas: number
  horasImprodutivas: number
  proprios_produtivas: number
  proprios_improdutivas: number
  locados: number
  manutencao: number
  combustivel: number
  total: number
}

export interface ApropriacaoMes {
  porObra: ApropriacaoLinhaObra[]
  porAtivo: ApropriacaoLinhaAtivo[]
  total: number
}

export function horasDaParte(p: {
  minutos_produtivos: number
  minutos_parados: { motivo: string; minutos: number }[]
}): { produtivas: number; improdutivas: number } {
  const prod = (Number(p.minutos_produtivos) || 0) / 60
  const minParados = (p.minutos_parados || []).reduce((s, m) => s + (Number(m.minutos) || 0), 0)
  return { produtivas: prod, improdutivas: minParados / 60 }
}

export function competenciaDeData(iso: string): string {
  return (iso || '').slice(0, 7)
}

// ------------------ apropriação de custo por obra (competência) ------------------
export interface EntradaApropriacao {
  partes: import('@/types/equipamentos').ParteDiaria[]
  ativos: import('@/types/equipamentos').Ativo[]
  medicoes: MedicaoEquipFatura[]
  contratos: import('@/types/equipamentos').ContratoLocacao[]
  os: { ativo: string; custo: number | null; status: string }[]
  abastecimentos: { ativo: string; custo: number | null }[]
  chpDe: Map<string, number> // ativoId → CHP (próprios)
  chiDe: Map<string, number> // ativoId → CHI (próprios)
  obraDe: Map<string, { id: string; nome: string; codigo?: string }> // obraId → obra
  competencia: string // 'AAAA-MM'
}

export function calcularApropriacao(e: EntradaApropriacao): ApropriacaoMes {
  const porObra = new Map<string, ApropriacaoLinhaObra>()
  const porAtivo = new Map<string, ApropriacaoLinhaAtivo>()

  function linhaObra(obraId: string): ApropriacaoLinhaObra {
    let l = porObra.get(obraId)
    if (!l) {
      const o = e.obraDe.get(obraId)
      l = {
        obraId,
        obraNome: o?.nome || 'Obra removida/externa',
        centroCusto: o?.codigo || obraId,
        proprios_produtivas: 0,
        proprios_improdutivas: 0,
        locados: 0,
        manutencao: 0,
        combustivel: 0,
        total: 0,
      }
      porObra.set(obraId, l)
    }
    return l
  }

  function linhaAtivo(
    ativoId: string,
    codigo: string,
    descricao: string,
    obraId: string,
  ): ApropriacaoLinhaAtivo {
    const chave = ativoId + '::' + obraId
    let l = porAtivo.get(chave)
    if (!l) {
      const o = e.obraDe.get(obraId)
      l = {
        ativoId,
        codigo,
        descricao,
        obraId,
        obraNome: o?.nome || 'Obra removida/externa',
        horasProdutivas: 0,
        horasImprodutivas: 0,
        proprios_produtivas: 0,
        proprios_improdutivas: 0,
        locados: 0,
        manutencao: 0,
        combustivel: 0,
        total: 0,
      }
      porAtivo.set(chave, l)
    }
    return l
  }

  const ativoDe = new Map(e.ativos.map((a) => [a.id, a]))

  function acrescentar(
    alvo: ApropriacaoLinhaAtivo,
    campo:
      | 'proprios_produtivas'
      | 'proprios_improdutivas'
      | 'locados'
      | 'manutencao'
      | 'combustivel',
    valor: number,
  ) {
    ;(alvo[campo] as number) = arred2((alvo[campo] as number) + valor)
    alvo.total = arred2(
      alvo.proprios_produtivas +
        alvo.proprios_improdutivas +
        alvo.locados +
        alvo.manutencao +
        alvo.combustivel,
    )
    const lo = linhaObra(alvo.obraId)
    ;(lo[campo] as number) = arred2((lo[campo] as number) + valor)
    lo.total = arred2(
      lo.proprios_produtivas +
        lo.proprios_improdutivas +
        lo.locados +
        lo.manutencao +
        lo.combustivel,
    )
  }

  // 1) horas das partes diárias — próprio: CHP×h prod + CHI×h improd
  for (const p of e.partes) {
    if (p.status === 'Estornada') continue
    if (competenciaDeData(p.data) !== e.competencia) continue
    const a = ativoDe.get(p.ativo)
    if (!a) continue
    const obraId = p.obra || a.obra || ''
    if (!obraId) continue
    const { produtivas, improdutivas } = horasDaParte(p)
    const linha = linhaAtivo(a.id, a.codigo_caf, a.descricao, obraId)
    linha.horasProdutivas = arred1(linha.horasProdutivas + produtivas)
    linha.horasImprodutivas = arred1(linha.horasImprodutivas + improdutivas)

    if (a.origem === 'Próprio') {
      const chp = e.chpDe.get(a.id) || 0
      const chi = e.chiDe.get(a.id) || 0
      if (produtivas > 0) acrescentar(linha, 'proprios_produtivas', arred2(produtivas * chp))
      if (improdutivas > 0) acrescentar(linha, 'proprios_improdutivas', arred2(improdutivas * chi))
    } else if (a.origem === 'Locado') {
      // custo locado entra pela medição do contrato (abaixo), não pela parte
    }
  }

  // 2) locados — boletins de medição cuja competência (periodo_fim) cai no mês;
  //    obra via contrato do boletim (contratoId → contrato → ativo/obra)
  for (const m of e.medicoes) {
    if (competenciaDeData(m.periodo_fim || '') !== e.competencia) continue
    const valor = Number(m.valor) || 0
    if (valor <= 0) continue
    const contrato = e.contratos.find((c) => c.id === m.contrato)
    const ativoId = contrato?.ativo || ''
    const a = ativoId ? ativoDe.get(ativoId) : undefined
    const obraId = contrato?.obra || a?.obra || ''
    if (!obraId) continue
    const linha = linhaAtivo(
      ativoId || 'locado-' + m.id,
      a?.codigo_caf || contrato?.numero || 'LOC',
      a?.descricao || contrato?.descricao_equipamento || 'Equipamento locado',
      obraId,
    )
    acrescentar(linha, 'locados', valor)
  }

  // 3) manutenção — OS não canceladas do mês
  for (const o of e.os) {
    if (o.status === 'Cancelada') continue
    const custo = Number(o.custo) || 0
    if (custo <= 0) continue
    const a = ativoDe.get(o.ativo)
    const obraId = a?.obra || ''
    if (!obraId) continue
    const linha = linhaAtivo(o.ativo, a?.codigo_caf || '—', a?.descricao || 'Ativo', obraId)
    acrescentar(linha, 'manutencao', custo)
  }

  // 4) combustível — abastecimentos do mês
  for (const ab of e.abastecimentos) {
    const custo = Number(ab.custo) || 0
    if (custo <= 0) continue
    const a = ativoDe.get(ab.ativo)
    const obraId = a?.obra || ''
    if (!obraId) continue
    const linha = linhaAtivo(ab.ativo, a?.codigo_caf || '—', a?.descricao || 'Ativo', obraId)
    acrescentar(linha, 'combustivel', custo)
  }

  const porObraArr = [...porObra.values()].sort((x, y) => y.total - x.total)
  const total = arred2(porObraArr.reduce((s, l) => s + l.total, 0))
  return { porObra: porObraArr, porAtivo: [...porAtivo.values()], total }
}
