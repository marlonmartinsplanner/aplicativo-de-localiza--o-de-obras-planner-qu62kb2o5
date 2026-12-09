/**
 * Services Fase 3 SST (Skip Cloud / PocketBase) — Treinamentos, ASO,
 * Ocorrências/CAT, CIPA, Documentos legais. Tudo editável/parametrizável.
 */
import pb from '@/lib/pocketbase/client'
import type {
  Aso,
  Atestado,
  CipaMandato,
  ItemDocLegal,
  Ocorrencia,
  Treinamento,
  TurmaItemPresenca,
  TurmaTreinamento,
} from '@/types/seguranca3'

const EXPAND_OBRA = 'obra'

export const hojeISO = () => new Date().toISOString().slice(0, 10)

export function dataBR(iso?: string): string {
  if (!iso) return '—'
  const d = iso.slice(0, 10)
  if (d.length !== 10) return iso
  const [y, m, dd] = d.split('-')
  return `${dd}/${m}/${y}`
}

export function dataHoraBR(iso?: string): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
}

/** Dias restantes até uma data ISO (negativo = vencido). */
export function diasRestantes(iso?: string): number {
  if (!iso) return Number.POSITIVE_INFINITY
  const alvo = new Date(iso.slice(0, 10) + 'T23:59:59')
  if (Number.isNaN(alvo.getTime())) return Number.POSITIVE_INFINITY
  return Math.ceil((alvo.getTime() - Date.now()) / 86_400_000)
}

export function hashDocumento(texto: string): Promise<string> {
  // Substituído por hash real via Web Crypto (mesmo padrão do restante do SST).
  const bytes = new TextEncoder().encode(texto)
  return crypto.subtle.digest('SHA-256', bytes).then((buf) =>
    Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join(''),
  )
}

// ---------------- Treinamentos ----------------
const TREINAMENTOS = 'sst_fase3_treinamentos'
const TURMAS = 'sst_fase3_turmas'

export async function listarTreinamentos(): Promise<Treinamento[]> {
  return pb.collection(TREINAMENTOS).getFullList<Treinamento>({
    sort: 'nome',
    expand: EXPAND_OBRA,
  }) as unknown as Promise<Treinamento[]>
}

export async function criarTreinamento(d: Partial<Treinamento>): Promise<Treinamento> {
  return pb.collection(TREINAMENTOS).create(d) as unknown as Promise<Treinamento>
}

export async function atualizarTreinamento(
  id: string,
  d: Partial<Treinamento>,
): Promise<Treinamento> {
  return pb.collection(TREINAMENTOS).update(id, d) as unknown as Promise<Treinamento>
}

export async function removerTreinamento(id: string): Promise<void> {
  await pb.collection(TREINAMENTOS).delete(id)
}

export async function listarTurmas(obraId?: string): Promise<TurmaTreinamento[]> {
  const filtro = obraId ? pb.filter('obra = {:id}', { id: obraId }) : ''
  return pb.collection(TURMAS).getFullList<TurmaTreinamento>({
    sort: '-inicio',
    filter: filtro,
    expand: 'obra,treinamento',
  }) as unknown as Promise<TurmaTreinamento[]>
}

export async function criarTurma(d: Record<string, unknown>): Promise<TurmaTreinamento> {
  return pb.collection(TURMAS).create(d) as unknown as Promise<TurmaTreinamento>
}

export async function atualizarTurma(
  id: string,
  d: Record<string, unknown>,
): Promise<TurmaTreinamento> {
  return pb.collection(TURMAS).update(id, d) as unknown as Promise<TurmaTreinamento>
}

export async function removerTurma(id: string): Promise<void> {
  await pb.collection(TURMAS).delete(id)
}

export function itensPresencaDe(t: TurmaTreinamento): TurmaItemPresenca[] {
  if (Array.isArray(t.itens)) return t.itens as TurmaItemPresenca[]
  try {
    return JSON.parse((t.itens as string) || '[]') as TurmaItemPresenca[]
  } catch {
    return []
  }
}

