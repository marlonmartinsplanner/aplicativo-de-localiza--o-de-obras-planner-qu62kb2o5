// Exportação de planilhas (.xlsx) com a identidade visual da Planner Engenharia.
// Padrão herdado de exportarComparativoExcel.ts (Dashboard SST): linha 1 em
// branco, linha 2 = título, linha 3 em branco, linha 4 = cabeçalho estilizado
// com fundo na cor da logo da Planner (mesma cor AZUL_SST usada lá), linhas 5+
// = dados, SEM as mesmas colunas e linhas de antes (mesmas listas filtradas).
import * as XLSX from 'xlsx'

// MESMA cor da logo da Planner usada no exportarComparativoExcel (uiSst.tsx):
// azul da identidade visual — NÃO inventamos cor nova.
export const COR_LOGO_PLANNER = '#1d4ed8'

/** Converte '#RRGGBB' em 'AARRGGBB' (formato que o Excel espera em fgColor.rgb). */
function argbDeHex(hex: string): string {
  const limpo = hex.replace('#', '')
  return `FF${limpo}`.toUpperCase()
}

type ValorCel = string | number | null | undefined

/**
 * Gera e baixa a planilha .xlsx com a identidade Planner:
 * - linha 2: título (texto simples, célula A2);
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
): void {
  const ws = XLSX.utils.aoa_to_sheet([[], [titulo], [], cabecalho, ...linhas])

  // Larguras de coluna: maior entre cabeçalho e conteúdo (limitado a 40)
  ws['!cols'] = cabecalho.map((h, i) => {
    let maior = String(h).length
    for (const l of linhas) {
      const v = l[i]
      const t = v == null ? '' : String(v)
      if (t.length > maior) maior = t.length
    }
    return { wch: Math.min(40, Math.max(10, maior + 2)) }
  })

  // Cabeçalho (linha 4 da planilha, índice de linha 3): fundo na cor da logo
  const rgb = argbDeHex(COR_LOGO_PLANNER)
  for (let c = 0; c < cabecalho.length; c++) {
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
  for (let c = 0; c < cabecalho.length; c++) {
    let todosNumeros = linhas.length > 0
    for (const l of linhas) {
      const v = l[c]
      if (v != null && typeof v !== 'number') {
        todosNumeros = false
        break
      }
    }
    if (!todosNumeros) continue
    for (let r = 0; r < linhas.length; r++) {
      const endereco = XLSX.utils.encode_cell({ r: 4 + r, c })
      const cel = ws[endereco]
      if (cel && typeof cel.v === 'number') {
        cel.z = '#,##0.00'
      }
    }
  }

  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, nomeAba.slice(0, 31))
  XLSX.writeFile(wb, nomeArquivo.endsWith('.xlsx') ? nomeArquivo : `${nomeArquivo}.xlsx`)
}
