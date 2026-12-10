// Catálogos SST-001..SST-288+ (itens de inspeção) e OFS-01..OFS-20 (origens
// de falha), semeados pela migração 0032. Mesmo padrão de query dos catálogos
// AN/OF da Qualidade (coleção pequena, lida inteira e filtrada em cliente).
// Itens avulso criados pela inspeção de canteiro ganham código no SERVIDOR
// (hook sst.pb.js) e entram na mesma sequência SST-NNN.

import pb from '@/lib/pocketbase/client'

export interface ItemCatalogoSst {
  id: string
  codigo: string
  descricao: string
  area: string
  ativo: boolean
  /** referência normativa (NR-…), opcional — mig 0036 */
  referencia?: string
  /** coluna "Aferição" do FOR-SST-08 — mig 0039 */
  afericao?: string
  /** coluna "Crit." do FOR-SST-08 — mig 0039 */
  criterio?: string
}

export interface DadosItemAvulsoSst {
  descricao: string
  area: string
  afericao?: string
  criterio?: string
  referencia?: string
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

/** Cria um item AVULSO no catálogo do banco: o código SST-NNN NÃO é enviado —
 * o hook sst.pb.js atribui o próximo livre da sequência no servidor, à prova
 * de duplo clique. Devolve o item gravado (com o código recebido). */
export async function criarItemAvulsoCatalogoSst(
  dados: DadosItemAvulsoSst,
  criadoPor: string,
): Promise<ItemCatalogoSst> {
  return await pb.collection('sst_cat_inspecoes_itens').create<ItemCatalogoSst>({
    descricao: dados.descricao.trim(),
    area: dados.area,
    ...(dados.afericao?.trim() ? { afericao: dados.afericao.trim() } : {}),
    ...(dados.criterio?.trim() ? { criterio: dados.criterio.trim() } : {}),
    ...(dados.referencia?.trim() ? { referencia: dados.referencia.trim() } : {}),
    ativo: true,
    criado_por: criadoPor,
  })
}
