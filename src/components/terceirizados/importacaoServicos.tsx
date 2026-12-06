// Importação da planilha de serviços com os VALORES DO EMPREITEIRO via XLSX.
// Cria registros em `itens_contrato` vinculados ao contrato (que pertence ao
// empreiteiro) e recalcula o valor_total do contrato. Mesmo padrão da
// importação de contratos: modelo para download, relatório linha a linha
// (ok/erro/pulada, copiável), valores com vírgula decimal.
import { useRef, useState } from 'react'
import * as XLSX from 'xlsx'
import pb from '@/lib/pocketbase/client'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { BadgeStatus } from '@/components/terceirizados/uiComum'
import type { Contrato, ServicoCatalogo } from '@/types/terceirizados'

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
  'Contrato (nº)',
  'Código do serviço',
  'Item',
  'Descrição',
  'Unidade',
  'Quantidade',
  'Preço unitário (R$)',
]

// ---------------------------------------------------------------- modelo
export function baixarModeloServicos(contratos: Contrato[], servicos: ServicoCatalogo[]) {
  const exemplo = [
    contratos[0]?.numero || 'CT-001/2026',
    servicos[0]?.codigo || 'SER-001',
    '1',
    servicos[0]?.descricao || 'Pavimentação em CBUQ 5 cm',
    servicos[0]?.unidade || 'm²',
    '350,50',
    '42,90',
  ]
  const ws = XLSX.utils.aoa_to_sheet([CAB, exemplo])
  ws['!cols'] = [
    { wch: 18 },
    { wch: 18 },
    { wch: 8 },
    { wch: 42 },
    { wch: 10 },
    { wch: 12 },
    { wch: 18 },
  ]
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Serviços')

  const guia = [
    ['INSTRUÇÕES'],
    ['1. Não renomeie nem reordene as colunas da aba Serviços.'],
    ['2. Contrato (nº): informe exatamente o número de um contrato já cadastrado —'],
    ['   os serviços ficam vinculados ao empreiteiro desse contrato.'],
    ['3. Código do serviço: opcional; se existir no catálogo, vincula o serviço dele'],
    ['   (unidade já vem do catálogo). Se preferir, informe Descrição e Unidade direto.'],
    ['4. Descrição e Unidade: obrigatórias quando não vierem do catálogo.'],
    ['5. Quantidade e Preço unitário: números, aceitam vírgula decimal (ex.: 350,50).'],
    ['6. Cada linha vira um item da planilha contratual; serviço repetido no MESMO'],
    ['   contrato é pulado. O valor total do contrato é recalculado ao final.'],
    [],
    ['CONTRATOS CADASTRADOS', 'SERVIÇOS DO CATÁLOGO'],
    ...Array.from({ length: Math.max(contratos.length, servicos.length) }, (_, i) => [
      contratos[i]
        ? `${contratos[i].numero} — ${contratos[i].expand?.empreiteiro?.nome_razao || ''}`
        : '',
      servicos[i]
        ? `${servicos[i].codigo} — ${servicos[i].descricao} (${servicos[i].unidade})`
        : '',
    ]),
  ]
  const wsGuia = XLSX.utils.aoa_to_sheet(guia)
  wsGuia['!cols'] = [{ wch: 52 }, { wch: 52 }]
  XLSX.utils.book_append_sheet(wb, wsGuia, 'Guia')
  XLSX.writeFile(wb, 'modelo-importacao-servicos-empreiteiro.xlsx')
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

const normaliza = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ')

type Chaves = { descricoes: Set<string>; itens: Set<string> }

async function chavesDoContrato(contratoId: string, cache: Map<string, Chaves>): Promise<Chaves> {
  const existe = cache.get(contratoId)
  if (existe) return existe
  const salvos = await pb.collection('itens_contrato').getFullList<ItemContratoSimples>({
    filter: `contrato = "${contratoId}"`,
  })
  const chaves: Chaves = { descricoes: new Set(), itens: new Set() }
  for (const it of salvos) {
    chaves.descricoes.add(normaliza(it.descricao || ''))
    if (it.item) chaves.itens.add(normaliza(it.item))
  }
  cache.set(contratoId, chaves)
  return chaves
}

type ItemContratoSimples = { descricao: string; item: string }

// ---------------------------------------------------------------- importação
export async function importarServicosXLSX(
  file: File,
  contratos: Contrato[],
  servicos: ServicoCatalogo[],
): Promise<ResultadoImportacao> {
  const buf = await file.arrayBuffer()
  const wb = XLSX.read(buf, { type: 'array' })
  const ws = wb.Sheets[wb.SheetNames[0]]
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' })

  const linhas: LinhaRelatorio[] = []
  let ok = 0
  let erro = 0
  let puladas = 0

  const chavesPorContrato = new Map<string, Chaves>()
  const contratosTocados = new Map<string, string>() // id -> numero

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i]
    const numeroLinha = i + 2 // linha 1 é o cabeçalho
    const numeroContrato = String(r['Contrato (nº)'] ?? r['Contrato'] ?? '').trim()
    const codigo = String(r['Código do serviço'] ?? r['Codigo do servico'] ?? '').trim()
    const item = String(r['Item'] ?? '').trim()
    const descricao = String(r['Descrição'] ?? r['Descricao'] ?? '').trim()
    const unidade = String(r['Unidade'] ?? '').trim()
    const quantidade = parseBR(r['Quantidade'])
    const preco = parseBR(
      r['Preço unitário (R$)'] ?? r['Preco unitario (R$)'] ?? r['Preço unitário'],
    )

    if (
      !numeroContrato &&
      !codigo &&
      !item &&
      !descricao &&
      unidade === '' &&
      quantidade === null &&
      preco === null
    ) {
      puladas++
      linhas.push({ linha: numeroLinha, status: 'pulada', motivo: 'Linha vazia.' })
      continue
    }

    const falhas: string[] = []
    if (!numeroContrato) falhas.push('contrato (nº) obrigatório')
    if (!descricao && !codigo) falhas.push('descrição ou código do serviço obrigatório')
    if (r['Quantidade'] !== '' && quantidade === null)
      falhas.push('quantidade inválida (use número, vírgula decimal)')
    if (r['Preço unitário (R$)'] !== '' && preco === null)
      falhas.push('preço unitário inválido (use número, vírgula decimal)')

    const contrato = contratos.find((c) => normaliza(c.numero) === normaliza(numeroContrato))
    if (numeroContrato && !contrato)
      falhas.push(`contrato "${numeroContrato}" não encontrado (importe/cadastre antes)`)

    const catalogo = servicos.find((s) => normaliza(s.codigo) === normaliza(codigo))
    if (codigo && !catalogo)
      falhas.push(`código de serviço "${codigo}" não está no catálogo (será salvo como texto)`)

    if (falhas.length > 0) {
      erro++
      linhas.push({ linha: numeroLinha, status: 'erro', motivo: falhas.join('; ') })
      continue
    }

    // duplicidade: mesmo contrato + mesma descrição (ou mesmo nº de item)
    const chaves = await chavesDoContrato(contrato!.id, chavesPorContrato)
    const descFinal = descricao || catalogo!.descricao
    const itemFinal = item || String(chaves.itens.size + 1)
    const chaveDesc = normaliza(descFinal)
    const chaveItem = normaliza(itemFinal)
    if (chaves.descricoes.has(chaveDesc)) {
      puladas++
      linhas.push({
        linha: numeroLinha,
        status: 'pulada',
        motivo: `serviço "${descFinal}" já existe no contrato ${contrato!.numero}.`,
      })
      continue
    }
    if (chaves.itens.has(chaveItem)) {
      puladas++
      linhas.push({
        linha: numeroLinha,
        status: 'pulada',
        motivo: `item "${itemFinal}" já existe no contrato ${contrato!.numero}.`,
      })
      continue
    }

    try {
      await pb.collection('itens_contrato').create({
        contrato: contrato!.id,
        servico: catalogo?.id || '',
        item: itemFinal,
        codigo_servico: catalogo?.codigo || codigo,
        descricao: descFinal,
        unidade: unidade || catalogo?.unidade || '',
        quantidade: quantidade ?? 0,
        preco_unitario: preco ?? 0,
      })
      chaves.descricoes.add(chaveDesc)
      chaves.itens.add(chaveItem)
      contratosTocados.set(contrato!.id, contrato!.numero)
      ok++
      linhas.push({
        linha: numeroLinha,
        status: 'ok',
        motivo: `Serviço "${descFinal}" importado para o contrato ${contrato!.numero}.`,
      })
    } catch (e) {
      erro++
      const msg = e instanceof Error ? e.message : 'erro desconhecido'
      linhas.push({ linha: numeroLinha, status: 'erro', motivo: `falha ao salvar: ${msg}` })
    }
  }

  // recalcula o valor_total dos contratos que receberam itens
  for (const [contratoId, numero] of contratosTocados) {
    try {
      const itens = await pb.collection('itens_contrato').getFullList<
        ItemContratoSimples & {
          quantidade: number
          preco_unitario: number
        }
      >({ filter: `contrato = "${contratoId}"` })
      const total = itens.reduce(
        (acc, it) => acc + (it.quantidade || 0) * (it.preco_unitario || 0),
        0,
      )
      await pb.collection('contratos').update(contratoId, { valor_total: total })
    } catch {
      linhas.push({
        linha: 0,
        status: 'erro',
        motivo: `Contrato ${numero}: itens importados, mas falhou ao recalcular o valor total.`,
      })
    }
  }

  return { ok, erro, puladas, linhas }
}

