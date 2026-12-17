import { type ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { useAlcadas } from '@/contexts/AlcadasContext'
import { ROTA_PARA_ABA, podeAcessarModulo } from '@/lib/alcadas'
import { HardHat, ShieldAlert } from 'lucide-react'

export function RotaProtegida({ children }: { children: ReactNode }) {
  const { estaAutenticado, carregando, usuario } = useAuth()
  const { perms, carregando: carregandoAlcadas } = useAlcadas()
  const location = useLocation()

  const aba = ROTA_PARA_ABA[location.pathname]
  // Permissão granular (`permissoes`) com fallback para o nível antigo — e o
  // módulo "Usuários e alçadas de acesso" restrito aos masters por cima.
  const bloqueada = aba ? !podeAcessarModulo(aba, usuario?.email, perms(aba)) : false

  if (carregando) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="flex flex-col items-center gap-3">
          <HardHat className="w-10 h-10 text-planner-blue animate-spin" />
          <p className="text-sm text-muted-foreground font-medium">Carregando...</p>
        </div>
      </div>
    )
  }

  if (!estaAutenticado) {
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  // Alçada NÃO ACESSAR / BLOQUEAR (ou módulo exclusivo de master): a aba não
  // abre. MASTER sempre abre tudo.
  if (!carregandoAlcadas && bloqueada) {
    return (
      <div className="relative flex min-h-dvh items-center justify-center">
        <div className="mx-4 rounded-xl border border-slate-200 bg-white/95 p-8 text-center shadow-sm">
          <ShieldAlert className="mx-auto h-10 w-10 text-amber-500" />
          <h1 className="mt-3 text-lg font-bold text-slate-900">Acesso não permitido</h1>
          <p className="mt-1 text-sm text-slate-600">
            {aba === 'Usuários' ? (
              <>
                O módulo <strong>Usuários e alçadas de acesso</strong> é exclusivo dos usuários
                MASTER (Marlon e Carla Martins).
              </>
            ) : (
              <>
                Sua alçada para a aba <strong>{aba}</strong> é “NÃO ACESSAR” ou “BLOQUEAR”. Procure
                um usuário MASTER para revisar o acesso.
              </>
            )}
          </p>
        </div>
      </div>
    )
  }

  return <>{children}</>
}
