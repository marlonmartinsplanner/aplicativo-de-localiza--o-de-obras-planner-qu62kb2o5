import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

// ------------------------------------------------------------- Badges de status

const CORES_STATUS: Record<string, string> = {
  Apto: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  Pendente: 'bg-amber-100 text-amber-900 border-amber-300',
  Bloqueado: 'bg-red-100 text-red-800 border-red-300',
  Aprovada: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  'Aprovada com ressalva': 'bg-amber-100 text-amber-900 border-amber-300',
  Reprovada: 'bg-red-100 text-red-800 border-red-300',
  Rascunho: 'bg-slate-100 text-slate-700 border-slate-300',
  'Aguardando aprovação': 'bg-blue-100 text-blue-800 border-blue-300',
  Pago: 'bg-emerald-100 text-emerald-800 border-emerald-300',
}

export function BadgeStatus({ status, className }: { status: string; className?: string }) {
  return (
    <Badge
      variant="outline"
      className={cn(
        CORES_STATUS[status] || 'bg-slate-100 text-slate-700 border-slate-300',
        className,
      )}
    >
      {status}
    </Badge>
  )
}

// ------------------------------------------------------------- Campo de formulário

interface CampoProps {
  label: string
  children: React.ReactNode
  erro?: string | null
  hint?: string
  className?: string
}

/** Rótulo + controle + mensagem de erro, sempre com <label htmlFor> acoplado pelo chamador */
export function Campo({ label, children, erro, hint, className }: CampoProps) {
  return (
    <div className={cn('space-y-1', className)}>
      <label className="text-sm font-medium text-slate-800">{label}</label>
      {children}
      {hint && !erro && <p className="text-xs text-slate-500">{hint}</p>}
      {erro && <p className="text-xs font-medium text-red-700">{erro}</p>}
    </div>
  )
}

// ------------------------------------------------------------- Tabela responsiva (celular)

interface Coluna<T> {
  chave: string
  titulo: string
  render: (linha: T) => React.ReactNode
  className?: string
}

/**
 * Tabela que vira "cartões empilhados" no celular: em telas pequenas cada linha
 * vira um bloco com rótulo+valor (uso em canteiro, módulo 2.4).
 */
export function TabelaResponsiva<T extends { id: string }>({
  colunas,
  linhas,
  acoes,
  vazio = 'Nenhum registro encontrado.',
  onLinhaClick,
}: {
  colunas: Coluna<T>[]
  linhas: T[]
  acoes?: (linha: T) => React.ReactNode
  vazio?: string
  onLinhaClick?: (linha: T) => void
}) {
  if (linhas.length === 0) {
    return <p className="py-8 text-center text-sm text-slate-500">{vazio}</p>
  }
  return (
    <>
      {/* Tabela em telas médias/grandes */}
      <div className="hidden overflow-x-auto rounded-lg border border-slate-200 bg-white md:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-600">
              {colunas.map((c) => (
                <th key={c.chave} className={cn('px-3 py-2 font-semibold', c.className)}>
                  {c.titulo}
                </th>
              ))}
              {acoes && <th className="px-3 py-2 text-right font-semibold">Ações</th>}
            </tr>
          </thead>
          <tbody>
            {linhas.map((l) => (
              <tr
                key={l.id}
                className={cn(
                  'border-b border-slate-100 last:border-0 text-slate-800',
                  onLinhaClick && 'cursor-pointer hover:bg-slate-50',
                )}
                onClick={onLinhaClick ? () => onLinhaClick(l) : undefined}
              >
                {colunas.map((c) => (
                  <td key={c.chave} className={cn('px-3 py-2 align-top', c.className)}>
                    {c.render(l)}
                  </td>
                ))}
                {acoes && <td className="px-3 py-2 text-right align-top">{acoes(l)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* Cartões no celular */}
      <div className="space-y-2 md:hidden">
        {linhas.map((l) => (
          <div
            key={l.id}
            className={cn(
              'rounded-lg border border-slate-200 bg-white p-3',
              onLinhaClick && 'cursor-pointer active:bg-slate-50',
            )}
            onClick={onLinhaClick ? () => onLinhaClick(l) : undefined}
          >
            {colunas.map((c) => (
              <div
                key={c.chave}
                className="flex items-baseline justify-between gap-3 border-b border-slate-100 py-1 last:border-0"
              >
                <span className="text-xs font-medium text-slate-500">{c.titulo}</span>
                <span className="text-right text-sm text-slate-800">{c.render(l)}</span>
              </div>
            ))}
            {acoes && <div className="flex justify-end gap-2 pt-2">{acoes(l)}</div>}
          </div>
        ))}
      </div>
    </>
  )
}

export type { Coluna }
