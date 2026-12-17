// Serviço do lançamento nominal de PRESENÇAS DO EFETIVO (aba Efetivo, SST).
// Coleção sst_efetivo_presencas (mig 0056): um registro por obra+data
// (índice único) com o campo JSON `presencas` — um item por colaborador com
// nome/função/empresa DENORMALIZADOS, o estado do dia e uma observação livre
// (espelha a mensagem de WhatsApp da Segurança: Faltas, Atestado, Saída,
// Atraso, Obs). Cuidado: presencasDe() de services/seguranca.ts tipa a
// presença de DDS — formato DIFERENTE; o parse aqui é próprio.

import pb from '@/lib/pocketbase/client'

export type EstadoPresenca = 'presente' | 'falta' | 'atestado' | 'saida' | 'atraso'

export const ESTADOS_PRESENCA: { valor: EstadoPresenca; rotulo: string; cor: string }[] = [
  { valor: 'presente', rotulo: 'Presente', cor: '#15803d' },
  { valor: 'falta', rotulo: 'Falta', cor: '#b91c1c' },
  { valor: 'atestado', rotulo: 'Atestado', cor: '#b45309' },
  { valor: 'saida', rotulo: 'Saída', cor: '#7c3aed' },
  { valor: 'atraso', rotulo: 'Atraso', cor: '#a16207' },
]

export interface ItemPresenca {
  colaborador: string
  nome: string
  funcao: string
  empresa: string
  estado: EstadoPresenca
  obs?: string
}

export interface RegistroPresencas {
  id: string
  obra: string | { id: string; nome: string }
  data: string
  presencas: ItemPresenca[] | string
  criado_por: string
  created: string
  updated: string
  expand?: { obra?: { id: string; nome: string } }
}

export interface TotaisDia {
  previstos: number
  presencas: number
  faltasAtestados: number
  saidas: number
  atrasos: number
  taxaPct: number | null
}

/** Parse PRÓPRIO do JSON de presenças (formato ≠ presencasDe de seguranca.ts). */
export function itensPresenca(v: ItemPresenca[] | string | undefined | null): ItemPresenca[] {
  if (!v) return []
  if (Array.isArray(v)) return v
  try {
    const p = JSON.parse(v)
    return Array.isArray(p) ? p : []
  } catch {
    return []
  }
}

export function totaisDeDia(lista: ItemPresenca[]): TotaisDia {
  const previstos = lista.length
  const faltas = lista.filter((i) => i.estado === 'falta').length
  const atestados = lista.filter((i) => i.estado === 'atestado').length
  const saidas = lista.filter((i) => i.estado === 'saida').length
  const atrasos = lista.filter((i) => i.estado === 'atraso').length
  const presencas = lista.filter((i) => i.estado === 'presente' || i.estado === 'atraso').length
  // Falta + atestado contam como ausência na taxa; atraso conta como presença.
  const taxaPct = previstos > 0 ? (presencas / previstos) * 100 : null
  return { previstos, presencas, faltasAtestados: faltas + atestados, saidas, atrasos, taxaPct }
}

export function nomeObraDe(
  obra: string | { id: string; nome: string } | undefined,
  expand?: { obra?: { id: string; nome: string } },
): string {
  if (typeof obra === 'object') return obra?.nome || ''
  return expand?.obra?.nome || ''
}

export async function listarPresencas(filtro?: string): Promise<RegistroPresencas[]> {
  return await pb.collection('sst_efetivo_presencas').getFullList<RegistroPresencas>({
    sort: '-data,-created',
    filter: filtro,
    expand: 'obra',
  })
}

/** Lançamento do dia para obra+data (null quando ainda não existe). */
export async function buscarPresencas(
  obraId: string,
  data: string,
): Promise<RegistroPresencas | null> {
  try {
    return await pb
      .collection('sst_efetivo_presencas')
      .getFirstListItem<RegistroPresencas>(
        `obra = "${obraId}" && data >= "${data} 00:00:00" && data <= "${data} 23:59:59"`,
        { expand: 'obra' },
      )
  } catch {
    return null
  }
}

function payload(itens: ItemPresenca[], criadoPor: string): Record<string, unknown> {
  return { presencas: JSON.stringify(itens), criado_por: criadoPor }
}

/** Grava o lançamento do dia (upsert: cria, ou atualiza o registro existente de obra+data). */
export async function salvarPresencas(
  obraId: string,
  data: string,
  itens: ItemPresenca[],
  criadoPor: string,
): Promise<{ registro: RegistroPresencas; novo: boolean }> {
  const existente = await buscarPresencas(obraId, data)
  if (existente) {
    const registro = await pb
      .collection('sst_efetivo_presencas')
      .update<RegistroPresencas>(existente.id, payload(itens, criadoPor))
    return { registro, novo: false }
  }
  const registro = await pb
    .collection('sst_efetivo_presencas')
    .create<RegistroPresencas>({ obra: obraId, data, ...payload(itens, criadoPor) })
  return { registro, novo: true }
}

export async function excluirPresencas(id: string): Promise<void> {
  await pb.collection('sst_efetivo_presencas').delete(id)
}
