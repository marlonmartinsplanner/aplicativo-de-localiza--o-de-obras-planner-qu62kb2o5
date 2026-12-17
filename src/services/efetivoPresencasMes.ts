// Consolidação MENSAL das presenças do efetivo (aba Efetivo, SST) — relatório
// de leitura que agrega os lançamentos diários já gravados em
// sst_efetivo_presencas (service efetivoPresencas.ts). Nada é gravado: a
// agregação é feita na LEITURA, sem migração. Mesma semântica do dia
// (totaisDeDia): atraso conta como presença, falta+atestado como ausência.

import {
  itensPresenca,
  nomeObraDe,
  listarPresencas,
  type EstadoPresenca,
  type RegistroPresencas,
} from './efetivoPresencas'

export interface TotaisMes {
  /** Registros de obra+data lançados no recorte (dias efetivamente lançados). */
  lancamentos: number
  /** Soma dos previstos dos lançamentos — base da taxa de presença. */
  previstos: number
  presencas: number
  faltas: number
  atestados: number
  saidas: number
  atrasos: number
  /** presencas ÷ previstos dos lançamentos do período; null sem lançamento. */
  taxaPct: number | null
}

export interface LinhaObraMes {
  obraId: string
  obraNome: string
  totais: TotaisMes
}

export interface LinhaColaboradorMes {
  chave: string
  nome: string
  funcao: string
  empresa: string
  /** Dias lançados em que o colaborador aparece no registro do dia. */
  diasLancados: number
  totais: TotaisMes
}

export type { RegistroPresencas } from './efetivoPresencas'

export interface ConsolidacaoMes {
  geral: TotaisMes
  porObra: LinhaObraMes[]
  porColaborador: LinhaColaboradorMes[]
}

function zero(): TotaisMes {
  return {
    lancamentos: 0,
    previstos: 0,
    presencas: 0,
    faltas: 0,
    atestados: 0,
    saidas: 0,
    atrasos: 0,
    taxaPct: null,
  }
}

function somar(t: TotaisMes, prev: number, estados: EstadoPresenca[]) {
  t.previstos += prev
  estados.forEach((e) => {
    if (e === 'presente') t.presencas++
    else if (e === 'falta') t.faltas++
    else if (e === 'atestado') t.atestados++
    else if (e === 'saida') t.saidas++
    else if (e === 'atraso') t.atrasos++
  })
}

function fecharTaxa(t: TotaisMes): TotaisMes {
  t.taxaPct = t.previstos > 0 ? ((t.presencas + t.atrasos) / t.previstos) * 100 : null
  return t
}

/**
 * Consolida o mês (formato 'AAAA-MM') a partir dos registros já carregados.
 * `obraFiltro` vazio = todas as obras.
 */
export function consolidarMes(
  registros: RegistroPresencas[],
  mes: string,
  obraFiltro?: string,
): ConsolidacaoMes {
  const geral = zero()
  const obrasMap = new Map<string, { nome: string; t: TotaisMes }>()
  const colabMap = new Map<
    string,
    { nome: string; funcao: string; empresa: string; t: TotaisMes }
  >()

  registros
    .filter((r) => {
      const data = r.data?.slice(0, 10) || ''
      return data.startsWith(mes) && (!obraFiltro || idObra(r) === obraFiltro)
    })
    .forEach((r) => {
      const itens = itensPresenca(r.presencas)
      if (itens.length === 0) return
      const idObr = idObra(r)
      const nObra = nomeObraDe(r.obra, r.expand) || '—'
      geral.lancamentos++
      const tObra = pegar(obrasMap, idObr, { nome: nObra, t: zero() }).t
      tObra.lancamentos++

      itens.forEach((i) => {
        somar(geral, 1, [i.estado])
        somar(tObra, 1, [i.estado])
        const chave = i.colaborador || `nome:${i.nome?.trim().toLowerCase() || '?'}|obra:${idObr}`
        const c = colabMap.get(chave) || {
          nome: i.nome || '—',
          funcao: i.funcao || '',
          empresa: i.empresa || '',
          t: zero(),
        }
        c.nome = i.nome || c.nome
        c.funcao = i.funcao || c.funcao
        c.empresa = i.empresa || c.empresa
        c.t.lancamentos++
        somar(c.t, 1, [i.estado])
        colabMap.set(chave, c)
      })
      obrasMap.set(idObr, { nome: nObra, t: tObra })
    })

  return {
    geral: fecharTaxa(geral),
    porObra: Array.from(obrasMap.entries())
      .map(([obraId, v]) => ({ obraId, obraNome: v.nome, totais: fecharTaxa(v.t) }))
      .sort((a, b) => a.obraNome.localeCompare(b.obraNome)),
    porColaborador: Array.from(colabMap.entries())
      .map(([chave, v]) => ({
        chave,
        nome: v.nome,
        funcao: v.funcao,
        empresa: v.empresa,
        diasLancados: v.t.lancamentos,
        totais: fecharTaxa(v.t),
      }))
      .sort((a, b) => a.nome.localeCompare(b.nome)),
  }
}

function idObra(r: RegistroPresencas): string {
  return typeof r.obra === 'object' ? r.obra?.id || '' : r.obra
}
function idObraDe(r: RegistroPresencas): string {
  return idObra(r) || ''
}
function pegar<V>(m: Map<string, V>, k: string, padrao: V): V {
  let v = m.get(k)
  if (!v) {
    v = padrao
    m.set(k, v)
  }
  return v
}

/** Lista de registros de um mês (recarrega do banco já filtrado por prefixo de data). */
export async function listarPresencasMes(mes: string): Promise<RegistroPresencas[]> {
  return listarPresencas(`data >= "${mes}-01 00:00:00" && data <= "${mes}-31 23:59:59"`)
}

