import pb from '@/lib/pocketbase/client'
import type {
  AcaoPlano,
  Causa6M,
  EmissaoRtnc,
  Fvs,
  HistoricoQual,
  ItemFvs,
  ModeloServico,
  RegistroCiencia,
  RtncDados,
  Rnc,
} from '@/types/qualidade'
import { PRAZO_POR_CRITICIDADE } from '@/types/qualidade'
import type { Obra } from '@/types'

export const EXPAND_OBRA = 'obra'
const COLECAO = {
  fvs: 'qual_fvs',
  rnc: 'qual_rnc',
  modelos: 'qual_modelos_servico',
  historico: 'qual_historico',
  emissoes: 'qual_rtnc_emissoes',
} as const

// ---------------------------------------------------------------- helpers
function agoraISO() {
  return new Date().toISOString().replace('T', ' ').slice(0, 19) + 'Z'
}
function hojeISO() {
  return new Date().toISOString().slice(0, 10)
}
export function urlArquivoDe(
  rec: { collectionId?: string; collectionName?: string; id: string },
  nome: string,
) {
  if (!nome) return ''
  return pb.files.getURL(
    { id: rec.id, collectionId: rec.collectionId || rec.collectionName || '' } as any,
    nome,
  )
}
export function dataBR(iso?: string) {
  if (!iso) return '—'
  const d = iso.length === 10 ? new Date(iso + 'T12:00:00') : new Date(iso)
  if (isNaN(d.getTime())) return iso
  return d.toLocaleDateString('pt-BR')
}
export function dataHoraBR(iso?: string) {
  if (!iso) return '—'
  const d = new Date(iso)
  if (isNaN(d.getTime())) return iso
  return d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
}
export function moedaBR(v: number | undefined) {
  return (v ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

// ---------------------------------------------------------------- obras
export async function listarObrasQual(): Promise<Obra[]> {
  return pb
    .collection('obras')
    .getFullList({ sort: 'codigo', filter: 'situacao != "Concluída"' }) as Promise<Obra[]>
}

// ---------------------------------------------------------------- FVS
export async function listarFvs(filtro = ''): Promise<Fvs[]> {
  return pb.collection(COLECAO.fvs).getFullList({
    sort: '-created',
    expand: EXPAND_OBRA,
    filter: filtro,
  }) as Promise<Fvs[]>
}

export async function criarFvs(dados: Partial<Fvs>, itens: ItemFvs[]): Promise<Fvs> {
  const auth = pb.authStore.record as { name?: string; email?: string } | null
  const rec = (await pb.collection(COLECAO.fvs).create({
    obra: dados.obra,
    contrato: dados.contrato || '',
    medicao_num: dados.medicao_num || '',
    engenheiro: dados.engenheiro || '',
    empreiteiro: dados.empreiteiro || '',
    servico: dados.servico,
    frente: dados.frente || '',
    trecho: dados.trecho || '',
    estaca: dados.estaca || '',
    data_inspecao: dados.data_inspecao || hojeISO(),
    verificador: dados.verificador || auth?.name || '',
    itens,
    status: 'Em preenchimento',
    observacoes: dados.observacoes || '',
    acoes: dados.acoes || '',
    fvs_original: dados.fvs_original || '',
    concluida: false,
    criado_por: auth?.name || auth?.email || '',
  })) as unknown as Fvs
  return rec
}

export async function atualizarFvs(id: string, dados: Record<string, unknown>): Promise<Fvs> {
  return pb.collection(COLECAO.fvs).update(id, dados) as Promise<Fvs>
}

export async function concluirFvs(id: string): Promise<Fvs> {
  return pb.collection(COLECAO.fvs).update(id, { concluida: true }) as Promise<Fvs>
}

/** Cria uma reinspeção a partir de uma FVS bloqueada: copia itens, zera resultados, liga à original. */
export async function criarReinspecao(fvs: Fvs): Promise<Fvs> {
  const itensZerados: ItemFvs[] = (fvs.itens || []).map((i) => ({
    ...i,
    resultado: '',
    valor_medido: '',
    observacao: '',
  }))
  return criarFvs(
    {
      obra: fvs.obra,
      contrato: fvs.contrato,
      medicao_num: fvs.medicao_num,
      engenheiro: fvs.engenheiro,
      empreiteiro: fvs.empreiteiro,
      servico: fvs.servico,
      frente: fvs.frente,
      trecho: fvs.trecho,
      estaca: fvs.estaca,
      verificador: fvs.verificador,
      fvs_original: fvs.id,
      observacoes: 'Reinspeção da FVS de ' + dataBR(fvs.data_inspecao),
    },
    itensZerados,
  )
}

// ---------------------------------------------------------------- RNC
export async function listarRnc(filtro = ''): Promise<Rnc[]> {
  return pb.collection(COLECAO.rnc).getFullList({
    sort: '-created',
    expand: EXPAND_OBRA,
    filter: filtro,
  }) as Promise<Rnc[]>
}

export async function criarRnc(dados: Partial<Rnc>): Promise<Rnc> {
  const auth = pb.authStore.record as { name?: string; email?: string } | null
  const criticidade = dados.criticidade || 'Médio'
  const corpo: Record<string, unknown> = {
    obra: dados.obra,
    fvs: dados.fvs || '',
    item_codigo: dados.item_codigo || '',
    requisito: dados.requisito || '',
    local: dados.local || '',
    empreiteiro: dados.empreiteiro || '',
    servico: dados.servico || '',
    descricao: dados.descricao,
    criticidade,
    status: 'Aberta',
    objeto: dados.objeto || 'Serviço',
    origem: dados.origem || 'Inspeção interna (FVS)',
    tipo_acao: dados.tipo_acao || 'Corretiva',
    sistema: dados.sistema || 'Outro',
    origem_falha: dados.origem_falha || '',
    anomalia: dados.anomalia || 'Endógena',
    gut_g: dados.gut_g || 1,
    gut_u: dados.gut_u || 1,
    gut_t: dados.gut_t || 1,
    contencao_acao: dados.contencao_acao || '',
    contencao_resp: dados.contencao_resp || '',
    contencao_prazo: dados.contencao_prazo || '',
    contencao_aprovada: false,
    contencao_descricao: dados.contencao_descricao || '',
    causas_6m: dados.causas_6m || [],
    cinco_porques: dados.cinco_porques || '',
    plano: dados.plano || [],
    ciencia: dados.ciencia || [],
    reincidente: false,
    criado_por: auth?.name || auth?.email || '',
  }
  // o prazo é definido no SERVIDOR (hook) pela criticidade; se já vier preenchido, respeita.
  if (dados.prazo) corpo.prazo = dados.prazo
  return pb.collection(COLECAO.rnc).create(corpo) as Promise<Rnc>
}

export async function atualizarRnc(id: string, dados: Record<string, unknown>): Promise<Rnc> {
  return pb.collection(COLECAO.rnc).update(id, dados) as Promise<Rnc>
}

export async function encerrarRnc(id: string): Promise<Rnc> {
  return pb.collection(COLECAO.rnc).update(id, { status: 'Encerrada' }) as Promise<Rnc>
}

export async function reabrirRnc(id: string, justificativa: string): Promise<Rnc> {
  const auth = pb.authStore.record as { name?: string; email?: string } | null
  return pb.collection(COLECAO.rnc).update(id, {
    status: 'Em tratamento',
    reabertura_justificativa: justificativa,
    // data/por gravados no SERVIDOR pelo hook (reaberta_em / reaberta_por / reaberturas)
    reabertura_por: auth?.name || auth?.email || '',
  }) as Promise<Rnc>
}

// ---------------------------------------------------------------- Catálogos (anomalias / origens de falha)
export interface CatalogoItem {
  id: string
  codigo: string
  descricao: string
  ativo: boolean
  criado_por: string
}

export async function listarCatalogo(tipo: 'anomalias' | 'origens'): Promise<CatalogoItem[]> {
  const colecao = tipo === 'anomalias' ? 'qual_cat_anomalias' : 'qual_cat_origens_falha'
  return pb.collection(colecao).getFullList({ sort: 'codigo' }) as Promise<CatalogoItem[]>
}

export async function criarCatalogo(
  tipo: 'anomalias' | 'origens',
  codigo: string,
  descricao: string,
): Promise<CatalogoItem> {
  const auth = pb.authStore.record as { name?: string; email?: string } | null
  const colecao = tipo === 'anomalias' ? 'qual_cat_anomalias' : 'qual_cat_origens_falha'
  return pb.collection(colecao).create({
    codigo: codigo.trim(),
    descricao: descricao.trim(),
    ativo: true,
    criado_por: auth?.name || auth?.email || '',
  }) as Promise<CatalogoItem>
}

export async function atualizarCatalogo(
  tipo: 'anomalias' | 'origens',
  id: string,
  dados: { descricao?: string; ativo?: boolean },
): Promise<CatalogoItem> {
  const colecao = tipo === 'anomalias' ? 'qual_cat_anomalias' : 'qual_cat_origens_falha'
  return pb.collection(colecao).update(id, dados) as Promise<CatalogoItem>
}

// ---------------------------------------------------------------- Modelos de serviço
export async function listarModelos(): Promise<ModeloServico[]> {
  return pb.collection(COLECAO.modelos).getFullList({ sort: 'nome' }) as Promise<ModeloServico[]>
}

export async function salvarModelo(
  id: string | null,
  nome: string,
  itens: ItemFvs[],
): Promise<ModeloServico> {
  if (id) {
    return pb.collection(COLECAO.modelos).update(id, { nome, itens }) as Promise<ModeloServico>
  }
  return pb
    .collection(COLECAO.modelos)
    .create({ nome, itens, ativo: true }) as Promise<ModeloServico>
}

// ---------------------------------------------------------------- Histórico
export async function listarHistorico(
  alvoTipo: 'FVS' | 'RNC',
  alvoId: string,
): Promise<HistoricoQual[]> {
  return pb.collection(COLECAO.historico).getFullList({
    sort: '-created',
    filter: `alvo_tipo = "${alvoTipo}" && alvo_id = "${alvoId}"`,
  }) as Promise<HistoricoQual[]>
}

// ---------------------------------------------------------------- RTNC
export async function listarEmissoes(): Promise<EmissaoRtnc[]> {
  return pb.collection(COLECAO.emissoes).getFullList({ sort: '-created' }) as Promise<EmissaoRtnc[]>
}

export async function registrarEmissao(
  obra: string,
  rncs: string[],
  dados: RtncDados,
): Promise<EmissaoRtnc> {
  const auth = pb.authStore.record as { name?: string; email?: string } | null
  return pb.collection(COLECAO.emissoes).create({
    obra,
    data_emissao: agoraISO(),
    rncs,
    emitido_por: auth?.name || auth?.email || '',
    dados,
  }) as Promise<EmissaoRtnc>
}

// ---------------------------------------------------------------- cálculos do painel
export function gutDe(rnc: Rnc): number {
  return (rnc.gut_g || 0) * (rnc.gut_u || 0) * (rnc.gut_t || 0)
}

export function prazoVencido(rnc: Rnc): boolean {
  if (rnc.status === 'Encerrada' || !rnc.prazo) return false
  return new Date(rnc.prazo).getTime() < Date.now()
}

export function diasParaPrazo(rnc: Rnc): number {
  if (!rnc.prazo) return Infinity
  return Math.ceil((new Date(rnc.prazo).getTime() - Date.now()) / 86400000)
}

export function podeEncerrar(rnc: Rnc): boolean {
  const plano = (rnc.plano || []) as AcaoPlano[]
  return (
    rnc.eficacia_resultado === 'Eficaz' &&
    plano.length > 0 &&
    plano.every((a) => a.status === 'Concluída') &&
    rnc.visto_rt === true
  )
}

/** % de FVS liberadas na 1ª inspeção — só fichas ORIGINAIS (sem reinspeção). */
export function pctLiberadasPrimeira(fichas: Fvs[]): {
  pct: number
  liberadas: number
  originais: number
} {
  const originais = fichas.filter((f) => !f.fvs_original)
  const concluidas = originais.filter((f) => f.status !== 'Em preenchimento')
  if (concluidas.length === 0) return { pct: 0, liberadas: 0, originais: 0 }
  const liberadas = concluidas.filter((f) => f.status === 'Liberada').length
  return {
    pct: Math.round((liberadas / concluidas.length) * 100),
    liberadas,
    originais: concluidas.length,
  }
}

export function tempoMedioEncerramento(rncs: Rnc[]): number {
  const encerradas = rncs.filter((r) => r.status === 'Encerrada' && r.aberta_em && r.encerrada_em)
  if (encerradas.length === 0) return 0
  const soma = encerradas.reduce(
    (acc, r) =>
      acc + (new Date(r.encerrada_em).getTime() - new Date(r.aberta_em).getTime()) / 86400000,
    0,
  )
  return Math.round((soma / encerradas.length) * 10) / 10
}

export function pareto6M(rncs: Rnc[]): { m: string; total: number }[] {
  const NOMES = ['Método', 'Material', 'Mão de obra', 'Máquina', 'Medição', 'Meio ambiente']
  const contagem = Object.fromEntries(NOMES.map((n) => [n, 0]))
  for (const r of rncs) {
    for (const c of (r.causas_6m || []) as Causa6M[]) {
      if (c.resposta === 'Sim' && c.m in contagem) contagem[c.m]++
    }
  }
  return NOMES.map((n) => ({ m: n, total: contagem[n] })).sort((a, b) => b.total - a.total)
}

export { PRAZO_POR_CRITICIDADE }
export type { AcaoPlano, RegistroCiencia, CatalogoItem }
