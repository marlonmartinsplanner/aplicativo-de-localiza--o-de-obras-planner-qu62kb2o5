// Tipos do módulo ALMOXARIFADO (materiais de canteiro, NÃO equip_*).
export type CategoriaMaterial =
  | 'Aço'
  | 'Cimento'
  | 'Drenagem'
  | 'Pintura'
  | 'EPI'
  | 'Outro'
  | 'Materiais elétricos'
  | 'Materiais hidráulicos'
  | 'Impermeabilização'
  | 'Revestimentos e pisos'
  | 'Esquadrias'
  | 'Louças e metais sanitários'
  | 'Ferramentas manuais'
  | 'Ferramentas elétricas'
  | 'Equipamentos'
  | 'Consumíveis operacionais'
  | 'Combustíveis e lubrificantes'
  | 'Sinalização'
export type UnidadeMaterial = 'm' | 'm²' | 'kg' | 'saco' | 'un' | 'lt' | 'cx'
export type StatusInspecao = 'Pendente' | 'Aprovado' | 'Reprovado'
export type StatusRequisicao = 'Pendente' | 'Atendida' | 'Parcial' | 'Recusada'

export const CATEGORIAS_MATERIAL: CategoriaMaterial[] = [
  'Aço',
  'Cimento',
  'Drenagem',
  'Pintura',
  'EPI',
  'Outro',
  'Materiais elétricos',
  'Materiais hidráulicos',
  'Impermeabilização',
  'Revestimentos e pisos',
  'Esquadrias',
  'Louças e metais sanitários',
  'Ferramentas manuais',
  'Ferramentas elétricas',
  'Equipamentos',
  'Consumíveis operacionais',
  'Combustíveis e lubrificantes',
  'Sinalização',
]
export const UNIDADES_MATERIAL: UnidadeMaterial[] = ['m', 'm²', 'kg', 'saco', 'un', 'lt', 'cx']
export const MOTIVOS_REPROVACAO = [
  'Avaria no transporte',
  'Embalagem danificada',
  'Fora de especificação',
  'Validade vencida',
  'Quantidade divergente da NF',
  'Outro',
] as const
export type MotivoReprovacao = (typeof MOTIVOS_REPROVACAO)[number]

export interface Material {
  id: string
  codigo: string
  descricao: string
  categoria: CategoriaMaterial
  unidade: UnidadeMaterial
  estoque_minimo: number
  estoque_atual: number
  ativo: boolean
  created: string
  updated: string
}

export interface ItemRequisicao {
  material: string
  quantidade: number
  quantidade_atendida?: number
}

export interface Requisicao {
  id: string
  obra: string
  solicitante: string
  data: string
  status: StatusRequisicao
  itens: ItemRequisicao[]
  observacao: string
  atendida_em: string
  created: string
  updated: string
}

export interface EntradaMaterial {
  id: string
  material: string
  obra: string
  quantidade: number
  fornecedor: string
  nota_fiscal: string
  data: string
  status_inspecao: StatusInspecao
  motivo_reprovacao: MotivoReprovacao | ''
  observacao: string
  ocorrencia: string
  fotos: string[]
  inspecionado_por: string
  inspecionado_em: string
  created: string
  updated: string
}

export interface SaidaMaterial {
  id: string
  material: string
  obra: string
  requisicao: string
  quantidade: number
  data: string
  entregue_para: string
  observacao: string
  created: string
  updated: string
}

// Linha de estoque (material + selo de abaixo do mínimo, calculado na leitura)
export interface LinhaEstoque extends Material {
  abaixoDoMinimo: boolean
}

export interface RegistroHistoricoAlm {
  id: string
  alvo_tipo: 'Material' | 'Entrada' | 'Saída' | 'Requisição'
  alvo_id: string
  usuario: string
  detalhe: string
  created: string
}
