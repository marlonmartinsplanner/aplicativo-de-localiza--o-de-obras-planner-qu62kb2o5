import {
  Carregando,
  CartaoEquip,
  Rotulo,
  inputCls,
  BadgeStatusEquip,
  Vazio,
} from '@/components/equipamentos/uiEquip'
import { cn } from '@/lib/utils'
import type { ReactNode } from 'react'

// ------------------------------------------------------------- paleta do módulo Qualidade
export const AZUL_QUAL = '#0b3f91'
export const VERMELHO_NC = '#d3242c'
export const VERDE_LIB = '#15803d'
export const AMBAR_PEND = '#b45309'

/** Faixa azul dominante no topo do cartão/tabela (identidade Qualidade). */
export function FaixaQual({ children, className }: { children?: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'flex items-center justify-between gap-2 rounded-t-lg px-3 py-2 text-white',
        className,
      )}
      style={{ backgroundColor: AZUL_QUAL }}
    >
      {children}
    </div>
  )
}

/** Carimbo de status da FVS: LIBERADA verde, BLOQUEADA vermelha, EM PREENCHIMENTO âmbar. */
export function CarimboFvs({ status, className }: { status: string; className?: string }) {
  const mapa: Record<string, { txt: string; cor: string; borda: string }> = {
    Liberada: { txt: 'LIBERADA', cor: VERDE_LIB, borda: 'ring-2' },
    Bloqueada: { txt: 'BLOQUEADA', cor: VERMELHO_NC, borda: 'ring-2' },
    'Em preenchimento': { txt: 'EM PREENCHIMENTO', cor: AMBAR_PEND, borda: 'ring-2' },
  }
  const m = mapa[status] || mapa['Em preenchimento']
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-white ring-offset-1',
        m.borda,
        className,
      )}
      style={{ backgroundColor: m.cor }}
    >
      {m.txt}
    </span>
  )
}

export function BadgeCriticidade({ c }: { c: string }) {
  const cor = c === 'Crítico' ? VERMELHO_NC : c === 'Médio' ? AMBAR_PEND : '#475569'
  return (
    <span
      className="inline-flex items-center rounded px-2 py-0.5 text-[11px] font-semibold text-white"
      style={{ backgroundColor: cor }}
    >
      {c}
    </span>
  )
}

export function SeloVencida() {
  return (
    <span
      className="inline-flex items-center rounded px-2 py-0.5 text-[11px] font-bold text-white"
      style={{ backgroundColor: VERMELHO_NC }}
    >
      VENCIDA
    </span>
  )
}

export function SeloReincidente() {
  return (
    <span
      className="inline-flex items-center rounded px-2 py-0.5 text-[11px] font-bold text-white"
      style={{ backgroundColor: AZUL_QUAL }}
    >
      REINCIDENTE
    </span>
  )
}

export { Carregando, CartaoEquip, Rotulo, inputCls, BadgeStatusEquip, Vazio }
