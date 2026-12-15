// Tipos do módulo Equipamentos (Fase 1) — espelham as coleções PocketBase.

export type ClasseAtivo = 'A' | 'B' | 'C' | 'D'
export type OrigemAtivo = 'Próprio' | 'Locado' | 'De subempreiteiro' | 'Cedido pelo contratante'

export const STATUS_ATIVO = [
  'Disponível',
  'Reservado',
  'Em uso',
  'Em trânsito',
  'Em manutenção',
  'Bloqueado',
  'Extraviado',
  'Baixado',
  'Devolvido ao locador',
] as const
export type StatusAtivo = (typeof STATUS_ATIVO)[number]

export type TipoModeloChecklist = 'Pré-uso' | 'Recebimento' | 'Periódico' | 'Devolução' | 'Lote'
export type ResultadoInspecao = 'Apto' | 'Inapto'

export interface ItemModeloChecklist {
  ordem?: number
  texto: string
  grupo?: string
  critico?: boolean
}

export interface RespostaInspecao extends ItemModeloChecklist {
  resposta: 'Sim' | 'Não' | 'N.A.'
  observacao: string
  data_reparo: string // yyyy-mm-dd ou ''
}

/** Item usado em checklists de recebimento/devolução de locação e no
 * checklist individual do ativo (equip_checklists_ativo). */
export interface RespostaChecklistAtivo {
  texto: string
  ok: boolean
  obs: string
}

export interface Categoria {
  id: string
  nome: string
  classe: ClasseAtivo
  modelo_checklist: string | ''
}

export interface Ativo {
  id: string
  codigo_caf: string
  descricao: string
  classe: ClasseAtivo
  categoria: string | ''
  categoria_expanded?: Categoria
  origem: OrigemAtivo
  fabricante: string
  modelo: string
  numero_serie: string
  placa: string
  chassi: string
  ano: number | null
  potencia: string
  tensao: string
  corrente: string
  frequencia: string
  rotacao: string
  cilindrada: string
  dispositivos_seguranca: string
  fotos: string[]
  valor_aquisicao: number | null
  data_aquisicao: string
  nota_fiscal: string
  criticidade: 'A' | 'B' | 'C' | ''
  status: StatusAtivo
  obra: string | ''
  /** true = ativo está no Almoxarifado central (obra vazia) */
  almoxarifado: boolean
  obra_expanded?: { id: string; nome: string }
  responsavel: string
  locador: string
  bloqueado: boolean
  motivo_bloqueio: string
  horimetro: number
  odometro: number
  deletado: boolean
  baixa_motivo: string
  baixa_data: string
  baixa_por: string
  criado_por: string
  alterado_por: string
  created: string
  updated: string
  collectionId?: string
  collectionName?: string
}

export interface AtivoLote {
  id: string
  nome: string
  obra: string
  quantidade: number
  unidade: string
  created: string
}

export interface DocumentoAtivo {
  id: string
  ativo: string
  tipo: string
  numero: string
  validade: string
  arquivo: string[]
  observacao: string
}

export type TipoEventoEquip =
  | 'Cadastro'
  | 'Status'
  | 'Retirada'
  | 'Devolução'
  | 'Transferência'
  | 'Manutenção'
  | 'Bloqueio'
  | 'Desbloqueio'
  | 'Ajuste'
  | 'Baixa'
  | 'Inspeção'
  | 'Abastecimento'
  | 'Locação'

export interface EventoEquip {
  id: string
  ativo: string | ''
  lote: string | ''
  tipo: TipoEventoEquip
  de: string
  para: string
  detalhe: string
  data: string
  usuario: string
  foto: string[]
}

export interface ObraMin {
  id: string
  nome: string
}

/** Registro do histórico de transferências (coleção equip_transferencias).
 * Gravado SOMENTE pelo hook equipamentos.pb.js — a UI só lê. */
export interface TransferenciaEquip {
  id: string
  ativo: string
  /** obra de origem; vazio quando a origem é o Almoxarifado central (ou cadastro) */
  obra_origem: string | ''
  origem_almoxarifado: boolean
  /** obra de destino; vazio quando o destino é o Almoxarifado central */
  obra_destino: string | ''
  destino_almoxarifado: boolean
  observacao: string
  usuario: string
  usuario_id: string | ''
  data: string
  created: string
  updated: string
  expand?: {
    ativo?: Ativo
    obra_origem?: ObraMin
    obra_destino?: ObraMin
    usuario_id?: { id: string; name: string }
  }
}

