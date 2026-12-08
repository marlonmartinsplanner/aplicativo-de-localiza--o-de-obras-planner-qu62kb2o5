// Catálogos SST-001..SST-288 (itens de inspeção) e OFS-01..OFS-20 (origens
// de falha), semeados pela migração 0032. Mesmo padrão de query dos catálogos
// AN/OF da Qualidade (coleção pequena, lida inteira e filtrada em cliente).

import pb from '@/lib/pocketbase/client'

export interface ItemCatalogoSst {
  id: string
  codigo: string
  descricao: string
  area: string
  ativo: boolean
}

export interface OrigemCatalogoSst {
  id: string
  codigo: string
  descricao: string
  ativo: boolean
}

export async function listarItensCatalogoSst(): Promise<ItemCatalogoSst[]> {
  return await pb
    .collection('sst_cat_inspecoes_itens')
    .getFullList<ItemCatalogoSst>({ sort: 'codigo', filter: 'ativo = true' })
}

export async function listarOrigensCatalogoSst(): Promise<OrigemCatalogoSst[]> {
  return await pb
    .collection('sst_cat_inspecao_origens')
    .getFullList<OrigemCatalogoSst>({ sort: 'codigo', filter: 'ativo = true' })
}
