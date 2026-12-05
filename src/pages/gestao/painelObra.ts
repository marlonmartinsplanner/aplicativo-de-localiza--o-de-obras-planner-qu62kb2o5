import type { AtividadeCritica } from '../../types/rotina'

export type FrenteComBloqueio = {
  nome: string
  atividade_critica: AtividadeCritica | ''
  bloqueio: { tipo: 'sem_apr' | 'sem_dds' | 'epi_inadequado'; mensagem: string } | null
}

// usado pelo GestaoObra para carregar a configuração de frentes da obra (coleção config_rdo)
export async function buscarConfigRdo(obraId: string) {
  const { pb } = await import('../../lib/pocketbase/client')
  try {
    const cfg = await pb.collection('config_rdo').getFirstListItem('obra="' + obraId + '"')
    return cfg as unknown as { frentes: { nome: string; atividade_critica?: string }[] }
  } catch {
    return { frentes: [] as { nome: string; atividade_critica?: string }[] }
  }
}
