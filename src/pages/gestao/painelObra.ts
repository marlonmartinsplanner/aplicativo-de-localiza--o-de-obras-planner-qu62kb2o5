import type { AtividadeCritica } from '../../types/rotina'
import { buscarConfigRdo as buscarConfigRdoService } from '../../services/rotina'

export type FrenteComBloqueio = {
  nome: string
  atividade_critica: AtividadeCritica | ''
  bloqueio: { tipo: 'sem_apr' | 'sem_dds' | 'epi_inadequado'; mensagem: string } | null
}

// usado pelo GestaoObra para carregar a configuração de frentes da obra (coleção config_rdo)

export async function buscarConfigRdo(obraId: string) {
  try {
    const cfg = await buscarConfigRdoService(obraId)
    return (
      cfg ?? { frentes: [] as { nome: string; atividade_critica?: string }[] }
    ) as unknown as { frentes: { nome: string; atividade_critica?: string }[] }
  } catch {
    return { frentes: [] as { nome: string; atividade_critica?: string }[] }
  }
}
