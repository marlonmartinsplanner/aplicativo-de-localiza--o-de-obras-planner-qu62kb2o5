// Regras puras da Fase 2 (Gestão) — parte 1: custo horário (9.4) e apropriação.
// Sem I/O e sem React. Formato numérico já vem de uiEquip (numeroBR etc.).
// Parte 2 (KPIs, fatura, alertas) está em regrasGestaoKpi.ts, que importa daqui.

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