// ---------- Alertas de faltas recorrentes (só leitura — nada é gravado) ----------
// Critérios (defaults, exibidos na tela):
//  - 3 ou mais ausências no mês (falta + atestado somados); OU
//  - 2 ou mais ausências seguidas na sequência de dias lançados do
//    colaborador — um dia lançado presente/saída/atraso entre elas quebra a
//    sequência.

export interface AlertaFaltaRecorrente {
  chave: string
  nome: string
  funcao: string
  empresa: string
  /** Nomes das obras com lançamento de ausência no período. */
  obras: string[]
  faltas: number
  atestados: number
  /** Total de ausências no mês (faltas + atestados). */
  totalAusencias: number
  /** Maior sequência de ausências em dias lançados seguidos (>= 1). */
  maiorSequencia: number
  /** Datas (AAAA-MM-DD) da maior sequência, quando ela atinge 2 dias ou mais. */
  datasSequencia: string[]
  motivoMensal: boolean
  motivoSequencia: boolean
}

export function alertasFaltasRecorrentes(
  registros: RegistroPresencas[],
  mes: string,
  obraFiltro?: string,
): AlertaFaltaRecorrente[] {
  interface Ev {
    data: string
    ausencia: boolean
  }
  interface Acum {
    nome: string
    funcao: string
    empresa: string
    obras: Set<string>
    faltas: number
    atestados: number
    /** Dias lançados em que o colaborador aparece, em ordem cronológica. */
    eventos: Ev[]
  }
  const map = new Map<string, Acum>()
  const noRecorte = (r: RegistroPresencas) => {
    const data = r.data?.slice(0, 10) || ''
    return data.startsWith(mes) && (!obraFiltro || idObra(r) === obraFiltro)
  }

  // 1º passe: ausências (falta/atestado) — criam os candidatos a alerta.
  registros
    .filter(noRecorte)
    .slice()
    .sort((a, b) => (a.data?.slice(0, 10) || '').localeCompare(b.data?.slice(0, 10) || ''))
    .forEach((r) => {
      const itens = itensPresenca(r.presencas)
      if (itens.length === 0) return
      const idObr = idObra(r)
      const nObra = nomeObraDe(r.obra, r.expand) || '—'
      const data = r.data?.slice(0, 10) || ''

      itens.forEach((i) => {
        if (i.estado !== 'falta' && i.estado !== 'atestado') return
        const chave = i.colaborador || `nome:${i.nome?.trim().toLowerCase() || '?'}|obra:${idObr}`
        const a =
          map.get(chave) ||
          ({
            nome: i.nome || '—',
            funcao: i.funcao || '',
            empresa: i.empresa || '',
            obras: new Set<string>(),
            faltas: 0,
            atestados: 0,
            eventos: [] as Ev[],
          } as Acum)
        a.nome = i.nome || a.nome
        a.funcao = i.funcao || a.funcao
        a.empresa = i.empresa || a.empresa
        a.obras.add(nObra)
        if (i.estado === 'falta') a.faltas++
        else a.atestados++
        // Um evento por dia (mesmo colaborador em 2 registros do mesmo dia
        // não conta como 2 dias lançados).
        const ultimo = a.eventos[a.eventos.length - 1]
        if (data && (!ultimo || ultimo.data !== data)) {
          a.eventos.push({ data, ausencia: true })
        }
        map.set(chave, a)
      })
    })

  // 2º passe: dias lançados SEM ausência (presente/saída/atraso) entram na
  // linha do tempo para quebrar sequências de dias seguidos.
  registros
    .filter(noRecorte)
    .slice()
    .sort((a, b) => (a.data?.slice(0, 10) || '').localeCompare(b.data?.slice(0, 10) || ''))
    .forEach((r) => {
      const itens = itensPresenca(r.presencas)
      const idObr = idObra(r)
      const data = r.data?.slice(0, 10) || ''
      itens.forEach((i) => {
        if (i.estado === 'falta' || i.estado === 'atestado') return
        const chave = i.colaborador || `nome:${i.nome?.trim().toLowerCase() || '?'}|obra:${idObr}`
        const a = map.get(chave)
        if (!a) return // sem ausência no mês: não é candidato a alerta
        const ultimo = a.eventos[a.eventos.length - 1]
        if (data && (!ultimo || ultimo.data !== data)) {
          a.eventos.push({ data, ausencia: false })
        }
      })
    })

  const alertas: AlertaFaltaRecorrente[] = []
  map.forEach((a, chave) => {
    a.eventos.sort((x, y) => x.data.localeCompare(y.data))
    let maior = 0
    let melhor: Ev[] = []
    let run: Ev[] = []
    a.eventos.forEach((ev) => {
      if (ev.ausencia) {
        run.push(ev)
        if (run.length > maior) {
          maior = run.length
          melhor = [...run]
        }
      } else {
        run = []
      }
    })
    const totalAusencias = a.faltas + a.atestados
    if (totalAusencias < 3 && maior < 2) return
    alertas.push({
      chave,
      nome: a.nome,
      funcao: a.funcao,
      empresa: a.empresa,
      obras: Array.from(a.obras).sort((x, y) => x.localeCompare(y)),
      faltas: a.faltas,
      atestados: a.atestados,
      totalAusencias,
      maiorSequencia: maior,
      datasSequencia: maior >= 2 ? melhor.map((e) => e.data) : [],
      motivoMensal: totalAusencias >= 3,
      motivoSequencia: maior >= 2,
    })
  })

  return alertas.sort(
    (x, y) =>
      y.totalAusencias - x.totalAusencias ||
      y.maiorSequencia - x.maiorSequencia ||
      x.nome.localeCompare(y.nome),
  )
}
