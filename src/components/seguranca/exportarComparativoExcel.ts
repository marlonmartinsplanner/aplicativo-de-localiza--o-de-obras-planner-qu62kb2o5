// Exportação do "Comparativo de metas entre obras" (Dashboard SST) para .xlsx.
// Usa EXATAMENTE as linhas já calculadas e exibidas na tabela (linhasComparativo):
// uma linha por obra, colunas realizadas/meta/status por KPI. Mesmo semáforo de
// statusMeta.ts. Obras sem meta: células de meta e status vazias ("—"), sem erro.
// Layout: linha 1 = título com o período; linha 2 = cabeçalho; depois as obras
// e, por KPI, três colunas (Realizado, Meta, Status) — valor "real" no Excel.
import * as XLSX from 'xlsx'
import {
  KPIS_COMPARATIVO,
  rotuloPeriodoComparativo,
  type LinhaComparativo,
} from '@/services/comparativoMetasSst'
import { statusMeta, ROTULO_STATUS, type StatusMeta } from './statusMeta'

const SEM_VALOR = '—'

function numero(v: number | null): number | string {
  if (v === null) return SEM_VALOR
  // arredonda para 2 casas (mesma exibição da tabela) e evita -0
  return Math.round(v * 100) / 100
}

function statusTexto(c: LinhaComparativo['celulas'][number]): string {
  if (c.meta == null) return SEM_VALOR // sem meta cadastrada
  if (c.realizado == null) return SEM_VALOR // sem homem-hora no período (TF/TG)
  const st: StatusMeta = statusMeta(c.realizado, c.meta, c.kpi.menorEhMelhor)
  return ROTULO_STATUS[st]
}

/** Gera e baixa "comparativo-metas-sst-{ano}.xlsx". */
export function exportarComparativoExcel(
  linhas: LinhaComparativo[],
  ano: string,
  mes: string,
): void {
  const titulo = `Comparativo de metas de SST entre obras — ${rotuloPeriodoComparativo(mes, ano)}`

  const cabecalho: (string | number)[] = ['Obra']
  KPIS_COMPARATIVO.forEach((k) => {
    cabecalho.push(`${k.curto} — realizado`, `${k.curto} — meta`, `${k.curto} — status`)
  })

  const corpo: (string | number)[][] = linhas.map((linha) => {
    const cel: (string | number)[] = [linha.obra.nome]
    linha.celulas.forEach((c) => {
      cel.push(numero(c.realizado), numero(c.meta), statusTexto(c))
    })
    return cel
  })

  const ws = XLSX.utils.aoa_to_sheet([[], [titulo], [], cabecalho, ...corpo])
  // Larguras: obra larga, colunas de valores moderadas
  ws['!cols'] = [
    { wch: 30 },
    ...KPIS_COMPARATIVO.flatMap(() => [{ wch: 12 }, { wch: 10 }, { wch: 14 }]),
  ]

  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Comparativo metas')
  XLSX.writeFile(wb, `comparativo-metas-sst-${ano}.xlsx`)
}
