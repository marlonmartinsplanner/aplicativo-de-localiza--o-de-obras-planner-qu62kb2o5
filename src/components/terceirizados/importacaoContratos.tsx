// Importação de contratos de serviços via Excel (.xlsx) — Item A.
// Gera a planilha modelo (colunas reais da coleção `contratos` + linha de exemplo),
// lê o arquivo preenchido, valida linha a linha e cria os registros no PocketBase.
import * as XLSX from 'xlsx'
import { Button } from '@/components/ui/button'
import { BadgeStatus } from '@/components/terceirizados/uiComum'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { criarContrato } from '@/services/terceirizados'
import type { Contrato, Empreiteiro } from '@/types/terceirizados'
import type { Obra } from '@/types'

// ------------------------------------------------------------------ planilha modelo

const COLUNAS = [
  'Nº do contrato',
  'Obra (nome ou código)',
  'Empreiteiro (nome)',
  'Data de assinatura',
  'Vigência início',
  'Vigência fim',
  'Objeto / escopo',
  'Forma de medição',
  'Retenção técnica (%)',
  'Valor total (R$)',
  'Ativo (Sim/Não)',
] as const

const LINHA_EXEMPLO = [
  'CT-001/2026',
  'OBR-001',
  'Empreiteira Exemplo Ltda',
  '05/01/2026',
  '10/01/2026',
  '31/12/2026',
  'Execução de alvenaria e reboco',
  'Mensal',
  '5',
  '150000,00',
  'Sim',
]

/** Gera e baixa a planilha modelo (.xlsx) com as colunas reais + 1 linha de exemplo */
export function gerarModeloContratos() {
  const ws = XLSX.utils.aoa_to_sheet([COLUNAS, LINHA_EXEMPLO])
  ws['!cols'] = [
    { wch: 14 },
    { wch: 24 },
    { wch: 28 },
    { wch: 18 },
    { wch: 16 },
    { wch: 16 },
    { wch: 34 },
    { wch: 16 },
    { wch: 18 },
    { wch: 16 },
    { wch: 14 },
  ]
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Contratos')
  XLSX.writeFile(wb, 'modelo-contratos.xlsx')
}

// ------------------------------------------------------------------ relatório

export interface LinhaRelatorio {
  linha: number
  numero: string
  status: 'OK' | 'Erro'
  acao: 'Criado' | 'Pulado' | '—'
  motivo: string
}

const FORMAS: Contrato['forma_medicao'][] = ['Mensal', 'Quinzenal', 'Por etapa']

/** "1.234,56" | "1234,56" | "1234.56" → número */
function numeroBR(valor: unknown): number | null {
  if (valor === null || valor === undefined || valor === '') return null
  let s = String(valor)
    .trim()
    .replace(/[R$\s]/g, '')
  if (!s) return null
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.')
  const n = parseFloat(s)
  return isNaN(n) ? null : n
}

/** Aceita dd/mm/aaaa (padrão do modelo) ou aaaa-mm-dd; devolve ISO ou null */
function dataISO(valor: unknown): string | null {
  if (valor === null || valor === undefined || valor === '') return null
  if (valor instanceof Date && !isNaN(valor.getTime())) {
    return new Date(valor.getFullYear(), valor.getMonth(), valor.getDate(), 12).toISOString()
  }
  const s = String(valor).trim()
  let m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s)
  if (m) {
    const [, d, me, a] = m
    const data = new Date(Number(a), Number(me) - 1, Number(d), 12)
    if (isNaN(data.getTime()) || data.getMonth() !== Number(me) - 1) return null
    return data.toISOString()
  }
  m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s)
  if (m) {
    const data = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12)
    if (isNaN(data.getTime())) return null
    return data.toISOString()
  }
  return null
}

function simNao(valor: unknown): boolean {
  const s = String(valor ?? '')
    .trim()
    .toLowerCase()
  if (!s || s === 'sim' || s === 's' || s === 'true' || s === '1' || s === 'ativo') return true
  return false
}

const textoLinha = (v: unknown) => String(v ?? '').trim()

