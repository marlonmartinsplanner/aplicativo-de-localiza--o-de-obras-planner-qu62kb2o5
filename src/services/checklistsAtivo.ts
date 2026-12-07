// Serviços do checklist individual por ativo (coleção equip_checklists_ativo,
// criada na migração 0027) e de devolução de contratos de locação.
import pb from '@/lib/pocketbase/client'
import type {
  ChecklistAtivo,
  ContratoLocacao,
  ItemModeloChecklist,
  ModeloChecklist,
  RespostaChecklistAtivo,
} from '@/types/equipamentos'
import { listarModelosChecklist } from '@/services/equipamentos'
import type { Ativo } from '@/types/equipamentos'

export const listarChecklistsAtivo = (ativoId: string) =>
  pb
    .collection('equip_checklists_ativo')
    .getFullList<ChecklistAtivo>({
      filter: `ativo = "${ativoId}"`,
      sort: '-created',
    })
    .then((regs) =>
      regs.map((r) => ({
        ...r,
        itens: parseItens((r as unknown as { itens?: unknown }).itens),
      })),
    )

export const criarChecklistAtivo = (dados: {
  ativo: string
  nome: string
  norma: string
  itens: RespostaChecklistAtivo[]
  criado_por: string
}) => pb.collection('equip_checklists_ativo').create({ ...dados, ativo_flag: true })

export const removerChecklistAtivo = (id: string) =>
  pb.collection('equip_checklists_ativo').delete(id)

// ---------- Devolução de locação ----------

export async function registrarDevolucaoLocacao(
  contratoId: string,
  dados: {
    devolucao_checklist: RespostaChecklistAtivo[]
    devolucao_observacoes: string
    devolucao_por: string
    devolucao_data: string
    horimetro_final?: number | null
  },
  fotoHorimetro: File | null,
  docAssinado: File | null,
) {
  const fd = new FormData()
  const contrato = (await pb
    .collection('equip_contratos_locacao')
    .getOne(contratoId)) as unknown as ContratoLocacao
  fd.append('devolucao_checklist', JSON.stringify(dados.devolucao_checklist))
  fd.append('devolucao_observacoes', dados.devolucao_observacoes)
  fd.append('devolucao_por', dados.devolucao_por)
  fd.append('devolucao_data', dados.devolucao_data)
  if (fotoHorimetro) fd.append('devolucao_foto_horimetro', fotoHorimetro)
  if (docAssinado) fd.append('recebimento_documento', docAssinado)
  await pb.collection('equip_contratos_locacao').update(contratoId, fd)
  // devolve o ativo ao locador
  if (contrato.ativo) {
    await pb.collection('equip_ativos').update(contrato.ativo, {
      status: 'Devolvido ao locador',
      horimetro: dados.horimetro_final ?? undefined,
    })
  }
  return true
}

/** Itens-base de um checklist: aceita JSON string ou array já parseado. */
export function parseItens(itens: unknown): RespostaChecklistAtivo[] {
  if (!itens) return []
  let arr: unknown = itens
  if (typeof itens === 'string') {
    try {
      arr = JSON.parse(itens)
    } catch (_) {
      return []
    }
  }
  if (!Array.isArray(arr)) return []
  return arr
    .filter((i): i is Record<string, unknown> => !!i && typeof i === 'object')
    .map((i) => ({
      texto: String(i.texto ?? ''),
      ok: Boolean(i.ok),
      obs: String(i.obs ?? ''),
    }))
    .filter((i) => i.texto)
}

/** Converte os itens de um modelo de checklist (equip_modelos_checklist) para
 * o formato de resposta usado nos checklists de recebimento/devolução. */
export function itensDeModelo(modelo: ModeloChecklist): RespostaChecklistAtivo[] {
  let arr: unknown = modelo.itens
  if (typeof arr === 'string') {
    try {
      arr = JSON.parse(arr)
    } catch (_) {
      arr = []
    }
  }
  if (!Array.isArray(arr)) return []
  return (arr as ItemModeloChecklist[])
    .filter((i) => !!i && typeof i === 'object' && !!i.texto)
    .map((i) => ({ texto: i.texto, ok: false, obs: '' }))
}

/** Modelos de checklist compatíveis com um ativo (por classe ou gerais). */
export async function modelosParaAtivo(ativo: Ativo | undefined): Promise<ModeloChecklist[]> {
  const todos = await listarModelosChecklist()
  if (!ativo) return todos
  return todos.filter((m) => !m.aplicavel_classe || m.aplicavel_classe === ativo.classe)
}
