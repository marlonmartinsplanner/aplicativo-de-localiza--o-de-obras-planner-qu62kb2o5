// Tipos do módulo D — QUALIDADE (FVS, RNC, RTNC, Painel, Modelos, Histórico).
export type StatusFvs = 'Em preenchimento' | 'Bloqueada' | 'Liberada'
export type ResultadoItem = '' | 'S' | 'N' | 'NA'
export type Criticidade = 'Crítico' | 'Médio' | 'Mínimo'
export type StatusRnc = 'Aberta' | 'Em tratamento' | 'Aguardando eficácia' | 'Encerrada'
export type StatusAcao5W2H = 'Pendente' | 'Em andamento' | 'Concluída'
export type MetodoEficacia = 'Documental' | 'Visual' | 'Entrevista' | 'Reinspeção' | 'Outro'
export type ResultadoEficacia = 'Eficaz' | 'Não eficaz'

export interface ItemFvs {
  codigo: string
  descricao: string
  afericao: string
  valor_padrao: string
  tolerancia: string
  critico: boolean
  resultado: ResultadoItem
  valor_medido: string
  observacao: string
}

export interface RegistroCiencia {
  nome: string
  cargo: string
  data: string
}

export interface AcaoPlano {
  oque: string
  porque: string
  quem: string
  quando: string
  onde: string
  como: string
  quanto: number
  status: StatusAcao5W2H
}

export interface LegendaFoto {
  legenda: string
}

export interface Fvs {
  id: string
  obra: string
  obra_expanded?: ObraResumo | null
  contrato: string
  medicao_num: string
  engenheiro: string
  empreiteiro: string
  servico: string
  frente: string
  trecho: string
  estaca: string
  data_inspecao: string
  verificador: string
  itens: ItemFvs[]
  status: StatusFvs
  observacoes: string
  acoes: string
  fotos: string[]
  fotos_legendas: LegendaFoto[] | null
  fvs_original: string
  rncs: string[]
  concluida: boolean
  numero_fvs: string
  criado_por: string
  /** Assinatura manuscrita ("risco") — PNG em data URL (mig 0040). */
  assinatura_risco?: string
  created: string
  updated: string
  /** @expand:obra */
  expand?: { obra?: ObraResumo }
  collectionId?: string
  collectionName?: string
}

export interface ObraResumo {
  id: string
  codigo: string
  nome: string
  municipio: string
}

export interface Rnc {
  id: string
  numero: string
  obra: string
  obra_expanded?: ObraResumo | null
  fvs: string
  item_codigo: string
  requisito: string
  local: string
  empreiteiro: string
  servico: string
  descricao: string
  criticidade: Criticidade
  prazo: string
  prazo_dias: number
  reincidente: boolean
  status: StatusRnc
  objeto: 'Serviço' | 'Insumo' | ''
  origem: string
  tipo_acao: string
  sistema: string
  origem_falha: string
  anomalia: string
  gut_g: number
  gut_u: number
  gut_t: number
  contencao_acao: string
  contencao_resp: string
  contencao_prazo: string
  contencao_aprovada: boolean
  contencao_descricao: string
  causas_6m: Causa6M[] | null
  cinco_porques: string
  plano: AcaoPlano[] | null
  eficacia_metodo: string
  eficacia_resp: string
  eficacia_data: string
  eficacia_resultado: string
  eficacia_evidencias: string
  rnc_vinculada: string
  fotos: string[]
  ciencia: RegistroCiencia[] | null
  visto_rt: boolean
  visto_gerente: boolean
  visto_diretoria: boolean
  reabertura_justificativa: string
  reabertura_por: string
  reaberta_em: string
  reaberta_por: string
  reaberturas: ReaberturaRnc[] | null
  aberta_em: string
  encerrada_em: string
  criado_por: string
  /** Assinatura manuscrita ("risco") — PNG em data URL (mig 0040). */
  assinatura_risco?: string
  created: string
  updated: string
  /** @expand:obra */
  expand?: { obra?: ObraResumo }
  collectionId?: string
  collectionName?: string
}

/** Registro de uma reabertura de RNC (histórico acumulado em qual_rnc.reaberturas). */
export interface ReaberturaRnc {
  data: string
  por: string
  justificativa: string
}

export interface Causa6M {
  m: string
  resposta: 'Sim' | 'Não'
  desvios: string
}

export interface ModeloServico {
  id: string
  nome: string
  itens: ItemFvs[]
  ativo: boolean
  created: string
  updated: string
  collectionId?: string
  collectionName?: string
}

export interface HistoricoQual {
  id: string
  alvo_tipo: 'FVS' | 'RNC'
  alvo_id: string
  usuario: string
  detalhe: string
  created: string
  collectionId?: string
  collectionName?: string
}

export interface EmissaoRtnc {
  id: string
  obra: string
  data_emissao: string
  rncs: string[] | null
  emitido_por: string
  dados: RtncDados | null
  created: string
  updated: string
  collectionId?: string
  collectionName?: string
}

export interface RtncDados {
  diligencia_inicio?: string
  diligencia_fim?: string
  objeto_inspecao?: string
  localizacao?: string
  descricao_tecnica?: string
  nivel_inspecao?: string
  info_solicitadas?: string
  info_obtidas?: string
  assinatura_rt?: string
}

export const PRAZO_POR_CRITICIDADE: Record<Criticidade, number> = {
  Crítico: 5,
  Médio: 15,
  Mínimo: 30,
}