// ---------------- ASO / Saúde ----------------
const ASOS = 'sst_fase3_aso'
const ATESTADOS = 'sst_fase3_atestados'

export async function listarAsos(obraId?: string): Promise<Aso[]> {
  const filtro = obraId ? pb.filter('obra = {:id}', { id: obraId }) : ''
  return pb.collection(ASOS).getFullList<Aso>({
    sort: '-dataEmissao',
    filter: filtro,
    expand: 'colaborador,obra',
  }) as unknown as Promise<Aso[]>
}

export async function criarAso(d: Record<string, unknown>): Promise<Aso> {
  return pb.collection(ASOS).create(d) as unknown as Promise<Aso>
}

export async function atualizarAso(id: string, d: Record<string, unknown>): Promise<Aso> {
  return pb.collection(ASOS).update(id, d) as unknown as Promise<Aso>
}

export async function removerAso(id: string): Promise<void> {
  await pb.collection(ASOS).delete(id)
}

export async function listarAtestados(obraId?: string): Promise<Atestado[]> {
  const filtro = obraId ? pb.filter('obra = {:id}', { id: obraId }) : ''
  return pb.collection(ATESTADOS).getFullList<Atestado>({
    sort: '-inicio',
    filter: filtro,
    expand: 'colaborador,obra',
  }) as unknown as Promise<Atestado[]>
}

export async function criarAtestado(
  d: Record<string, unknown>,
  anexo?: File | null,
): Promise<Atestado> {
  const fd = new FormData()
  Object.entries(d).forEach(([k, v]) => {
    if (v !== undefined && v !== null) fd.append(k, String(v))
  })
  if (anexo) fd.append('anexo', anexo)
  return pb.collection(ATESTADOS).create(fd) as unknown as Promise<Atestado>
}

export async function atualizarAtestado(
  id: string,
  d: Record<string, unknown>,
  anexo?: File | null,
): Promise<Atestado> {
  const fd = new FormData()
  Object.entries(d).forEach(([k, v]) => {
    if (v !== undefined && v !== null) fd.append(k, String(v))
  })
  if (anexo) fd.append('anexo', anexo)
  return pb.collection(ATESTADOS).update(id, fd) as unknown as Promise<Atestado>
}

export async function removerAtestado(id: string): Promise<void> {
  await pb.collection(ATESTADOS).delete(id)
}

/** URL pública do anexo do atestado (foto/PDF gravado no campo file da 0032). */
export function urlAnexoAtestado(a: Atestado): string | null {
  if (!a.anexo) return null
  return pb.files.getURL(
    { collectionIdOrName: ATESTADOS, id: a.id } as never,
    a.anexo,
  ) as unknown as string
}

// ---------------- Ocorrências / CAT ----------------
const OCORRENCIAS = 'sst_fase3_ocorrencias'

export async function listarOcorrencias(obraId?: string): Promise<Ocorrencia[]> {
  const filtro = obraId ? pb.filter('obra = {:id}', { id: obraId }) : ''
  return pb.collection(OCORRENCIAS).getFullList<Ocorrencia>({
    sort: '-dataHora',
    filter: filtro,
    expand: EXPAND_OBRA,
  }) as unknown as Promise<Ocorrencia[]>
}

export async function criarOcorrencia(
  d: Record<string, unknown>,
  fotosNovas: File[] = [],
): Promise<Ocorrencia> {
  const fd = new FormData()
  Object.entries(d).forEach(([k, v]) => {
    if (v === undefined || v === null) return
    if (Array.isArray(v)) v.forEach((x) => fd.append(k, String(x)))
    else fd.append(k, String(v))
  })
  fotosNovas.forEach((f) => fd.append('fotos', f))
  return pb.collection(OCORRENCIAS).create(fd) as unknown as Promise<Ocorrencia>
}

export async function atualizarOcorrencia(
  id: string,
  d: Record<string, unknown>,
  fotosNovas: File[] = [],
): Promise<Ocorrencia> {
  const fd = new FormData()
  Object.entries(d).forEach(([k, v]) => {
    if (v === undefined || v === null) return
    if (Array.isArray(v)) v.forEach((x) => fd.append(k, String(x)))
    else fd.append(k, String(v))
  })
  fotosNovas.forEach((f) => fd.append('fotos', f))
  return pb.collection(OCORRENCIAS).update(id, fd) as unknown as Promise<Ocorrencia>
}

