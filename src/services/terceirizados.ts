// Acesso a dados do módulo Terceirizados (FASE 1) — PocketBase/Skip Cloud.
// Coleções: empreiteiros, documentos_empreiteiro, servicos_catalogo,
// itens_fvs_padrao, contratos, itens_contrato, fvs, itens_fvs,
// medicoes_terceirizados, itens_medicao_terc.
import pb from '@/lib/pocketbase/client'
import type {
  Empreiteiro,
  DocumentoEmpreiteiro,
  ServicoCatalogo,
  ItemFvsPadrao,
  Contrato,
  ItemContrato,
  Fvs,
  ItemFvs,
  MedicaoTerceirizados,
  ItemMedicaoTerc,
} from '@/types/terceirizados'

const EXPAND_CONTRATO = 'contrato,obra,empreiteiro'
const EXPAND_CONTRATO_SERV = `${EXPAND_CONTRATO},servico`

// ---------------------------------------------------------------- Empreiteiros

export async function listarEmpreiteiros(): Promise<Empreiteiro[]> {
  return await pb.collection('empreiteiros').getFullList<Empreiteiro>({ sort: 'nome_razao' })
}

export async function criarEmpreiteiro(
  dados: Omit<Empreiteiro, 'id' | 'created' | 'updated' | 'expand'>,
): Promise<Empreiteiro> {
  return await pb.collection('empreiteiros').create<Empreiteiro>(dados)
}

export async function atualizarEmpreiteiro(
  id: string,
  dados: Partial<Omit<Empreiteiro, 'id' | 'created' | 'updated' | 'expand'>>,
): Promise<Empreiteiro> {
  return await pb.collection('empreiteiros').update<Empreiteiro>(id, dados)
}

export async function removerEmpreiteiro(id: string): Promise<void> {
  await pb.collection('empreiteiros').delete(id)
}

export async function listarDocumentos(empreiteiroId: string): Promise<DocumentoEmpreiteiro[]> {
  return await pb.collection('documentos_empreiteiro').getFullList<DocumentoEmpreiteiro>({
    filter: `empreiteiro = "${empreiteiroId}"`,
    sort: 'tipo',
  })
}

export async function criarDocumento(
  dados: Omit<DocumentoEmpreiteiro, 'id' | 'created' | 'updated' | 'expand'>,
): Promise<DocumentoEmpreiteiro> {
  return await pb.collection('documentos_empreiteiro').create<DocumentoEmpreiteiro>(dados)
}

export async function removerDocumento(id: string): Promise<void> {
  await pb.collection('documentos_empreiteiro').delete(id)
}

// ---------------------------------------------------------------- Catálogo

export async function listarServicos(): Promise<ServicoCatalogo[]> {
  return await pb.collection('servicos_catalogo').getFullList<ServicoCatalogo>({ sort: 'codigo' })
}

export async function criarServico(
  dados: Omit<ServicoCatalogo, 'id' | 'created' | 'updated' | 'expand'>,
): Promise<ServicoCatalogo> {
  return await pb.collection('servicos_catalogo').create<ServicoCatalogo>(dados)
}

export async function atualizarServico(
  id: string,
  dados: Partial<Omit<ServicoCatalogo, 'id' | 'created' | 'updated' | 'expand'>>,
): Promise<ServicoCatalogo> {
  return await pb.collection('servicos_catalogo').update<ServicoCatalogo>(id, dados)
}

export async function removerServico(id: string): Promise<void> {
  await pb.collection('servicos_catalogo').delete(id)
}

export async function listarItensFvsPadrao(servicoId?: string): Promise<ItemFvsPadrao[]> {
  return await pb.collection('itens_fvs_padrao').getFullList<ItemFvsPadrao>({
    filter: servicoId ? `servico = "${servicoId}"` : '',
    sort: 'codigo',
    expand: 'servico',
  })
}

export async function criarItemFvsPadrao(
  dados: Omit<ItemFvsPadrao, 'id' | 'created' | 'updated' | 'expand'>,
): Promise<ItemFvsPadrao> {
  return await pb.collection('itens_fvs_padrao').create<ItemFvsPadrao>(dados)
}

export async function removerItemFvsPadrao(id: string): Promise<void> {
  await pb.collection('itens_fvs_padrao').delete(id)
}

// ---------------------------------------------------------------- Contratos

export async function listarContratos(): Promise<Contrato[]> {
  return await pb.collection('contratos').getFullList<Contrato>({
    sort: '-created',
    expand: 'obra,empreiteiro',
  })
}

