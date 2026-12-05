// Tipos do módulo Terceirizados (FASE 1) — espelham as coleções criadas na migração 0013.

export interface Empreiteiro {
  id: string
  tipo: 'PF' | 'PJ'
  cpf_cnpj: string
  nome_razao: string
  responsavel: string
  telefone: string
  email: string
  endereco: string
  chave_pix: string
  banco: string
  agencia: string
  conta: string
  especialidades: string
  status: 'Apto' | 'Pendente' | 'Bloqueado'
  obs: string
  created: string
  updated: string
  expand?: Record<string, unknown>
}

export interface DocumentoEmpreiteiro {
  id: string
  empreiteiro: string
  tipo: string
  validade: string | null
  observacao: string
  created: string
  updated: string
  expand?: Record<string, unknown>
}

export interface ServicoCatalogo {
  id: string
  codigo: string
  descricao: string
  unidade: string
  grupo: string
  preco_referencia: number
  created: string
  updated: string
  expand?: Record<string, unknown>
}

export interface ItemFvsPadrao {
  id: string
  servico: string
  codigo: string
  requisito: string
  metodo: string
  valor_padrao: string
  tolerancia: string
  referencia_tecnica: string
  critico: boolean
  created: string
  updated: string
  expand?: { servico?: ServicoCatalogo }
}

export interface Contrato {
  id: string
  numero: string
  obra: string
  empreiteiro: string
  data_assinatura: string | null
  vigencia_inicio: string | null
  vigencia_fim: string | null
  objeto: string
  forma_medicao: 'Mensal' | 'Quinzenal' | 'Por etapa'
  retencao_tecnica: number
  valor_total: number
  ativo: boolean
  created: string
  updated: string
  expand?: { obra?: { id: string; nome: string; codigo: string }; empreiteiro?: Empreiteiro }
}

export interface ItemContrato {
  id: string
  contrato: string
  servico: string
  item: string
  codigo_servico: string
  descricao: string
  unidade: string
  quantidade: number
  preco_unitario: number
  created: string
  updated: string
  expand?: { servico?: ServicoCatalogo }
}

export interface Fvs {
  id: string
  contrato: string
  servico: string
  local: string
  data: string | null
  inspetor: string
  resultado: 'Aprovada' | 'Aprovada com ressalva' | 'Reprovada'
  qtd_inspecionada: number
  qtd_aprovada: number
  observacao: string
  created: string
  updated: string
  expand?: {
    contrato?: Contrato
    obra?: { id: string; nome: string }
    empreiteiro?: Empreiteiro
    servico?: ServicoCatalogo
  }
}

export interface ItemFvs {
  id: string
  fvs: string
  codigo: string
  requisito: string
  metodo: string
  critico: boolean
  resultado: 'Conforme' | 'Não conforme' | 'N.A.' | ''
  valor_medido: string
  observacao: string
  created: string
  updated: string
  expand?: Record<string, unknown>
}

export interface MedicaoTerceirizados {
  id: string
  numero: string
  contrato: string
  obra: string
  empreiteiro: string
  periodo: string
  data: string | null
  vencimento: string | null
  status: 'Rascunho' | 'Aguardando aprovação' | 'Aprovada' | 'Pago'
  retencao_tecnica: number
  valor_total: number
  observacao: string
  aprovada_por: string
  created: string
  updated: string
  expand?: {
    contrato?: Contrato
    obra?: { id: string; nome: string; codigo: string }
    empreiteiro?: Empreiteiro
  }
}

export interface ItemMedicaoTerc {
  id: string
  medicao: string
  item_contrato: string
  qtd_medida: number
  preco_unitario: number
  created: string
  updated: string
  expand?: { item_contrato?: ItemContrato }
}
