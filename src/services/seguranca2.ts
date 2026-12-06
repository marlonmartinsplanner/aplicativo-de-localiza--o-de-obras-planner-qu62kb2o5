// Serviço SST — FASE 2 (controle de risco): APR, OS, PT, inspeções de canteiro.
// Regras duras (APR válida, aptidão, NR-12) também moram no hook sst.pb.js —
// aqui validamos antes para dar mensagem boa, o servidor é a última instância.
// listarObras vem de @/services/obras (nunca recriar aqui).

import pb from '@/lib/pocketbase/client'
import { EXPAND_COLAB, dataBR, diasAte, hojeISO, urlArquivoSst } from './seguranca'
import { listarAtivos } from './equipamentos'
import type { Ativo, RespostaInspecao } from '@/types/equipamentos'
import type {
  Apr,
  AprModelo,
  EtapaApr,
  InspecaoCanteiro,
  ItemInspecaoCanteiro,
  ItemVersoPt,
  OsFuncao,
  OsOperacional,
  Pt,
  PtExecutante,
  RiscoCheck,
  TipoPt,
} from '@/types/seguranca2'

export const EXPAND_APR = 'obra,modelo'
export const EXPAND_PT = 'obra,apr,empresa_executante'
export const EXPAND_PT_EXEC = 'pt,colaborador'
export const EXPAND_OS_OP = 'obra,apr,pt'
export const EXPAND_OS_FUN = 'funcao,obra'

function parseJson<T>(v: T[] | string | undefined | null): T[] {
  if (!v) return []
  if (Array.isArray(v)) return v
  try {
    const p = JSON.parse(v)
    return Array.isArray(p) ? p : []
  } catch {
    return []
  }
}

export const etapasDe = (a: Pick<Apr | AprModelo, 'etapas'>): EtapaApr[] => parseJson(a.etapas)
export const riscosDe = (a: Pick<Apr | AprModelo, 'riscos_check'>): RiscoCheck[] =>
  parseJson(a.riscos_check)
export const versosDe = (p: Pick<Pt, 'versos'>): ItemVersoPt[] => parseJson(p.versos)
export function executantesDe(p: Pick<Pt, 'executantes'>): string[] {
  return parseJson<string | ExecutantePtRefLike>(p.executantes).map((x) =>
    typeof x === 'string' ? x : ((x.colaborador || x.id) as string),
  )
}
type ExecutantePtRefLike = { colaborador?: string; id?: string }
export function itensInspecaoDe(i: Pick<InspecaoCanteiro, 'itens'>): ItemInspecaoCanteiro[] {
  return parseJson(i.itens)
}

export { dataBR, hojeISO, diasAte, urlArquivoSst }

/** APR é válida para emitir PT/OS: Aprovada, não cancelada e dentro da validade. */
export function aprValida(
  apr?: Pick<Apr, 'status' | 'cancelada' | 'valida_ate' | 'codigo'> | null,
): { ok: boolean; motivo: string } {
  if (!apr) return { ok: false, motivo: 'PT exige APR vinculada — emita a APR antes da PT.' }
  if (apr.status !== 'Aprovada')
    return {
      ok: false,
      motivo: `APR ${apr.codigo || ''} não está aprovada (status: ${apr.status}).`,
    }
  if (apr.cancelada) return { ok: false, motivo: `APR ${apr.codigo} está cancelada.` }
  const va = (apr.valida_ate || '').slice(0, 10)
  if (va && va < hojeISO())
    return {
      ok: false,
      motivo: `APR ${apr.codigo} venceu em ${dataBR(va)} — emita nova revisão.`,
    }
  return { ok: true, motivo: '' }
}

/** NR-12: último resultado de inspeção do equipamento bloqueia quando Inapto. */
export function nr12DoAtivo(
  ativo: Pick<Ativo, 'id' | 'codigo_caf' | 'descricao'>,
  inspecoes: { ativo: string; data: string; resultado: 'Apto' | 'Inapto' }[],
): { bloqueado: boolean; motivo: string } {
  const ultima = inspecoes
    .filter((i) => i.ativo === ativo.id)
    .sort((a, b) => (a.data < b.data ? 1 : -1))[0]
  if (ultima && ultima.resultado === 'Inapto') {
    return {
      bloqueado: true,
      motivo: `Equipamento ${ativo.codigo_caf || ativo.descricao} com inspeção INAPTO (NR-12) — bloqueado para uso.`,
    }
  }
  return { bloqueado: false, motivo: '' }
}

// ------------------------------------------------------------------- modelos
export async function listarModelosApr(): Promise<AprModelo[]> {
  return await pb
    .collection('sst_apr_modelo')
    .getFullList<AprModelo>({ sort: 'servico', filter: 'at = true' })
}

