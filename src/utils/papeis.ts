import type { Perfil, PapelUsuario } from '../types/rotina'

export const PAPEIS: PapelUsuario[] = [
  'Diretoria',
  'Coordenação',
  'Engenheiro',
  'Técnico',
  'Mestre',
  'Segurança',
  'Compras',
  'Financeiro',
  'Jurídico',
  'RH',
]

export const COR_POR_PAPEL: Record<PapelUsuario, string> = {
  Diretoria: 'bg-red-900/40 text-red-200 border-red-700/50',
  Coordenação: 'bg-blue-900/40 text-blue-200 border-blue-700/50',
  Engenheiro: 'bg-sky-900/40 text-sky-200 border-sky-700/50',
  Técnico: 'bg-teal-900/40 text-teal-200 border-teal-700/50',
  Mestre: 'bg-amber-900/40 text-amber-200 border-amber-700/50',
  Segurança: 'bg-orange-900/40 text-orange-200 border-orange-700/50',
  Compras: 'bg-emerald-900/40 text-emerald-200 border-emerald-700/50',
  Financeiro: 'bg-purple-900/40 text-purple-200 border-purple-700/50',
  Jurídico: 'bg-rose-900/40 text-rose-200 border-rose-700/50',
  RH: 'bg-lime-900/40 text-lime-200 border-lime-700/50',
}

export const DESC_PAPEL: Record<PapelUsuario, string> = {
  Diretoria: 'Visão geral, aprovações e notificações escaladas',
  Coordenação: 'Acompanhamento das obras e escalonamentos',
  Engenheiro: 'RDO, APR, ocorrências e rotinas da obra',
  Técnico: 'Apoio técnico em campo',
  Mestre: 'Condução de DDS e frentes de serviço',
  Segurança: 'DDS, APR, EPI/EPC e acidentes',
  Compras: 'Solicitações de material',
  Financeiro: 'Medições e contratos',
  Jurídico: 'Pareceres em ocorrências contratuais',
  RH: 'Comunicação de acidentes e integração',
}

export function papelDoPerfil(perfil?: Perfil | null): PapelUsuario | null {
  return perfil?.papel ?? null
}

/** Perfil do usuário logado, buscando por e-mail na lista de perfis. */
export function perfilDoUsuario(perfis: Perfil[], email?: string | null): Perfil | null {
  if (!email) return null
  return perfis.find((p) => p.email.toLowerCase() === email.toLowerCase()) ?? null
}
