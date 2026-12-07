// Importação da planilha (XLSX ou CSV) do catálogo de serviços terceirizados.
// Mesmo padrão das demais importações: modelo para download, relatório linha a
// linha, valores com vírgula decimal. Serviços com código já cadastrado são pulados.
import * as XLSX from 'xlsx'
import { criarServico, listarServicos } from '@/services/terceirizados'
import type { ServicoCatalogo } from '@/types/terceirizados'

const CAB = ['Código', 'Descrição', 'Unidade', 'Grupo', 'Preço de referência (R$)']

export interface LinhaCatalogo {
  linha: number
  status: 'ok' | 'erro' | 'pulada'
  motivo: string
}

export interface ResultadoCatalogo {
  ok: number
  erro: number
  puladas: number
  linhas: LinhaCatalogo[]
}

/** Baixa o modelo de planilha do catálogo de serviços. */
export function baixarModeloCatalogo() {
  const ws = XLSX.utils.aoa_to_sheet([
    CAB,
    ['SER-001', 'Pavimentação em CBUQ 5 cm', 'm²', 'Pavimentação', '42,90'],
  ])
  ws['!cols'] = [{ wch: 14 }, { wch: 42 }, { wch: 10 }, { wch: 18 }, { wch: 20 }]
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Catálogo')
  const guia = [
    ['INSTRUÇÕES'],
    ['1. Não renomeie nem reordene as colunas da aba Catálogo.'],
    ['2. Código e Descrição são obrigatórios; código já cadastrado é pulado.'],
    ['3. Unidade: ex.: m², m, m³, kg, un, h, vb.'],
    ['4. Preço de referência: opcional, aceita vírgula decimal (ex.: 42,90).'],
  ]
  const wsGuia = XLSX.utils.aoa_to_sheet(guia)
  wsGuia['!cols'] = [{ wch: 70 }]
  XLSX.utils.book_append_sheet(wb, wsGuia, 'Guia')
  XLSX.writeFile(wb, 'modelo-catalogo-servicos.xlsx')
}

function parseNumeroBR(value: unknown): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0
  const s = String(value ?? '')
    .trim()
    .replace(/[^\d,.-]/g, '')
    .replace(/\./g, '')
    .replace(',', '.')
  const n = parseFloat(s)
  return Number.isFinite(n) ? n : 0
}

const normaliza = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()

/** Lê a planilha escolhida e cria os serviços do catálogo que ainda não existem. */
export async function importarCatalogoPlanilha(file: File): Promise<ResultadoCatalogo> {
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' })
  const ws = wb.Sheets[wb.SheetNames[0]]
  if (!ws) throw new Error('Planilha vazia.')
  const linhasBrutas = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' })

  const existentes: ServicoCatalogo[] = await listarServicos()
  const codigos = new Set(existentes.map((s) => normaliza(s.codigo)))

  const resultado: ResultadoCatalogo = { ok: 0, erro: 0, puladas: 0, linhas: [] }

  for (let i = 0; i < linhasBrutas.length; i++) {
    const linhaPlanilha = i + 2
    const campos: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(linhasBrutas[i])) campos[normaliza(k)] = v
    const codigo = String(campos['codigo'] ?? '').trim()
    const descricao = String(campos['descricao'] ?? '').trim()
    const unidade = String(campos['unidade'] ?? '').trim()
    const grupo = String(campos['grupo'] ?? '').trim()
    const preco = parseNumeroBR(campos['preco de referencia (r$)'] ?? campos['preco de referencia'])

    if (!codigo && !descricao) continue
    if (!codigo || !descricao) {
      resultado.erro++
      resultado.linhas.push({
        linha: linhaPlanilha,
        status: 'erro',
        motivo: 'Código e descrição são obrigatórios.',
      })
      continue
    }
    if (codigos.has(normaliza(codigo))) {
      resultado.puladas++
      resultado.linhas.push({
        linha: linhaPlanilha,
        status: 'pulada',
        motivo: `Código ${codigo} já cadastrado.`,
      })
      continue
    }
    try {
      await criarServico({
        codigo,
        descricao,
        unidade: unidade || 'un',
        grupo,
        preco_referencia: preco,
      })
      codigos.add(normaliza(codigo))
      resultado.ok++
      resultado.linhas.push({ linha: linhaPlanilha, status: 'ok', motivo: `${codigo} criado.` })
    } catch {
      resultado.erro++
      resultado.linhas.push({
        linha: linhaPlanilha,
        status: 'erro',
        motivo: `Falha ao gravar ${codigo}.`,
      })
    }
  }
  return resultado
}
