import { useCallback, useEffect, useState } from 'react'
import { Navbar } from '@/components/Navbar'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/hooks/use-toast'
import {
  listarHistoricoAtribuicoes,
  HISTORICO_POR_PAGINA,
  type PaginaHistorico,
} from '@/services/historico'
import {
  listarLogins,
  LOGINS_POR_PAGINA,
  type FiltroResultadoLogin,
  type PaginaLogins,
} from '@/services/auditoriaLogins'
import { ClipboardList, RefreshCw, History, LogIn, Search } from 'lucide-react'
import { cn } from '@/lib/utils'
import { ArteFundoPlanner } from '@/components/ArteFundoPlanner'

const formatarDataHora = (iso: string) => {
  if (!iso) return '—'
  const d = new Date(iso)
  return `${d.toLocaleDateString('pt-BR')} às ${d.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  })}`
}

const corDaAcao = (acao: string) => {
  if (acao.startsWith('Zerar'))
    return 'border-rose-300 dark:border-rose-700 bg-rose-500/10 text-rose-700 dark:text-rose-300'
  if (acao.startsWith('Atribuição removida'))
    return 'border-amber-300 dark:border-amber-700 bg-amber-500/10 text-amber-700 dark:text-amber-300'
  return 'border-emerald-300 dark:border-emerald-700 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
}

