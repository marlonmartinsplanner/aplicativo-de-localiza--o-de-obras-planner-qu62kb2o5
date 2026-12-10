import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { useAuth } from '@/contexts/AuthContext'
import {
  ABAS_APP,
  alcadasDoUsuario,
  nivelEfetivo,
  permsEfetivas,
  permissoesDoUsuario,
  type AbaApp,
  type AlcadasPorAba,
  type NivelAlcada,
  type PermAba,
  type PermsAba,
  type PermissoesPorAba,
} from '@/lib/alcadas'

interface AlcadasContextType {
  alcadas: AlcadasPorAba
  permissoes: PermissoesPorAba
  carregando: boolean
  /** Nível antigo (radio) — mantido para as telas existentes. */
  nivel: (aba: AbaApp) => NivelAlcada
  /** Permissões granulares do banco (ler/editar/criar/excluir), com herança. */
  perms: (aba: AbaApp) => PermsAba
  /** Atalho: pode(aba, 'criar') etc. */
  pode: (aba: AbaApp, permissao: PermAba) => boolean
  recarregar: () => Promise<void>
}

const AlcadasContext = createContext<AlcadasContextType | undefined>(undefined)

export function AlcadasProvider({ children }: { children: ReactNode }) {
  const { usuario } = useAuth()
  const [alcadas, setAlcadas] = useState<AlcadasPorAba>({})
  const [permissoes, setPermissoes] = useState<PermissoesPorAba>({})
  const [carregando, setCarregando] = useState(true)

  const carregar = useCallback(async () => {
    if (!usuario) {
      setAlcadas({})
      setPermissoes({})
      setCarregando(false)
      return
    }
    setCarregando(true)
    try {
      const [a, p] = await Promise.all([
        alcadasDoUsuario(usuario.id),
        permissoesDoUsuario(usuario.id),
      ])
      setAlcadas(a)
      setPermissoes(p)
    } finally {
      setCarregando(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usuario?.id])

  useEffect(() => {
    carregar()
  }, [carregar])

  const email = usuario?.email ?? null

  const nivel = useCallback(
    (aba: AbaApp): NivelAlcada => nivelEfetivo(alcadas, aba, email),
    [alcadas, email],
  )

  const perms = useCallback(
    (aba: AbaApp): PermsAba => permsEfetivas(permissoes, alcadas, aba, email),
    [permissoes, alcadas, email],
  )

  const pode = useCallback((aba: AbaApp, permissao: PermAba) => perms(aba)[permissao], [perms])

  const valor = useMemo(
    () => ({ alcadas, permissoes, carregando, nivel, perms, pode, recarregar: carregar }),
    [alcadas, permissoes, carregando, nivel, perms, pode, carregar],
  )

  return <AlcadasContext.Provider value={valor}>{children}</AlcadasContext.Provider>
}

export function useAlcadas(): AlcadasContextType {
  const ctx = useContext(AlcadasContext)
  if (!ctx) throw new Error('useAlcadas deve ser usado dentro de AlcadasProvider')
  return ctx
}

export { ABAS_APP }
