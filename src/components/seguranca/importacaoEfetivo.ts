// Serviços de importação do efetivo diário por planilha (Excel/CSV),
// mesmo padrão da importação de materiais do Almoxarifado.
import * as XLSX from 'xlsx'
import type { ItemEfetivo } from '@/types/seguranca'

export interface LinhaEfetivoPlanilha {
  funcao: string
  propria: string
  terceiro: string
  horas: string
}

export interface ResultadoImportacaoEfetivo {
  totalLinhas: number
  itens: ItemEfetivo[]
  erros: { linha: number; motivo: string }[]
}

function str(v: unknown): string {
  return v === undefined || v === null ? '' : String(v).trim()
}

function numero(v: unknown): number {
  if (v === undefined || v === null || v === '') return 0
  const s = String(v).replace(/\s/g, '').replace(/\./g, '').replace(',', '.')
  const n = Number(s)
  return isNaN(n) ? 0 : n
}

/** Lê a planilha (xlsx/csv) e devolve as linhas normalizadas. */
export function lerPlanilhaEfetivo(arquivo: File): Promise<LinhaEfetivoPlanilha[]> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Não foi possível ler o arquivo.'))
    reader.onload = () => {
      try {
        const wb = XLSX.read(reader.result, { type: 'array' })
        const ws = wb.Sheets[wb.SheetNames[0]]
        const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' })
        resolve(
          rows.map((r) => ({
            funcao: str(r['funcao'] ?? r['Função'] ?? r['FUNCAO'] ?? r['FUNÇÃO']),
            propria: str(r['propria'] ?? r['Própria'] ?? r['PROPRIA'] ?? r['PRÓPRIA']),
            terceiro: str(r['terceiro'] ?? r['Terceiro'] ?? r['TERCEIRO']),
            horas: str(r['horas'] ?? r['Horas'] ?? r['HORAS']),
          })),
        )
      } catch (e) {
        reject(e as Error)
      }
    }
    reader.readAsArrayBuffer(arquivo)
  })
}

/** Gera e baixa o modelo de planilha com as colunas esperadas. */
export function baixarModeloEfetivo() {
  const dados = [
    { funcao: 'Mestre de obras', propria: '2', terceiro: '1', horas: '8' },
    { funcao: 'Carpinteiro', propria: '0', terceiro: '4', horas: '8' },
  ]
  const ws = XLSX.utils.json_to_sheet(dados)
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Efetivo')
  XLSX.writeFile(wb, 'modelo-efetivo-sst.xlsx')
}

/** Converte linhas da planilha em itens do efetivo diário.
 * Valida obrigatoriedade da função e números não negativos. */
export function processarLinhasEfetivo(linhas: LinhaEfetivoPlanilha[]): {
  validos: ItemEfetivo[]
  erros: { linha: number; motivo: string }[]
} {
  const validos: ItemEfetivo[] = []
  const erros: { linha: number; motivo: string }[] = []
  linhas.forEach((l, i) => {
    const num = i + 2 // +2: cabeçalho + 1-based
    if (!l.funcao) {
      erros.push({ linha: num, motivo: 'Função obrigatória' })
      return
    }
    const propria = numero(l.propria)
    const terceiro = numero(l.terceiro)
    let horas = numero(l.horas)
    if (propria < 0 || terceiro < 0) {
      erros.push({ linha: num, motivo: 'Valores negativos não são permitidos' })
      return
    }
    if (!(propria || terceiro)) {
      erros.push({ linha: num, motivo: 'Informe Própria ou Terceiro (ao menos uma pessoa)' })
      return
    }
    if (!l.horas && horas === 0) horas = 8 // padrão do app
    if (horas <= 0 || horas > 24) {
      erros.push({ linha: num, motivo: 'Horas deve estar entre 1 e 24' })
      return
    }
    validos.push({ funcao: l.funcao, proprio: propria, terceiro: terceiro, horas: horas })
  })
  return { validos, erros }
}

export function relatorioImportacaoEfetivoTexto(r: ResultadoImportacaoEfetivo): string {
  const linhas = [
    `Importação de efetivo — ${new Date().toLocaleString('pt-BR')}`,
    `Linhas lidas: ${r.totalLinhas}`,
    `Itens prontos: ${r.itens.length}`,
    `Erros: ${r.erros.length}`,
    ...r.erros.map((e) => `  Linha ${e.linha}: ${e.motivo}`),
  ]
  return linhas.join('\n')
}
