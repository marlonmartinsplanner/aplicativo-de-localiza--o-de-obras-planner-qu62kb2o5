// Kit de UI do módulo SST — Segurança do Trabalho (tema CLARO).
// Reexporta o kit padrão de uiEquip e acrescenta os selos do semáforo.

import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import {
  CartaoEquip as CartaoEquipBase,
  Rotulo as RotuloBase,
  inputCls as inputClsBase,
  dataBR,
  dataHoraBR,
  moedaBR,
  numeroBR,
  baixarCsv,
  Vazio,
  Carregando,
} from '@/components/equipamentos/uiEquip'

export const AZUL_SST = '#1d4ed8'
export const VERMELHO_SST = '#b91c1c'
export const VERDE_SST = '#15803d'
export const AMBAR_SST = '#b45309'

export function CartaoEquip({
  children,
  className,
  titulo,
  acao,
}: {
  children: ReactNode
  className?: string
  titulo?: ReactNode
  acao?: ReactNode
}) {
  return (
    <div className={cn('rounded-xl border border-slate-200 bg-white/95 p-4 shadow-sm', className)}>
      {(titulo || acao) && (
        <div className="mb-2 flex items-start justify-between gap-2">
          {titulo && <h3 className="text-sm font-semibold text-slate-800">{titulo}</h3>}
          {acao}
        </div>
      )}
      {children}
    </div>
  )
}

/** Rótulo de campo — aceita className e htmlFor. */
export function Rotulo({
  children,
  className,
  htmlFor,
}: {
  children: ReactNode
  className?: string
  htmlFor?: string
}) {
  return (
    <label
      htmlFor={htmlFor}
      className={cn('mb-1 block text-sm font-medium text-slate-700', className)}
    >
      {children}
    </label>
  )
}

export const inputCls = inputClsBase
export { dataBR, dataHoraBR, moedaBR, numeroBR, baixarCsv, Vazio, Carregando }

/** Semáforo de aptidão — vermelho inapto, amarelo pendência documental, verde apto. */
export function SeloAptidao({
  nivel,
  motivos,
}: {
  nivel: 'apto' | 'atencao' | 'inapto'
  motivos?: string[]
}) {
  const cfg = {
    apto: { txt: 'Apto', cls: 'bg-green-100 text-green-800 border-green-300' },
    atencao: { txt: 'Doc. não registrado', cls: 'bg-amber-100 text-amber-800 border-amber-300' },
    inapto: { txt: 'Inapto', cls: 'bg-red-100 text-red-800 border-red-300' },
  }[nivel]
  return (
    <span
      title={(motivos && motivos.join(' · ')) || undefined}
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap',
        cfg.cls,
      )}
    >
      ● {cfg.txt}
    </span>
  )
}

export function SeloCa({ vencido, dias }: { vencido?: boolean; dias?: number | null }) {
  if (vencido) {
    return (
      <span className="inline-flex rounded-full border border-red-300 bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-800">
        CA vencido
      </span>
    )
  }
  if (dias !== null && dias !== undefined && dias <= 30) {
    return (
      <span className="inline-flex rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
        CA vence em {dias}d
      </span>
    )
  }
  return null
}

export function SeloEstoque({ abaixo }: { abaixo: boolean }) {
  if (!abaixo) return null
  return (
    <span className="inline-flex rounded-full border border-red-300 bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-800">
      Abaixo do mínimo
    </span>
  )
}

export function LinhaDados({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
        {rotulo}
      </span>
      <span className="text-sm text-slate-800">{children}</span>
    </div>
  )
}
