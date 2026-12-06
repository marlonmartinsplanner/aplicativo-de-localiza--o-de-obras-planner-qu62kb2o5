// Tipos da Fase 2 (Gestão) do módulo Equipamentos.

import type { Ativo } from './equipamentos'

/** Registro de equip_param_custo — parâmetros editáveis por ativo próprio. */
export interface ParametroCustoRecord {
  id: string
  ativo: string
  ativo_expanded?: Ativo
  valor_aquisicao: number
  valor_residual_pct: number
  vida_util_anos: number
  horas_ano: number
  taxa_juros_anual_pct: number
  coef_manutencao: number
  consumo_h: number
  preco_combustivel: number
  custo_operador_h: number
  operador_fixo: boolean
  created: string
  updated: string
}

/** Formulário de edição (todos os campos numéricos como string no input). */
export interface ParametroCustoForm {
  valor_aquisicao: string
  valor_residual_pct: string
  vida_util_anos: string
  horas_ano: string
  taxa_juros_anual_pct: string
  coef_manutencao: string
  consumo_h: string
  preco_combustivel: string
  custo_operador_h: string
  operador_fixo: boolean
}

export type MedicaoEquipFatura = import('./equipamentos').MedicaoEquip
