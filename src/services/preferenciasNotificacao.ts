// Preferências de notificação do USUÁRIO LOGADO (coleção notificacao_preferencias,
// mig 0054): para cada evento, liga/desliga o canal do sino (in-app) e o e-mail.
// Sem linha no banco, tudo vale como ligado (os hooks tratam ausência como permitido).

import pb from '@/lib/pocketbase/client'

export const EVENTOS_NOTIFICACAO = [
  { chave: 'os_comentario', rotulo: 'Comentário na OS' },
  { chave: 'os_concluida', rotulo: 'OS concluída' },
  { chave: 'os_atribuida', rotulo: 'OS atribuída' },
  { chave: 'plano', rotulo: 'Plano de manutenção alterado' },
] as const

export type CanalNotificacao = 'sino' | 'email'

/** Chave do campo na coleção, ex.: os_comentario_sino. */
export type CampoPreferencia =
  `${(typeof EVENTOS_NOTIFICACAO)[number]['chave']}_${CanalNotificacao}`

export type Preferencias = Record<CampoPreferencia, boolean>

interface LinhaPreferencia {
  id: string
  usuario: string
  [campo: string]: unknown
}

const CAMPOS: CampoPreferencia[] = EVENTOS_NOTIFICACAO.flatMap((e) => [
  `${e.chave}_sino` as CampoPreferencia,
  `${e.chave}_email` as CampoPreferencia,
])

/** Tudo ligado — padrão quando o usuário nunca configurou nada. */
export function preferenciasPadrao(): Preferencias {
  const p = {} as Preferencias
  for (const c of CAMPOS) p[c] = true
  return p
}

/** Lê as preferências do usuário logado. Sem linha, devolve tudo ligado. */
export async function carregarPreferencias(): Promise<{
  valores: Preferencias
  id: string | null
}> {
  const uid = pb.authStore.record?.id
  if (!uid) return { valores: preferenciasPadrao(), id: null }
  try {
    const linha = await pb
      .collection('notificacao_preferencias')
      .getFirstListItem<LinhaPreferencia>(`usuario = "${uid}"`)
    const valores = preferenciasPadrao()
    for (const c of CAMPOS) {
      if (typeof linha[c] === 'boolean') valores[c] = linha[c] as boolean
    }
    return { valores, id: linha.id }
  } catch (e) {
    // 404 = usuário ainda sem linha → tudo ligado
    if ((e as { status?: number })?.status === 404) {
      return { valores: preferenciasPadrao(), id: null }
    }
    throw e
  }
}

/** Grava as preferências do usuário logado (cria a linha na primeira vez). */
export async function salvarPreferencias(
  valores: Preferencias,
  idExistente: string | null,
): Promise<string> {
  const uid = pb.authStore.record?.id
  if (!uid) throw new Error('Sessão expirada. Entre novamente para salvar.')
  const corpo = { usuario: uid, ...valores }
  if (idExistente) {
    const r = await pb.collection('notificacao_preferencias').update(idExistente, corpo)
    return r.id
  }
  const r = await pb.collection('notificacao_preferencias').create(corpo)
  return r.id
}
