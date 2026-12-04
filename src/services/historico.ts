import pb from '@/lib/pocketbase/client'
import type { HistoricoAtribuicao } from '@/types'

export const HISTORICO_POR_PAGINA = 20

export interface PaginaHistorico {
  itens: HistoricoAtribuicao[]
  pagina: number
  totalPaginas: number
}

export async function listarHistoricoAtribuicoes(
  pagina = 1,
  porPagina = HISTORICO_POR_PAGINA,
): Promise<PaginaHistorico> {
  try {
    const resultado = await pb
      .collection('historico_atribuicoes')
      .getList<HistoricoAtribuicao>(pagina, porPagina, { sort: '-created' })
    return {
      itens: resultado.items,
      pagina: resultado.page,
      totalPaginas: resultado.totalPages,
    }
  } catch {
    return { itens: [], pagina, totalPaginas: 0 }
  }
}