export interface Cautela {
  id: string
  ativo: string
  obra: string
  tipo: 'Retirada' | 'Devolução' | 'Transferência'
  pessoa: string
  data: string
  assinatura: string
  assinatura_aceite: string
  devolvida: boolean
  data_devolucao: string
  assinatura_devolucao: string
  criado_por: string
  /** true = transferência/destino é o Almoxarifado central (obra vazia) */
  almoxarifado: boolean
  expand?: { ativo?: Ativo; obra?: { id: string; nome: string } }
}

export interface ModeloChecklist {
  id: string
  nome: string
  tipo: TipoModeloChecklist
  aplicavel_classe: ClasseAtivo | ''
  itens: ItemModeloChecklist[]
  ativo: boolean
}

export interface LoteExpandido {
  id: string
  nome: string
}

export interface ExpandInspecao {
  ativo?: Ativo
  lote?: LoteExpandido
  modelo?: ModeloChecklist
}

export interface Inspecao {
  id: string
  ativo: string | ''
  lote: string | ''
  obra: string
  modelo: string
  tipo: string
  data: string
  respostas: RespostaInspecao[]
  resultado: ResultadoInspecao
  responsavel: string
  assinatura: string
  criado_por: string
  created: string
  expand?: ExpandInspecao
}

export interface ItemPlanoManutencao {
  ordem: number
  texto: string
}

export interface PlanoManutencao {
  id: string
  nome: string
  ativo: string | ''
  categoria: string | ''
  por_tempo_dias: number | null
  por_horas: number | null
  por_km: number | null
  /** custo real do plano (peças/serviço sem virar OS) — mig 0048; null = sem custo */
  custo: number | null
  referencia_manual: string
  antecedencia_dias: number | null
  ativo_plano: boolean
  responsavel: string
  observacoes: string
  itens_plano: ItemPlanoManutencao[] | null
  criado_por: string
  alterado_por: string
  /** obra atual do ativo — o plano a acompanha (mig 0046/0047) */
  obra: string | ''
  obra_expanded?: { id: string; nome: string }
  /** data de criação do registro (PocketBase) — base do filtro de período do gráfico */
  created?: string
}

export interface OrdemServico {
  id: string
  numero: string
  ativo: string
  tipo: 'Preventiva' | 'Corretiva'
  status: 'Aberta' | 'Em execução' | 'Concluída' | 'Cancelada'
  problema: string
  causa: string
  solucao: string
  executor: string
  pecas: string
  horas: number | null
  custo: number | null
  parado_de: string
  parado_ate: string
  aberta_em: string
  concluida_em: string
  plano: string | ''
  criado_por: string
  ativo_parado: boolean
  orcamento_valor: number | null
  orcamento_descricao: string
  orcamento_status: 'Pendente' | 'Aprovado' | 'Reprovado' | ''
  orcamento_aprovado_por: string
  /** obra do ativo quando a OS foi aberta — acompanha o ativo em aberto (mig 0046/0047) */
  obra: string | ''
  obra_expanded?: { id: string; nome: string }
  /** data de criação do registro (PocketBase) — base do filtro de período do gráfico */
  created?: string
  fotos: string[]
  /** Assinatura manuscrita ("risco") — PNG em data URL (mig 0040). */
  assinatura_risco?: string
}

