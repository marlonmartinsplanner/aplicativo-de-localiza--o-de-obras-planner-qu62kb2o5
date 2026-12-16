// Regras do filtro "Tipo de custo" da sub-aba Resumo de custos (módulo
// Equipamentos) — compartilhadas pela tabela (AbaResumoCustos), pelo gráfico
// (GraficoCustosPorObra) e pela folha impressa (FolhaResumoCustos) para que
// os três usem SEMPRE o mesmo valor do tipo escolhido. Somente leitura: nada
// aqui grava no banco.
import type { Ativo } from '@/types/equipamentos'

/** Uma linha do resumo: o ativo com a agregação das OS e dos PLANOS dele.
 *  Vive aqui (e é reexportado pela aba) para tipoCusto, gráfico e folha
 *  importarem SEM dependência circular. */
export type LinhaCustoAtivo = {
  ativo: Ativo
  obraNome: string
  /** obra atual do ativo (id; '' = Sem obra / Almoxarifado central) */
  obraId: string
  qtdOS: number
  qtdAbertas: number
  qtdConcluidas: number
  /** soma dos custos NÃO nulos das OS (null = nenhuma OS tem custo) */
  custoOS: number | null
  /** soma dos custos NÃO nulos dos planos de manutenção do ativo (mig 0048) */
  custoPlanos: number | null
  /**
   * Custo consolidado do equipamento = OS + planos (decisão do pedido do
   * Resumo de custos com planos: o resumo inclui o custo real dos planos, que
   * gasta peças/serviço sem virar OS). null = nem OS nem plano têm custo.
   * "Custo total (R$)" na tabela/exportação é ESTE valor quando o filtro de
   * tipo está em "Todos os custos"; "Custo planos (R$)" existe como coluna
   * de desdobramento para não ficar confuso de onde vem a soma.
   */
  custoTotal: number | null
  /** data da OS mais recente do ativo */
  ultimaOSem: string | null
}

/** Tipo de custo escolhido no filtro — define qual valor alimenta a tabela,
 *  o gráfico e os totais (pedido: "Adicionar filtro por tipo de custo"). */
export type TipoCusto = 'todos' | 'os' | 'planos' | 'aquisicao'

/** Rótulos do select "Tipo de custo" (ordem = ordem das opções). */
export const ROTULO_TIPO_CUSTO: Record<TipoCusto, string> = {
  todos: 'Todos os custos',
  os: 'OS',
  planos: 'Planos',
  aquisicao: 'Aquisição do equipamento',
}

/** Valor da coluna de custo no TIPO escolhido: com 'todos' continua sendo
 *  OS + planos (comportamento atual); com 'os'/'planos' vira só o custo
 *  daquele tipo; com 'aquisicao', o valor de aquisição do ativo. null = sem
 *  custo do tipo — nunca fabricar zero. */
export function custoDoTipo(l: LinhaCustoAtivo, tipo: TipoCusto): number | null {
  if (tipo === 'os') return l.custoOS
  if (tipo === 'planos') return l.custoPlanos
  if (tipo === 'aquisicao') return l.ativo.valor_aquisicao ?? null
  return l.custoTotal
}

/** O tipo altera o que a coluna de custo da tabela significa (e o rótulo do
 *  cabeçalho na folha impressa)? */
export function tipoCustoAlteraTabela(tipo: TipoCusto): boolean {
  return tipo !== 'todos'
}
