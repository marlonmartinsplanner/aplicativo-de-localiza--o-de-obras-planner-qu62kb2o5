// Serviço do módulo ALMOXARIFADO — apenas I/O PocketBase (padrão @/services).
// Regras de estoque ficam no servidor (pocketbase/hooks/almoxarifado.pb.js);
// aqui só validações de tela (ex.: bloqueio de saída > estoque) para feedback.
import pb from '@/lib/pocketbase/client'
import {
  type EntradaMaterial,
  type LinhaEstoque,
  type Material,
  type RegistroHistoricoAlm,
  type Requisicao,
  type SaidaMaterial,
  type StatusRequisicao,
} from '@/types/almoxarifado'

const EXPAND = 'material,obra,requisicao'

/** data de hoje no formato YYYY-MM-DD (fuso local). */
export function hojeISO(): string {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function urlArquivoDe(recId: string, nome: string): string {
  if (!nome) return ''
  return pb.files.getURL({ collectionIdOrName: 'alm_entrada', id: recId } as never, nome)
}

// ---------------------------------------------------------------- materiais
export async function listarMateriais(): Promise<Material[]> {
  return (await pb.collection('alm_material').getFullList({
    sort: 'descricao',
    filter: 'ativo = true',
  })) as unknown as Material[]
}

export async function criarMaterial(
  dados: Omit<Material, 'id' | 'estoque_atual' | 'created' | 'updated'>,
): Promise<Material> {
  return (await pb.collection('alm_material').create(dados)) as unknown as Material
}

export async function atualizarMaterial(id: string, dados: Partial<Material>): Promise<Material> {
  return (await pb.collection('alm_material').update(id, dados)) as unknown as Material
}

/** Exclusão lógica (ativo=false) — histórico de movimentos permanece. */
export async function desativarMaterial(id: string): Promise<void> {
  await pb.collection('alm_material').update(id, { ativo: false })
}

// ---------------------------------------------------------------- estoque
/** Junta materiais + selo de abaixo do mínimo (calculado na leitura). */
export async function listarEstoque(): Promise<LinhaEstoque[]> {
  const materiais = await listarMateriais()
  return materiais.map((m) => ({ ...m, abaixoDoMinimo: m.estoque_atual < m.estoque_minimo }))
}

// ---------------------------------------------------------------- entradas
export async function listarEntradas(): Promise<EntradaMaterial[]> {
  return (await pb.collection('alm_entrada').getFullList({
    sort: '-created',
    expand: 'material,obra',
  })) as unknown as EntradaMaterial[]
}

export async function criarEntrada(
  dados: Omit<
    EntradaMaterial,
    'id' | 'created' | 'updated' | 'inspecionado_por' | 'inspecionado_em'
  >,
): Promise<EntradaMaterial> {
  return (await pb.collection('alm_entrada').create(dados)) as unknown as EntradaMaterial
}

export async function definirInspecao(
  id: string,
  status: 'Aprovado' | 'Reprovado',
  motivo: string,
  ocorrencia: string,
): Promise<EntradaMaterial> {
  return (await pb
    .collection('alm_entrada')
    .update(id, {
      status_inspecao: status,
      motivo_reprovacao: motivo,
      ocorrencia,
    })) as unknown as EntradaMaterial
}

// ---------------------------------------------------------------- saídas
export async function listarSaidas(): Promise<SaidaMaterial[]> {
  return (await pb.collection('alm_saida').getFullList({
    sort: '-created',
    expand: 'material,obra',
  })) as unknown as SaidaMaterial[]
}

export async function criarSaida(dados: {
  material: string
  obra: string
  requisicao?: string
  quantidade: number
  data: string
  entregue_para: string
  observacao: string
  criado_por?: string
}): Promise<SaidaMaterial> {
  return (await pb.collection('alm_saida').create(dados)) as unknown as SaidaMaterial
}

// ---------------------------------------------------------------- requisições
export async function listarRequisicoes(): Promise<Requisicao[]> {
  return (await pb.collection('alm_requisicao').getFullList({
    sort: '-created',
    expand: 'obra',
  })) as unknown as Requisicao[]
}

export async function criarRequisicao(dados: {
  obra: string
  solicitante: string
  data: string
  status: StatusRequisicao
  itens: { material: string; quantidade: number }[]
  observacao: string
  criado_por?: string
}): Promise<Requisicao> {
  return (await pb.collection('alm_requisicao').create(dados)) as unknown as Requisicao
}

/** Atender (total ou parcial) — o hook gera as saídas e recalcula o status. */
export async function atenderRequisicao(
  id: string,
  itens: { material: string; quantidade: number; quantidade_atendida: number }[],
  statusAlvo: 'Atendida' | 'Parcial',
): Promise<Requisicao> {
  return (await pb
    .collection('alm_requisicao')
    .update(id, { itens, status: statusAlvo })) as unknown as Requisicao
}

export async function recusarRequisicao(id: string): Promise<Requisicao> {
  return (await pb
    .collection('alm_requisicao')
    .update(id, { status: 'Recusada' })) as unknown as Requisicao
}

// ---------------------------------------------------------------- auditoria
export async function listarHistoricoAlm(): Promise<RegistroHistoricoAlm[]> {
  return (await pb.collection('alm_historico').getFullList({
    sort: '-created',
  })) as unknown as RegistroHistoricoAlm[]
}
