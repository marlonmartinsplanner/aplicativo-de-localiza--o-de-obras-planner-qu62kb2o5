import { useCallback, useEffect, useState } from 'react'
import pb from '@/lib/pocketbase/client'
import { ArteFundoPlanner } from '@/components/ArteFundoPlanner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useToast } from '@/hooks/use-toast'
import { useAuth } from '@/contexts/AuthContext'
import { useAlcadas, ABAS_APP } from '@/contexts/AlcadasContext'
import {
  ABAS_APP as ABAS,
  NIVEIS_ALCADA,
  ehMaster,
  salvarAlcadas,
  type AbaApp,
  type AlcadasPorAba,
  type NivelAlcada,
} from '@/lib/alcadas'
import { ShieldCheck, Search } from 'lucide-react'

interface LinhaUsuario {
  id: string
  name: string
  email: string
  avatar: string
}

const rotuloAba: Record<string, string> = Object.fromEntries(ABAS.map((a) => [a, a]))

/**
 * Aba Usuários — lista os usuários do sistema e suas alçadas por aba do app.
 * Somente usuários MASTER (Marlon e Carla Martins) podem DEFINIR as alçadas.
 * Os demais veem a lista em leitura, com as alçadas já aplicadas na navegação.
 */
export function AbaUsuarios() {
  const { usuario } = useAuth()
  const { toast } = useToast()
  const { recarregar } = useAlcadas()
  const master = ehMaster(usuario?.email)
  const [usuarios, setUsuarios] = useState<LinhaUsuario[]>([])
  const [carregando, setCarregando] = useState(true)
  const [busca, setBusca] = useState('')
  const [editando, setEditando] = useState<LinhaUsuario | null>(null)
  const [rascunho, setRascunho] = useState<AlcadasPorAba>({})
  const [salvando, setSalvando] = useState(false)

  const carregar = useCallback(async () => {
    setCarregando(true)
    try {
      const r = await pb.collection('users').getList(1, 200, { sort: 'name' })
      setUsuarios(
        r.items.map((u) => ({
          id: u.id,
          name: u.name || u.email.split('@')[0],
          email: u.email,
          avatar: u.avatar,
        })),
      )
    } catch (e) {
      toast({
        title: 'Erro ao carregar usuários.',
        description: (e as Error).message,
        variant: 'destructive',
      })
    } finally {
      setCarregando(false)
    }
  }, [toast])

  useEffect(() => {
    carregar()
  }, [carregar])

  const filtrados = usuarios.filter(
    (u) =>
      u.name.toLowerCase().includes(busca.toLowerCase()) ||
      u.email.toLowerCase().includes(busca.toLowerCase()),
  )

  function abrirEdicao(u: LinhaUsuario) {
    setEditando(u)
    setRascunho({}) // carregado a seguir
    pb.collection('alcadas_abas')
      .getFirstListItem(`usuario = "${u.id}"`)
      .then((r) => setRascunho((r.alcadas || {}) as AlcadasPorAba))
      .catch(() => setRascunho({}))
  }

  async function salvar() {
    if (!editando) return
    setSalvando(true)
    try {
      await salvarAlcadas(editando.id, rascunho)
      toast({ title: `Alçadas de ${editando.name} salvas.` })
      setEditando(null)
      await recarregar()
    } catch (e) {
      toast({
        title: 'Erro ao salvar alçadas.',
        description: (e as Error).message,
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }

  function definir(aba: AbaApp, nivel: NivelAlcada) {
    setRascunho((r) => ({ ...r, [aba]: nivel }))
  }

  return (
    <div className="relative min-h-dvh">
      <ArteFundoPlanner />
      <div className="relative z-10 mx-auto max-w-6xl px-4 py-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-white drop-shadow">Usuários e alçadas</h1>
            <p className="text-sm text-slate-200">
              {master
                ? 'Você é MASTER: pode definir o nível de acesso de cada aba para cada usuário.'
                : 'Visualização — somente os usuários master definem as alçadas.'}
            </p>
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              className="w-64 bg-white/95 pl-8"
              placeholder="Buscar por nome ou e-mail…"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              aria-label="Buscar usuário"
            />
          </div>
        </div>

        <Card className="border-white/20 bg-white/95">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="h-4 w-4 text-planner-blue" />
              Usuários ({filtrados.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {carregando ? (
              <p className="py-6 text-center text-sm text-slate-500">Carregando…</p>
            ) : filtrados.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">Nenhum usuário encontrado.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                      <th className="py-2 pr-3">Usuário</th>
                      <th className="py-2 pr-3">E-mail</th>
                      <th className="py-2 pr-3">Alçadas definidas</th>
                      <th className="py-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {filtrados.map((u) => (
                      <UsuarioLinha
                        key={u.id}
                        u={u}
                        master={master}
                        onEditar={() => abrirEdicao(u)}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Legenda dos níveis — sempre visível, documenta a semântica */}
        <Card className="border-white/20 bg-white/95">
          <CardHeader>
            <CardTitle className="text-base">Significado dos níveis de alçada</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2 text-sm text-slate-700 md:grid-cols-2">
            {NIVEIS_ALCADA.map((n) => (
              <div key={n.valor} className="rounded-md border border-slate-200 px-3 py-2">
                <p className="font-semibold text-slate-900">{n.rotulo}</p>
                <p className="text-xs text-slate-600">{n.desc}</p>
              </div>
            ))}
            <p className="md:col-span-2 text-xs text-slate-500">
              Usuários master sempre têm acesso total, em todas as abas.
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Modal de edição de alçadas (só master) */}
      {editando && master && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Alçadas de ${editando.name}`}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setEditando(null)
          }}
        >
          <div className="max-h-[85dvh] w-full max-w-3xl overflow-y-auto rounded-xl bg-white p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Alçadas — {editando.name}</h2>
                <p className="text-xs text-slate-500">{editando.email}</p>
              </div>
              <Button variant="outline" size="sm" onClick={() => setEditando(null)}>
                Fechar
              </Button>
            </div>
            <div className="space-y-3">
              {ABAS_APP.map((aba) => (
                <div key={aba} className="rounded-lg border border-slate-200 p-3">
                  <p className="mb-2 text-sm font-semibold text-slate-800">
                    {rotuloAba[aba] ?? aba}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {NIVEIS_ALCADA.map((n) => (
                      <button
                        key={n.valor}
                        type="button"
                        className={`min-h-9 rounded-md border px-3 text-xs font-semibold ${
                          (rascunho[aba] ?? 'MODIFICAR') === n.valor
                            ? 'border-planner-blue bg-planner-blue text-white'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                        onClick={() => definir(aba, n.valor)}
                        aria-pressed={(rascunho[aba] ?? 'MODIFICAR') === n.valor}
                        title={n.desc}
                      >
                        {n.rotulo}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setEditando(null)}>
                Cancelar
              </Button>
              <Button disabled={salvando} onClick={salvar}>
                {salvando ? 'Salvando…' : 'Salvar alçadas'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function UsuarioLinha({
  u,
  master,
  onEditar,
}: {
  u: LinhaUsuario
  master: boolean
  onEditar: () => void
}) {
  const [alcs, setAlcs] = useState<AlcadasPorAba>({})
  useEffect(() => {
    let vivo = true
    pb.collection('alcadas_abas')
      .getFirstListItem(`usuario = "${u.id}"`)
      .then((r) => {
        if (vivo) setAlcs((r.alcadas || {}) as AlcadasPorAba)
      })
      .catch(() => undefined)
    return () => {
      vivo = false
    }
  }, [u.id])

  const qtdDefinidas = Object.keys(alcs).length

  return (
    <tr className="border-b border-slate-100 last:border-0">
      <td className="py-2 pr-3 font-medium text-slate-900">{u.name}</td>
      <td className="py-2 pr-3 text-slate-600">{u.email}</td>
      <td className="py-2 pr-3 text-xs text-slate-500">
        {qtdDefinidas === 0
          ? 'Padrão (MODIFICAR em todas)'
          : `${qtdDefinidas} aba(s) com nível próprio`}
      </td>
      <td className="py-2 text-right">
        {master ? (
          <Button size="sm" variant="outline" className="min-h-9" onClick={onEditar}>
            Definir alçadas
          </Button>
        ) : null}
      </td>
    </tr>
  )
}

export default AbaUsuarios