export async function criarModeloApr(dados: Partial<AprModelo>): Promise<AprModelo> {
  return await pb.collection('sst_apr_modelo').create<AprModelo>({ at: true, ...dados })
}

export async function atualizarModeloApr(
  id: string,
  dados: Partial<AprModelo>,
): Promise<AprModelo> {
  return await pb.collection('sst_apr_modelo').update<AprModelo>(id, dados)
}

// ----------------------------------------------------------------------- APR
export async function listarAprs(filtro?: string): Promise<Apr[]> {
  return await pb.collection('sst_apr').getFullList<Apr>({
    sort: '-numero',
    filter: filtro,
    expand: EXPAND_APR,
  })
}

export async function criarApr(dados: Partial<Apr>): Promise<Apr> {
  return await pb.collection('sst_apr').create<Apr>(dados)
}

export async function atualizarApr(id: string, dados: Partial<Apr>): Promise<Apr> {
  return await pb.collection('sst_apr').update<Apr>(id, dados)
}

export async function aprovarApr(
  id: string,
  dados: { aprovado_por_seg: string; aprovado_por_lider: string; valida_ate: string },
): Promise<Apr> {
  return await pb.collection('sst_apr').update<Apr>(id, { status: 'Aprovada', ...dados })
}

export async function cancelarApr(id: string, justificativa: string): Promise<Apr> {
  return await pb.collection('sst_apr').update<Apr>(id, {
    status: 'Cancelada',
    cancelada: true,
    cancelamento_justificativa: justificativa,
  })
}

// ---------------------------------------------------------- OS por função
export async function listarOsFuncao(filtro?: string): Promise<OsFuncao[]> {
  return await pb.collection('sst_os_funcao').getFullList<OsFuncao>({
    sort: '-versao',
    filter: filtro,
    expand: EXPAND_OS_FUN,
  })
}

export async function criarOsFuncao(dados: Partial<OsFuncao>): Promise<OsFuncao> {
  return await pb.collection('sst_os_funcao').create<OsFuncao>(dados)
}

export async function assinarOsFuncao(
  id: string,
  dados: { assinada: boolean; assinada_em: string; assinatura_hash: string },
): Promise<OsFuncao> {
  return await pb.collection('sst_os_funcao').update<OsFuncao>(id, dados)
}

// --------------------------------------------------------- OS operacional
export async function listarOsOperacional(filtro?: string): Promise<OsOperacional[]> {
  return await pb.collection('sst_os_operacional').getFullList<OsOperacional>({
    sort: '-numero',
    filter: filtro,
    expand: EXPAND_OS_OP,
  })
}

export async function criarOsOperacional(dados: Partial<OsOperacional>): Promise<OsOperacional> {
  return await pb.collection('sst_os_operacional').create<OsOperacional>(dados)
}

export async function atualizarOsOperacional(
  id: string,
  dados: Partial<OsOperacional>,
): Promise<OsOperacional> {
  return await pb.collection('sst_os_operacional').update<OsOperacional>(id, dados)
}

// ------------------------------------------------------------------------ PT
export async function listarPts(filtro?: string): Promise<Pt[]> {
  return await pb.collection('sst_pt').getFullList<Pt>({
    sort: '-numero',
    filter: filtro,
    expand: EXPAND_PT,
  })
}

export async function criarPt(dados: Partial<Pt>): Promise<Pt> {
  return await pb.collection('sst_pt').create<Pt>(dados)
}

export async function atualizarPt(id: string, dados: Partial<Pt>): Promise<Pt> {
  return await pb.collection('sst_pt').update<Pt>(id, dados)
}

export async function fecharPt(
  id: string,
  dados: {
    status: 'Fechada' | 'Cancelada'
    fechamento_motivo: string
    fechamento_irregularidades?: string
    fechamento_responsavel: string
  },
): Promise<Pt> {
  return await pb.collection('sst_pt').update<Pt>(id, dados)
}

export async function listarPtExecutantes(filtro?: string): Promise<PtExecutante[]> {
  return await pb.collection('sst_pt_executante').getFullList<PtExecutante>({
    sort: '-created',
    filter: filtro,
    expand: EXPAND_PT_EXEC,
  })
}

export async function incluirExecutantePt(dados: Partial<PtExecutante>): Promise<PtExecutante> {
  return await pb.collection('sst_pt_executante').create<PtExecutante>(dados)
}

export async function removerExecutantePt(id: string): Promise<void> {
  await pb.collection('sst_pt_executante').delete(id)
}