export default function Auditoria() {
  const { toast } = useToast()

  // ---------- Histórico de atribuições (existente) ----------
  const [dados, setDados] = useState<PaginaHistorico>({ itens: [], pagina: 1, totalPaginas: 0 })
  const [carregando, setCarregando] = useState(true)
  const [carregandoMais, setCarregandoMais] = useState(false)

  // ---------- Logins (nova seção de auditoria de acesso) ----------
  const [logins, setLogins] = useState<PaginaLogins>({
    itens: [],
    pagina: 1,
    totalPaginas: 0,
    total: 0,
  })
  const [carregandoLogins, setCarregandoLogins] = useState(true)
  const [carregandoMaisLogins, setCarregandoMaisLogins] = useState(false)
  const [filtroEmail, setFiltroEmail] = useState('')
  const [filtroResultado, setFiltroResultado] = useState<FiltroResultadoLogin>('todos')

  const carregar = useCallback(async () => {
    setCarregando(true)
    const primeira = await listarHistoricoAtribuicoes(1)
    setDados(primeira)
    setCarregando(false)
  }, [])

  useEffect(() => {
    carregar()
  }, [carregar])

  const carregarMais = async () => {
    if (carregandoMais) return
    setCarregandoMais(true)
    const proxima = await listarHistoricoAtribuicoes(dados.pagina + 1)
    setDados((atual) => ({
      itens: [...atual.itens, ...proxima.itens],
      pagina: proxima.pagina,
      totalPaginas: proxima.totalPaginas,
    }))
    setCarregandoMais(false)
  }

  const temMais = dados.pagina < dados.totalPaginas

  const carregarLogins = useCallback(async () => {
    setCarregandoLogins(true)
    const primeira = await listarLogins(1, { email: filtroEmail, resultado: filtroResultado })
    setLogins(primeira)
    setCarregandoLogins(false)
  }, [filtroEmail, filtroResultado])

  // Recarrega com um pequeno atraso ao digitar (debounce do filtro de e-mail)
  useEffect(() => {
    const t = setTimeout(() => {
      carregarLogins()
    }, 300)
    return () => clearTimeout(t)
  }, [carregarLogins])

  const carregarMaisLogins = async () => {
    if (carregandoMaisLogins) return
    setCarregandoMaisLogins(true)
    const proxima = await listarLogins(logins.pagina + 1, {
      email: filtroEmail,
      resultado: filtroResultado,
    })
    setLogins((atual) => ({
      itens: [...atual.itens, ...proxima.itens],
      pagina: proxima.pagina,
      totalPaginas: proxima.totalPaginas,
      total: proxima.total,
    }))
    setCarregandoMaisLogins(false)
  }

  const temMaisLogins = logins.pagina < logins.totalPaginas

  return (
    <div className="relative min-h-dvh bg-slate-50 dark:bg-slate-950">
      {/* Fundo com a identidade Planner — o conteúdo segue sobre cartões opacos */}
      <ArteFundoPlanner />
      <div className="relative">
        <Navbar />
        <main className="max-w-7xl mx-auto px-4 py-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <ClipboardList className="w-5 h-5 text-planner-blue" />
                Auditoria
              </h1>
              <p className="text-sm text-muted-foreground">
                Histórico de atribuições de engenheiros e de tentativas de login — do mais recente
                ao mais antigo.
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                carregar()
                carregarLogins()
              }}
              disabled={carregando || carregandoLogins}
              className="gap-1.5"
            >
              <RefreshCw className={cn('w-3.5 h-3.5', carregando && 'animate-spin')} />
              Atualizar
            </Button>
          </div>

          {/* ---------------- Logins ---------------- */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <LogIn className="w-4 h-4 text-planner-blue" />
                Auditoria de logins
              </CardTitle>
              <CardDescription className="text-xs">
                Cada tentativa de autenticação (sucesso ou falha), gravada pelo servidor — inclusive
                logins fora da tela de login do app. Exibidos {LOGINS_POR_PAGINA} registros por vez.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-2 space-y-3">
              {/* Filtros */}
              <div className="flex flex-wrap items-end gap-3">
                <div className="space-y-1">
                  <Label htmlFor="filtro-email-login" className="text-xs text-slate-600">
                    Filtrar por e-mail
                  </Label>
                  <div className="relative">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                    <Input
                      id="filtro-email-login"
                      type="search"
                      value={filtroEmail}
                      onChange={(e) => setFiltroEmail(e.target.value)}
                      placeholder="ex.: marlon_martins"
                      className="h-8 w-56 pl-8 text-xs"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="filtro-resultado-login" className="text-xs text-slate-600">
                    Resultado
                  </Label>
                  <Select
                    value={filtroResultado}
                    onValueChange={(v) => setFiltroResultado(v as FiltroResultadoLogin)}
                  >
                    <SelectTrigger id="filtro-resultado-login" className="h-8 w-40 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="todos">Todos</SelectItem>
                      <SelectItem value="sucesso">Somente sucesso</SelectItem>
                      <SelectItem value="falha">Somente falha</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {carregandoLogins ? (
                <div className="space-y-2">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Skeleton key={i} className="h-10 w-full" />
                  ))}
                </div>
              ) : logins.itens.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  Nenhum registro de login{' '}
                  {filtroEmail || filtroResultado !== 'todos' ? 'com esses filtros' : 'ainda'}.
                </p>
              ) : (
                <div className="space-y-2">
                  {logins.itens.map((r) => (
                    <div
                      key={r.id}
                      className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 px-3 py-2"
                    >
                      <Badge
                        variant="outline"
                        className={cn(
                          'text-[10px] shrink-0',
                          r.sucesso
                            ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                            : 'border-rose-300 dark:border-rose-700 bg-rose-500/10 text-rose-700 dark:text-rose-300',
                        )}
                      >
                        {r.sucesso ? 'Sucesso' : 'Falha'}
                      </Badge>
                      <span className="text-sm font-medium text-slate-800 dark:text-slate-100 truncate">
                        {r.email}
                      </span>
                      <span className="text-[11px] text-slate-400 hidden sm:inline">
                        {r.metodo === 'senha' ? 'por senha' : r.metodo}
                      </span>
                      {r.ip && (
                        <span className="text-[11px] text-slate-400 hidden md:inline">{r.ip}</span>
                      )}
                      <span className="ml-auto text-[11px] text-slate-500 shrink-0">
                        {formatarDataHora(r.created)}
                      </span>
                    </div>
                  ))}

                  {temMaisLogins && (
                    <div className="flex justify-center pt-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={carregarMaisLogins}
                        disabled={carregandoMaisLogins}
                      >
                        {carregandoMaisLogins ? 'Carregando...' : 'Carregar mais'}
                      </Button>
                    </div>
                  )}
                  <p className="text-[10px] text-slate-400 pt-1">
                    {logins.total} registro{logins.total === 1 ? '' : 's'} no filtro · página{' '}
                    {logins.pagina} de {logins.totalPaginas}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* ---------------- Histórico de atribuições ---------------- */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <History className="w-4 h-4 text-planner-blue" />
                Auditoria e Histórico de Atribuições
              </CardTitle>
              <CardDescription className="text-xs">
                Exibidos {HISTORICO_POR_PAGINA} registros por vez, mais recente primeiro — clique em
                "Carregar mais" para ver os anteriores.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-2">
              {carregando ? (
                <div className="space-y-2">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <Skeleton key={i} className="h-12 w-full" />
                  ))}
                </div>
              ) : dados.itens.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  Nenhum registro de atribuição ainda.
                </p>
              ) : (
                <div className="space-y-2">
                  {dados.itens.map((registro) => (
                    <div
                      key={registro.id}
                      className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 px-3 py-2.5"
                    >
                      <Badge
                        variant="outline"
                        className={cn('text-[10px]', corDaAcao(registro.acao))}
                      >
                        {registro.acao}
                      </Badge>
                      <span className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
                        {registro.obra_nome}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        → {registro.engenheiro_nome || '—'}
                      </span>
                      <span className="ml-auto text-[11px] text-slate-500 shrink-0">
                        {formatarDataHora(registro.created)}
                        {registro.atribuido_por_nome ? ` · por ${registro.atribuido_por_nome}` : ''}
                      </span>
                    </div>
                  ))}

                  {temMais && (
                    <div className="flex justify-center pt-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={carregarMais}
                        disabled={carregandoMais}
                      >
                        {carregandoMais ? 'Carregando...' : 'Carregar mais'}
                      </Button>
                    </div>
                  )}
                  <p className="text-[10px] text-slate-400 pt-1">
                    Página {dados.pagina} de {dados.totalPaginas} · {dados.itens.length} registros
                    carregados
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </main>
      </div>
    </div>
  )
}
