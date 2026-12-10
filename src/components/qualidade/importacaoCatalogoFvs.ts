// Importador do catálogo mestre FVS (planilha oficial, uma aba com várias
// tabelas empilhadas). NENHUM dado da planilha vive aqui: o usuário anexa o
// arquivo na tela e os registros são gravados no banco por UPSERT no campo
// `codigo` (código existente → atualiza descrição/referência/área; novo → cria).
// Mesmo padrão dos importadores do Almoxarifado e de Terceirizados.
import * as XLSX from 'xlsx'
import pb from '@/lib/pocketbase/client'

export type CatalogoFvsTipo = 'anomalias' | 'origens' | 'sstItens' | 'sstOrigens'

export interface LinhaCatalogoFvs {
  linha: number
  codigo: string
  descricao: string
  referencia?: string
  area?: string
}

export interface ErroLinha {
  linha: number
  motivo: string
}

export interface ResumoImportacaoCatalogo {
  criados: number
  atualizados: number
  erros: ErroLinha[]
}

export interface PreviaCatalogoFvs {
  anomalias: LinhaCatalogoFvs[]
  origens: LinhaCatalogoFvs[]
  sstItens: LinhaCatalogoFvs[]
  sstOrigens: LinhaCatalogoFvs[]
  erros: ErroLinha[]
}

export const BLOCOS_VAZIOS: PreviaCatalogoFvs = {
  anomalias: [],
  origens: [],
  sstItens: [],
  sstOrigens: [],
  erros: [],
}

// ---------------- helpers ----------------

function str(v: unknown): string {
  return v === undefined || v === null ? '' : String(v).trim()
}

const RE_CODIGO = /^(AN|OF|SST|OFS)-(\d{2,3})$/i

/** Código reconhecido? Devolve o código normalizado (AN-001, OFS-01…). */
export function codigoNormalizado(v: unknown): string | null {
  const s = str(v).toUpperCase()
  const m = s.match(RE_CODIGO)
  if (!m) return null
  const prefixo = m[1].toUpperCase()
  const pad = prefixo === 'OFS' ? 2 : 3
  return prefixo + '-' + m[2].padStart(pad, '0')
}

/** Linha de cabeçalho repetido ("Código", "Anomalia", "Item a ser inspecionado"…)? */
function ehLinhaCabecalho(celulas: string[]): boolean {
  return celulas.some((c) => /^c[óo]digo$/i.test(c))
}

/** Linha de texto livre (título de seção, nota, linha em branco…)? Não tem código. */
function ehTituloSecao(celulas: string[]): boolean {
  return celulas.filter(Boolean).length > 0 && !celulas.some((c) => codigoNormalizado(c))
}

// ---------------- leitura ----------------

/** Lê o arquivo inteiro (xlsx/csv) e devolve as linhas cruas da primeira aba. */
function lerLinhas(arquivo: File): Promise<{ num: number; celulas: string[] }[]> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Não foi possível ler o arquivo.'))
    reader.onload = () => {
      try {
        const wb = XLSX.read(reader.result, { type: 'array' })
        const ws = wb.Sheets[wb.SheetNames[0]]
        const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, {
          defval: '',
          header: 1,
          blankrows: true,
        })
        resolve(rows.map((r, i) => ({ num: i + 1, celulas: (r as unknown[]).map((c) => str(c)) })))
      } catch (e) {
        reject(e as Error)
      }
    }
    reader.readAsArrayBuffer(arquivo)
  })
}

/**
 * Interpreta a planilha mestra inteira, detectando os blocos pelos padrões de
 * código (AN-xxx, OF-xxx, SST-xxx, OFS-xx) — o usuário não recorta nada.
 * Títulos de seção "1.N. <categoria>" viram o campo `area` (01..18) dos itens
 * SST seguintes, que é como a AbaInspecoes agrupa o checklist.
 */