export interface ContratoLocacao {
  id: string
  numero: string
  locador: string
  ativo: string | ''
  expand?: { ativo?: Ativo; obra?: { id: string; nome: string } }
  descricao_equipamento: string
  obra: string | ''
  obra_expanded?: { id: string; nome: string }
  unidade: 'hora' | 'dia' | 'semana' | 'mês'
  tarifa: number
  franquia_horas_mes: number | null
  pro_rata: boolean
  dias_uteis_apenas: boolean
  valor_mobilizacao: number
  valor_desmobilizacao: number
  com_operador: boolean
  com_combustivel: boolean
  seguro: string
  caucao: number
  data_inicio: string
  data_fim: string
  status: 'Ativo' | 'Encerrado'
  horimetro_inicial: number | null
  recebimento_foto_horimetro: string[]
  recebimento_documento: string[]
  recebimento_checklist: RespostaChecklistAtivo[] | null
  recebimento_observacoes: string
  recebimento_por: string
  devolucao_foto_horimetro: string[]
  devolucao_checklist: RespostaChecklistAtivo[] | null
  devolucao_observacoes: string
  devolucao_por: string
  devolucao_data: string
  criado_por: string
  /** Assinatura manuscrita ("risco") — PNG em data URL (mig 0040). */
  assinatura_risco?: string
}

/** Checklist individual de um ativo (coleção equip_checklists_ativo). */
export interface ChecklistAtivo {
  id: string
  ativo: string
  nome: string
  norma: string
  itens: RespostaChecklistAtivo[]
  ativo_flag: boolean
  criado_por: string
  created: string
  updated: string
  collectionId?: string
  collectionName?: string
  expand?: { ativo?: Ativo }
}

export interface RegraParada {
  id: string
  contrato: string
  motivo: string
  percentual_pago: number
  conta_franquia: boolean
}

export interface MotivoParadaMinutos {
  motivo: string
  minutos: number
}

export interface ParteDiaria {
  id: string
  ativo: string
  ativo_expanded?: Ativo
  obra: string
  contrato: string | ''
  data: string
  frente: string
  operador: string
  hora_inicio: string
  hora_fim: string
  horimetro_inicial: number
  horimetro_final: number
  minutos_produtivos: number
  minutos_parados: MotivoParadaMinutos[]
  descricao_servico: string
  justificativa_divergencia: string
  status: 'Lançada' | 'Aprovada' | 'Estornada'
  aprovada_por: string
  aprovada_em: string
  estorno_justificativa: string
  criado_por: string
}

export interface Abastecimento {
  id: string
  ativo: string
  data: string
  litros: number
  horimetro: number | null
  tanque_cheio: boolean
  fornecedor: string
  preco_litro: number | null
  custo: number | null
}

export interface LinhaMemoria {
  data: string
  tipo: string
  formula: string
  horas: number
  valor: number
}

export interface MemoriaCalculo {
  linhas: LinhaMemoria[]
  horas_faturaveis: number
  horas_franquia: number
  franquia_periodo: number
  horas_cobradas: number
  tarifa: number
  valor_locacao: number
  mobilizacao: number
  desmobilizacao: number
  extras: number
  descontos: number
  valor: number
}

export interface MedicaoEquip {
  id: string
  contrato: string
  periodo_inicio: string
  periodo_fim: string
  memoria: MemoriaCalculo | null
  horas_faturaveis: number
  horas_franquia: number
  franquia_periodo: number
  extras: number
  descontos: number
  valor: number
  observacao: string
  fechado: boolean
  criado_por: string
  valor_faturado?: number | null
  justificativa_divergencia?: string
  /** Assinatura manuscrita ("risco") — PNG em data URL (mig 0040). */
  assinatura_risco?: string
}

// Classes — descrição de comportamento (UI)
export const CLASSES_INFO: Record<ClasseAtivo, { rotulo: string; desc: string }> = {
  A: {
    rotulo: 'A — Manual / baixo valor',
    desc: 'Controle por quantidade em lote por obra (não serializada)',
  },
  B: { rotulo: 'B — Elétrica portátil', desc: 'Serializada, QR individual, cautela por pessoa' },
  C: { rotulo: 'C — Equipamento estacionário', desc: 'Serializada, checklist NR-12 de instalação' },
  D: {
    rotulo: 'D — Máquina / veículo',
    desc: 'Serializada, horímetro/odômetro, placa/chassi, operador habilitado',
  },
}

export const ORIGENS: OrigemAtivo[] = [
  'Próprio',
  'Locado',
  'De subempreiteiro',
  'Cedido pelo contratante',
]

export const MOTIVOS_PARADA_SUGERIDOS = [
  'Manutenção do locador',
  'Chuva',
  'Falta de frente (Planner)',
  'À disposição',
  'Abastecimento',
  'Refeição',
]
