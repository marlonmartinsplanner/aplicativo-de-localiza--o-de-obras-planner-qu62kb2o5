// Funções PURAS do módulo Equipamentos — sem efeitos colaterais, testáveis.
// Toda regra parametrizável entra como parâmetro (nada fixo no código).

import type {
  ContratoLocacao,
  LinhaMemoria,
  MemoriaCalculo,
  MotivoParadaMinutos,
  RegraParada,
} from '@/types/equipamentos'

// ---------- arredondamento ----------
export const arred1 = (v: number) => Math.round(v * 10) / 10

// ---------- motivo de parada: uma linha de regra ----------
export type RegraMotivo = { motivo: string; percentual_pago: number; conta_franquia: boolean }

export function horasFaturaveisMotivo(minutos: number, regra: RegraMotivo | undefined): number {
  if (!regra) return minutos / 60 // sem regra cadastrada: conta integral (regra default)
  return (minutos * regra.percentual_pago) / 100 / 60
}

export function horasFranquiaMotivo(minutos: number, regra: RegraMotivo | undefined): number {
  if (!regra) return minutos / 60
  return regra.conta_franquia ? minutos / 60 : 0
}

// ---------- memória de cálculo do boletim ----------
export interface EntradaParte {
  data: string // yyyy-mm-dd
  minutos_produtivos: number
  minutos_parados: MotivoParadaMinutos[]
}

