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
import { Carregando as CarregandoEquip, baixarCsv } from '@/components/equipamentos/uiEquip'
// baixarCsv também reexportado acima para o kit do módulo

export function Carregando({ rotulo }: { rotulo?: string }) {
  return (
    <div role="status" aria-label="Carregando">
      {rotulo && <p className="mb-2 text-sm text-slate-600">{rotulo}</p>}
      <CarregandoEquip />
    </div>
  )
}

/** Exporta CSV (utilitário baixarCsv do equipamentos) com cabeçalho + linhas. */
export function exportarCsvAlm(
  nomeArquivo: string,
  cabecalho: string[],
  linhas: (string | number)[][],
) {
  const esc = (v: string | number) => {
    const s = String(v ?? '')
    return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s
  }
  const texto =
    [cabecalho.map(esc).join(';'), ...linhas.map((l) => l.map(esc).join(';'))].join('\r\n') + '\r\n'
  baixarCsv(nomeArquivo, '\ufeff' + texto)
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

/** Chip de categoria de material. */
export function ChipCategoria({ c }: { c: CategoriaMaterial }) {
  return (
    <Badge variant="outline" className="text-[11px]">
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
