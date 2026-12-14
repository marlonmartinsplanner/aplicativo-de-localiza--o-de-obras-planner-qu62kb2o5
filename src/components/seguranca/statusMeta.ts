/** Semáforo de metas do Dashboard SST — compartilhado entre os cartões KPI,
 *  a folha #impressao-dashboard-sst e o comparativo entre obras.
 *  Menor é melhor (TF, TG, ocorrências, dias perdidos): verde ≤ meta, amarelo
 *  até 20% acima, vermelho além. Maior é melhor (inspeções, DDS, treinamentos):
 *  verde ≥ meta, amarelo até 20% abaixo, vermelho abaixo. */

export type StatusMeta = 'ok' | 'atencao' | 'critico'

export function statusMeta(realizado: number, meta: number, menorEhMelhor: boolean): StatusMeta {
  if (meta <= 0) return realizado <= 0 ? 'ok' : 'critico'
  const desvio = ((realizado - meta) / meta) * 100
  if (menorEhMelhor) {
    if (realizado <= meta) return 'ok'
    return desvio <= 20 ? 'atencao' : 'critico'
  }
  if (realizado >= meta) return 'ok'
  return desvio >= -20 ? 'atencao' : 'critico'
}

export const COR_STATUS: Record<StatusMeta, string> = {
  ok: '#15803d', // VERDE_SST
  atencao: '#b45309', // AMBAR_SST
  critico: '#b91c1c', // VERMELHO_SST
}

export const ROTULO_STATUS: Record<StatusMeta, string> = {
  ok: 'Na meta',
  atencao: 'Atenção (até 20% fora)',
  critico: 'Fora da meta',
}

/** Rótulos curtos para as folhas impressas. */
export const ROTULO_FOLHA_STATUS: Record<StatusMeta, string> = {
  ok: '✔ Na meta',
  atencao: '⚠ Atenção',
  critico: '✖ Fora da meta',
}
