// Serviços de importação de materiais do almoxarifado (Excel/CSV),
// mesmo padrão da importação do catálogo de serviços de Terceirizados.
import * as XLSX from 'xlsx'
import type { CategoriaMaterial, UnidadeMaterial } from '@/types/almoxarifado'
import { CATEGORIAS_MATERIAL, UNIDADES_MATERIAL } from '@/types/almoxarifado'

export interface LinhaMaterialPlanilha {
  codigo: string
  descricao: string
  categoria: string
  unidade: string
  estoque_minimo: string
  estoque_atual: string
  localizacao: string
}

export interface MaterialValido {
  codigo: string
  descricao: string
  categoria: CategoriaMaterial | ''
  unidade: UnidadeMaterial
  estoque_minimo: number
  estoque_atual: number
  localizacao: string
}

export interface ResultadoImportacaoMateriais {
  totalLinhas: number
  criados: number
  pulados: number
  erros: { linha: number; motivo: string }[]
}

function normalizaCategoria(v: string): CategoriaMaterial | '' {
  const s = (v || '').trim()
  if (!s) return ''
  const achou = CATEGORIAS_MATERIAL.find((c) => c.toLowerCase() === s.toLowerCase())
  if (achou) return achou
  // Variações comuns: singular/plural e acentuação ("hidraulica", "lOUÇA", "EPI's"...).
  const n = s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
  const novas = [
    'materiais eletricos',
    'materiais hidraulicos',
    'impermeabilizacao',
    'revestimentos e pisos',
    'esquadrias',
    'loucas e metais sanitarios',
    'ferramentas manuais',
    'ferramentas eletricas',
    'equipamentos',
    'consumiveis operacionais',
    'combustiveis e lubrificantes',
    'sinalizacao',
  ] as const
  const idx = novas.findIndex((c) => c === n || c === n.replace(/s$/, ''))
  if (idx >= 0) return CATEGORIAS_MATERIAL[6 + idx]
  if (n === 'ferramenta' || n === 'ferramentas') return 'Ferramentas manuais'
  if (n === 'eletrica' || n === 'eletrico') return 'Materiais elétricos'
  return ''
}

function normalizaUnidade(v: string): UnidadeMaterial {
  const s = (v || '').trim().toLowerCase()
  const achou = UNIDADES_MATERIAL.find((u) => u.toLowerCase() === s)
  return achou ?? 'un'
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
export function lerPlanilhaMateriais(arquivo: File): Promise<LinhaMaterialPlanilha[]> {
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
            codigo: str(r['codigo'] ?? r['Código'] ?? r['CODIGO'] ?? r['codigo_material']),
            descricao: str(r['descricao'] ?? r['Descrição'] ?? r['DESCRICAO']),
            categoria: str(r['categoria'] ?? r['Categoria'] ?? r['CATEGORIA']),
            unidade: str(r['unidade'] ?? r['Unidade'] ?? r['UNIDADE']),
            estoque_minimo: str(r['estoque_minimo'] ?? r['Estoque mínimo'] ?? r['ESTOQUE_MINIMO']),
            estoque_atual: str(r['estoque_atual'] ?? r['Estoque atual'] ?? r['ESTOQUE_ATUAL']),
            localizacao: str(r['localizacao'] ?? r['Localização'] ?? r['LOCALIZACAO']),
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
export function baixarModeloMateriais() {
  const dados = [
    {
      codigo: 'MAT-001',
      descricao: 'Cimento CP-II 50 kg',
      categoria: 'Cimento',
      unidade: 'saco',
      estoque_minimo: '10',
      estoque_atual: '0',
      localizacao: 'Galpão A — prateleira 1',
    },
    {
      codigo: 'FER-001',
      descricao: 'Disco de corte 7 pol.',
      categoria: 'Ferramentas manuais',
      unidade: 'un',
      estoque_minimo: '5',
      estoque_atual: '0',
      localizacao: 'Galpão B — gaveta 3',
    },
  ]
  const ws = XLSX.utils.json_to_sheet(dados)
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Materiais')
  XLSX.writeFile(wb, 'modelo-materiais-almoxarifado.xlsx')
}

/** Converte linhas da planilha em registros prontos para criação.
 * Valida obrigatoriedade e normaliza categoria/unidade. */
export function processarLinhasMateriais(linhas: LinhaMaterialPlanilha[]): {
  validos: MaterialValido[]
  erros: { linha: number; motivo: string }[]
} {
  const validos: MaterialValido[] = []
  const erros: { linha: number; motivo: string }[] = []
  linhas.forEach((l, i) => {
    const num = i + 2 // +2: cabeçalho + 1-based
    if (!l.descricao) {
      erros.push({ linha: num, motivo: 'Descrição obrigatória' })
      return
    }
    const cat = normalizaCategoria(l.categoria)
    if (l.categoria && !cat) {
      erros.push({ linha: num, motivo: `Categoria "${l.categoria}" não reconhecida` })
      return
    }
    validos.push({
      codigo: l.codigo,
      descricao: l.descricao,
      categoria: cat,
      unidade: normalizaUnidade(l.unidade),
      estoque_minimo: numero(l.estoque_minimo),
      estoque_atual: numero(l.estoque_atual),
      localizacao: l.localizacao,
    })
  })
  return { validos, erros }
}

export function relatorioImportacaoTexto(r: ResultadoImportacaoMateriais): string {
  const linhas = [
    `Importação de materiais — ${new Date().toLocaleString('pt-BR')}`,
    `Linhas lidas: ${r.totalLinhas}`,
    `Criados: ${r.criados}`,
    `Pulados (já existentes): ${r.pulados}`,
    `Erros: ${r.erros.length}`,
    ...r.erros.map((e) => `  Linha ${e.linha}: ${e.motivo}`),
  ]
  return linhas.join('\n')
}
