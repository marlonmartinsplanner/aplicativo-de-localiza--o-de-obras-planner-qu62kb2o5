// Serviços do módulo Equipamentos — acesso PocketBase (coleções equip_*).

import pb from '@/lib/pocketbase/client'
import type {
  Abastecimento,
  Ativo,
  AtivoLote,
  Cautela,
  ContratoLocacao,
  EventoEquip,
  Inspecao,
  MedicaoEquip,
  ModeloChecklist,
  OrdemServico,
  ParteDiaria,
  PlanoManutencao,
  RegraParada,
  TipoEventoEquip,
  TransferenciaEquip,
} from '@/types/equipamentos'
import { STATUS_ATIVO } from '@/types/equipamentos'
import { baixarXlsxPlanner } from '@/lib/exportarXlsxPlanner'
import { dataHoraBR } from '@/components/equipamentos/uiEquip'

// PocketBase aceita data/hora em ISO com offset; gravamos com -03:00 (America/Sao_Paulo).
export function agoraISO(): string {
  const d = new Date()
  const off = -3 * 60
  const local = new Date(d.getTime() + (off + d.getTimezoneOffset()) * 60000)
  return local.toISOString().replace('Z', '-03:00')
}

export function hojeISO(): string {
  const d = new Date()
  const off = -3 * 60
  const local = new Date(d.getTime() + (off + d.getTimezoneOffset()) * 60000)
  return local.toISOString().slice(0, 10)
}

async function listar<T>(
  colecao: string,
  filtro: string,
  sort = '-created',
  expand = '',
): Promise<T[]> {
  return pb.collection(colecao).getFullList<T>({
    filter: filtro,
    sort,
    ...(expand ? { expand } : {}),
  })
}

// URL de arquivo do PocketBase — recebe o registro (com collectionId/Name).
export function urlArquivoDe(
  rec: { id: string; collectionId?: string; collectionName?: string },
  nome: string,
): string {
  if (!nome) return ''
  return pb.files.getURL(rec as never, nome)
}

// ---------- Categorias ----------
export const listarCategorias = () =>
  listar<import('@/types/equipamentos').Categoria>('equip_categorias', '', 'nome')
export const criarCategoria = (dados: Record<string, unknown>) =>
  pb.collection('equip_categorias').create(dados)

// ---------- Modelos de checklist ----------
export const listarModelosChecklist = () =>
  listar<ModeloChecklist>('equip_modelos_checklist', 'ativo = true', 'nome')

export async function criarModeloChecklist(dados: {
  nome: string
  tipo: string
  aplicavel_classe: string
  itens: unknown[]
}) {
  return pb.collection('equip_modelos_checklist').create({ ...dados, ativo: true })
}

// ---------- Ativos ----------
export const listarAtivos = () =>
  listar<Ativo>('equip_ativos', 'deletado != true', '-updated', 'categoria,obra')

export async function criarAtivo(dados: FormData | Record<string, unknown>) {
  const rec = await pb.collection('equip_ativos').create(dados)
  return rec as unknown as Ativo
}

export async function atualizarAtivo(id: string, dados: Record<string, unknown>) {
  return pb.collection('equip_ativos').update(id, dados)
}

// ---------- Lotes (classe A) ----------
export const listarLotes = () => listar<AtivoLote>('equip_ativos_lote', '', '-updated', 'obra')
export const criarLote = (dados: Record<string, unknown>) =>
  pb.collection('equip_ativos_lote').create(dados)
export const atualizarLote = (id: string, dados: Record<string, unknown>) =>
  pb.collection('equip_ativos_lote').update(id, dados)

// ---------- Eventos (log imutável) ----------
export const listarEventos = (filtro: string) =>
  listar<EventoEquip>('equip_eventos', filtro, '-data,-created')

export async function registrarEvento(ev: {
  ativo?: string
  lote?: string
  tipo: TipoEventoEquip
  de?: string
  para?: string
  detalhe?: string
  usuario: string
  data?: string
  foto?: File | null
}) {
  const body: Record<string, unknown> = {
    ativo: ev.ativo || '',
    lote: ev.lote || '',
    tipo: ev.tipo,
    de: ev.de || '',
    para: ev.para || '',
    detalhe: ev.detalhe || '',
    data: ev.data || agoraISO(),
    usuario: ev.usuario,
  }
  if (ev.foto) {
    const fd = new FormData()
    Object.entries(body).forEach(([k, v]) => fd.append(k, String(v ?? '')))
    fd.append('foto', ev.foto)
    return pb.collection('equip_eventos').create(fd)
  }
  return pb.collection('equip_eventos').create(body)
}

// ---------- Histórico de transferências (coleção equip_transferencias) ----------
// Gravado somente pelo hook equipamentos.pb.js — a UI só lê.
export const listarTransferencias = (filtro: string) =>
  listar<TransferenciaEquip>(
    'equip_transferencias',
    filtro,
    '-data,-created',
    'ativo,obra_origem,obra_destino,usuario_id',
  )

export const listarTransferenciasAtivo = (ativoId: string) =>
  listarTransferencias(`ativo = "${ativoId}"`)

