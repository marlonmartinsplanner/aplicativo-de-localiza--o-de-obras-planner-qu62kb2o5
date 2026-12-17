// Serviço do módulo SST — Segurança do Trabalho (Fase 1 — MVP de campo).
// Consulta ao hook: estoque, imutabilidade e aptidão do servidor valem mais
// que qualquer validação de tela — aqui só refletimos e validamos antes.

import pb from '@/lib/pocketbase/client'
import type {
  AuditLogSst,
  CatalogoEpi,
  ColaboradorSst,
  DdsSst,
  EfetivoDiario,
  EmpresaSst,
  EntregaEpi,
  FuncaoSst,
  MovEstoqueEpi,
  ParamNormativo,
  StatusAptidao,
  TemaDdsSst,
  TermoEpi,
} from '@/types/seguranca'

export const EXPAND_COLAB = 'funcao,empresa,obra'
export const EXPAND_ENTREGA = 'colaborador,catalogo,obra'
export const EXPAND_DDS = 'obra,tema'

export function urlArquivoSst(
  rec: { id: string; collectionId?: string; collectionName?: string },
  nome: string,
) {
  if (!nome) return ''
  return pb.files.getURL({ id: rec.id, collectionId: rec.collectionId || '' } as never, nome)
}

export function hojeISO(): string {
  return new Date().toISOString().slice(0, 10)
}

export function dataBR(iso?: string): string {
  if (!iso) return '—'
  const d = iso.slice(0, 10).split('-')
  return d.length === 3 ? `${d[2]}/${d[1]}/${d[0]}` : iso
}

export function dataHoraBR(iso?: string): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
}

function parseJson<T>(v: T[] | string | undefined | null): T[] {
  if (!v) return []
  if (Array.isArray(v)) return v
  try {
    const p = JSON.parse(v)
    return Array.isArray(p) ? p : []
  } catch {
    return []
  }
}

export function itensDe(v: {
  itens?: { funcao: string; proprio: number; terceiro: number; horas: number }[] | string
}) {
  return parseJson(v.itens)
}

export function presencasDe(v: { presencas?: unknown[] | string }) {
  return parseJson<
    NonNullable<
      DdsSst['presencas'] extends (infer P)[] | string ? (P extends object ? P : never) : never
    >
  >(v.presencas as string) as {
    colaborador?: string
    nome: string
    empresa: string
    funcao?: string
    assinatura?: string
    assinada_em?: string
  }[]
}

// ------------------------------------------------------------- aptidão
const DIA = 24 * 60 * 60 * 1000

export function diasAte(iso?: string): number | null {
  if (!iso) return null
  const d = new Date(iso.slice(0, 10) + 'T00:00:00')
  if (Number.isNaN(d.getTime())) return null
  return Math.floor((d.getTime() - new Date(hojeISO() + 'T00:00:00').getTime()) / DIA)
}

/** Semáforo: vermelho = ASO vencido OU treinamento vencido OU OS não assinada
 *  OU EPI obrigatório da função sem entrega ativa; amarelo = documento não
 *  registrado (aso_validade/treinamento_validade vazios). */
export function statusAptidao(
  colab: ColaboradorSst,
  ctx: { entregasAtivas: EntregaEpi[] },
): StatusAptidao {
  const motivos: string[] = []
  const faltando: string[] = []
  const funcao = typeof colab.funcao === 'object' ? colab.funcao : colab.expand?.funcao
  const aso = colab.aso_validade?.slice(0, 10)
  const trein = colab.treinamento_validade?.slice(0, 10)

  if (!aso) faltando.push('ASO não registrado')
  else if (diasAte(aso) !== null && diasAte(aso)! < 0) motivos.push('ASO vencido em ' + dataBR(aso))

  if (!trein) faltando.push('Treinamento não registrado')
  else if (diasAte(trein) !== null && diasAte(trein)! < 0)
    motivos.push('Treinamento vencido em ' + dataBR(trein))

  if (!colab.os_assinada) motivos.push('Ordem de Serviço não assinada')

  if (funcao) {
    const obrigatorios = parseJson<{ descricao: string; ca: string }>(funcao.epis_obrigatorios)
    const entregues = new Set(
      ctx.entregasAtivas
        .filter(
          (e) =>
            e.id === colab.id ||
            (typeof e.colaborador === 'object' ? e.colaborador?.id : e.colaborador) === colab.id,
        )
        .map((e) => (typeof e.catalogo === 'object' ? e.catalogo?.descricao : '') || ''),
    )
    obrigatorios.forEach((ob) => {
      if (!entregues.has(ob.descricao))
        motivos.push('EPI obrigatório não entregue: ' + ob.descricao)
    })
  }

  if (motivos.length) return { nivel: 'inapto', motivos, faltando }
  if (faltando.length) return { nivel: 'atencao', motivos: [], faltando }
  return { nivel: 'apto', motivos: [], faltando: [] }
}

