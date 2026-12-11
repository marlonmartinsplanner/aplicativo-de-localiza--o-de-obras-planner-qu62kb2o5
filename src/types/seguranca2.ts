// Tipos do módulo SST — FASE 2 (controle de risco).
// Espelham as coleções criadas pela migração 0024_sst_fase2.js:
// sst_apr_modelo, sst_apr, sst_os_funcao, sst_os_operacional,
// sst_pt, sst_pt_executante, sst_inspecao_canteiro.

import type { ColaboradorSst, FuncaoSst, EmpresaSst } from './seguranca'

// ------------------------------------------------------------- modelo de APR
export interface EtapaApr {
  etapa: string
  perigos: string
  medidas: string
}

/** Item do checklist de riscos (S/N). */
export interface RiscoCheck {
  pergunta: string
  resposta: 'S' | 'N'
}

export interface AprModelo {
  id: string
  servico: string
  descricao_atividade: string
  ambiente: string
  etapas: EtapaApr[] | string
  epis_requeridos: string[] | string
  epcs_requeridos: string[] | string
  riscos_check: RiscoCheck[] | string
  interferencia_terceiros: boolean
  at: boolean
  created: string
  updated: string
}

// ----------------------------------------------------------------------- APR
export type StatusApr = 'Pendente' | 'Aprovada' | 'Recusada' | 'Expirada' | 'Cancelada'
export type TipoApr = 'Planejada' | 'Emergencial'

export interface ItemAutorizado {
  nome: string
  funcao: string
  assinatura?: string
  assinada_em?: string
}

export interface Apr {
  id: string
  obra: string | { id: string; nome: string }
  numero: number
  codigo: string
  revisao: string
  modelo: string | AprModelo
  solicitante: string
  cliente: string
  coordenacao: string
  data_hora_inicio: string
  setor_frente: string
  tipo: TipoApr
  descricao_atividade: string
  ambiente: string
  etapas: EtapaApr[] | string
  riscos_check: RiscoCheck[] | string
  epis_requeridos: string[] | string
  epcs_requeridos: string[] | string
  o_que_devo_fazer: string[] | string
  interferencia: string[] | string
  autorizados: ItemAutorizado[] | string
  status: StatusApr
  valida_ate: string
  risco_maximo: number
  aprovado_por_seg: string
  aprovado_por_lider: string
  aprovado_em: string
  motivo_recusa: string
  cancelada: boolean
  cancelamento_justificativa: string
  criado_por: string
  /** Assinatura manuscrita ("risco") — PNG em data URL (mig 0040). */
  assinatura_risco?: string
  created: string
  updated: string
  os_vinculada: string | { id: string; codigo: string }
  expand?: {
    obra?: { id: string; nome: string }
    modelo?: AprModelo
    os_vinculada?: { id: string; codigo: string }
  }
}

// --------------------------------------------------- OS por função (SST — NR-1)
export interface OsFuncao {
  id: string
  funcao: string | FuncaoSst
  obra: string | { id: string; nome: string }
  versao: number
  revisao: string
  riscos: string[] | string
  medidas_prevencao: string[] | string
  epis_obrigatorios: { descricao: string; ca: string }[] | string
  procedimentos: string[] | string
  proibicoes: string[] | string
  emergencia: string
  consequencias: string
  assinada: boolean
  assinada_em: string
  assinatura_hash: string
  criado_por: string
  created: string
  updated: string
  expand?: { funcao?: FuncaoSst; obra?: { id: string; nome: string } }
}

// ----------------------------------------------------------- OS operacional
export type StatusOs = 'Aberta' | 'Em execução' | 'Suspensa' | 'Concluída' | 'Cancelada'

export interface MembroEquipe {
  nome: string
  funcao?: string
  matricula?: string
}

/** Referência de equipamento na OS (json equipamentos). */
export interface EquipOs {
  ativo: string
  descricao?: string
}

export interface OsOperacional {
  id: string
  obra: string | { id: string; nome: string }
  numero: number
  codigo: string
  revisao: string
  solicitante: string
  local_frente: string
  descricao_servico: string
  data_prevista: string
  hora_inicio: string
  hora_fim: string
  equipe: MembroEquipe[] | string
  equipamentos: (EquipOs | string)[] | string
  materiais: string
  status: StatusOs
  fotos_antes: string[]
  fotos_depois: string[]
  encerrada_em: string
  assinatura_encerramento: string
  motivo_suspensao: string
  criado_por: string
  /** Assinatura manuscrita ("risco") — PNG em data URL (mig 0040). */
  assinatura_risco?: string
  created: string
  updated: string
  apr: string | Apr
  pt: string | { id: string; codigo: string }
  expand?: {
    obra?: { id: string; nome: string }
    apr?: Apr
    pt?: { id: string; codigo: string }
  }
}

