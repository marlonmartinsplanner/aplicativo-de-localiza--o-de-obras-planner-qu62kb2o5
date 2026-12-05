// Tipos da FASE 1 das Diretrizes 2026 — ROTINA DE CAMPO (Gestão de Obra + Segurança).

export type PapelUsuario =
  | 'Diretoria'
  | 'Coordenação'
  | 'Engenheiro'
  | 'Técnico'
  | 'Mestre'
  | 'Segurança'
  | 'Compras'
  | 'Financeiro'
  | 'Jurídico'
  | 'RH'

export interface Perfil {
  id: string
  nome: string
  email: string
  papel: PapelUsuario
  ativo: boolean
}

export interface Colaborador {
  id: string
  nome: string
  cpf: string
  empresa: 'Própria' | 'Empreiteiro'
  empreiteiro: string
  empreiteiro_expanded?: { id: string; nome_razao: string }
  funcao: string
  ativo: boolean
  /** Preenchido em memória pelo service: integração registrada? */
  integrado?: boolean
}

export interface Integracao {
  id: string
  colaborador: string
  colaborador_expanded?: { id: string; nome: string }
  data: string
  instrutor: string
  conteudo: string
  assinatura: string
}

export interface TemaDds {
  id: string
  tema: string
  categoria: 'Geral' | 'Altura' | 'Elétrico' | 'Máquinas e ferramentas' | 'Saúde' | 'EPI'
  ativo: boolean
  /** Última data em que o tema foi abordado na obra (preenchido em memória). */
  ultima_vez_na_obra?: string | null
}

export interface PresencaDds {
  id: string
  dds: string
  nome: string
  empresa: string
  assinatura: string
}

export interface Dds {
  id: string
  obra: string
  obra_expanded?: { id: string; nome: string; codigo: string }
  data: string
  tema: string
  tema_expanded?: { id: string; tema: string; categoria: string }
  condutor: string
  duracao_min: number
  foto: string[]
  sugestoes: string
  sugestoes_avaliar: boolean
  encaminhada_para: string
  presencas?: PresencaDds[] // preenchido em memória
}

export type AtividadeCritica =
  | 'Trabalho em altura'
  | 'Escavação e valas'
  | 'Içamento'
  | 'Eletricidade'
  | 'Espaço confinado'
  | 'Demolição'
  | 'Máquinas pesadas'

export const ATIVIDADES_CRITICAS: AtividadeCritica[] = [
  'Trabalho em altura',
  'Escavação e valas',
  'Içamento',
  'Eletricidade',
  'Espaço confinado',
  'Demolição',
  'Máquinas pesadas',
]

export interface Apr {
  id: string
  obra: string
  obra_expanded?: { id: string; nome: string; codigo: string }
  atividade_critica: AtividadeCritica
  etapas: string
  riscos: string
  medidas_controle: string
  epi_epc: string
  responsaveis: string
  assinaturas: string
  status: 'Em elaboração' | 'Aprovada' | 'Reprovada'
  data: string
}

export interface Epi {
  id: string
  colaborador: string
  colaborador_expanded?: { id: string; nome: string }
  obra: string
  epi: string
  ca: string
  validade: string
  quantidade: number
  data_entrega: string
}

export interface EpiInspecao {
  id: string
  epi: string
  epi_expanded?: { id: string; epi: string; ca: string }
  local: string
  data: string
  inspetor: string
  resultado: 'Conforme' | 'Não conforme'
  observacao: string
}

export interface Acidente {
  id: string
  tipo: 'Acidente' | 'Incidente' | 'Quase acidente'
  obra: string
  obra_expanded?: { id: string; nome: string; codigo: string }
  data: string
  descricao: string
  comunicado_rh: boolean
  comunicado_rh_em: string
  notificada_diretoria: boolean
  notificada_sst: boolean
  investigacao: string
  plano_acao: string
}

export type VinculoOcorrencia =
  | 'Colaborador'
  | 'Empreiteiro'
  | 'Fiscalização'
  | 'Morador'
  | 'Concessionária'
  | 'Outro'

export type TipoOcorrencia =
  | 'Reclamação'
  | 'Dano a terceiro'
  | 'Interferência'
  | 'Solicitação da fiscalização'
  | 'Segurança'
  | 'Ambiental'
  | 'Outro'

export interface Ocorrencia {
  id: string
  numero: string
  obra: string
  obra_expanded?: { id: string; nome: string; codigo: string }
  data: string
  solicitante: string
  vinculo: VinculoOcorrencia
  tipo: TipoOcorrencia
  descricao: string
  relato: string
  fotos: string[]
  parecer_tecnico: string
  providencias: string
  prazo: string
  responsavel: string
  status: 'Aberta' | 'Em andamento' | 'Encerrada'
  visto_engenharia: boolean
  visto_diretoria: boolean
  vista_engenharia_em: string
  vista_diretoria_em: string
  enviada_diretoria: boolean
  motivo_encaminhamento: string
}

export interface LinhaEfetivo {
  nome: string
  empresa: string
  funcao?: string
  quantidade: number
  /** Colaborador sem integração ativa = bloqueado no efetivo */
  bloqueado?: boolean
  motivo_bloqueio?: string
}

export interface VisitaFiscalizacao {
  data: string
  presentes: string
  orientacoes: string
  prazo: string
}

export interface Rdo {
  id: string
  obra: string
  obra_expanded?: { id: string; nome: string; codigo: string }
  data: string
  condicao_dia: 'Trabalhável' | 'Parcialmente trabalhável' | 'Impraticável'
  clima_manha: ClimaTurno
  chuva_manha_mm: number
  clima_tarde: ClimaTurno
  chuva_tarde_mm: number
  clima_noite: ClimaTurno
  chuva_noite_mm: number
  efetivo_proprio: LinhaEfetivo[]
  efetivo_empreiteiro: LinhaEfetivo[]
  equipamentos: string
  servicos_producao: string
  materiais_recebidos: string
  concretagens: string
  visitas_fiscalizacao: VisitaFiscalizacao[]
  ocorrencias_rdo: string
  dds_realizado: string
  fotos: string[]
  assinatura_engenheiro: string
  fechado: boolean
  adendo: string
  adendo_autor: string
  adendo_em: string
}

export type ClimaTurno = 'Sol' | 'Nublado' | 'Chuva' | 'Chuva forte' | 'Vento'
export const CLIMAS: ClimaTurno[] = ['Sol', 'Nublado', 'Chuva', 'Chuva forte', 'Vento']

export interface FrenteObra {
  nome: string
  responsavel?: string
  atividade_critica?: AtividadeCritica | ''
  apr?: string // id da APR aprovada vinculada
}

export interface ConfigRdo {
  id: string
  obra: string
  frentes: FrenteObra[]
}

export type PrazoUnidade = 'horas' | 'horas_uteis' | 'dias' | 'turno' | 'dia_semana'
export type ValidacaoPendente = 'nenhuma' | 'Contador' | 'Jurídico' | 'Engenheiro'

export interface RotinaPrazo {
  id: string
  codigo: string
  nome: string
  descricao: string
  prazo_valor: number
  prazo_unidade: PrazoUnidade
  escala_para: string
  responsavel: string
  acao_atraso: string
  validacao_pendente: ValidacaoPendente
  ativo: boolean
}

export interface LogAuditoria {
  id: string
  modulo: string
  colecao: string
  registro_id: string
  acao: 'criar' | 'editar' | 'excluir' | 'adendo' | 'aprovar' | 'encaminhar'
  quem: string
  quem_email: string
  o_que: string
  valor_anterior: string
  valor_novo: string
}