export function caVencido(cat: Pick<CatalogoEpi, 'ca' | 'ca_validade'>): boolean {
  if (!cat.ca || !cat.ca_validade) return false
  const dias = diasAte(cat.ca_validade)
  return dias !== null && dias < 0
}

export function diasParaCaVencer(cat: Pick<CatalogoEpi, 'ca_validade'>): number | null {
  return diasAte(cat.ca_validade)
}

// ------------------------------------------------------------- catálogos
export async function listarEmpresas(): Promise<EmpresaSst[]> {
  return await pb.collection('sst_empresa').getFullList<EmpresaSst>({ sort: 'nome' })
}

export async function listarFuncoes(): Promise<FuncaoSst[]> {
  return await pb
    .collection('sst_funcao')
    .getFullList<FuncaoSst>({ sort: 'nome', filter: 'ativo = true' })
}

export async function listarCatalogo(): Promise<CatalogoEpi[]> {
  const lista = await pb
    .collection('sst_epi_catalogo')
    .getFullList<CatalogoEpi>({ sort: 'descricao', filter: 'ativo = true' })
  return lista.map((c) => ({
    ...c,
    ca_vencido: caVencido(c),
    dias_para_vencer: diasParaCaVencer(c),
  }))
}

export async function criarCatalogo(dados: Partial<CatalogoEpi>): Promise<CatalogoEpi> {
  return await pb.collection('sst_epi_catalogo').create<CatalogoEpi>(dados)
}

export async function atualizarCatalogo(
  id: string,
  dados: Partial<CatalogoEpi>,
): Promise<CatalogoEpi> {
  return await pb.collection('sst_epi_catalogo').update<CatalogoEpi>(id, dados)
}

export async function listarTemas(): Promise<TemaDdsSst[]> {
  return await pb
    .collection('sst_dds_tema')
    .getFullList<TemaDdsSst>({ sort: 'titulo', filter: 'ativo = true' })
}

export async function criarTema(dados: {
  titulo: string
  descricao?: string
  critico?: boolean
}): Promise<TemaDdsSst> {
  return await pb.collection('sst_dds_tema').create<TemaDdsSst>({ ativo: true, ...dados })
}

export async function listarParamNormativos(): Promise<ParamNormativo[]> {
  return await pb
    .collection('sst_param_normativo')
    .getFullList<ParamNormativo>({ sort: 'norma,item' })
}

export async function criarParamNormativo(
  dados: Partial<ParamNormativo>,
  id?: string,
): Promise<ParamNormativo> {
  if (id) {
    return await pb.collection('sst_param_normativo').update<ParamNormativo>(id, dados)
  }
  return await pb
    .collection('sst_param_normativo')
    .create<ParamNormativo>({ ativo: true, ...dados })
}

export async function atualizarParamNormativo(
  id: string,
  dados: Partial<ParamNormativo>,
): Promise<ParamNormativo> {
  return await pb.collection('sst_param_normativo').update<ParamNormativo>(id, dados)
}

// ------------------------------------------------------------- colaboradores
export async function listarColaboradoresSst(): Promise<ColaboradorSst[]> {
  return await pb.collection('sst_colaborador').getFullList<ColaboradorSst>({
    sort: 'nome',
    expand: EXPAND_COLAB,
  })
}

