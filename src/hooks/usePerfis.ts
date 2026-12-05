import { useState, useEffect } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { listarPerfis } from '../services/rotina'
import { perfilDoUsuario, papelDoPerfil } from '../utils/papeis'
import type { Perfil, PapelUsuario } from '../types/rotina'

export type EstadoRotina = {
  perfis: Perfil[]
  perfil: Perfil | null
  papel: PapelUsuario | null
  carregando: boolean
}

/** Perfis + papel do usuário logado (busca por e-mail). */
export function usePerfis(): EstadoRotina {
  const { usuario } = useAuth()
  const [perfis, setPerfis] = useState<Perfil[]>([])
  const [carregando, setCarregando] = useState(true)

  useEffect(() => {
    let vivo = true
    listarPerfis()
      .then((l) => {
        if (vivo) setPerfis(l)
      })
      .catch((e) => console.error('[usePerfis]', e))
      .finally(() => {
        if (vivo) setCarregando(false)
      })
    return () => {
      vivo = false
    }
  }, [])

  const perfil = perfilDoUsuario(perfis, usuario?.email)
  return { perfis, perfil, papel: papelDoPerfil(perfil), carregando }
}
