// Tipos do módulo SST — Segurança do Trabalho (Fase 1 — MVP de campo).
// Espelham as coleções sst_* criadas pela migração 0022_sst.js.

export type SituacaoColab = 'Ativo' | 'Afastado' | 'Férias' | 'Desligado'

export interface EmpresaSst {
  id: string
  nome: string
  tipo: 'Própria' | 'Subempreiteiro'
  cnpj: string
  contato: string
  telefone: string
  obs: string
}

export interface EpiObrigatorio {
  descricao: string
  ca: string
}

export interface FuncaoSst {
  id: string
  nome: string
  epis_obrigatorios: EpiObrigatorio[] | string
  treinamentos_obrigatorios: string[] | string
  ativo: boolean
}

export interface CatalogoEpi {
  id: string
  descricao: string
  fabricante: string
  ca: string
  ca_validade: string
  vida_util_dias: number
  tamanho: string
  custo: number
  estoque: number
  estoque_minimo: number
  ativo: boolean
  /** derivado no cliente */
  ca_vencido?: boolean
  dias_para_vencer?: number
}

export interface ColaboradorSst {
  id: string
  nome: string
  cpf: string
  matricula: string
  funcao: string | FuncaoSst
  empresa: string | EmpresaSst
  obra: string | { id: string; nome: string }
  admissao: string
  situacao: SituacaoColab
  foto: string
  contato_emergencia: string
  tamanho_uniforme: string
  tamanho_calcado: string
  aso_validade: string
  treinamento_validade: string
  os_assinada: boolean
  criado_por: string
  created: string
  updated: string
  expand?: {
    funcao?: FuncaoSst
    empresa?: EmpresaSst
    obra?: { id: string; nome: string }
  }
}

export interface ItemEfetivo {
  funcao: string
  proprio: number
  terceiro: number
  horas: number
}

export interface EfetivoDiario {
  id: string
  obra: string | { id: string; nome: string }
  data: string
  clima: 'Sol' | 'Nublado' | 'Chuva' | 'Chuva forte' | 'Vento'
  frente: string
  itens: ItemEfetivo[] | string
  homem_hora: number
  observacao: string
  criado_por: string
  expand?: { obra?: { id: string; nome: string } }
}

export interface TemaDdsSst {
  id: string
  titulo: string
  descricao: string
  critico: boolean
  ativo: boolean
}

export interface PresencaDds {
  colaborador?: string
  nome: string
  empresa: string
  funcao?: string
  assinatura?: string
  assinada_em?: string
}

export interface DdsSst {
  id: string
  obra: string | { id: string; nome: string }
  data: string
  hora: string
  encarregado: string
  condutor: string
  condutor_funcao: string
  duracao_min: number
  tema: string | TemaDdsSst
  tema_critico: boolean
  material_usado: string
  desenvolvimento: string
  presencas: PresencaDds[] | string
  participantes: number
  fotos: string[]
  assinatura_condutor: string
  assinada: boolean
  assinada_em: string
  assinatura_hash: string
  geoloc: string
  /** Arquivo do DDS assinado em campo (foto JPG/PNG ou PDF) — substitui a assinatura digital. */
  anexo?: string
  cancelado: boolean
  cancelamento_justificativa: string
  substitui: string
  /** Assinatura manuscrita ("risco") — PNG em data URL (mig 0040). */
  assinatura_risco?: string
  criado_por: string
  expand?: {
    obra?: { id: string; nome: string }
    tema?: TemaDdsSst
  }
}

export interface EntregaEpi {
  id: string
  colaborador: string | ColaboradorSst
  obra: string | { id: string; nome: string }
  catalogo: string | CatalogoEpi
  quantidade: number
  data: string
  motivo: 'Admissão' | 'Troca por desgaste' | 'Perda' | 'Dano' | 'Mudança de função'
  ca: string
  ca_validade: string
  status: 'Ativa' | 'Devolvida'
  devolucao_data: string
  devolucao_estado: string
  assinatura: string
  assinada: boolean
  assinada_em: string
  assinatura_hash: string
  geoloc: string
  criado_por: string
  expand?: {
    colaborador?: ColaboradorSst
    obra?: { id: string; nome: string }
    catalogo?: CatalogoEpi
  }
}

export interface TermoEpi {
  id: string
  colaborador: string | ColaboradorSst
  texto: string
  revisao: string
  assinatura: string
  assinada: boolean
  assinada_em: string
  assinatura_hash: string
  versao: number
  termo_original: string
  cancelado: boolean
  cancelamento_justificativa: string
  cancelado_em: string
  criado_por: string
  expand?: { colaborador?: ColaboradorSst }
}

export interface MovEstoqueEpi {
  id: string
  catalogo: string | CatalogoEpi
  obra: string | { id: string; nome: string }
  tipo: 'Entrada' | 'Saída'
  quantidade: number
  data: string
  documento: string
  criado_por: string
  expand?: { catalogo?: CatalogoEpi; obra?: { id: string; nome: string } }
}

export interface ParamNormativo {
  id: string
  norma: string
  item: string
  descricao: string
  valor: string
  unidade: string
  vigencia_inicio: string
  vigencia_fim: string
  fonte: string
  ativo: boolean
}

export interface AuditLogSst {
  id: string
  colecao: string
  registro_id: string
  acao: 'criar' | 'editar' | 'cancelar'
  quem: string
  o_que: string
  valor_anterior: string
  valor_novo: string
  created: string
}

export type PinCadastro = {
  dono: string
  pin: string
}

/** Semáforo de aptidão do colaborador (Fase 1). */
export type Aptidao = 'apto' | 'atencao' | 'inapto'

export interface StatusAptidao {
  nivel: Aptidao
  motivos: string[]
  /** "documento não registrado" — aso/treinamento vazios */
  faltando: string[]
}
