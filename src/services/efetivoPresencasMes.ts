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
      const idObra = idObraDe(r)
      const nObra = nomeObraDe(r.obra, r.expand) || '—'
      geral.lancamentos++
      const tObra = pegar(obrasMap, idObra, { nome: nObra, t: zero() }).t
      tObra.lancamentos++

      itens.forEach((i) => {
        somar(geral, 1, [i.estado])
        somar(tObra, 1, [i.estado])
        const chave = i.colaborador || `nome:${i.nome?.trim().toLowerCase() || '?'}|obra:${idObra}`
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
      obrasMap.set(idObra, { nome: nObra, t: tObra })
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