/** Exporta o histórico de transferências em .xlsx com a identidade Planner. */
export function exportarTransferenciasXlsx(
  transferencias: TransferenciaEquip[],
  contexto = 'equipamentos',
): void {
  const cabecalho = ['Data/hora', 'De onde', 'Para onde', 'Usuário', 'Observação']
  const linhas = transferencias.map((t) => [
    dataHoraBR(t.data),
    t.origem_almoxarifado || !t.expand?.obra_origem?.nome
      ? 'Almoxarifado central'
      : t.expand.obra_origem.nome,
    t.destino_almoxarifado || !t.expand?.obra_destino?.nome
      ? 'Almoxarifado central'
      : t.expand.obra_destino.nome,
    t.usuario || '—',
    t.observacao || '',
  ])
  baixarXlsxPlanner(
    `transferencias-${contexto}.xlsx`,
    'Histórico de transferências — Planner Engenharia',
    cabecalho,
    linhas,
    'Transferências',
  )
}

// ---------- Cautelas ----------
export const listarCautelas = (filtro = '') =>
  listar<Cautela>('equip_cautelas', filtro, '-data,-created', 'ativo,obra')

export async function criarCautela(dados: Record<string, unknown>) {
  return pb.collection('equip_cautelas').create(dados)
}

export async function devolverCautela(id: string, dados: Record<string, unknown>) {
  return pb.collection('equip_cautelas').update(id, dados)
}

// ---------- Inspeções ----------
export const listarInspecoes = (filtro = '') =>
  listar<Inspecao>('equip_inspecoes', filtro, '-data,-created', 'ativo,lote,modelo')

export async function criarInspecao(dados: Record<string, unknown>) {
  return pb.collection('equip_inspecoes').create(dados)
}

// ---------- Planos de manutenção ----------
export const listarPlanos = () =>
  listar<PlanoManutencao>(
    'equip_planos_manutencao',
    'ativo_plano = true',
    '-updated',
    'ativo,categoria,obra',
  )

export const criarPlano = (dados: Record<string, unknown>) =>
  pb.collection('equip_planos_manutencao').create(dados)
export const atualizarPlano = (id: string, dados: Record<string, unknown>) =>
  pb.collection('equip_planos_manutencao').update(id, dados)

// ---------- OS ----------
export const listarOS = (filtro = '') =>
  listar<OrdemServico>(`equip_os`, filtro, '-aberta_em,-created', 'ativo,plano,obra')

// Aceita objeto simples ou FormData (quando há fotos a enviar).
export async function criarOS(dados: FormData | Record<string, unknown>) {
  const ultima = await pb.collection('equip_os').getList(1, 1, { sort: '-created' })
  const seq = ultima.items.length ? Number(ultima.items[0].numero.replace(/\D/g, '')) + 1 : 1
  const numero = 'OS-' + String(seq).padStart(5, '0')
  // a OS nasce já com a obra atual do ativo (a obra acompanha o equipamento;
  // o hook equipamentos.pb.js também carimba no servidor, cobrindo qualquer
  // caminho de escrita — aqui é o mesmo valor, ida imediata à tela).
  if (dados instanceof FormData) {
    const ativoId = String(dados.get('ativo') || '')
    const obra = dados.get('obra') || (ativoId ? await ativoObra(ativoId) : null)
    dados.set('numero', numero)
    dados.set('status', 'Aberta')
    dados.set('aberta_em', agoraISO())
    dados.set('obra', String(obra || ''))
    return pb.collection('equip_os').create(dados)
  }
  const ativoId = String(dados.ativo || '')
  const obra = dados.obra || (ativoId ? await ativoObra(ativoId) : null)
  return pb
    .collection('equip_os')
    .create({ ...dados, obra, numero, status: 'Aberta', aberta_em: agoraISO() })
}

// obra atual do ativo, para carimbar em OS/plano recém-criados (null quando
// o ativo não tem obra — Almoxarifado central).
async function ativoObra(ativoId: string): Promise<string | null> {
  try {
    const a = await pb.collection('equip_ativos').getOne(ativoId)
    return (a as { obra?: string }).obra || null
  } catch (_) {
    return null
  }
}

export const atualizarOS = (id: string, dados: FormData | Record<string, unknown>) =>
  pb.collection('equip_os').update(id, dados)

// ---------- Contratos de locação ----------
export const listarContratos = () =>
  listar<ContratoLocacao>('equip_contratos_locacao', '', '-created', 'ativo,obra')

export async function criarContrato(dados: Record<string, unknown>) {
  return pb.collection('equip_contratos_locacao').create(dados)
}

export const atualizarContrato = (id: string, dados: FormData | Record<string, unknown>) =>
  pb.collection('equip_contratos_locacao').update(id, dados)

// ---------- Regras de parada ----------
export const listarRegras = (contratoId?: string) =>
  listar<RegraParada>(
    'equip_regras_parada',
    contratoId ? `contrato = "${contratoId}"` : '',
    'motivo',
  )

export const criarRegra = (dados: Record<string, unknown>) =>
  pb.collection('equip_regras_parada').create(dados)
export const removerRegra = (id: string) => pb.collection('equip_regras_parada').delete(id)

