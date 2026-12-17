// Notificações in-app de OS de equipamentos (coleção equip_os_notificacoes,
// mig 0050): comentários (hook equip_os_comentarios.pb.js), CONCLUSÃO de OS
// (hook equip_os_conclusao.pb.js, mig 0051), ATRIBUIÇÃO de responsável
// (hook equip_os_atribuicao.pb.js, mig 0052 — campo `tipo`) e PLANO DE
// MANUTENÇÃO alterado (hook planos_notificacao.pb.js, mig 0053).
//
// A escrita de NOVA notificação é do servidor (regras de API null). O próprio
// dono pode SÓ marcar como lida: a updateRule da coleção exige
// usuario_destino = @request.auth.id e a regra de campos limita o update ao
// campo `lida`. Tudo o que o sino precisa vem denormalizado no registro
// (os_numero, equipamento, autor_nome, comentario) — nenhuma consulta extra
// para renderizar.

import pb from '@/lib/pocketbase/client'
import type { RecordModel } from 'pocketbase'

export interface NotificacaoOS extends RecordModel {
  id: string
  usuario_destino: string
  os: string
  os_numero: string
  equipamento: string
  autor_comentario: string
  autor_nome: string
  comentario_id: string
  comentario: string
  lida: boolean
  /** 'comentario' (antigas, vazio = comentário), 'conclusao' (mig 0051),
   *  'atribuicao' (mig 0052 — responsável definido ou trocado) ou 'plano'
   *  (mig 0053 — plano de manutenção alterado; `os` vazio, os_numero = nome
   *  do plano). */
  tipo?: 'comentario' | 'conclusao' | 'atribuicao' | 'plano'
  created: string
}

/** Notificações do usuário logado, mais recentes primeiro. */
export async function listarNotificacoesOS(limite = 30): Promise<NotificacaoOS[]> {
  const res = await pb
    .collection('equip_os_notificacoes')
    .getList<NotificacaoOS>(1, limite, { sort: '-created,-id' })
  return res.items || []
}

/** Quantidade de notificações não lidas do usuário logado (badge do sino). */
export async function contarNaoLidasOS(): Promise<number> {
  const res = await pb.collection('equip_os_notificacoes').getList(1, 1, {
    filter: 'lida = false',
  })
  return res.totalItems
}

/** Marca UMA notificação como lida (só o dono consegue — regra da coleção). */
export async function marcarNotificacaoLida(id: string): Promise<void> {
  await pb.collection('equip_os_notificacoes').update(id, { lida: true })
}

/** Marca TODAS as não lidas do usuário como lidas — inclusive as além das 30
 *  do painel. Busca por paginação (o filtro `lida = false` já devolve só as do
 *  usuário logado) e grava uma a uma: a coleção não tem escrita em lote pela
 *  API e cada update é barrado se não for do dono (regra da coleção).
 *  Promise.allSettled: uma falha não impede as demais.
 *  Devolve quantas foram marcadas e quantas falharam. */
export async function zerarNaoLidasOS(): Promise<{ marcadas: number; falhas: number }> {
  const ids: string[] = []
  let pagina = 1
  for (;;) {
    const res = await pb.collection('equip_os_notificacoes').getList<NotificacaoOS>(pagina, 200, {
      filter: 'lida = false',
      sort: '-created,-id',
    })
    ids.push(...res.items.map((n) => n.id))
    if (res.items.length < 200 || pagina * 200 >= res.totalItems) break
    pagina++
  }
  const resultados = await Promise.allSettled(ids.map((id) => marcarNotificacaoLida(id)))
  const falhas = resultados.filter((r) => r.status === 'rejected').length
  return { marcadas: ids.length - falhas, falhas }
}

/** Data/hora da notificação em pt-BR (dd/mm/aaaa às hh:mm). */
export function quandoBR(iso: string): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}