// relatório em texto, copiável
export function relatorioServicosEmTexto(r: ResultadoImportacao): string {
  const cab = `IMPORTAÇÃO DE SERVIÇOS — ${r.ok} criado(s), ${r.erro} erro(s), ${r.puladas} pulada(s)`
  const corpo = r.linhas
    .map((l) => `Linha ${l.linha || '-'}: ${l.status.toUpperCase()} — ${l.motivo}`)
    .join('\n')
  return `${cab}\n${corpo}`
}

// ---------------------------------------------------------------- diálogo
export function DialogImportacaoServicos({
  aberto,
  onOpenChange,
  contratos,
  servicos,
  onImportado,
}: {
  aberto: boolean
  onOpenChange: (aberto: boolean) => void
  contratos: Contrato[]
  servicos: ServicoCatalogo[]
  onImportado: () => Promise<void>
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [importando, setImportando] = useState(false)
  const [resultado, setResultado] = useState<ResultadoImportacao | null>(null)
  const [copiado, setCopiado] = useState(false)

  async function importar(f: File | undefined) {
    if (!f) return
    setImportando(true)
    try {
      setResultado(await importarServicosXLSX(f, contratos, servicos))
      await onImportado()
    } catch (e) {
      console.error(e)
      setResultado({
        ok: 0,
        erro: 1,
        puladas: 0,
        linhas: [
          {
            linha: 0,
            status: 'erro',
            motivo: 'Não foi possível ler a planilha — verifique se é um XLSX válido.',
          },
        ],
      })
    } finally {
      setImportando(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  return (
    <Dialog open={aberto} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Importar serviços do empreiteiro (planilha de valores)</DialogTitle>
          <DialogDescription>
            Baixe o modelo, preencha e importe. Cada linha vira um item da planilha contratual,
            vinculado ao empreiteiro pelo nº do contrato (que deve já existir). Serviço repetido no
            mesmo contrato é pulado; o valor total do contrato é recalculado ao final.
          </DialogDescription>
        </DialogHeader>

        {!resultado && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                onClick={() => baixarModeloServicos(contratos, servicos)}
                className="bg-white"
              >
                Baixar modelo de serviços
              </Button>
              <Button
                onClick={() => inputRef.current?.click()}
                disabled={importando}
                className="bg-[#2196d3] hover:bg-[#1b7fb4] text-white"
              >
                {importando ? 'Importando…' : 'Selecionar arquivo XLSX…'}
              </Button>
            </div>
            <input
              ref={inputRef}
              type="file"
              accept=".xlsx,.xls"
              className="hidden"
              aria-label="Selecionar planilha de serviços"
              onChange={(ev) => importar(ev.target.files?.[0])}
            />
            <p className="text-xs text-slate-500">
              Colunas esperadas: Contrato (nº), Código do serviço, Item, Descrição, Unidade,
              Quantidade, Preço unitário (R$). Valores aceitam vírgula decimal.
            </p>
          </div>
        )}

        {resultado && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <BadgeStatus
                status={`${resultado.ok} criado(s)`}
                className="bg-emerald-100 text-emerald-800 border-emerald-300"
              />
              <BadgeStatus
                status={`${resultado.erro} erro(s)`}
                className="bg-red-100 text-red-800 border-red-300"
              />
              <BadgeStatus
                status={`${resultado.puladas} pulada(s)`}
                className="bg-slate-100 text-slate-700 border-slate-300"
              />
            </div>
            <div className="max-h-72 overflow-y-auto rounded-lg border border-slate-200 bg-white">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-600">
                    <th className="px-3 py-2 font-semibold">Linha</th>
                    <th className="px-3 py-2 font-semibold">Status</th>
                    <th className="px-3 py-2 font-semibold">Motivo</th>
                  </tr>
                </thead>
                <tbody>
                  {resultado.linhas.map((l, idx) => (
                    <tr key={idx} className="border-b border-slate-100 last:border-0">
                      <td className="px-3 py-2 font-mono text-xs text-slate-700">
                        {l.linha || '—'}
                      </td>
                      <td className="px-3 py-2">
                        {l.status === 'ok' ? (
                          <span className="font-medium text-emerald-700">OK</span>
                        ) : l.status === 'erro' ? (
                          <span className="font-medium text-red-700">ERRO</span>
                        ) : (
                          <span className="font-medium text-slate-500">PULADA</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-slate-800">{l.motivo}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                className="bg-white"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(relatorioServicosEmTexto(resultado))
                    setCopiado(true)
                  } catch {
                    setCopiado(false)
                  }
                }}
              >
                {copiado ? 'Copiado!' : 'Copiar relatório'}
              </Button>
              <Button
                variant="outline"
                className="bg-white"
                onClick={() => {
                  setResultado(null)
                  setCopiado(false)
                }}
              >
                Importar outra planilha
              </Button>
              <Button
                onClick={() => onOpenChange(false)}
                className="ml-auto bg-[#2196d3] hover:bg-[#1b7fb4] text-white"
              >
                Concluir
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
