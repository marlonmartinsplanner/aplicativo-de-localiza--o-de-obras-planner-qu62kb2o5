import pb from '@/lib/pocketbase/client'

// Auditoria de login — coleção `auditoria_logins` (migração 0037).
// A escrita é feita só pelo hook de servidor (auditoriaLogin.pb.js), que grava
// cada tentativa de autenticação, inclusive as feitas fora da UI.

export interface RegistroLogin {
  id: string
  email: string
  sucesso: boolean
  metodo: string
  ip: string
  userAgent: string
  created: string
}

export const LOGINS_POR_PAGINA = 20

export interface PaginaLogins {
  itens: RegistroLogin[]
  pagina: number
  totalPaginas: number
  total: number
}

export type FiltroResultadoLogin = 'todos' | 'sucesso' | 'falha'

export async function listarLogins(
  pagina = 1,
  opcoes?: {
    email?: string
    resultado?: FiltroResultadoLogin
    porPagina?: number
  },
): Promise<PaginaLogins> {
  const porPagina = opcoes?.porPagina ?? LOGINS_POR_PAGINA
  const filtros: string[] = []
  const email = (opcoes?.email || '').trim()
  if (email) filtros.push(`email ~ "${email.replace(/"/g, '\\"')}"`)
  if (opcoes?.resultado === 'sucesso') filtros.push('sucesso = true')
  if (opcoes?.resultado === 'falha') filtros.push('sucesso = false')

  try {
    const r = await pb.collection('auditoria_logins').getList<RegistroLogin>(pagina, porPagina, {
      sort: '-created',
      filter: filtros.join(' && '),
    })
    return {
      itens: r.items,
      pagina: r.page,
      totalPaginas: r.totalPages,
      total: r.totalItems,
    }
  } catch {
    return { itens: [], pagina, totalPaginas: 0, total: 0 }
  }
}