export async function criarColaboradorSst(dados: Partial<ColaboradorSst>): Promise<ColaboradorSst> {
  return await pb.collection('sst_colaborador').create<ColaboradorSst>(dados)
}

export async function atualizarColaboradorSst(
  id: string,
  dados: Partial<ColaboradorSst>,
): Promise<ColaboradorSst> {
  return await pb.collection('sst_colaborador').update<ColaboradorSst>(id, dados)
}

/** Nº de registros que ainda referenciam o colaborador (EPI, termos, ASO, atestados, PT). */
export async function contarVinculosColaborador(id: string): Promise<number> {
  const refs = await Promise.all([
    pb.collection('sst_epi_entrega').getList(1, 1, { filter: `colaborador="${id}"` }),
    pb.collection('sst_epi_termo').getList(1, 1, { filter: `colaborador="${id}"` }),
    pb.collection('sst_fase3_aso').getList(1, 1, { filter: `colaborador="${id}"` }),
    pb.collection('sst_fase3_atestados').getList(1, 1, { filter: `colaborador="${id}"` }),
    pb.collection('sst_pt_executante').getList(1, 1, { filter: `colaborador="${id}"` }),
  ])
  return refs.reduce((t, r) => t + r.totalItems, 0)
}

export async function excluirColaboradorSst(id: string): Promise<void> {
  await pb.collection('sst_colaborador').delete(id)
}

// ------------------------------------------------------------- entregas EPI
export async function listarEntregas(filtro?: string): Promise<EntregaEpi[]> {
  return await pb.collection('sst_epi_entrega').getFullList<EntregaEpi>({
    sort: '-data',
    filter: filtro,
    expand: EXPAND_ENTREGA,
  })
}

export async function criarEntrega(dados: Partial<EntregaEpi>): Promise<EntregaEpi> {
  return await pb.collection('sst_epi_entrega').create<EntregaEpi>(dados)
}

export async function devolverEntrega(
  id: string,
  dados: { status: 'Devolvida'; devolucao_data: string; devolucao_estado: string },
): Promise<EntregaEpi> {
  return await pb.collection('sst_epi_entrega').update<EntregaEpi>(id, dados)
}

export async function assinarEntrega(
  id: string,
  dados: {
    assinatura: string
    assinada: boolean
    assinada_em: string
    assinatura_hash: string
    geoloc?: string
  },
): Promise<EntregaEpi> {
  return await pb.collection('sst_epi_entrega').update<EntregaEpi>(id, dados)
}

// ------------------------------------------------------------- termos
export async function listarTermos(filtro?: string): Promise<TermoEpi[]> {
  return await pb.collection('sst_epi_termo').getFullList<TermoEpi>({
    sort: '-created',
    filter: filtro,
    expand: 'colaborador',
  })
}

export async function criarTermo(dados: Partial<TermoEpi>): Promise<TermoEpi> {
  return await pb.collection('sst_epi_termo').create<TermoEpi>(dados)
}

export async function assinarTermo(
  id: string,
  dados: { assinatura: string; assinada: boolean; assinada_em: string; assinatura_hash: string },
): Promise<TermoEpi> {
  return await pb.collection('sst_epi_termo').update<TermoEpi>(id, dados)
}

export async function cancelarTermo(id: string, justificativa: string): Promise<TermoEpi> {
  return await pb.collection('sst_epi_termo').update<TermoEpi>(id, {
    cancelado: true,
    cancelamento_justificativa: justificativa,
    cancelado_em: new Date().toISOString(),
  })
}

// ------------------------------------------------------------- DDS
export async function listarDdsSst(filtro?: string): Promise<DdsSst[]> {
  return await pb.collection('sst_dds').getFullList<DdsSst>({
    sort: '-data,-hora',
    filter: filtro,
    expand: EXPAND_DDS,
  })
}

export async function criarDdsSst(dados: Partial<DdsSst>, anexo?: File | null): Promise<DdsSst> {
  if (anexo) {
    // PocketBase: campo file (sst_dds.anexo) exige multipart/form-data
    const fd = new FormData()
    for (const [k, v] of Object.entries(dados)) {
      if (v === undefined || v === null) continue
      fd.append(k, typeof v === 'object' ? JSON.stringify(v) : String(v))
    }
    fd.append('anexo', anexo, anexo.name)
    return await pb.collection('sst_dds').create<DdsSst>(fd)
  }
  return await pb.collection('sst_dds').create<DdsSst>(dados)
}

