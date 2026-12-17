import pb from '@/lib/pocketbase/client'

// Alçadas de acesso por aba do app — modeladas na coleção `alcadas_abas`
// (um registro por usuário, campo `alcadas` JSON, criada pela migração 0027).
// Consulte os níveis em NIVEIS_ALCADA e use nivelEfetivo() nas telas.
// Definir alçadas é exclusividade dos usuários MASTER (Marlon e Carla Martins).

export type NivelAlcada = 'LER' | 'EDITAR' | 'MODIFICAR' | 'NAO_ACESSAR' | 'BLOQUEAR'

export const NIVEIS_ALCADA: { valor: NivelAlcada; rotulo: string; desc: string }[] = [
  { valor: 'LER', rotulo: 'LER', desc: 'Só visualização — nenhum botão de gravar.' },
  { valor: 'EDITAR', rotulo: 'EDITAR', desc: 'Pode gravar registros novos e os próprios.' },
  { valor: 'MODIFICAR', rotulo: 'MODIFICAR', desc: 'Pode gravar e alterar registros de outros.' },
  { valor: 'NAO_ACESSAR', rotulo: 'NÃO ACESSAR', desc: 'Aba escondida da navegação.' },
  { valor: 'BLOQUEAR', rotulo: 'BLOQUEAR', desc: 'Aba visível, mas bloqueada ao abrir.' },
]

export const ABAS_APP = [
  'Mapa',
  'Painel',
  'Obras',
  'Engenheiros',
  'Medição',
  'Terceirizados',
  'Equipamentos',
  'Qualidade',
  'Almoxarifado',
  'Segurança',
  'Auditoria',
  'Usuários',
] as const

export type AbaApp = (typeof ABAS_APP)[number]

// Rota do app → aba da alçada
export const ROTA_PARA_ABA: Record<string, AbaApp> = {
  '/mapa': 'Mapa',
  '/painel': 'Painel',
  '/obras': 'Obras',
  '/engenheiros': 'Engenheiros',
  '/medicao': 'Medição',
  '/terceirizados': 'Terceirizados',
  '/equipamentos': 'Equipamentos',
  '/qualidade': 'Qualidade',
  '/almoxarifado': 'Almoxarifado',
  '/seguranca': 'Segurança',
  '/auditoria': 'Auditoria',
  '/usuarios': 'Usuários',
}

export type AlcadasPorAba = Partial<Record<AbaApp, NivelAlcada>>

// E-mails dos usuários MASTER — definem as alçadas e têm acesso total.
const MASTERS = [
  'marlon_martins@construtoraplanner.com.br',
  'carla_martins@construtoraplanner.com.br',
]

export function ehMaster(email: string | null | undefined): boolean {
  if (!email) return false
  return MASTERS.includes(email.toLowerCase())
}

export function nivelPadrao(): NivelAlcada {
  return 'MODIFICAR'
}

export function alcadasDoUsuario(idUsuario: string): Promise<AlcadasPorAba> {
  return pb
    .collection('alcadas_abas')
    .getFirstListItem(`usuario = "${idUsuario}"`)
    .then((r) => (r.alcadas || {}) as AlcadasPorAba)
    .catch(() => ({}))
}

export function salvarAlcadas(
  idUsuario: string,
  alcadas: AlcadasPorAba,
  permissoes?: PermissoesPorAba,
): Promise<void> {
  const dados: Record<string, unknown> = { alcadas }
  if (permissoes) dados.permissoes = permissoes
  return pb
    .collection('alcadas_abas')
    .getFirstListItem(`usuario = "${idUsuario}"`)
    .then((r) => pb.collection('alcadas_abas').update(r.id, dados))
    .catch((e) => {
      if (String((e as Error).message).includes('The requested resource')) {
        // ainda não existe registro para o usuário — cria
        return pb
          .collection('alcadas_abas')
          .create({ usuario: idUsuario, ...dados })
          .then(() => undefined)
      }
      throw e
    })
}