/** Fotos gravadas no campo file múltiplo `fotos`, com nome real e URL. */
export function fotosOcorrencia(o: Ocorrencia): { nome: string; url: string }[] {
  const nomes = Array.isArray(o.fotos)
    ? o.fotos
    : typeof o.fotos === 'string' && o.fotos
      ? [o.fotos]
      : []
  return nomes
    .filter((n): n is string => !!n)
    .map((n) => ({
      nome: n,
      url: pb.files.getURL({ collectionIdOrName: OCORRENCIAS, id: o.id } as never, n) as string,
    }))
}

/** URLs das fotos gravadas no campo file múltiplo `fotos`. */
export function urlsFotosOcorrencia(o: Ocorrencia): string[] {
  return fotosOcorrencia(o).map((f) => f.url)
}

export async function removerOcorrencia(id: string): Promise<void> {
  await pb.collection(OCORRENCIAS).delete(id)
}

export function acoesDe(o: Ocorrencia): import('@/types/seguranca3').AcaoFase3[] {
  if (Array.isArray(o.acoes)) return o.acoes as import('@/types/seguranca3').AcaoFase3[]
  try {
    return JSON.parse((o.acoes as string) || '[]') as import('@/types/seguranca3').AcaoFase3[]
  } catch {
    return []
  }
}

// ---------------- CIPA ----------------
const CIPA = 'sst_fase3_cipa'

export async function listarCipa(obraId?: string): Promise<CipaMandato[]> {
  const filtro = obraId ? pb.filter('obra = {:id}', { id: obraId }) : ''
  return pb.collection(CIPA).getFullList<CipaMandato>({
    sort: '-ano',
    filter: filtro,
    expand: EXPAND_OBRA,
  }) as unknown as Promise<CipaMandato[]>
}

export async function criarCipa(d: Record<string, unknown>): Promise<CipaMandato> {
  return pb.collection(CIPA).create(d) as unknown as Promise<CipaMandato>
}

export async function atualizarCipa(id: string, d: Record<string, unknown>): Promise<CipaMandato> {
  return pb.collection(CIPA).update(id, d) as unknown as Promise<CipaMandato>
}

export async function removerCipa(id: string): Promise<void> {
  await pb.collection(CIPA).delete(id)
}

// ---------------- Documentos legais ----------------
const DOCS = 'sst_fase3_docs'

export async function listarDocs(obraId?: string): Promise<ItemDocLegal[]> {
  const filtro = obraId ? pb.filter('obra = {:id}', { id: obraId }) : ''
  return pb.collection(DOCS).getFullList<ItemDocLegal>({
    sort: 'documento',
    filter: filtro,
    expand: EXPAND_OBRA,
  }) as unknown as Promise<ItemDocLegal[]>
}

export async function criarDoc(d: Record<string, unknown>): Promise<ItemDocLegal> {
  return pb.collection(DOCS).create(d) as unknown as Promise<ItemDocLegal>
}

export async function atualizarDoc(id: string, d: Record<string, unknown>): Promise<ItemDocLegal> {
  return pb.collection(DOCS).update(id, d) as unknown as Promise<ItemDocLegal>
}

export async function removerDoc(id: string): Promise<void> {
  await pb.collection(DOCS).delete(id)
}

export function urlArquivoDoc(item: ItemDocLegal): string | null {
  if (!item.arquivo) return null
  const col = pb.collection(DOCS)
  return pb.files.getURL({ collectionIdOrName: DOCS, id: item.id } as never, item.arquivo)
}

export function nomeObraDe(r: { obra: string | { id: string; nome: string } | null }): string {
  if (!r.obra) return '—'
  if (typeof r.obra === 'object') return r.obra?.nome || '—'
  return r.obra ? (r.obra as string) : '—'
}