// ------------------------------------------------------------------------ PT
export type TipoPt =
  | 'Altura (NR-35)'
  | 'Espaço confinado (NR-33)'
  | 'Escavação'
  | 'Eletricidade (NR-10)'
  | 'Trabalho a quente'
  | 'Içamento de carga'
  | 'Outros'

export const TIPOS_PT: TipoPt[] = [
  'Altura (NR-35)',
  'Espaço confinado (NR-33)',
  'Escavação',
  'Eletricidade (NR-10)',
  'Trabalho a quente',
  'Içamento de carga',
  'Outros',
]

export type StatusPt = 'Aberta' | 'Fechada' | 'Expirada' | 'Cancelada'

export type MotivoFechamentoPt =
  | 'Conclusão'
  | 'Expiração'
  | 'Cancelamento por condições adversas'
  | 'Irregularidades'

export const MOTIVOS_FECHAMENTO_PT: MotivoFechamentoPt[] = [
  'Conclusão',
  'Expiração',
  'Cancelamento por condições adversas',
  'Irregularidades',
]

export interface ExecutantePtRef {
  colaborador: string
  nome?: string
}

/** Item do verso da PT (checklist por tipo emitente × executante). */
export interface ItemVersoPt {
  grupo: 'Emitente' | 'Executante'
  pergunta: string
  resposta: 'S' | 'N' | 'NA'
  obs?: string
}

export interface Pt {
  id: string
  obra: string | { id: string; nome: string }
  numero: number
  codigo: string
  revisao: string
  tipo: TipoPt
  apr: string | Apr
  empresa_executante: string | EmpresaSst
  setor: string
  descricao: string
  data: string
  hora_inicio: string
  hora_fim: string
  epis: string[] | string
  epcs: string[] | string
  emitente: string
  responsavel_equipe: string
  telefones_emergencia: string
  executantes: (ExecutantePtRef | string)[] | string
  versos: ItemVersoPt[] | string
  status: StatusPt
  fechada_em: string
  fechamento_motivo: MotivoFechamentoPt | ''
  fechamento_irregularidades: string
  fechamento_responsavel: string
  assinatura_responsavel: string
  /** Assinatura manuscrita ("risco") — PNG em data URL (mig 0040). */
  assinatura_risco?: string
  criado_por: string
  created: string
  updated: string
  expand?: {
    obra?: { id: string; nome: string }
    apr?: Apr
    empresa_executante?: EmpresaSst
  }
}

export interface PtExecutante {
  id: string
  pt: string | Pt
  colaborador: string | ColaboradorSst
  aptidao_esp: string
  criado_por: string
  created: string
  updated: string
  expand?: {
    pt?: Pt
    colaborador?: ColaboradorSst
  }
}

// --------------------------------------------------- inspeção de canteiro
export type AreaCanteiro =
  | 'Áreas de vivência (NR-24)'
  | 'Proteções coletivas'
  | 'Andaimes'
  | 'Escadas'
  | 'Escavações'
  | 'Instalações elétricas provisórias'
  | 'Combate a incêndio'

export const AREAS_CANTEIRO: AreaCanteiro[] = [
  'Áreas de vivência (NR-24)',
  'Proteções coletivas',
  'Andaimes',
  'Escadas',
  'Escavações',
  'Instalações elétricas provisórias',
  'Combate a incêndio',
]

export interface ItemInspecaoCanteiro {
  /** código do item no catálogo (SST-001…SST-288), quando lançado pelo combobox */
  codigo?: string
  descricao: string
  conforme: boolean
  obs?: string
  /** código da origem da falha (OFS-01…OFS-20) quando não conforme */
  origem_codigo?: string
  origem_descricao?: string
  /** obrigatórios quando conforme === false */
  prazo?: string
  responsavel?: string
  foto?: string
  verificado_em?: string
  /** evidência de eficácia após a ação */
  verificado_por?: string
}

export interface InspecaoCanteiro {
  id: string
  obra: string | { id: string; nome: string }
  data: string
  /** Rótulo da área: as 7 áreas nomeadas do formulário antigo OU um resumo
   * calculado da inspeção nova (ex.: "3 áreas (01–07)"). */
  area: AreaCanteiro | string
  inspetor: string
  itens: ItemInspecaoCanteiro[] | string
  conforme: boolean
  fotos: string[]
  criado_por: string
  /** Assinatura manuscrita ("risco") — PNG em data URL (mig 0040). */
  assinatura_risco?: string
  created: string
  updated: string
  expand?: { obra?: { id: string; nome: string } }
}
