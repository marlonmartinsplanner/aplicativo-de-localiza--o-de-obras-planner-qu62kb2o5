/** Types Fase 3 SST: Treinamentos, Saúde (ASO), Ocorrências/CAT, CIPA, Documentos legais. */

// ---------- Treinamentos ----------
export interface Treinamento {
  id: string
  obra: string | { id: string; nome: string } | null
  nome: string
  nr?: string
  modalidade: 'presencial' | 'ead' | 'distancia' | 'palestra'
  cargaHoraria: number
  periodicidadeMeses: number
  ativo: boolean
  expand?: { obra?: { id: string; nome: string } }
}

export interface TurmaItemPresenca {
  colaborador: string
  nome?: string
  status: 'presente' | 'falta' | 'justificado'
  resultado: 'aprovado' | 'reprovado' | ''
}

export interface TurmaTreinamento {
  id: string
  obra: string | { id: string; nome: string }
  treinamento: string | { id: string; nome: string }
  inicio: string
  fim?: string
  instrutor: string
  qualificacaoInstrutor?: string
  respTecnico: string
  conteudo: string
  itens: TurmaItemPresenca[] | string
  concluida: boolean
  /** Assinatura manuscrita ("risco") — PNG data URL no próprio registro (mig 0040). */
  assinatura_risco?: string
  criado_por?: string
  expand?: { obra?: { id: string; nome: string }; treinamento?: { id: string; nome: string } }
}

// ---------- Saúde (ASO + atestados) ----------
export type TipoAso = 'admissional' | 'periodico' | 'retorno' | 'mudanca_risco' | 'demissional'
export interface AsoItemAptidao {
  altura: boolean
  confinado: boolean
  eletricidade: boolean
  maquinas: boolean
}
export interface Aso {
  id: string
  obra: string | { id: string; nome: string } | null
  colaborador: string | { id: string; nome: string }
  tipo: TipoAso
  medico: string
  crm: string
  dataEmissao: string
  validade: string
  resultado: 'apto' | 'apto_com_restricao' | 'inapto'
  aptidoes?: AsoItemAptidao | string
  obs?: string
  expand?: { colaborador?: { id: string; nome: string }; obra?: { id: string; nome: string } }
}

export type TipoAtestado = 'atestado' | 'afastamento'
export interface Atestado {
  id: string
  obra: string | { id: string; nome: string } | null
  colaborador: string | { id: string; nome: string }
  tipo: TipoAtestado
  inicio: string
  fim: string
  diasPerdidos: number
  cid?: string
  consentimento: boolean
  obs?: string
  /** Foto/PDF do atestado (campo file da mig. 0032) — presença = registrado. */
  anexo?: string | null
  criado_por?: string
  updated?: string
  expand?: { colaborador?: { id: string; nome: string } }
}

// ---------- Ocorrências / CAT ----------
export type TipoOcorrencia =
  | 'quase_acidente'
  | 'incidente'
  | 'acidente_sem_afastamento'
  | 'acidente_com_afastamento'
  | 'doenca_ocupacional'

export interface AcaoFase3 {
  oQue: string
  responsavel: string
  prazo: string
  concluida: boolean
  eficaciaVerificada: boolean
}

export interface Ocorrencia {
  id: string
  obra: string | { id: string; nome: string } | null
  tipo: TipoOcorrencia
  dataHora: string
  local: string
  envolvidos: string
  testemunhas: string
  descricao: string
  parteCorpo?: string
  agenteCausador?: string
  /** Dias perdidos declarados na investigação — fonte primária da TG. */
  diasPerdidos?: number | null
  /** Foto (campo file, múltiplo) — nomes dos arquivos salvos no PocketBase. */
  fotos?: string | string[] | null
  criado_por?: string
  porques?: string
  cat?: string
  catData?: string
  catPrazo?: string
  acoes?: AcaoFase3[] | string
  assinaturaHash?: string
  assinaturaDataUrl?: string
  /** Assinatura manuscrita ("risco") — PNG data URL no próprio registro (mig 0040). */
  assinatura_risco?: string
  updated?: string
  expand?: { obra?: { id: string; nome: string } }
}

export function catPrazo(dataHora: string): string {
  const d = new Date(dataHora)
  d.setDate(d.getDate() + 1)
  return d.toISOString().slice(0, 10)
}

export function catVencida(catPrazoIso: string, catEnviada: string): boolean {
  if (catEnviada) return false
  return new Date(catPrazoIso + 'T23:59:59').getTime() < Date.now()
}

// ---------- CIPA ----------
export interface CipaMandato {
  id: string
  obra: string | { id: string; nome: string } | null
  ano: number
  efetivos: number
  suplentes: number
  totalTabela: number
  eleicaoData?: string
  posseData?: string
  membros: { nome: string; tipo: 'efetivo' | 'suplente' | 'designado' }[]
  reunioes: { data: string; pauta: string; ata?: string }[]
  treinamentoData?: string
}

// ---------- Documentação legal por obra ----------
export type StatusDocLegal = 'ok' | 'vence_breve' | 'vencido' | 'pendente'
export interface ItemDocLegal {
  id: string
  obra: string | { id: string; nome: string } | null
  documento: string
  vencimento: string
  arquivo?: string | null
  obs?: string
}

export interface ChecklistDocInfo {
  nome: string
  diasAlerta: number
}

export const DOCS_LEGALAIS: ChecklistDocInfo[] = [
  { nome: 'PGR do canteiro', diasAlerta: 30 },
  { nome: 'PCMSO', diasAlerta: 30 },
  { nome: 'CNO', diasAlerta: 30 },
  { nome: 'Comunicação Prévia de Obra', diasAlerta: 60 },
  { nome: 'ART de execução', diasAlerta: 0 },
  { nome: 'ART de SST', diasAlerta: 30 },
  { nome: 'Projeto instalações elétricas provisórias', diasAlerta: 60 },
  { nome: 'Plano de emergência e rota hospitalar', diasAlerta: 60 },
  { nome: 'CIPA ou designado', diasAlerta: 30 },
  { nome: 'SESMT dimensionado', diasAlerta: 60 },
  { nome: 'Convenção coletiva', diasAlerta: 30 },
  { nome: 'Acordo de compensação / banco de horas', diasAlerta: 30 },
  { nome: 'Documentação dos subempreiteiros', diasAlerta: 15 },
]

// ---------- Painel ----------
export interface KpiAlerta {
  tipo: 'aso' | 'treinamento' | 'ca' | 'documento' | 'colaborador' | 'cat'
  mensagem: string
  janela: 7 | 15 | 30
  obra?: string
  colaborador?: string
}

export interface KpisSst {
  // Reativos
  acidentesAfastamento: number
  acidentesSemAfastamento: number
  homensHora: number
  diasPerdidos: number
  taxaFrequencia: number
  taxaGravidade: number
  diasSemAcidente: number
  // Proativos
  pctAptos: number
  pctDds: number
  aprsEmitidas: number
  ptsEmitidas: number
  ptsCanceladas: number
  inspecoesRealizadas: number
  ncsAbertas: number
  ncsVencidas: number
  quaseAcidentes: number
}