export function calcularMemoria(
  partes: EntradaParte[],
  regras: RegraParada[],
  contrato: Pick<
    ContratoLocacao,
    | 'tarifa'
    | 'unidade'
    | 'franquia_horas_mes'
    | 'pro_rata'
    | 'dias_uteis_apenas'
    | 'valor_mobilizacao'
    | 'valor_desmobilizacao'
    | 'com_combustivel'
  >,
  extras: number,
  descontos: number,
): MemoriaCalculo {
  const linhas: LinhaMemoria[] = []
  let horasFaturaveis = 0
  let horasFranquia = 0

  const diaUtil = (data: string) => {
    const d = new Date(data + 'T12:00:00')
    const dow = d.getDay()
    return dow !== 0 && dow !== 6
  }

  for (const p of partes) {
    if (contrato.dias_uteis_apenas && !diaUtil(p.data)) {
      linhas.push({
        data: p.data,
        tipo: 'Dia não útil',
        formula: 'cláusula: dias úteis apenas — sem cobrança',
        horas: 0,
        valor: 0,
      })
      continue
    }
    const produtivas = p.minutos_produtivos / 60
    horasFaturaveis += produtivas
    horasFranquia += produtivas
    linhas.push({
      data: p.data,
      tipo: 'Horas produtivas',
      formula: `${p.minutos_produtivos} min ÷ 60`,
      horas: arred1(produtivas),
      valor: arred1(produtivas * contrato.tarifa),
    })
    for (const mp of p.minutos_parados) {
      if (!mp.minutos) continue
      const regra = regras.find((r) => r.motivo === mp.motivo)
      const hFat = horasFaturaveisMotivo(mp.minutos, regra)
      const hFra = horasFranquiaMotivo(mp.minutos, regra)
      horasFaturaveis += hFat
      horasFranquia += hFra
      const pct = regra ? regra.percentual_pago : 100
      const conta = regra ? regra.conta_franquia : true
      linhas.push({
        data: p.data,
        tipo: 'Parada — ' + mp.motivo,
        formula: `${mp.minutos} min × ${pct}%${conta ? ' (conta franquia)' : ' (não conta franquia)'}`,
        horas: arred1(hFat),
        valor: arred1(hFat * contrato.tarifa),
      })
    }
  }

  // franquia do período
  let franquiaPeriodo = 0
  if (
    contrato.franquia_horas_mes &&
    contrato.franquia_horas_mes > 0 &&
    contrato.unidade === 'hora'
  ) {
    const diasPeriodo = contarDiasPeriodo(partes, contrato.dias_uteis_apenas)
    const diasMes = contrato.dias_uteis_apenas ? diasUteisDoMes(partes) : diasCorridosDoMes(partes)
    franquiaPeriodo =
      contrato.pro_rata && diasMes > 0
        ? arred1(contrato.franquia_horas_mes * (diasPeriodo / diasMes))
        : contrato.franquia_horas_mes
    linhas.push({
      data: 'período',
      tipo: 'Franquia do período',
      formula: contrato.pro_rata
        ? `${contrato.franquia_horas_mes} h × (${diasPeriodo} d ÷ ${diasMes} d)`
        : `${contrato.franquia_horas_mes} h (mês cheio)`,
      horas: franquiaPeriodo,
      valor: arred1(franquiaPeriodo * contrato.tarifa),
    })
  }

  const horasFaturaveisR = arred1(horasFaturaveis)
  const horasFranquiaR = arred1(horasFranquia)
  const usaFranquia = franquiaPeriodo > horasFaturaveisR
  const horasCobradas = usaFranquia ? franquiaPeriodo : horasFaturaveisR
  if (
    contrato.franquia_horas_mes &&
    contrato.franquia_horas_mes > 0 &&
    contrato.unidade === 'hora'
  ) {
    linhas.push({
      data: 'período',
      tipo: 'Horas cobradas',
      formula: usaFranquia
        ? `max(faturáveis ${horasFaturaveisR} h, franquia ${franquiaPeriodo} h) — franquia prevalece`
        : `max(faturáveis ${horasFaturaveisR} h, franquia ${franquiaPeriodo} h) — faturáveis prevalecem`,
      horas: horasCobradas,
      valor: arred1(horasCobradas * contrato.tarifa),
    })
  }

  const valorLocacao = arred1(horasCobradas * contrato.tarifa)
  const valorMobi = contrato.valor_mobilizacao || 0
  const valorDesm = contrato.valor_desmobilizacao || 0

  if (valorMobi) {
    linhas.push({
      data: 'período',
      tipo: 'Mobilização',
      formula: 'cláusula contratual',
      horas: 0,
      valor: valorMobi,
    })
  }
  if (valorDesm) {
    linhas.push({
      data: 'período',
      tipo: 'Desmobilização',
      formula: 'cláusula contratual',
      horas: 0,
      valor: valorDesm,
    })
  }
  if (extras) {
    linhas.push({
      data: 'período',
      tipo: 'Extras',
      formula: 'lançamentos avulsos',
      horas: 0,
      valor: extras,
    })
  }
  if (descontos) {
    linhas.push({
      data: 'período',
      tipo: 'Descontos',
      formula: 'glosas/avarias/combustível',
      horas: 0,
      valor: -Math.abs(descontos),
    })
  }

  const total = arred1(valorLocacao + valorMobi + valorDesm + extras - Math.abs(descontos))
  linhas.push({
    data: 'total',
    tipo: 'TOTAL DO BOLETIM',
    formula: 'soma das linhas',
    horas: horasCobradas,
    valor: total,
  })

  return {
    linhas,
    horas_faturaveis: horasFaturaveisR,
    horas_franquia: horasFranquiaR,
    franquia_periodo: franquiaPeriodo,
    horas_cobradas: horasCobradas,
    tarifa: contrato.tarifa,
    valor_locacao: valorLocacao,
    mobilizacao: valorMobi,
    desmobilizacao: valorDesm,
    extras,
    descontos,
    valor: total,
  }
}

function contarDiasPeriodo(partes: EntradaParte[], soUteis: boolean): number {
  if (!partes.length) return 0
  const datas = partes.map((p) => p.data).sort()
  const ini = new Date(datas[0] + 'T12:00:00')
  const fim = new Date(datas[datas.length - 1] + 'T12:00:00')
  let n = 0
  for (const d = new Date(ini); d <= fim; d.setDate(d.getDate() + 1)) {
    if (soUteis) {
      const dow = d.getDay()
      if (dow !== 0 && dow !== 6) n++
    } else n++
  }
  return n
}

function diasCorridosDoMes(partes: EntradaParte[]): number {
  if (!partes.length) return 30
  const ultima = partes[partes.length - 1].data
  const d = new Date(ultima + 'T12:00:00')
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
}

function diasUteisDoMes(partes: EntradaParte[]): number {
  if (!partes.length) return 22
  const ultima = partes[partes.length - 1].data
  const d = new Date(ultima + 'T12:00:00')
  let n = 0
  for (let dia = 1; dia <= new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); dia++) {
    const dow = new Date(d.getFullYear(), d.getMonth(), dia).getDay()
    if (dow !== 0 && dow !== 6) n++
  }
  return n
}

