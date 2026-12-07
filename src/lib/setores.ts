// Núcleo de setores (PARTE 1, item 1): regra de baixa/exclusão de ativos de
// equipamentos — permitida APENAS aos setores Diretoria, Logística, Gerência e
// Compras (e sempre aos usuários MASTER Marlon/Carla Martins).
// Reutiliza a regra de alçadas já existente (src/lib/alcadas.ts).

export type SetorEquip = 'Diretoria' | 'Logística' | 'Gerência' | 'Compras'

export const SETORES_BAIXA: SetorEquip[] = ['Diretoria', 'Logística', 'Gerência', 'Compras']

/** O usuário logado pode baixar/excluir ativos? */
export function podeBaixaExclusao(
  papel: string | null | undefined,
  email?: string | null,
): boolean {
  if (!papel && !email) return false
  // MASTER sempre pode (mesma lista de e-mails da alçada de abas)
  if (email) {
    const em = String(email).toLowerCase()
    if (em === 'marlon_martins@construtoraplanner.com.br') return true
    if (em === 'carla_martins@construtoraplanner.com.br') return true
  }
  return !!papel && (SETORES_BAIXA as string[]).includes(papel)
}

export const MSG_SEM_ALCADA_BAIXA =
  'Baixa e exclusão de ativos permitidas apenas aos setores Diretoria, Logística, Gerência e Compras.'

/** Papel/setor a gravar em baixa_por/excluido_por. */
export function nomeSetor(
  papel: string | null | undefined,
  nome: string | null | undefined,
): string {
  const p = papel ? String(papel) : ''
  const n = nome ? String(nome) : ''
  return p ? `${p} — ${n}` : n || '—'
}
