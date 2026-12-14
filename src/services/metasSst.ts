/** Metas de SST do dashboard (coleção sst_metas, migração 0041).
 *  Um registro por ano/obra — obra vazia = meta geral do ano.
 *  Campos de meta opcionais: só o que o gerente preencher vale. */
import pb from '@/lib/pocketbase/client'

export interface MetaSst {
  id: string
  ano: number
  obra: string // '' quando é a meta geral do ano
  meta_tf: number | null
  meta_tg: number | null
  meta_ocorrencias: number | null
  meta_dias_perdidos: number | null
  meta_inspecoes: number | null
  meta_dds: number | null
  meta_treinamentos: number | null
  criado_por: string
  created: string
  updated: string
}

export interface DadosMetaSst {
  ano: number
  obra: string
  meta_tf?: number | null
  meta_tg?: number | null
  meta_ocorrencias?: number | null
  meta_dias_perdidos?: number | null
  meta_inspecoes?: number | null
  meta_dds?: number | null
  meta_treinamentos?: number | null
}

interface RegistroBruto {
  id: string
  ano: number
  obra: string | string[] | null
  meta_tf: number | null
  meta_tg: number | null
  meta_ocorrencias: number | null
  meta_dias_perdidos: number | null
  meta_inspecoes: number | null
  meta_dds: number | null
  meta_treinamentos: number | null
  criado_por: string | string[] | null
  created: string
  updated: string
}

function idDe(v: string | string[] | null | undefined): string {
  if (Array.isArray(v)) return v[0] || ''
  return v || ''
}

function normalizar(r: RegistroBruto): MetaSst {
  return {
    id: r.id,
    ano: Number(r.ano),
    obra: idDe(r.obra),
    meta_tf: r.meta_tf == null ? null : Number(r.meta_tf),
    meta_tg: r.meta_tg == null ? null : Number(r.meta_tg),
    meta_ocorrencias: r.meta_ocorrencias == null ? null : Number(r.meta_ocorrencias),
    meta_dias_perdidos: r.meta_dias_perdidos == null ? null : Number(r.meta_dias_perdidos),
    meta_inspecoes: r.meta_inspecoes == null ? null : Number(r.meta_inspecoes),
    meta_dds: r.meta_dds == null ? null : Number(r.meta_dds),
    meta_treinamentos: r.meta_treinamentos == null ? null : Number(r.meta_treinamentos),
    criado_por: idDe(r.criado_por),
    created: r.created,
    updated: r.updated,
  }
}

/** Lista as metas de um ano (sem filtro = todas as obras + a geral). */
export async function listarMetasSst(ano: number): Promise<MetaSst[]> {
  const registros = await pb.collection('sst_metas').getFullList<RegistroBruto>({
    filter: `ano = ${Number(ano)}`,
    sort: '-updated',
  })
  return registros.map(normalizar)
}

/** Meta aplicável ao filtro: a da obra, se existir; senão a geral do ano (obra vazia). */
export function metaAplicavel(metas: MetaSst[], ano: number, idObra: string): MetaSst | null {
  const doAno = metas.filter((m) => Number(m.ano) === Number(ano))
  if (idObra) {
    const daObra = doAno.find((m) => m.obra === idObra)
    if (daObra) return daObra
  }
  return doAno.find((m) => !m.obra) || null
}

/** Cria ou atualiza a meta do ano/obra (regra de escrita da coleção: papel gerente). */
export async function salvarMetaSst(dados: DadosMetaSst): Promise<MetaSst> {
  const { ano, obra, ...campos } = dados
  const corpo: Record<string, unknown> = { ano: Number(ano), obra: obra || null, ...campos }
  const existentes = await pb.collection('sst_metas').getList<RegistroBruto>(1, 1, {
    filter: `ano = ${Number(ano)}${obra ? ` && obra = "${obra}"` : ' && obra = ""'}`,
  })
  if (existentes.items.length > 0) {
    const salvo = await pb
      .collection('sst_metas')
      .update<RegistroBruto>(existentes.items[0].id, corpo)
    return normalizar(salvo)
  }
  const criado = await pb.collection('sst_metas').create<RegistroBruto>(corpo)
  return normalizar(criado)
}