export async function lerPlanilhaCatalogoFvs(arquivo: File): Promise<PreviaCatalogoFvs> {
  const linhas = await lerLinhas(arquivo)
  const previa: PreviaCatalogoFvs = {
    anomalias: [],
    origens: [],
    sstItens: [],
    sstOrigens: [],
    erros: [],
  }
  const codigosVistos = new Set<string>()
  let areaAtual = ''

  const empurrar = (
    destino: LinhaCatalogoFvs[],
    linha: number,
    codigo: string,
    descricao: string,
    referencia?: string,
  ) => {
    if (codigosVistos.has(codigo)) {
      previa.erros.push({ linha, motivo: `Código ${codigo} repetido no arquivo` })
      return
    }
    codigosVistos.add(codigo)
    destino.push({ linha, codigo, descricao, referencia, area: areaAtual || undefined })
  }

  for (const { num, celulas } of linhas) {
    const codigo = codigoNormalizado(celulas[0])
    if (!codigo) {
      // Título de seção? Só interessa aos itens SST (categorias 1.1 … 1.18).
      // "1.4. Organização e limpeza do canteiro" → área "04". Qualquer outro
      // texto livre (nota, "Referências: …", bloco seguinte) zera a área.
      if (ehTituloSecao(celulas) && !ehLinhaCabecalho(celulas)) {
        const m = celulas[0].match(/^1\.(\d{1,2})\.?\s+(.+)$/)
        areaAtual = m ? String(Number(m[1])).padStart(2, '0') : ''
      }
      continue
    }
    const prefixo = codigo.split('-')[0]
    const d1 = str(celulas[1])
    const d2 = str(celulas[2])
    if (prefixo === 'AN') empurrar(previa.anomalias, num, codigo, d1)
    else if (prefixo === 'OF') empurrar(previa.origens, num, codigo, d1, d2)
    else if (prefixo === 'SST') empurrar(previa.sstItens, num, codigo, d1, d2)
    else if (prefixo === 'OFS') empurrar(previa.sstOrigens, num, codigo, d1)
  }

  return previa
}

/** Modelo vazio (SÓ cabeçalhos, sem dados) com as colunas esperadas — para baixar. */
export function baixarModeloCatalogoFvs() {
  const ws = XLSX.utils.aoa_to_sheet([
    ['Código', 'Item a ser inspecionado', 'Referência'],
    [],
    ['Código', 'Anomalia'],
    [],
    ['Código', 'Origem da falha', 'Descrição'],
    [],
    ['Código', 'Origem da falha'],
  ])
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Catálogo FVS')
  XLSX.writeFile(wb, 'modelo-catalogo-fvs.xlsx')
}

// ---------------- gravação (upsert por codigo) ----------------

async function upsertCatalogo(
  colecao: string,
  linhas: LinhaCatalogoFvs[],
  extras: (l: LinhaCatalogoFvs) => Record<string, unknown>,
): Promise<ResumoImportacaoCatalogo> {
  const auth = pb.authStore.record as { name?: string; email?: string } | null
  const criadoPor = auth?.name || auth?.email || ''
  const existentes = await pb.collection(colecao).getFullList<{ id: string; codigo: string }>({
    batch: 500,
  })
  const mapa = new Map(existentes.map((r) => [r.codigo, r.id]))
  const erros: ErroLinha[] = []
  let criados = 0
  let atualizados = 0
  for (const l of linhas) {
    const dados = { descricao: l.descricao, ...extras(l) }
    try {
      const id = mapa.get(l.codigo)
      if (id) {
        await pb.collection(colecao).update(id, dados)
        atualizados++
      } else {
        await pb.collection(colecao).create({ codigo: l.codigo, criado_por: criadoPor, ...dados })
        criados++
      }
    } catch (e) {
      erros.push({ linha: l.linha, motivo: `${l.codigo}: ${String((e as Error).message)}` })
    }
  }
  return { criados, atualizados, erros }
}

/** Grava os 4 blocos por UPSERT nas coleções de catálogo existentes. */
export async function importarCatalogoFvs(
  previa: PreviaCatalogoFvs,
): Promise<Record<CatalogoFvsTipo, ResumoImportacaoCatalogo>> {
  const bloco = (
    colecao: string,
    linhas: LinhaCatalogoFvs[],
    extras: (l: LinhaCatalogoFvs) => Record<string, unknown>,
  ) =>
    linhas.length === 0
      ? Promise.resolve({ criados: 0, atualizados: 0, erros: [] as ErroLinha[] })
      : upsertCatalogo(colecao, linhas, extras)

  const [anomalias, origens, sstItens, sstOrigens] = await Promise.all([
    bloco('qual_cat_anomalias', previa.anomalias, () => ({ ativo: true })),
    bloco('qual_cat_origens_falha', previa.origens, () => ({ ativo: true })),
    bloco('sst_cat_inspecoes_itens', previa.sstItens, (l) => ({
      ativo: true,
      ...(l.referencia ? { referencia: l.referencia } : {}),
      ...(l.area ? { area: l.area } : {}),
    })),
    bloco('sst_cat_inspecao_origens', previa.sstOrigens, () => ({ ativo: true })),
  ])
  return { anomalias, origens, sstItens, sstOrigens }
}