export async function atualizarDdsSst(
  id: string,
  dados: Partial<DdsSst>,
  anexo?: File | null,
): Promise<DdsSst> {
  if (anexo) {
    const fd = new FormData()
    for (const [k, v] of Object.entries(dados)) {
      if (v === undefined || v === null) continue
      fd.append(k, typeof v === 'object' ? JSON.stringify(v) : String(v))
    }
    fd.append('anexo', anexo, anexo.name)
    return await pb.collection('sst_dds').update<DdsSst>(id, fd)
  }
  return await pb.collection('sst_dds').update<DdsSst>(id, dados)
}

/** URL do anexo (foto/PDF do DDS assinado) — null quando o DDS não tem anexo. */
export function urlAnexoDdsSst(d: Pick<DdsSst, 'id' | 'anexo'>): string | null {
  if (!d.anexo) return null
  return pb.files.getURL({ collectionIdOrName: 'sst_dds', id: d.id } as never, d.anexo)
}

export async function cancelarDdsSst(id: string, justificativa: string): Promise<DdsSst> {
  return await pb.collection('sst_dds').update<DdsSst>(id, {
    cancelado: true,
    cancelamento_justificativa: justificativa,
  })
}

// ------------------------------------------------------------- efetivo
export async function listarEfetivo(filtro?: string): Promise<EfetivoDiario[]> {
  return await pb.collection('sst_efetivo_diario').getFullList<EfetivoDiario>({
    sort: '-data',
    filter: filtro,
    expand: 'obra',
  })
}

export async function criarEfetivo(dados: Partial<EfetivoDiario>): Promise<EfetivoDiario> {
  return await pb.collection('sst_efetivo_diario').create<EfetivoDiario>(dados)
}

export async function atualizarEfetivo(
  id: string,
  dados: Partial<EfetivoDiario>,
): Promise<EfetivoDiario> {
  return await pb.collection('sst_efetivo_diario').update<EfetivoDiario>(id, dados)
}

// ------------------------------------------------------------- estoque EPI
export async function listarMovEstoque(filtro?: string): Promise<MovEstoqueEpi[]> {
  return await pb.collection('sst_epi_estoque_mov').getFullList<MovEstoqueEpi>({
    sort: '-data',
    filter: filtro,
    expand: 'catalogo,obra',
  })
}

export async function criarMovEstoque(dados: Partial<MovEstoqueEpi>): Promise<MovEstoqueEpi> {
  return await pb.collection('sst_epi_estoque_mov').create<MovEstoqueEpi>(dados)
}

// ------------------------------------------------------------- PIN e auditoria
export async function buscarPin(dono: string): Promise<string | null> {
  try {
    const rec = await pb
      .collection('sst_pin')
      .getFirstListItem<Pick<'sst_pin', never>>(`dono = "${dono}"`)
    return (rec as unknown as { pin: string }).pin
  } catch {
    return null
  }
}

export async function salvarPin(dono: string, pin: string): Promise<void> {
  try {
    const rec = await pb
      .collection('sst_pin')
      .getFirstListItem<{ id: string; dono: string; pin: string }>(`dono = "${dono}"`)
    await pb.collection('sst_pin').update<{ id: string }>(rec.id, { pin })
  } catch {
    await pb.collection('sst_pin').create<{ id: string }>({ dono, pin })
  }
}

export async function listarAudit(limit = 40): Promise<AuditLogSst[]> {
  return await pb
    .collection('sst_audit_log')
    .getList<AuditLogSst>(1, limit, { sort: '-created' })
    .then((p) => p.items)
}

// ------------------------------------------------------------- hash do documento
export async function hashDocumento(texto: string): Promise<string> {
  const dados = new TextEncoder().encode(texto)
  const digest = await crypto.subtle.digest('SHA-256', dados)
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}
