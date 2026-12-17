import { useEffect, useState } from 'react'
import pb from '@/lib/pocketbase/client'
import { Card } from '@/components/ui/card'
import { ArteFundoPlanner } from '@/components/ArteFundoPlanner'
import { ShieldAlert } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { ehMaster } from '@/lib/alcadas'
import { MatrizAlcadas } from '@/components/usuarios/MatrizAlcadas'
import { Users } from 'lucide-react'

interface UsuarioLista {
  id: string
  email: string
  name: string
}

export default function PaginaUsuarios() {
  const { usuario } = useAuth()
  const [usuarios, setUsuarios] = useState<UsuarioLista[]>([])
  const [carregando, setCarregando] = useState(true)
  const [selecionado, setSelecionado] = useState<UsuarioLista | null>(null)

  const master = ehMaster(usuario?.email)

  useEffect(() => {
    let ativo = true
    setCarregando(true)
    pb.collection('users')
      .getList(1, 200, { sort: 'name' })
      .then((r) => {
        if (!ativo) return
        setUsuarios(
          r.items.map((u) => ({
            id: u.id,
            email: u.email,
            name: (u.name as string) || u.email.split('@')[0],
          })),
        )
      })
      .catch(() => undefined)
      .finally(() => ativo && setCarregando(false))
    return () => {
      ativo = false
    }
  }, [])

  if (!master) {
    // Rede de segurança no próprio módulo: a rota já bloqueia, mas o conteúdo
    // de "Usuários e alçadas de acesso" só os masters veem.
    return (
      <div className="relative min-h-dvh">
        <ArteFundoPlanner />
        <div className="relative mx-auto max-w-6xl px-4 py-16">
          <Card className="flex flex-col items-center gap-3 border-slate-200 bg-white/95 p-8 text-center">
            <ShieldAlert className="h-10 w-10 text-amber-500" />
            <h1 className="text-lg font-bold text-slate-900">Acesso não permitido</h1>
            <p className="max-w-md text-sm text-slate-600">
              O módulo <strong>Usuários e alçadas de acesso</strong> é exclusivo dos usuários MASTER
              (Marlon e Carla Martins). Procure um deles para revisar o seu acesso.
            </p>
          </Card>
        </div>
      </div>
    )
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
                ? 'Como MASTER você marca, por módulo, o que cada usuário pode fazer: acessar/ler, editar, criar e excluir.'
                : 'Visualização: somente usuários MASTER alteram as alçadas.'}
            </p>
          </div>
        </header>

        {carregando ? (
          <p className="text-sm text-slate-600">Carregando usuários…</p>
        ) : (
          <div className="grid items-start gap-4 lg:grid-cols-[340px_1fr]">
            {/* Lista de usuários */}
            <div className="space-y-2">
              {usuarios.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => setSelecionado(u)}
                  aria-pressed={selecionado?.id === u.id}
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

            {/* Matriz de alçadas do usuário selecionado */}
            {selecionado ? (
              <Card className="border-slate-200 bg-white/95 p-4">
                <h2 className="mb-3 text-sm font-semibold text-slate-800">
                  Alçadas de {selecionado.name}
                </h2>
                <MatrizAlcadas
                  key={selecionado.id}
                  idUsuario={selecionado.id}
                  nomeUsuario={selecionado.name}
                  emailUsuario={selecionado.email}
                  editavel={master}
                />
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