// ---------- Partes diárias ----------
export const listarPartes = (filtro = '') =>
  listar<ParteDiaria>('equip_partes_diarias', filtro, '-data,-created', 'ativo,obra,contrato')

export async function criarParte(dados: Record<string, unknown>) {
  return pb.collection('equip_partes_diarias').create(dados)
}

export const atualizarParte = (id: string, dados: Record<string, unknown>) =>
  pb.collection('equip_partes_diarias').update(id, dados)

// ---------- Abastecimentos ----------
export const listarAbastecimentos = (filtro = '') =>
  listar<Abastecimento>('equip_abastecimentos', filtro, '-data,-created')

export async function criarAbastecimento(dados: Record<string, unknown>) {
  return pb.collection('equip_abastecimentos').create(dados)
}

// ---------- Medições (boletins) ----------
export const listarMedicoesEquip = (contratoId?: string) =>
  listar<MedicaoEquip>(
    'equip_medicoes',
    contratoId ? `contrato = "${contratoId}"` : '',
    '-periodo_fim',
  )

export const atualizarMedicaoEquip = (id: string, dados: Record<string, unknown>) =>
  pb.collection('equip_medicoes').update(id, dados)

export async function criarMedicaoEquip(dados: Record<string, unknown>) {
  return pb.collection('equip_medicoes').create(dados)
}

// ---------- Fase 2 (Gestão) ----------
export const listarParametrosCusto = () =>
  listar<import('@/types/gestao').ParametroCustoRecord>(
    'equip_param_custo',
    '',
    '-updated',
    'ativo',
  )

export const criarParametroCusto = (dados: Record<string, unknown>) =>
  pb.collection('equip_param_custo').create(dados)

export const atualizarParametroCusto = (id: string, dados: Record<string, unknown>) =>
  pb.collection('equip_param_custo').update(id, dados)

export const removerParametroCusto = (id: string) => pb.collection('equip_param_custo').delete(id)

export const listarDocumentosAtivos = () =>
  listar<import('@/types/equipamentos').DocumentoAtivo>('equip_documentos', '', '-updated', 'ativo')

export async function parametroConfigStr(nome: string, padrao: string): Promise<string> {
  try {
    const rec = await pb.collection('equip_config').getFirstListItem(`parametro = "${nome}"`)
    return String(rec.valor ?? padrao) || padrao
  } catch (_) {
    return padrao
  }
}

export const salvarParametroConfig = (nome: string, valor: string) =>
  pb.collection('equip_config').create({ parametro: nome, valor })

// ---------- Config ----------
export async function parametroConfig(nome: string, padrao: number): Promise<number> {
  try {
    const rec = await pb.collection('equip_config').getFirstListItem(`parametro = "${nome}"`)
    return Number(rec.valor) || padrao
  } catch (_) {
    return padrao
  }
}

// ---------- status seguro ----------
export const STATUS_VALIDOS = STATUS_ATIVO

// ---------- Usuários (responsável da OS) ----------
// {id, nome} de cada usuário — resolve o campo `criado_por` (id do usuário)
// das OS de equipamentos para o nome do responsável. Vem do hook
// usuarios_nomes.pb.js (rota /backend/v1/planner/usuarios, só autenticados,
// sem e-mail/papel): a regra de lista de `users` não deixa o navegador
// resolver o nome por conta própria.
export async function listarUsuarios(): Promise<Array<{ id: string; nome: string }>> {
  const res = await pb.send<{ usuarios: Array<{ id: string; nome: string }> }>(
    '/backend/v1/planner/usuarios',
    { method: 'GET' },
  )
  return res.usuarios || []
}

// ---------- Comentários da OS (equip_os_comentarios, mig 0049) ----------
// Histórico imutável de andamento da OS: a escrita é feita SOMENTE pelo hook
// equip_os_comentarios.pb.js (rota /backend/v1/planner/os-comentarios) — as
// regras de API da coleção não permitem create/update/delete. O autor vem do
// token (servidor), nunca do cliente.

export interface ComentarioOS {
  id: string
  os: string
  autor: string
  autor_nome: string
  texto: string
  created: string
}

/** Comentários de uma OS, em ordem cronológica (mais antigo primeiro — rastro
 *  de leitura do andamento). Leitura autenticada, sem gate de alçada. */
export async function listarComentariosOS(osId: string): Promise<ComentarioOS[]> {
  const res = await pb.send<{ comentarios: ComentarioOS[] }>(
    `/backend/v1/planner/os-comentarios?os=${encodeURIComponent(osId)}`,
    { method: 'GET' },
  )
  return res.comentarios || []
}

/** Grava um comentário na OS (autor = usuário do token, resolvido no
 *  servidor). Exige a MESMA alçada de edição em Equipamentos do diálogo — o
 *  servidor recusa com 403 quem não tem. */
export async function comentarOS(osId: string, texto: string): Promise<ComentarioOS> {
  const res = await pb.send<{ comentario: ComentarioOS }>('/backend/v1/planner/os-comentarios', {
    method: 'POST',
    body: { os: osId, texto },
  })
  return res.comentario
}