interface Contexto {
  obras: Obra[]
  empreiteiros: Empreiteiro[]
  numerosExistentes: Set<string>
}

/**
 * Lê o .xlsx e cria os contratos, linha a linha.
 * Linhas com erro NÃO interrompem as demais — são reportadas e puladas.
 */
export async function importarPlanilhaContratos(
  arquivo: File,
  ctx: Contexto,
): Promise<LinhaRelatorio[]> {
  const dados = await arquivo.arrayBuffer()
  const wb = XLSX.read(dados, { cellDates: true })
  const ws = wb.Sheets[wb.SheetNames[0]]
  const mat = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true, defval: '' })
  const relatorio: LinhaRelatorio[] = []

  const normalizar = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim()

  for (let i = 1; i < mat.length; i++) {
    const linha = mat[i]
    const vazia = linha.every((c) => textoLinha(c) === '')
    if (vazia) continue // linhas em branco no fim da planilha são ignoradas
    const numero = textoLinha(linha[0])
    const erro = (motivo: string): LinhaRelatorio => ({
      linha: i + 1,
      numero: numero || '(sem número)',
      status: 'Erro',
      acao: 'Pulado',
      motivo,
    })

    if (!numero) {
      relatorio.push(erro('Nº do contrato obrigatório.'))
      continue
    }
    if (ctx.numerosExistentes.has(numero.toLowerCase())) {
      relatorio.push(erro(`Contrato ${numero} já existe no sistema.`))
      continue
    }
    if (
      relatorio.some((r) => r.status === 'OK' && r.numero.toLowerCase() === numero.toLowerCase())
    ) {
      relatorio.push(erro(`Número ${numero} repetido na planilha.`))
      continue
    }

    const nomeObra = normalizar(textoLinha(linha[1]))
    if (!nomeObra) {
      relatorio.push(erro('Obra obrigatória.'))
      continue
    }
    const obra = ctx.obras.find(
      (o) => normalizar(o.nome) === nomeObra || normalizar(o.codigo || '') === nomeObra,
    )
    if (!obra) {
      relatorio.push(
        erro(`Obra "${textoLinha(linha[1])}" não encontrada (use nome ou código, ex. OBR-001).`),
      )
      continue
    }

    const nomeEmp = normalizar(textoLinha(linha[2]))
    if (!nomeEmp) {
      relatorio.push(erro('Empreiteiro obrigatório.'))
      continue
    }
    const empreiteiro = ctx.empreiteiros.find((e) => normalizar(e.nome_razao) === nomeEmp)
    if (!empreiteiro) {
      relatorio.push(
        erro(
          `Empreiteiro "${textoLinha(linha[2])}" não cadastrado — cadastre na aba Empreiteiros.`,
        ),
      )
      continue
    }

    const formaTexto = textoLinha(linha[7])
    let forma: Contrato['forma_medicao'] = 'Mensal'
    if (formaTexto) {
      const achada = FORMAS.find((f) => normalizar(f) === normalizar(formaTexto))
      if (!achada) {
        relatorio.push(
          erro(`Forma de medição "${formaTexto}" inválida — use Mensal, Quinzenal ou Por etapa.`),
        )
        continue
      }
      forma = achada
    }

    for (const [idx, rotulo] of [
      [3, 'Data de assinatura'],
      [4, 'Vigência início'],
      [5, 'Vigência fim'],
    ] as const) {
      const bruto = textoLinha(linha[idx])
      if (bruto && !dataISO(linha[idx])) {
        relatorio.push(erro(`${rotulo} "${bruto}" inválida — use dd/mm/aaaa.`))
        break
      }
      if (idx === 5) {
        // datas todas ok — cria o registro
        try {
          await criarContrato({
            numero,
            obra: obra.id,
            empreiteiro: empreiteiro.id,
            data_assinatura: dataISO(linha[3]),
            vigencia_inicio: dataISO(linha[4]),
            vigencia_fim: dataISO(linha[5]),
            objeto: textoLinha(linha[6]),
            forma_medicao: forma,
            retencao_tecnica: numeroBR(linha[8]) ?? 0,
            valor_total: numeroBR(linha[9]) ?? 0,
            ativo: simNao(linha[10]),
          })
          ctx.numerosExistentes.add(numero.toLowerCase())
          relatorio.push({
            linha: i + 1,
            numero,
            status: 'OK',
            acao: 'Criado',
            motivo: `Contrato ${numero} criado para ${obra.nome} · ${empreiteiro.nome_razao}.`,
          })
        } catch (e) {
          console.error('[importarPlanilhaContratos]', e)
          relatorio.push(erro('Erro do servidor ao criar o contrato (verifique os campos).'))
        }
        break
      }
    }
  }

  return relatorio
}

