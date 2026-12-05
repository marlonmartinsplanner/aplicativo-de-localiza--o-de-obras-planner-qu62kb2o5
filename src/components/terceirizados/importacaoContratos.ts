// Importação de contratos de serviços via XLSX.
// Gera a planilha modelo (colunas reais da coleção `contratos` + exemplo) e
// importa linhas com relatório linha a linha (ok/erro/pulada, copiável).
import * as XLSX from 'xlsx'
import pb from '@/lib/pocketbase/client'
import type { Empreiteiro } from '@/types/terceirizados'
import type { Obra } from '@/types'

export interface LinhaRelatorio {
  linha: number
  status: 'ok' | 'erro' | 'pulada'
  motivo: string
}

export interface ResultadoImportacao {
  ok: number
  erro: number
  puladas: number
  linhas: LinhaRelatorio[]
}

const CAB = [
  'Empreiteiro',
  'Obra',
  'Número',
  'Objeto',
  'Tipo',
  'Valor',
  'Retenção %',
  'Início',
  'Fim',
  'Status',
]
const ATIVO = 'Ativo'
const STATUS_OK = [ATIVO, 'Suspenso', 'Encerrado']

// ---------------------------------------------------------------- modelo
export function baixarModeloContratos(obras: Obra[], empreiteiros: Empreiteiro[]) {
  const exemplo = [
    empreiteiros[0]?.nome_razao || 'Alfa Engenharia LTDA',
    obras[0]?.nome || 'Rua das Flores — Sete Lagoas',
    'CT-001/2026',
    'Drenagem pluvial da rua principal',
    'Empreitada global',
    '120000,50',
    '5',
    '01/02/2026',
    '30/06/2026',
    'Ativo',
  ]
  const ws = XLSX.utils.aoa_to_sheet([CAB, exemplo])
  ws['!cols'] = [
    { wch: 32 },
    { wch: 32 },
    { wch: 16 },
    { wch: 40 },
    { wch: 20 },
    { wch: 14 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
  ]
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Contratos')
  const guia = [
    ['INSTRUÇÕES'],
    ['1. Não renomeie nem reordene as colunas da aba Contratos.'],
    ['2. Empreiteiro: informe exatamente o nome/razão social já cadastrado no sistema.'],
    ['3. Obra: informe o nome (ou código OBR-XXX) da obra já cadastrada.'],
    ['4. Número: obrigatório e único (ex.: CT-001/2026).'],
    ['5. Valor: número em R$, aceita vírgula decimal (ex.: 120000,50).'],
    ['6. Retenção %: número, aceita vírgula (ex.: 5).'],
    ['7. Início/Fim: datas no formato dd/mm/aaaa (ex.: 01/02/2026).'],
    ['8. Status: Ativo, Suspenso ou Encerrado.'],
    [],
    ['EMPREITEIROS CADASTRADOS', 'OBRAS CADASTRADAS'],
    ...Array.from({ length: Math.max(empreiteiros.length, obras.length) }, (_, i) => [
      empreiteiros[i]?.nome_razao || '',
      obras[i] ? `${obras[i].codigo || ''} - ${obras[i].nome}` : '',
    ]),
  ]
  const wsGuia = XLSX.utils.aoa_to_sheet(guia)
  wsGuia['!cols'] = [{ wch: 40 }, { wch: 40 }]
  XLSX.utils.book_append_sheet(wb, wsGuia, 'Guia')
  XLSX.writeFile(wb, 'modelo-importacao-contratos.xlsx')
}

// ---------------------------------------------------------------- helpers
function parseBR(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  if (typeof value === 'number' && Number.isFinite(value)) return value
  let s = String(value).trim()
  if (!s) return null
  s = s.replace(/[^\d,.-]/g, '')
  const temVirgula = s.includes(',')
  if (temVirgula) s = s.replace(/\./g, '').replace(',', '.')
  const n = parseFloat(s)
  return Number.isFinite(n) ? n : null
}

function parseDataBR(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null
    const y = value.getFullYear()
    const m = String(value.getMonth() + 1).padStart(2, '0')
    const d = String(value.getDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
  }
  if (typeof value === 'number') return null
  const s = String(value).trim()
  if (!s) return null
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(s)
  if (!m) return null
  const dia = parseInt(m[1], 10)
  const mes = parseInt(m[2], 10)
  let ano = parseInt(m[3], 10)
  if (ano < 100) ano += 2000
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return null
  return `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`
}

const isoLocal = (d: string) => (d ? new Date(d + 'T12:00:00').toISOString() : '')

// ---------------------------------------------------------------- importação
export async function importarContratosXLSX(
  file: File,
  obras: Obra[],
  empreiteiros: Empreiteiro[],
): Promise<ResultadoImportacao> {
  const buf = await file.arrayBuffer()
  const wb = XLSX.read(buf, { type: 'array' })
  const ws = wb.Sheets[wb.SheetNames[0]]
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' })

  const linhas: LinhaRelatorio[] = []
  let ok = 0
  let erro = 0
  let puladas = 0
  const numerosVistos = new Set<string>()

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i]
    const numeroLinha = i + 2 // linha 1 é o cabeçalho
    const nomeEmp = String(r['Empreiteiro'] ?? '').trim()
    const nomeObra = String(r['Obra'] ?? '').trim()
    const numero = String(r['Número'] ?? r['Numero'] ?? '').trim()
    const objeto = String(r['Objeto'] ?? '').trim()
    const tipo = String(r['Tipo'] ?? '').trim()

    // linha totalmente vazia → pulada
    if (!nomeEmp && !nomeObra && !numero && !objeto && !tipo && parseBR(r['Valor']) === null) {
      puladas++
      linhas.push({ linha: numeroLinha, status: 'pulada', motivo: 'Linha vazia.' })
      continue
    }

    const falhas: string[] = []
    if (!nomeEmp) falhas.push('empreiteiro obrigatório')
    if (!nomeObra) falhas.push('obra obrigatória')
    if (!numero) falhas.push('número obrigatório')
    const chave = numero.toLowerCase()
    if (numero && numerosVistos.has(chave)) falhas.push('número duplicado na planilha')
    const dtIni = parseDataBR(r['Início'] ?? r['Inicio'])
    if (r['Início'] && !dtIni) falhas.push('data de início inválida (use dd/mm/aaaa)')
    const dtFim = parseDataBR(r['Fim'])
    if (r['Fim'] && !dtFim) falhas.push('data de fim inválida (use dd/mm/aaaa)')
    const valor = parseBR(r['Valor'])
    if (r['Valor'] !== '' && valor === null)
      falhas.push('valor inválido (use número, vírgula decimal)')
    const retencao = parseBR(r['Retenção %'] ?? r['Retencao %'])
    if (r['Retenção %'] !== '' && retencao === null) falhas.push('retenção % inválida')

    const emp = empreiteiros.find(
      (e) => e.nome_razao.trim().toLowerCase() === nomeEmp.toLowerCase(),
    )
    if (nomeEmp && !emp) falhas.push(`empreiteiro "${nomeEmp}" não encontrado (cadastre antes)`)
    const obra = obras.find(
      (o) =>
        o.nome.trim().toLowerCase() === nomeObra.toLowerCase() ||
        (o.codigo || '').trim().toLowerCase() === nomeObra.toLowerCase() ||
        `${o.codigo || ''} - ${o.nome}`.trim().toLowerCase() === nomeObra.toLowerCase(),
    )
    if (nomeObra && !obra) falhas.push(`obra "${nomeObra}" não encontrada (cadastre antes)`)

    if (falhas.length > 0) {
      erro++
      linhas.push({ linha: numeroLinha, status: 'erro', motivo: falhas.join('; ') })
      continue
    }

    // duplicidade no banco
    try {
      const dup = await pb.collection('contratos').getList(1, 1, {
        filter: `numero="${numero.replace(/"/g, '\\"')}"`,
      })
      if (dup.totalItems > 0) {
        puladas++
        linhas.push({
          linha: numeroLinha,
          status: 'pulada',
          motivo: `contrato ${numero} já existe no sistema.`,
        })
        continue
      }
    } catch {
      // segue — o índice único do banco protege na criação
    }

    try {
      await pb.collection('contratos').create({
        numero,
        obra: obra!.id,
        empreiteiro: emp!.id,
        tipo,
        valor_total: valor ?? 0,
        retencao_tecnica: retencao ?? 0,
        data_assinatura: isoLocal(dtIni || ''),
        vigencia_inicio: isoLocal(dtIni || ''),
        vigencia_fim: isoLocal(dtFim || ''),
        ativo: (String(r['Status'] ?? ATIVO).trim() || ATIVO) === ATIVO,
      })
      numerosVistos.add(chave)
      ok++
      linhas.push({ linha: numeroLinha, status: 'ok', motivo: `Contrato ${numero} criado.` })
    } catch (e) {
      erro++
      const msg = e instanceof Error ? e.message : 'erro desconhecido'
      linhas.push({ linha: numeroLinha, status: 'erro', motivo: `falha ao salvar: ${msg}` })
    }
  }

  return { ok, erro, puladas, linhas }
}

// relatório em texto, copiável
export function relatorioEmTexto(r: ResultadoImportacao): string {
  const cab = `IMPORTAÇÃO DE CONTRATOS — ${r.ok} criado(s), ${r.erro} erro(s), ${r.puladas} pulada(s)`
  const corpo = r.linhas
    .map((l) => `Linha ${l.linha}: ${l.status.toUpperCase()} — ${l.motivo}`)
    .join('\n')
  return `${cab}\n${corpo}`
}
