import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import {
  ABAS_APP,
  alcadasDoUsuario,
  nivelEfetivo,
  type AbaApp,
  type AlcadasPorAba,
  type NivelAlcada,
} from '@/lib/alcadas'

interface AlcadasContextType {
  alcadas: AlcadasPorAba
  carregando: boolean
  nivel: (aba: AbaApp) => NivelAlcada
  recarregar: () => Promise<void>
}

const AlcadasContext = createContext<AlcadasContextType | undefined>(undefined)

export function AlcadasProvider({ children }: { children: ReactNode }) {
  const { usuario } = useAuth()
  const [alcadas, setAlcadas] = useState<AlcadasPorAba>({})
  const [carregando, setCarregando] = useState(true)

  const carregar = async () => {
    if (!usuario) {
      setAlcadas({})
      setCarregando(false)
      return
    }
    setCarregando(true)
    try {
      setAlcadas(await alcadasDoUsuario(usuario.id))
    } finally {
      setCarregando(false)
    }
  }

  useEffect(() => {
    carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usuario?.id])

  const nivel = (aba: AbaApp): NivelAlcada => nivelEfetivo(alcadas, aba, usuario?.email ?? null)

  return (
    <AlcadasContext.Provider value={{ alcadas, carregando, nivel, recarregar: carregar }}>
      {children}
    </AlcadasContext.Provider>
  )
}

export function useAlcadas(): AlcadasContextType {
  const ctx = useContext(AlcadasContext)
  if (!ctx) throw new Error('useAlcadas deve ser usado dentro de AlcadasProvider')
  return ctx
}

export { ABAS_APP }
