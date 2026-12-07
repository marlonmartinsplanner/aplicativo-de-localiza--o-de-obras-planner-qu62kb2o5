import { useCallback, useEffect, useState } from 'react'
import pb from '@/lib/pocketbase/client'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { ArteFundoPlanner } from '@/components/ArteFundoPlanner'
import { useAuth } from '@/contexts/AuthContext'
import { useAlcadas, ABAS_APP } from '@/contexts/AlcadasContext'
import {
  ABAS_APP as ABAS,
  NIVEIS_ALCADA,
  ehMaster,
  nivelEfetivo,
  salvarAlcadas,
  type AbaApp,
  type AlcadasPorAba,
  type NivelAlcada,
} from '@/lib/alcadas'
import { useToast } from '@/hooks/use-toast'
import { Save, Users } from 'lucide-react'

interface UsuarioLista {
  id: string
  email: string
  name: string
}

export default function PaginaUsuarios() {
  const { usuario } = useAuth()
  const { recarregar } = useAlcadas()
  const { toast } = useToast()
  const [usuarios, setUsuarios] = useState<UsuarioLista[]>([])
  const [carregando, setCarregando] = useState(true)
  const [selecionado, setSelecionado] = useState<UsuarioLista | null>(null)
  const [rascunho, setRascunho] = useState<AlcadasPorAba>({})
  const [salvando, setSalvando] = useState(false)

  const master = ehMaster(usuario?.email)

  const carregar = useCallback(async () => {
    setCarregando(true)
    try {
      const r = await pb.collection('users').getList(1, 200, { sort: 'name' })
      setUsuarios(
        r.items.map((u) => ({
          id: u.id,
          email: u.email,
          name: (u.name as string) || u.email.split('@')[0],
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

  function abrir(u: UsuarioLista, atuais: AlcadasPorAba) {
    setSelecionado(u)
    setRascunho({ ...atuais })
  }

  const carregarRascunho = useCallback(async (idUsuario: string) => {
    const { alcadasDoUsuario } = await import('@/lib/alcadas')
    return alcadasDoUsuario(idUsuario)
  }, [])

  useEffect(() => {
    if (selecionado && master) {
      carregarRascunho(selecionado.id).then(setRascunho)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selecionado?.id])

  async function salvar() {
    if (!selecionado || !master) return
    setSalvando(true)
    try {
      await salvarAlcadas(selecionado.id, rascunho)
      toast({ title: `Alçadas de ${selecionado.name} salvas.` })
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

  function definir(aba: AbaApp, valor: NivelAlcada) {
    setRascunho((r) => ({ ...r, [aba]: valor }))
  }

  const padrao = (aba: AbaApp): NivelAlcada => {
    if (!selecionado) return 'MODIFICAR'
    if (ehMaster(selecionado.email)) return 'MODIFICAR'
    return rascunho[aba] ?? 'MODIFICAR'
  }

  return (
    <div className="relative min-h-dvh">
      <ArteFundoPlanner />
      <div className="relative mx-auto max-w-6xl px-4 py-6 space-y-6">
        <header className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white/95 px-4 py-3 shadow-sm">
          <Users className="h-5 w-5 text-slate-600" />
          <div>
            <h1 className="text-lg font-bold text-slate-900">Usuários e alçadas de acesso</h1>
            <p className="text-xs text-slate-500">
              {master
                ? 'Como MASTER você define, por aba, o nível de acesso de cada usuário.'
                : 'Visualização: somente usuários MASTER definem as alçadas.'}
            </p>
          </div>
        </header>

        {/* Legenda dos níveis */}
        <Card className="border-slate-200 bg-white/95 p-4">
          <h2 className="mb-2 text-sm font-semibold text-slate-800">Níveis de alçada</h2>
          <ul className="grid gap-1 text-xs text-slate-600 sm:grid-cols-2 lg:grid-cols-3">
            {NIVEIS_ALCADA.map((n) => (
              <li key={n.valor}>
                <span className="font-semibold text-slate-800">{n.rotulo}</span> — {n.desc}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-slate-500">
            Usuários MASTER (Marlon e Carla Martins) têm sempre acesso total e não podem ser
            restringidos.
          </p>
        </Card>

        {carregando ? (
          <p className="text-sm text-slate-600">Carregando usuários…</p>
        ) : (
          <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
            {/* Lista de usuários */}
            <div className="space-y-2">
              {usuarios.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => abrir(u, {})}
                  className={`w-full rounded-lg border px-3 py-2 text-left text-sm transition ${
                    selecionado?.id === u.id
                      ? 'border-slate-800 bg-white shadow-sm'
                      : 'border-slate-200 bg-white/90 hover:bg-white'
                  }`}
                >
                  <p className="font-medium text-slate-900">{u.name}</p>
                  <p className="text-xs text-slate-500">{u.email}</p>
                  {ehMaster(u.email) && (
                    <span className="mt-1 inline-block rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                      MASTER
                    </span>
                  )}
                </button>
              ))}
            </div>

            {/* Alçadas do usuário selecionado */}
            {selecionado ? (
              <Card className="border-slate-200 bg-white/95 p-4">
                <h2 className="mb-3 text-sm font-semibold text-slate-800">
                  Alçadas de {selecionado.name}
                </h2>
                {master && !ehMaster(selecionado.email) ? (
                  <>
                    <div className="space-y-2">
                      {ABAS.map((aba) => (
                        <div
                          key={aba}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 px-3 py-2"
                        >
                          <span className="text-sm font-medium text-slate-800">{aba}</span>
                          <div className="flex flex-wrap gap-1">
                            {NIVEIS_ALCADA.map((n) => (
                              <label
                                key={n.valor}
                                className={`cursor-pointer rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                                  padrao(aba) === n.valor
                                    ? 'border-slate-900 bg-slate-900 text-white'
                                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                                }`}
                              >
                                <input
                                  type="radio"
                                  name={`alcada-${aba}`}
                                  className="sr-only"
                                  checked={padrao(aba) === n.valor}
                                  onChange={() => definir(aba, n.valor)}
                                />
                                {n.rotulo}
                              </label>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="mt-4 flex justify-end">
                      <Button className="min-h-11" disabled={salvando} onClick={salvar}>
                        <Save className="mr-2 h-4 w-4" />
                        Salvar alçadas
                      </Button>
                    </div>
                  </>
                ) : (
                  <ul className="space-y-1 text-sm text-slate-600">
                    {ABAS_APP.map((aba) => (
                      <li
                        key={aba}
                        className="flex justify-between rounded px-2 py-1 odd:bg-slate-50"
                      >
                        <span>{aba}</span>
                        <span className="font-medium text-slate-800">
                          {nivelEfetivo({}, aba, selecionado.email)}
                        </span>
                      </li>
                    ))}
                    {master && (
                      <li className="pt-2 text-xs text-slate-500">
                        Usuário MASTER — alçadas fixas de acesso total.
                      </li>
                    )}
                  </ul>
                )}
              </Card>
            ) : (
              <Card className="flex items-center justify-center border-dashed border-slate-300 bg-white/90 p-10 text-sm text-slate-500">
                Selecione um usuário à esquerda para ver/definir as alçadas.
              </Card>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
