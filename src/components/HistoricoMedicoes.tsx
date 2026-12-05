import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { History } from 'lucide-react'
import type { Obra } from '@/types'
import type { PaginaMedicoes } from '@/services/medicoes'

const formatarMoeda = (val: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0)

const formatarDataHora = (iso?: string) => {
  if (!iso) return '—'
  const d = new Date(iso)
  return `${d.toLocaleDateString('pt-BR')} às ${d.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  })}`
}

interface Props {
  medicoes: PaginaMedicoes
  obras: Obra[]
  carregando: boolean
  carregandoMais: boolean
  temMais: boolean
  onCarregarMais: () => void
}

/** Histórico de medições — mostra previsto, realizado e o percentual quando informado */
export function HistoricoMedicoes({
  medicoes,
  obras,
  carregando,
  carregandoMais,
  temMais,
  onCarregarMais,
}: Props) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-semibold flex items-center gap-2">
          <History className="w-4 h-4 text-planner-blue" />
          Histórico de medições
        </CardTitle>
        <CardDescription className="text-xs">
          Todas as medições registradas, mais recente primeiro.
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-2">
        {carregando ? (
          <div className="space-y-2">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : medicoes.itens.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            Nenhuma medição registrada ainda.
          </p>
        ) : (
          <div className="space-y-2">
            {medicoes.itens.map((m) => {
              const obra = obras.find((o) => o.id === m.obra)
              return (
                <div
                  key={m.id}
                  className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 px-3 py-2.5"
                >
                  {m.valor_previsto != null && m.valor_previsto > 0 && (
                    <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
                      Previsto: {formatarMoeda(m.valor_previsto)}
                    </span>
                  )}
                  <span className="text-sm font-bold text-planner-blue-dark dark:text-planner-blue-light">
                    {formatarMoeda(m.valor)}
                  </span>
                  {m.percentual != null && m.percentual > 0 && (
                    <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                      ({m.percentual}% do custo)
                    </span>
                  )}
                  <span className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
                    {obra?.codigo ? `${obra.codigo} — ` : ''}
                    {obra?.nome || 'Obra removida'}
                  </span>
                  {m.obs && (
                    <span className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-full">
                      “{m.obs}”
                    </span>
                  )}
                  <span className="ml-auto text-[11px] text-slate-400 shrink-0">
                    {m.data ? `Medição de ${new Date(m.data).toLocaleDateString('pt-BR')} · ` : ''}
                    registrada {formatarDataHora(m.created)}
                    {m.registrado_por_nome ? ` · por ${m.registrado_por_nome}` : ''}
                  </span>
                </div>
              )
            })}

            {temMais && (
              <div className="flex justify-center pt-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={onCarregarMais}
                  disabled={carregandoMais}
                >
                  {carregandoMais ? 'Carregando...' : 'Carregar mais'}
                </Button>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
