// Kit de UI compartilhado da aba Equipamentos — tema claro, alvo de toque ≥ 44px.
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import type { StatusAtivo } from '@/types/equipamentos'

export const ALTURA_CAMPO = 'min-h-11 text-base'

export function CartaoEquip({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('rounded-xl border border-slate-200 bg-white/95 p-4 shadow-sm', className)}>
      {children}
    </div>
  )
}

export function Rotulo({ children, htmlFor }: { children: ReactNode; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-1 block text-sm font-medium text-slate-700">
      {children}
    </label>
  )
}

export const inputCls =
  'w-full rounded-md border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 min-h-11 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-500'

export function BadgeStatusEquip({ status }: { status: StatusAtivo | string }) {
  const cor: Record<string, string> = {
    Disponível: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    Reservado: 'bg-sky-100 text-sky-800 border-sky-300',
    'Em uso': 'bg-blue-100 text-blue-800 border-blue-300',
    'Em trânsito': 'bg-indigo-100 text-indigo-800 border-indigo-300',
    'Em manutenção': 'bg-amber-100 text-amber-900 border-amber-300',
    Bloqueado: 'bg-red-100 text-red-800 border-red-300',
    Extraviado: 'bg-orange-100 text-orange-800 border-orange-300',
    Baixado: 'bg-slate-200 text-slate-600 border-slate-300',
    'Devolvido ao locador': 'bg-zinc-100 text-zinc-700 border-zinc-300',
  }
  return (
    <span
      className={cn(
        'inline-block rounded-full border px-2 py-0.5 text-[11px] font-semibold',
        cor[status] || 'bg-slate-100 text-slate-700 border-slate-300',
      )}
    >
      {status}
    </span>
  )
}

export function Vazio({ children }: { children: ReactNode }) {
  return <p className="py-6 text-center text-sm text-slate-500">{children}</p>
}

export function Carregando() {
  return (
    <div className="space-y-2" role="status" aria-label="Carregando">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="h-14 animate-pulse rounded-lg bg-slate-200" />
      ))}
    </div>
  )
}

export function dataHoraBR(iso: string): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (isNaN(d.getTime())) return iso
  return d.toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    dateStyle: 'short',
    timeStyle: 'short',
  })
}

export function dataBR(iso: string): string {
  if (!iso) return '—'
  const d = new Date(iso + (iso.length === 10 ? 'T12:00:00' : ''))
  if (isNaN(d.getTime())) return iso
  return d.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
}

export function moedaBR(v: number | null): string {
  if (v == null || isNaN(v)) return '—'
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

export function numeroBR(v: number | null, casas = 1): string {
  if (v == null || isNaN(v)) return '—'
  return v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })
}

/** Baixa um texto (ex.: CSV com BOM) como arquivo no navegador. */
export function baixarCsv(nomeArquivo: string, conteudo: string) {
  const blob = new Blob([conteudo], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nomeArquivo
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
