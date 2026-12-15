// Exportação de planilhas (.xlsx) com a identidade visual da Planner Engenharia.
// Padrão herdado de exportarComparativoExcel.ts (Dashboard SST): linha 1 em
// branco, linha 2 = título, linha 3 = subtítulo (ou em branco), linha 4 =
// cabeçalho estilizado com fundo na cor da logo da Planner (mesma cor AZUL_SST
// usada lá), linhas 5+ = dados.
import * as XLSX from 'xlsx'

// MESMA cor da logo da Planner usada no exportarComparativoExcel (uiSst.tsx):
// azul da identidade visual — NÃO inventamos cor nova.
export const COR_LOGO_PLANNER = '#1d4ed8'

/** Converte '#RRGGBB' em 'AARRGGBB' (formato que o Excel espera em fgColor.rgb). */
function argbDeHex(hex: string): string {
  const limpo = hex.replace('#', '')
  return `FF${limpo}`.toUpperCase()
}

export type ValorCel = string | number | null | undefined

/** Uma aba da planilha: título, subtítulo opcional (linha 3) e dados. */
export type AbaXlsx = {
  nomeAba: string
  titulo: string
  subtitulo?: string
  cabecalho: string[]
  linhas: ValorCel[][]
}

/** Monta a planilha de UMA aba no padrão Planner (título/subtítulo/cabeçalho). */
function montarAba(aba: AbaXlsx): XLSX.WorkSheet {
  const topo: ValorCel[][] = [[], [aba.titulo], [aba.subtitulo ?? '']]
  const ws = XLSX.utils.aoa_to_sheet([...topo, aba.cabecalho, ...aba.linhas])

  // Larguras de coluna: maior entre cabeçalho e conteúdo (limitado a 40)
  ws['!cols'] = aba.cabecalho.map((h, i) => {
    let maior = String(h).length
    for (const l of aba.linhas) {
      const v = l[i]
      const t = v == null ? '' : String(v)
      if (t.length > maior) maior = t.length
    }
    return { wch: Math.min(40, Math.max(10, maior + 2)) }
  })

  // Cabeçalho (linha 4 da planilha, índice de linha 3): fundo na cor da logo
  const rgb = argbDeHex(COR_LOGO_PLANNER)
  for (let c = 0; c < aba.cabecalho.length; c++) {
    const endereco = XLSX.utils.encode_cell({ r: 3, c })
    const cel = ws[endereco]
    if (cel) {
      cel.s = {
        font: { bold: true, color: { rgb: 'FFFFFFFF' } },
        fill: { patternType: 'solid', fgColor: { rgb }, bgColor: { rgb } },
        alignment: { horizontal: 'center', vertical: 'center' },
      }
    }
  }

  // Formato numérico pt-BR quando a coluna inteira (abaixo do cabeçalho) é número
  for (let c = 0; c < aba.cabecalho.length; c++) {
    let todosNumeros = aba.linhas.length > 0
    for (const l of aba.linhas) {
      const v = l[c]
      if (v != null && typeof v !== 'number') {
        todosNumeros = false
        break
      }
    }
    if (!todosNumeros) continue
    for (let r = 0; r < aba.linhas.length; r++) {
      const endereco = XLSX.utils.encode_cell({ r: 4 + r, c })
      const cel = ws[endereco]
      if (cel && typeof cel.v === 'number') {
        cel.z = '#,##0.00'
      }
    }
  }

  return ws
}

/**
 * Gera e baixa a planilha .xlsx com UMA aba, no padrão Planner:
 * - linha 2: título (texto simples, célula A2);
 * - linha 3: subtítulo opcional (ex.: data de emissão e filtros aplicados);
 * - linha 4: cabeçalho com fundo na cor da logo da Planner e texto branco;
 * - linhas seguintes: os MESMOS dados das colunas/linhas da tela.
 * Colunas numéricas recebem o formato de número pt-BR quando todos os valores
 * da coluna são numéricos (sem perder nenhum dado; texto continua texto).
 */
export function baixarXlsxPlanner(
  nomeArquivo: string,
  titulo: string,
  cabecalho: string[],
  linhas: ValorCel[][],
  nomeAba = 'Dados',
  subtitulo?: string,
): void {
  baixarXlsxPlannerAbas(nomeArquivo, [{ nomeAba, titulo, subtitulo, cabecalho, linhas }])
}

/**
 * Gera e baixa a planilha .xlsx com VÁRIAS abas, todas no mesmo padrão Planner
 * (mesma identidade do baixarXlsxPlanner — cabeçalho na cor da logo etc.).
 */
export function baixarXlsxPlannerAbas(nomeArquivo: string, abas: AbaXlsx[]): void {
  const wb = XLSX.utils.book_new()
  for (const aba of abas) {
    XLSX.utils.book_append_sheet(wb, montarAba(aba), aba.nomeAba.slice(0, 31))
  }
  XLSX.writeFile(wb, nomeArquivo.endsWith('.xlsx') ? nomeArquivo : `${nomeArquivo}.xlsx`)
}
