import pb from '@/lib/pocketbase/client'
import type { Medicao } from '@/types'

export const MEDICOES_POR_PAGINA = 20

export interface PaginaMedicoes {
  itens: Medicao[]
  pagina: number
  totalPaginas: number
}

/** Lista paginada das medições (mais recente primeiro), opcionalmente de uma só obra */
export async function listarMedicoes(pagina = 1, obraId?: string): Promise<PaginaMedicoes> {
  try {
    const resultado = await pb
      .collection('medicoes')
      .getList<Medicao>(pagina, MEDICOES_POR_PAGINA, {
        sort: '-created',
        filter: obraId ? `obra = "${obraId}"` : '',
      })
    return {
      itens: resultado.items,
      pagina: resultado.page,
      totalPaginas: resultado.totalPages,
    }
  } catch {
    return { itens: [], pagina, totalPaginas: 0 }
  }
}

export async function criarMedicao(dados: {
  obra: string
  valor: number
  valor_previsto?: number
  percentual?: number
  data?: string
  obs?: string
  registrado_por?: string
  registrado_por_nome?: string
}): Promise<Medicao> {
  return await pb.collection('medicoes').create<Medicao>(dados)
}

/** Soma acumulada das medições de uma obra */
export async function totalMedidoDaObra(obraId: string): Promise<number> {
  const pagina = await listarMedicoes(1, obraId)
  // getList traz só a 1ª página — para o total acumulado percorre todas as páginas
  let soma = pagina.itens.reduce((acc, m) => acc + (m.valor || 0), 0)
  let pag = pagina.pagina
  const total = pagina.totalPaginas
  while (pag < total) {
    pag += 1
    const proxima = await listarMedicoes(pag, obraId)
    soma += proxima.itens.reduce((acc, m) => acc + (m.valor || 0), 0)
  }
  return soma
}

/** Última medição registrada de uma obra (mais recente primeiro) */
export async function ultimaMedicaoDaObra(obraId: string): Promise<Medicao | null> {
  const pagina = await listarMedicoes(1, obraId)
  return pagina.itens[0] || null
}