// ---------------------------------------------------- inspeções de canteiro
export async function listarInspecoesCanteiro(filtro?: string): Promise<InspecaoCanteiro[]> {
  return await pb.collection('sst_inspecao_canteiro').getFullList<InspecaoCanteiro>({
    sort: '-data',
    filter: filtro,
    expand: 'obra',
  })
}

export async function criarInspecaoCanteiro(
  dados: Partial<InspecaoCanteiro>,
): Promise<InspecaoCanteiro> {
  return await pb.collection('sst_inspecao_canteiro').create<InspecaoCanteiro>(dados)
}

export async function atualizarInspecaoCanteiro(
  id: string,
  dados: Partial<InspecaoCanteiro>,
): Promise<InspecaoCanteiro> {
  return await pb.collection('sst_inspecao_canteiro').update<InspecaoCanteiro>(id, dados)
}

// ------------------------------------------------- NR-12: inspecões equip_*
export interface StatusNr12Ativo {
  ativo: Ativo
  bloqueado: boolean
  motivo: string
}

/** Carrega ativos + última inspeção de cada um para o seletor de equipamentos. */
export async function ativosComStatusNr12(): Promise<StatusNr12Ativo[]> {
  const ativos = await listarAtivos()
  const insps = await pb
    .collection('equip_inspecoes')
    .getFullList<{ ativo: string; data: string; resultado: 'Apto' | 'Inapto' }>({
      sort: '-data',
      fields: 'ativo,data,resultado',
    })
  return ativos.map((a) => {
    const r = nr12DoAtivo(a, insps)
    return { ativo: a, bloqueado: r.bloqueado, motivo: r.motivo }
  })
}

// ------------------------------------------------------ texto do verso da PT
const VERSOS_EMITENTE: Record<string, string[]> = {
  'Altura (NR-35)': [
    'Ancoragem inspecionada e ponto de ancoragem confirmado',
    'Linha de vida / talabarte com absorvedor',
    'Trava-quedas posicionado acima da cabeça',
    'Área sinalizada e isolada abaixo',
  ],
  'Espaço confinado (NR-33)': [
    'Medição de gases (O2, explosividade, toxidade) realizada',
    'Ventilação forçada disponível',
    'Vigia e supervisor de entrada designados',
    'Meios de resgate prontos',
  ],
  Escavação: [
    'Escoramento / talude conforme profundidade',
    'Solo inspecionado após chuva',
    'Sinalização e proteção de borda',
    'Acesso/escada a cada trecho aberto',
  ],
  'Eletricidade (NR-10)': [
    'Desenergização confirmada (5 regras de ouro)',
    'Bloqueio e etiquetagem (LOTO) aplicados',
    'Teste de ausência de tensão realizado',
    'EPI dielétrico disponível',
  ],
  'Trabalho a quente': [
    'Materiais inflamáveis afastados/protetos',
    'Extintor no local do serviço',
    'Vigia de fogo designado',
    'Área liberada 30 min após o serviço (validar com responsável técnico)',
  ],
  'Içamento de carga': [
    'Carga amarrada com lingadas adequadas e inspecionadas',
    'Raio de operação sinalizado',
    'Rádio/sinalização entre operador e sinaleiro',
    'Proibida passagem de carga sobre pessoas',
  ],
  Outros: [
    'Riscos da tarefa revisados com a equipe',
    'EPIs conferidos e em bom estado',
    'Área isolada e sinalizada',
  ],
}

const VERSOS_EXECUTANTE_COMUNS: string[] = [
  'Participei da leitura da APR e concordo com as medidas',
  'Estou apto fisicamente para a tarefa',
  'Recebi e conferi os EPIs listados',
  'Conheço o plano de emergência e os telefones',
]

/** Verso da PT: perguntas por tipo de emitente × executante (padrão FOR-SST). */
export function versoDaPt(tipo: TipoPt, grupo: 'Emitente' | 'Executante'): ItemVersoPt[] {
  if (grupo === 'Emitente') {
    return (VERSOS_EMITENTE[tipo] || VERSOS_EMITENTE['Outros']).map((pergunta) => ({
      grupo,
      pergunta,
      resposta: 'N' as const,
    }))
  }
  const extras: Record<string, string[]> = {
    'Altura (NR-35)': ['Uso correto do cinto tipo paraquedista durante toda a tarefa'],
    'Espaço confinado (NR-33)': ['Permaneço em contato com o vigia durante todo o trabalho'],
    'Eletricidade (NR-10)': ['Trabalho sob supervisão autorizada NR-10'],
  }
  return [...VERSOS_EXECUTANTE_COMUNS, ...(extras[tipo] || [])].map((pergunta) => ({
    grupo,
    pergunta,
    resposta: 'N' as const,
  }))
}