/** Relatório em texto (para copiar à área de transferência) */
export function relatorioTexto(linhas: LinhaRelatorio[]): string {
  const cab = 'Linha | Nº | Status | Ação | Motivo'
  const corpo = linhas.map(
    (l) => `${l.linha} | ${l.numero} | ${l.status} | ${l.acao} | ${l.motivo}`,
  )
  const criados = linhas.filter((l) => l.status === 'OK').length
  const erros = linhas.filter((l) => l.status === 'Erro').length
  return [cab, ...corpo, '', `Resumo: ${criados} criado(s), ${erros} com erro.`].join('\n')
}

// ------------------------------------------------------------------ diálogo do relatório

export function DialogRelatorioImportacao({
  linhas,
  open,
  onOpenChange,
  onConcluir,
}: {
  linhas: LinhaRelatorio[]
  open: boolean
  onOpenChange: (aberto: boolean) => void
  onConcluir: () => void
}) {
  const criados = linhas.filter((l) => l.status === 'OK').length
  const erros = linhas.length - criados

  async function copiar() {
    const texto = relatorioTexto(linhas)
    try {
      await navigator.clipboard.writeText(texto)
    } catch {
      const ta = document.createElement('textarea')
      ta.value = texto
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      ta.remove()
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85dvh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Relatório da importação</DialogTitle>
          <DialogDescription>
            {criados} contrato(s) criado(s) · {erros} linha(s) com erro (pulada(s)).
          </DialogDescription>
        </DialogHeader>
        <div className="hidden overflow-x-auto rounded-lg border border-slate-200 md:block">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase text-slate-600">
                <th className="px-3 py-2">Linha</th>
                <th className="px-3 py-2">Contrato</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Ação</th>
                <th className="px-3 py-2">Motivo</th>
              </tr>
            </thead>
            <tbody>
              {linhas.map((l) => (
                <tr key={l.linha} className="border-b border-slate-100 text-slate-800">
                  <td className="px-3 py-2 font-mono text-xs">{l.linha}</td>
                  <td className="px-3 py-2 font-mono text-xs">{l.numero}</td>
                  <td className="px-3 py-2">
                    <BadgeStatus
                      status={l.status === 'OK' ? 'Apto' : 'Bloqueado'}
                      className={l.status === 'OK' ? '' : 'text-xs'}
                    >
                      {l.status}
                    </BadgeStatus>
                  </td>
                  <td className="px-3 py-2 text-xs">{l.acao}</td>
                  <td className="px-3 py-2 text-xs">{l.motivo}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {/* Lista no celular */}
        <div className="space-y-2 md:hidden">
          {linhas.map((l) => (
            <div key={l.linha} className="rounded-lg border border-slate-200 bg-white p-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs">
                  Linha {l.linha} · {l.numero}
                </span>
                <BadgeStatus status={l.status === 'OK' ? 'Apto' : 'Bloqueado'}>
                  {l.status}
                </BadgeStatus>
              </div>
              <p className="pt-1 text-xs text-slate-600">
                {l.acao} — {l.motivo}
              </p>
            </div>
          ))}
        </div>
        <DialogFooter className="flex gap-2 sm:justify-end">
          <Button variant="outline" onClick={copiar}>
            Copiar relatório
          </Button>
          <Button
            onClick={() => {
              onOpenChange(false)
              onConcluir()
            }}
            className="bg-[#2196d3] hover:bg-[#1b7fb4] text-white"
          >
            Concluir
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