// ---------- Permissões granulares por aba (ler/editar/criar/excluir) ----------
// Campo `permissoes` (JSON) em alcadas_abas, criado pela migração 0035.

export type PermAba = 'ler' | 'editar' | 'criar' | 'excluir'

export interface PermsAba {
  ler: boolean
  editar: boolean
  criar: boolean
  excluir: boolean
}

export const PERMS_TODAS: PermsAba = { ler: true, editar: true, criar: true, excluir: true }
export const PERMS_NENHUMA: PermsAba = { ler: false, editar: false, criar: false, excluir: false }

export type PermissoesPorAba = Partial<Record<AbaApp, PermsAba>>

/** Traduz um nível antigo (radio) para o conjunto de permissões equivalente. */
export function permsDeNivel(n: NivelAlcada): PermsAba {
  switch (n) {
    case 'MODIFICAR':
      return { ...PERMS_TODAS }
    case 'EDITAR':
      return { ler: true, editar: true, criar: true, excluir: false }
    case 'LER':
      return { ler: true, editar: false, criar: false, excluir: false }
    default:
      return { ...PERMS_NENHUMA }
  }
}

/** Traduz o conjunto de permissões de volta para o nível antigo (consumido pelas telas). */
export function nivelDePerms(p: PermsAba): NivelAlcada {
  if (!p.ler) return 'NAO_ACESSAR'
  if (p.editar && p.criar && p.excluir) return 'MODIFICAR'
  if (p.editar || p.criar || p.excluir) return 'EDITAR'
  return 'LER'
}

/** Permissões efetivas: MASTER tem tudo; senão o que foi marcado; sem marca, herda o nível antigo. */
export function permsEfetivas(
  permissoes: PermissoesPorAba | null | undefined,
  alcadas: AlcadasPorAba | null | undefined,
  aba: AbaApp,
  email: string | null | undefined,
): PermsAba {
  if (ehMaster(email)) return { ...PERMS_TODAS }
  const p = permissoes?.[aba]
  if (p) return { ...PERMS_NENHUMA, ...p }
  return permsDeNivel(nivelDe(alcadas, aba))
}

export function permissoesDoUsuario(idUsuario: string): Promise<PermissoesPorAba> {
  return pb
    .collection('alcadas_abas')
    .getFirstListItem(`usuario = "${idUsuario}"`)
    .then((r) => (r.permissoes || {}) as PermissoesPorAba)
    .catch(() => ({}))
}

export function nivelDe(alcadas: AlcadasPorAba | null | undefined, aba: AbaApp): NivelAlcada {
  return alcadas?.[aba] ?? nivelPadrao()
}

/** MASTER: sempre total. Caso contrário, o nível gravado. */
export function nivelEfetivo(
  alcadas: AlcadasPorAba | null | undefined,
  aba: AbaApp,
  email: string | null | undefined,
): NivelAlcada {
  if (ehMaster(email)) return 'MODIFICAR'
  return nivelDe(alcadas, aba)
}

export function podeAcessar(nivel: NivelAlcada): boolean {
  return nivel !== 'NAO_ACESSAR' && nivel !== 'BLOQUEAR'
}

/** Acesso a um módulo, já considerando restrição por papel:
 *  - MASTER tem acesso a tudo, sempre;
 *  - "Usuários e alçadas de acesso" é exclusivo dos masters;
 *  - demais módulos seguem a alçada/permissões gravadas do usuário. */
export function podeAcessarModulo(
  aba: AbaApp,
  email: string | null | undefined,
  permsDaAba: PermsAba,
): boolean {
  if (ehMaster(email)) return true
  if (aba === 'Usuários') return false
  return !!permsDaAba.ler
}

/** Gravação permitida (EDITAR/MODIFICAR) — usado para desabilitar botões. */
export function podeGravar(nivel: NivelAlcada): boolean {
  return nivel === 'EDITAR' || nivel === 'MODIFICAR'
}