// ---------- bloqueios automáticos ----------
export type MotivoBloqueioEquip = {
  origem: 'checklist' | 'preventiva' | 'documento' | 'os'
  detalhe: string
}

export function bloqueiosDoAtivo(args: {
  ultimaInspecaoInapta: boolean
  preventivaVencida: boolean
  documentoVencido: boolean
  osCorretivaComParadaAberta: boolean
}): MotivoBloqueioEquip[] {
  const m: MotivoBloqueioEquip[] = []
  if (args.ultimaInspecaoInapta)
    m.push({ origem: 'checklist', detalhe: 'Checklist com item crítico "Não atende"' })
  if (args.preventivaVencida)
    m.push({ origem: 'preventiva', detalhe: 'Manutenção preventiva vencida (tempo/horas)' })
  if (args.documentoVencido)
    m.push({ origem: 'documento', detalhe: 'Documento obrigatório vencido' })
  if (args.osCorretivaComParadaAberta)
    m.push({ origem: 'os', detalhe: 'OS corretiva aberta com ativo parado' })
  return m
}

// ---------- validações de parte diária ----------
export interface ValidacaoParteArgs {
  horimetro_inicial: number
  horimetro_final: number
  minutos_produtivos: number
  minutos_parados: MotivoParadaMinutos[]
  ultimoHorimetroFinal: number | null // null = primeiro lançamento
  toleranciaHorimetro: number // horas
  toleranciaHoras: number // horas
  justificativa: string
}

export interface ErroValidacaoParte {
  campo: string
  mensagem: string
}

export function validarParteDiaria(args: ValidacaoParteArgs): ErroValidacaoParte[] {
  const erros: ErroValidacaoParte[] = []
  if (args.horimetro_final < args.horimetro_inicial) {
    erros.push({ campo: 'horimetro_final', mensagem: 'Horímetro final deve ser ≥ inicial.' })
  }
  if (args.ultimoHorimetroFinal != null) {
    const dif = Math.abs(args.horimetro_inicial - args.ultimoHorimetroFinal)
    if (dif > args.toleranciaHorimetro && !args.justificativa.trim()) {
      erros.push({
        campo: 'justificativa_divergencia',
        mensagem: `Horímetro inicial difere do final do último lançamento (${arred1(args.ultimoHorimetroFinal)} h). Justificativa obrigatória.`,
      })
    }
  }
  const horasApontadas =
    (args.minutos_produtivos + args.minutos_parados.reduce((s, m) => s + m.minutos, 0)) / 60
  const difHorimetro = args.horimetro_final - args.horimetro_inicial
  if (difHorimetro >= 0 && Math.abs(horasApontadas - difHorimetro) > args.toleranciaHoras) {
    erros.push({
      campo: 'minutos_produtivos',
      mensagem: `Horas apontadas (${arred1(horasApontadas)} h) divergem da diferença de horímetro (${arred1(difHorimetro)} h). Tolerância: ${arred1(args.toleranciaHoras)} h.`,
    })
  }
  return erros
}

// ---------- preventiva: vencida? ----------
export function preventivaVencida(args: {
  por_tempo_dias: number | null
  por_horas: number | null
  por_km: number | null
  diasDesdeUltima: number | null
  horasDesdeUltima: number | null
  kmDesdeUltima: number | null
}): boolean {
  if (
    args.por_tempo_dias &&
    args.diasDesdeUltima != null &&
    args.diasDesdeUltima >= args.por_tempo_dias
  )
    return true
  if (args.por_horas && args.horasDesdeUltima != null && args.horasDesdeUltima >= args.por_horas)
    return true
  if (args.por_km && args.kmDesdeUltima != null && args.kmDesdeUltima >= args.por_km) return true
  // nunca realizada: considera vencida se houver plano ativo
  if (args.por_tempo_dias && args.diasDesdeUltima == null) return true
  if (args.por_horas && args.horasDesdeUltima == null) return true
  return false
}

// ---------- formatadores ----------
export function horas1(v: number): string {
  return arred1(v).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
}

export function minutosEmHoras(min: number): string {
  const h = Math.floor(min / 60)
  const m = min % 60
  return h > 0 ? `${h}h${m > 0 ? String(m).padStart(2, '0') : ''}` : `${m} min`
}