export async function criarContrato(
  dados: Omit<Contrato, 'id' | 'created' | 'updated' | 'expand'>,
): Promise<Contrato> {
  return await pb.collection('contratos').create<Contrato>(dados)
}

export async function atualizarContrato(
  id: string,
  dados: Partial<Omit<Contrato, 'id' | 'created' | 'updated' | 'expand'>>,
): Promise<Contrato> {
  return await pb.collection('contratos').update<Contrato>(id, dados)
}

export async function removerContrato(id: string): Promise<void> {
  await pb.collection('contratos').delete(id)
}

export async function listarItensContrato(contratoId: string): Promise<ItemContrato[]> {
  return await pb.collection('itens_contrato').getFullList<ItemContrato>({
    filter: `contrato = "${contratoId}"`,
    sort: 'item',
    expand: 'servico',
  })
}

export async function criarItemContrato(
  dados: Omit<ItemContrato, 'id' | 'created' | 'updated' | 'expand'>,
): Promise<ItemContrato> {
  return await pb.collection('itens_contrato').create<ItemContrato>(dados)
}

export async function removerItemContrato(id: string): Promise<void> {
  await pb.collection('itens_contrato').delete(id)
}

/** Soma dos itens de um contrato (fonte do valor_total) */
export function totalItensContrato(itens: ItemContrato[]): number {
  return itens.reduce((acc, i) => acc + (i.quantidade || 0) * (i.preco_unitario || 0), 0)
}

// ---------------------------------------------------------------- FVS

export async function listarFvs(filtro?: string): Promise<Fvs[]> {
  return await pb.collection('fvs').getFullList<Fvs>({
    filter: filtro || '',
    sort: '-created',
    expand: EXPAND_CONTRATO_SERV,
  })
}

export async function listarItensFvs(fvsId: string): Promise<ItemFvs[]> {
  return await pb.collection('itens_fvs').getFullList<ItemFvs>({
    filter: `fvs = "${fvsId}"`,
    sort: 'codigo',
  })
}

export async function criarFvs(
  dados: Omit<Fvs, 'id' | 'created' | 'updated' | 'expand'>,
): Promise<Fvs> {
  return await pb.collection('fvs').create<Fvs>(dados)
}

export async function criarItemFvs(
  dados: Omit<ItemFvs, 'id' | 'created' | 'updated' | 'expand'>,
): Promise<ItemFvs> {
  return await pb.collection('itens_fvs').create<ItemFvs>(dados)
}

export async function removerFvs(id: string): Promise<void> {
  await pb.collection('fvs').delete(id)
}

// ---------------------------------------------------------------- Medições

export async function listarMedicoesTerc(filtro?: string): Promise<MedicaoTerceirizados[]> {
  return await pb.collection('medicoes_terceirizados').getFullList<MedicaoTerceirizados>({
    filter: filtro || '',
    sort: '-created',
    expand: EXPAND_CONTRATO,
  })
}

export async function criarMedicaoTerc(
  dados: Omit<MedicaoTerceirizados, 'id' | 'created' | 'updated' | 'expand'>,
): Promise<MedicaoTerceirizados> {
  return await pb.collection('medicoes_terceirizados').create<MedicaoTerceirizados>(dados)
}

export async function atualizarMedicaoTerc(
  id: string,
  dados: Partial<Omit<MedicaoTerceirizados, 'id' | 'created' | 'updated' | 'expand'>>,
): Promise<MedicaoTerceirizados> {
  return await pb.collection('medicoes_terceirizados').update<MedicaoTerceirizados>(id, dados)
}

export async function removerMedicaoTerc(id: string): Promise<void> {
  await pb.collection('medicoes_terceirizados').delete(id)
}

export async function listarItensMedicaoTerc(medicaoId: string): Promise<ItemMedicaoTerc[]> {
  return await pb.collection('itens_medicao_terc').getFullList<ItemMedicaoTerc>({
    filter: `medicao = "${medicaoId}"`,
    expand: 'item_contrato',
  })
}

export async function criarItemMedicaoTerc(
  dados: Omit<ItemMedicaoTerc, 'id' | 'created' | 'updated' | 'expand'>,
): Promise<ItemMedicaoTerc> {
  return await pb.collection('itens_medicao_terc').create<ItemMedicaoTerc>(dados)
}

export async function removerItemMedicaoTerc(id: string): Promise<void> {
  await pb.collection('itens_medicao_terc').delete(id)
}
