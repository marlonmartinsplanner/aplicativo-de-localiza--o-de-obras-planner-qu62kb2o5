// Componentes comuns do módulo ALMOXARIFADO (reusa primitivos de uiEquip).
import { type ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import type { CategoriaMaterial, StatusInspecao, StatusRequisicao } from '@/types/almoxarifado'

// Paleta do módulo — azul de obra, mesmo tom dos módulos existentes.
export const AZUL_ALM = '#1d4ed8'
export const VERDE_OK = '#15803d'
export const VERMELHO_ESTOQUE = '#d3242c'
export const AMBAR_PEND = '#b45309'

export {
  CartaoEquip,
  Rotulo,
  inputCls,
  BadgeStatusEquip,
  Vazio,
  dataHoraBR,
  dataBR,
  moedaBR,
  numeroBR,
  baixarCsv,
  ALTURA_CAMPO,
} from '@/components/equipamentos/uiEquip'
import { Carregando as CarregandoEquip } from '@/components/equipamentos/uiEquip'
import { baixarXlsxPlanner } from '@/lib/exportarXlsxPlanner'

export function Carregando({ rotulo }: { rotulo?: string }) {
  return (
    <div role="status" aria-label="Carregando">
      {rotulo && <p className="mb-2 text-sm text-slate-600">{rotulo}</p>}
      <CarregandoEquip />
    </div>
  )
}

/** Exporta .xlsx com a identidade visual da Planner (título + cabeçalho na cor da logo).
 *  Mesmas colunas/linhas de antes do CSV — agora em Excel com cabeçalho estilizado. */
export function exportarCsvAlm(
  nomeArquivo: string,
  cabecalho: string[],
  linhas: (string | number)[][],
  nomeAba = 'Dados',
) {
  const titulo = `Relação de ${nomeArquivo.replace(/\.csv$|\.xlsx$/i, '').replace(/_/g, ' ')} — Planner Engenharia`
  baixarXlsxPlanner(
    nomeArquivo.replace(/\.csv$/i, '.xlsx'),
    titulo,
    cabecalho,
    linhas.map((l) => l.map((v) => (v == null ? '' : v))),
    nomeAba,
  )
}

/** Selo vermelho de estoque abaixo do mínimo (critério de aceite 4). */
export function SeloAbaixoMinimo({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded px-2 py-0.5 text-[11px] font-bold uppercase text-white',
        className,
      )}
      style={{ backgroundColor: VERMELHO_ESTOQUE }}
    >
      Abaixo do mínimo
    </span>
  )
}

/** Badge de status de inspeção de recebimento. */
export function BadgeInspecao({ status }: { status: StatusInspecao }) {
  const cfg: Record<StatusInspecao, { cor: string; rotulo: string }> = {
    Pendente: { cor: AMBAR_PEND, rotulo: 'Pendente' },
    Aprovado: { cor: VERDE_OK, rotulo: 'Aprovado' },
    Reprovado: { cor: VERMELHO_ESTOQUE, rotulo: 'Reprovado' },
  }
  return (
    <span
      className="inline-flex items-center rounded px-2 py-0.5 text-[11px] font-bold text-white"
      style={{ backgroundColor: cfg[status].cor }}
    >
      {cfg[status].rotulo}
    </span>
  )
}

/** Badge de status de requisição. */
export function BadgeRequisicao({ status }: { status: StatusRequisicao }) {
  const cfg: Record<StatusRequisicao, { cor: string; rotulo: string }> = {
    Pendente: { cor: AMBAR_PEND, rotulo: 'Pendente' },
    Atendida: { cor: VERDE_OK, rotulo: 'Atendida' },
    Parcial: { cor: AZUL_ALM, rotulo: 'Parcial' },
    Recusada: { cor: VERMELHO_ESTOQUE, rotulo: 'Recusada' },
  }
  return (
    <span
      className="inline-flex items-center rounded px-2 py-0.5 text-[11px] font-bold text-white"
      style={{ backgroundColor: cfg[status].cor }}
    >
      {cfg[status].rotulo}
    </span>
  )
}

const COR_CATEGORIA: Partial<Record<CategoriaMaterial, string>> = {
  Aço: 'bg-slate-100 text-slate-700',
  Cimento: 'bg-stone-100 text-stone-700',
  Drenagem: 'bg-sky-50 text-sky-700',
  Pintura: 'bg-indigo-50 text-indigo-700',
  EPI: 'bg-emerald-50 text-emerald-700',
  Outro: 'bg-gray-100 text-gray-600',
  'Materiais elétricos': 'bg-yellow-50 text-yellow-700',
  'Materiais hidráulicos': 'bg-cyan-50 text-cyan-700',
  Impermeabilização: 'bg-blue-50 text-blue-700',
  'Revestimentos e pisos': 'bg-orange-50 text-orange-700',
  Esquadrias: 'bg-amber-50 text-amber-700',
  'Louças e metais sanitários': 'bg-teal-50 text-teal-700',
  'Ferramentas manuais': 'bg-red-50 text-red-700',
  'Ferramentas elétricas': 'bg-lime-50 text-lime-700',
  Equipamentos: 'bg-violet-50 text-violet-700',
  'Consumíveis operacionais': 'bg-fuchsia-50 text-fuchsia-700',
  'Combustíveis e lubrificantes': 'bg-rose-50 text-rose-700',
  Sinalização: 'bg-green-50 text-green-700',
}

/** Chip de categoria de material (cor por categoria, com fallback neutro). */
export function ChipCategoria({ c }: { c: CategoriaMaterial }) {
  const cls = COR_CATEGORIA[c] ?? 'bg-gray-100 text-gray-600'
  return (
    <Badge variant="outline" className={cn('text-[11px] border-transparent', cls)}>
      {c}
    </Badge>
  )
}

/** Cartão branco padrão do módulo (sobre a arte escura). */
export function CartaoAlm({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <Card className={cn('rounded-lg bg-white/95 shadow', className)}>
      <CardContent className="p-3">{children}</CardContent>
    </Card>
  )
}
