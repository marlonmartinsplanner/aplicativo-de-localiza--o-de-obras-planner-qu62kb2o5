// Assinatura manuscrita ("risco") — serviço compartilhado por todos os módulos.
// A assinatura vive NO registro da ficha: campo text `assinatura_risco` com o
// PNG em data URL (mesmo padrão de sst_fase3_ocorrencias.assinaturaDataUrl,
// mig 0025; campo criado pela mig 0040).

import pb from '@/lib/pocketbase/client'

export const CAMPO_ASSINATURA = 'assinatura_risco'

/** Coleções que receberam o campo `assinatura_risco` (mig 0040). */
export const COLECOES_COM_ASSINATURA: string[] = [
  'qual_fvs',
  'qual_rnc',
  'sst_inspecao_canteiro',
  'sst_dds',
  'sst_apr',
  'sst_pt',
  'sst_os_operacional',
  'equip_os',
  'equip_medicoes',
  'equip_contratos_locacao',
  'sst_fase3_turmas',
  'sst_fase3_ocorrencias',
]

/** Grava (ou substitui) a assinatura manuscrita da ficha, no próprio registro. */
export async function salvarAssinatura(
  colecao: string,
  fichaId: string,
  dataUrl: string,
): Promise<void> {
  await pb.collection(colecao).update(fichaId, { [CAMPO_ASSINATURA]: dataUrl })
}

/** Lê a assinatura principal de um registro que o app já tem em mãos. */
export function assinaturaDe(registro: unknown): string {
  if (!registro || typeof registro !== 'object') return ''
  const v = (registro as Record<string, unknown>)[CAMPO_ASSINATURA]
  return typeof v === 'string' ? v : ''
}
