/**
 * Aba Saúde — ASO + Atestados + Prontuário do colaborador.
 * Atestados com anexo obrigatório (foto/PDF ≤ 5 MB) — campo `anexo` (file)
 * da migração 0032, mesmo padrão do DDS: prévia, miniatura na listagem,
 * abrir/baixar na ficha e "Sem anexo" no registro antigo (aceita anexo na edição).
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import pb from '@/lib/pocketbase/client'
import { toast } from '@/hooks/use-toast'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  listarAsos,
  listarAtestados,
  criarAtestado,
  atualizarAtestado,
  removerAtestado,
  urlAnexoAtestado,
  dataBR,
  dataHoraBR,
} from '@/services/seguranca3'
import { listarColaboradoresSst } from '@/services/seguranca'
import { listarObras } from '@/services/obras'
import { useAlcadas } from '@/contexts/AlcadasContext'
import { useAuth } from '@/contexts/AuthContext'
import type { Usuario } from '@/types'
import { podeGravar, ehMaster } from '@/lib/alcadas'
import { CabecalhoImpressao } from '@/components/CabecalhoImpressao'
import { CartaoEquip, Rotulo, inputCls } from '@/components/seguranca/uiSst'
import type { Aso, Atestado } from '@/types/seguranca3'
import type { ColaboradorSst } from '@/types/seguranca'

const LIMITE_MB = 5
const aceitavel = (f: File) =>
  ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'].includes(f.type) ||
  f.type === 'application/pdf'

type ModoAso = 'novo' | 'editar' | 'ver'
type ModoAt = 'novo' | 'editar' | 'ver'

function hojeISO(): string {
  return new Date().toISOString().slice(0, 10)
}

function statusAsoDe(validade?: string): { texto: string; cls: string } {
  if (!validade) return { texto: 'Sem ASO', cls: 'bg-red-100 text-red-800' }
  const dias = Math.ceil((new Date(validade + 'T23:59:59').getTime() - Date.now()) / 86400000)
  if (dias < 0) return { texto: 'ASO vencido', cls: 'bg-red-100 text-red-800' }
  if (dias <= 30) return { texto: 'Vence em ' + dias + ' dias', cls: 'bg-amber-100 text-amber-800' }
  return { texto: 'ASO ok', cls: 'bg-emerald-100 text-emerald-800' }
}

/** Nome do colaborador: objeto no campo relation ou expand.colaborador do registro. */
function nomeColab(at: Pick<Atestado, 'colaborador' | 'expand'>): string {
  const c = at.colaborador
  if (typeof c === 'object' && c) return c.nome || '—'
  return at.expand?.colaborador?.nome || '—'
}

/** Id do colaborador (aceita objeto expandido, string id ou vazio). */
function colabIdDe(v: Atestado['colaborador'] | Aso['colaborador']): string {
  if (typeof v === 'object' && v) return v.id
  return (v as string) || ''
}

/** Miniatura/link do anexo do atestado (foto ou PDF). */
function MiniAnexo({ at }: { at: Atestado }) {
  const url = urlAnexoAtestado(at)
  const ehPdf = !!at.anexo && at.anexo.toLowerCase().endsWith('.pdf')
  if (!url)
    return (
      <span className="inline-flex items-center rounded bg-slate-200 px-1.5 py-0.5 text-[10px] text-slate-600">
        Sem anexo
      </span>
    )
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] text-slate-700 hover:bg-slate-300"
      title="Abrir anexo"
    >
      {ehPdf ? 'PDF' : 'Foto'} ↗
    </a>
  )
}

export default function AbaSaude() {
  // usuario.papel (Segurança/RH) não existe no tipo Usuario do app — cast no
  // padrão de AbaDds/AbaEfetivo até o tipo expor o papel.
  const { usuario } = useAuth() as { usuario?: (Usuario & { papel?: string }) | null }
  const { nivel } = useAlcadas()
  const podeGravarAqui = podeGravar(nivel('Segurança'))
  const [tab, setTab] = useState<'aso' | 'atestados'>('atestados')

  const [obras, setObras] = useState<{ id: string; nome: string }[]>([])
  const [colabs, setColabs] = useState<ColaboradorSst[]>([])
  const [asos, setAsos] = useState<Aso[]>([])
  const [atestados, setAtestados] = useState<Atestado[]>([])
  const [busca, setBusca] = useState('')
  const [carregando, setCarregando] = useState(true)
  const [prontuarioDe, setProntuarioDe] = useState<string | null>(null)
  const [imprimirAt, setImprimirAt] = useState<Atestado | null>(null)

  // -------- ASO --------
  const [modoAso, setModoAso] = useState<ModoAso>('ver')
  const [asoEdit, setAsoEdit] = useState<Partial<Aso> | null>(null)

  // -------- Atestado --------
  const [modoAt, setModoAt] = useState<ModoAt>('ver')
  const [atEdit, setAtEdit] = useState<Partial<Atestado> | null>(null)
  const [anexoNovo, setAnexoNovo] = useState<File | null>(null)
  const [anexoPrev, setAnexoPrev] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const carregar = async () => {
    setCarregando(true)
    try {
      const [os, cs, as, ats] = await Promise.all([
        listarObras(),
        listarColaboradoresSst(),
        listarAsos(),
        listarAtestados(),
      ])
      setObras(os.map((o) => ({ id: o.id, nome: o.nome })))
      setColabs(cs)
      setAsos(as)
      setAtestados(ats)
    } catch {
      toast({ title: 'Erro ao carregar dados de saúde', variant: 'destructive' })
    } finally {
      setCarregando(false)
    }
  }

  useEffect(() => {
    void carregar()
  }, [])

  const podeEditarRegistro = (criadoPor?: string) => {
    if (!usuario || !podeGravarAqui) return false
    if (ehMaster(usuario.email)) return true
    if (usuario.papel === 'Segurança' || usuario.papel === 'RH') return true
    const eu = usuario.name || ''
    return !!criadoPor && (criadoPor === eu || criadoPor === usuario.email)
  }

  const asosFiltradas = useMemo(
    () =>
      asos.filter((a) => {
        const q = busca.trim().toLowerCase()
        if (!q) return true
        const colab = nomeColab(a)
        return colab.toLowerCase().includes(q) || (a.medico || '').toLowerCase().includes(q)
      }),
    [asos, busca],
  )

  const atestadosFiltrados = useMemo(
    () =>
      atestados.filter((a) => {
        const q = busca.trim().toLowerCase()
        if (!q) return true
        return nomeColab(a).toLowerCase().includes(q)
      }),
    [atestados, busca],
  )

  const atestadosPorColaborador = useMemo(() => {
    const m = new Map<string, Atestado[]>()
    atestados.forEach((a) => {
      const nome = nomeColab(a)
      if (!m.has(nome)) m.set(nome, [])
      m.get(nome)!.push(a)
    })
    return m
  }, [atestados])

  // ---------- helpers de anexo ----------
  const escolherAnexo = (f: File | null) => {
    if (!f) return
    if (!aceitavel(f)) {
      toast({
        title: 'Anexo inválido',
        description: 'Envie imagem (JPG/PNG/WEBP/HEIC) ou PDF.',
        variant: 'destructive',
      })
      return
    }
    if (f.size > LIMITE_MB * 1024 * 1024) {
      toast({
        title: 'Anexo muito grande',
        description: `Máximo de ${LIMITE_MB} MB.`,
        variant: 'destructive',
      })
      return
    }
    setAnexoNovo(f)
    if (f.type.startsWith('image/')) {
      const r = new FileReader()
      r.onload = () => setAnexoPrev(r.result as string)
      r.readAsDataURL(f)
    } else {
      setAnexoPrev(null)
    }
  }

  const limparAnexo = () => {
    setAnexoNovo(null)
    setAnexoPrev(null)
    if (fileRef.current) fileRef.current.value = ''
  }

  const abrirNovoAt = () => {
    setAtEdit({
      tipo: 'atestado',
      inicio: hojeISO(),
      fim: '',
      diasPerdidos: 0,
      consentimento: true,
    })
    limparAnexo()
    setModoAt('novo')
  }

  const abrirEditarAt = (at: Atestado) => {
    setAtEdit({ ...at })
    limparAnexo()
    setModoAt('editar')
  }

  const gravarAtestado = async () => {
    if (!atEdit) return
    if (!colabIdDe(atEdit.colaborador)) {
      toast({ title: 'Selecione o colaborador do cadastro', variant: 'destructive' })
      return
    }
    if (!atEdit.inicio) {
      toast({ title: 'Informe a data de início', variant: 'destructive' })
      return
    }
    if (modoAt === 'novo' && !anexoNovo) {
      toast({
        title: 'Anexo obrigatório',
        description: 'Anexe a foto ou o PDF do atestado (máx. 5 MB) para registrar.',
        variant: 'destructive',
      })
      return
    }
    try {
      const dados: Record<string, unknown> = {
        colaborador:
          typeof atEdit.colaborador === 'object' ? atEdit.colaborador.id : atEdit.colaborador,
        obra: (typeof atEdit.obra === 'object' ? atEdit.obra?.id : atEdit.obra) || '',
        tipo: atEdit.tipo || 'atestado',
        inicio: atEdit.inicio,
        fim: atEdit.fim || atEdit.inicio,
        diasPerdidos: Number(atEdit.diasPerdidos || 0),
        cid: atEdit.cid || '',
        consentimento: !!atEdit.consentimento,
        obs: atEdit.obs || '',
        criado_por: usuario?.name || usuario?.email || '',
      }
      if (modoAt === 'novo') {
        const criado = await criarAtestado(dados, anexoNovo)
        setAtestados((p) => [criado, ...p])
        toast({ title: 'Atestado registrado', description: 'Anexo salvo com data/hora.' })
      } else {
        const id = atEdit.id!
        const atual = await atualizarAtestado(id, dados, anexoNovo)
        setAtestados((p) => p.map((x) => (x.id === id ? atual : x)))
        toast({ title: 'Atestado atualizado' })
      }
      setModoAt('ver')
      setAtEdit(null)
      limparAnexo()
    } catch (e) {
      toast({
        title: 'Erro ao gravar atestado',
        description: String((e as Error).message || e),
        variant: 'destructive',
      })
    }
  }

  const excluirAtestado = async (at: Atestado) => {
    if (!confirm('Excluir este atestado?')) return
    try {
      await removerAtestado(at.id)
      setAtestados((p) => p.filter((x) => x.id !== at.id))
      toast({ title: 'Atestado excluído' })
    } catch (e) {
      toast({
        title: 'Erro ao excluir',
        description: String((e as Error).message || e),
        variant: 'destructive',
      })
    }
  }

  // ---------- ASO ----------
  const gravarAso = async () => {
    if (!asoEdit) return
    if (!colabIdDe(asoEdit.colaborador)) {
      toast({ title: 'Selecione o colaborador do cadastro', variant: 'destructive' })
      return
    }
    try {
      const dados = {
        colaborador:
          typeof asoEdit.colaborador === 'object' ? asoEdit.colaborador.id : asoEdit.colaborador,
        obra: (typeof asoEdit.obra === 'object' ? asoEdit.obra?.id : asoEdit.obra) || '',
        tipo: asoEdit.tipo || 'periodico',
        medico: asoEdit.medico || '',
        crm: asoEdit.crm || '',
        dataEmissao: asoEdit.dataEmissao || hojeISO(),
        validade: asoEdit.validade || '',
        resultado: asoEdit.resultado || 'apto',
        obs: asoEdit.obs || '',
        criado_por: usuario?.name || usuario?.email || '',
      }
      if (modoAso === 'novo') {
        const criado = await pb.collection('sst_fase3_aso').create(dados)
        setAsos((p) => [criado as unknown as Aso, ...p])
        toast({ title: 'ASO registrado' })
      } else if (asoEdit.id) {
        const atual = await pb.collection('sst_fase3_aso').update(asoEdit.id, dados)
        setAsos((p) => p.map((x) => (x.id === asoEdit.id ? (atual as unknown as Aso) : x)))
        toast({ title: 'ASO atualizado' })
      }
      setModoAso('ver')
      setAsoEdit(null)
    } catch (e) {
      toast({
        title: 'Erro ao gravar ASO',
        description: String((e as Error).message || e),
        variant: 'destructive',
      })
    }
  }

  const colaboradoresDe = useMemo(() => {
    const nomes = new Set<string>()
    asos.forEach((a) => {
      const n = nomeColab(a)
      if (n && n !== '—') nomes.add(n)
    })
    atestados.forEach((a) => {
      const n = nomeColab(a)
      if (n && n !== '—') nomes.add(n)
    })
    return Array.from(nomes).sort()
  }, [asos, atestados])

  const prontuario = prontuarioDe
    ? {
        atestados: atestadosPorColaborador.get(prontuarioDe) || [],
        asos: asos.filter((a) => nomeColab(a) === prontuarioDe),
      }
    : null

  // =====================================================
  return (
    <div className="space-y-4 p-4 pb-24">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex overflow-hidden rounded-md border border-slate-700">
          {(['atestados', 'aso'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={
                'px-3 py-1.5 text-sm transition-colors ' +
                (tab === t ? 'bg-white/10 text-white' : 'text-slate-300 hover:bg-white/5')
              }
            >
              {t === 'atestados' ? 'Atestados' : 'ASO'}
            </button>
          ))}
        </div>
        <Input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar colaborador..."
          className="max-w-xs"
          aria-label="Buscar colaborador"
        />
        <div className="ml-auto flex gap-2">
          {tab === 'atestados' && (
            <Button size="sm" onClick={abrirNovoAt} disabled={!podeGravarAqui}>
              + Lançar atestado
            </Button>
          )}
        </div>
      </div>

      {carregando ? (
        <p className="text-sm text-slate-400">Carregando…</p>
      ) : tab === 'atestados' ? (
        <div className="space-y-2">
          {atestadosFiltrados.length === 0 && (
            <p className="text-sm text-slate-400">Nenhum atestado lançado.</p>
          )}
          {atestadosFiltrados.map((at) => (
            <CartaoEquip
              key={at.id}
              className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="truncate font-medium text-white">
                  {nomeColab(at)}{' '}
                  <span className="ml-1 text-xs font-normal text-slate-400">
                    · {at.tipo === 'afastamento' ? 'Afastamento' : 'Atestado'} · {dataBR(at.inicio)}
                    {at.fim && at.fim !== at.inicio ? ` a ${dataBR(at.fim)}` : ''}
                  </span>
                </p>
                <p className="text-xs text-slate-400">
                  {at.diasPerdidos ? `${at.diasPerdidos} dia(s) perdido(s)` : 'Sem dias perdidos'}
                  {at.cid ? ` · CID ${at.cid}` : ''}
                  {at.obs ? ` · ${at.obs}` : ''}
                </p>
                <p className="text-[11px] text-slate-500">
                  Registrado em {dataHoraBR((at as { created?: string }).created || '')}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <MiniAnexo at={at} />
                <Button size="sm" variant="outline" onClick={() => setProntuarioDe(nomeColab(at))}>
                  Prontuário
                </Button>
                {podeEditarRegistro(at.criado_por) ? (
                  <>
                    <Button size="sm" variant="outline" onClick={() => abrirEditarAt(at)}>
                      Editar
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-red-600"
                      onClick={() => void excluirAtestado(at)}
                    >
                      Excluir
                    </Button>
                  </>
                ) : (
                  <>
                    <Button size="sm" variant="outline" disabled>
                      Editar
                    </Button>
                    <Button size="sm" variant="outline" disabled>
                      Excluir
                    </Button>
                  </>
                )}
                <Button size="sm" variant="outline" onClick={() => setImprimirAt(at)}>
                  Imprimir
                </Button>
              </div>
            </CartaoEquip>
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          {asosFiltradas.length === 0 && (
            <p className="text-sm text-slate-400">Nenhum ASO registrado.</p>
          )}
          {asosFiltradas.map((a) => {
            // aso_validade vem do cadastro (sst_colaborador) — o relation expandido
            // só expõe {id, nome}; busca o colaborador completo na lista carregada.
            const colabId = colabIdDe(a.colaborador)
            const st = statusAsoDe(colabs.find((c) => c.id === colabId)?.aso_validade)
            return (
              <CartaoEquip
                key={a.id}
                className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="font-medium text-white">
                    {nomeColab(a)}{' '}
                    <span className="ml-1 text-xs font-normal text-slate-400">
                      · {a.tipo} · {dataBR(a.dataEmissao)}
                    </span>
                  </p>
                  <p className="text-xs text-slate-400">
                    Dr(a). {a.medico || '—'} {a.crm ? `(${a.crm})` : ''} · válido até{' '}
                    {dataBR(a.validade)} · {a.resultado}
                  </p>
                </div>
                <span className={'rounded px-2 py-0.5 text-xs ' + st.cls}>{st.texto}</span>
              </CartaoEquip>
            )
          })}
        </div>
      )}

      {/* ------- Dialog atestado (novo/editar/ver) ------- */}
      <Dialog open={modoAt !== 'ver'} onOpenChange={(o) => !o && setModoAt('ver')}>
        <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {modoAt === 'novo'
                ? 'Lançar atestado'
                : modoAt === 'editar'
                  ? 'Editar atestado'
                  : 'Atestado'}
            </DialogTitle>
            <DialogDescription>
              {modoAt === 'novo'
                ? 'O anexo (foto ou PDF, máx. 5 MB) é obrigatório para registrar.'
                : 'Altere os dados; pode-se anexar arquivo também em registro antigo.'}
            </DialogDescription>
          </DialogHeader>
          {atEdit && (
            <div className="space-y-3">
              <div>
                <Label htmlFor="at-colab">Colaborador</Label>
                <Select
                  value={colabIdDe(atEdit.colaborador)}
                  onValueChange={(id) => setAtEdit({ ...atEdit, colaborador: id })}
                >
                  <SelectTrigger id="at-colab">
                    <SelectValue placeholder="Selecione o colaborador…" />
                  </SelectTrigger>
                  <SelectContent className="max-h-64">
                    {colabs
                      .slice()
                      .sort((a, b) => a.nome.localeCompare(b.nome))
                      .map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.nome}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
                <p className="mt-1 text-[11px] text-slate-400">
                  Colaborador do cadastro (aba Colaboradores) — vínculo obrigatório.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Data de início</Label>
                  <Input
                    type="date"
                    value={atEdit.inicio || ''}
                    onChange={(e) => setAtEdit({ ...atEdit, inicio: e.target.value })}
                    disabled={modoAt === 'ver'}
                  />
                </div>
                <div>
                  <Label>Data fim</Label>
                  <Input
                    type="date"
                    value={atEdit.fim || ''}
                    onChange={(e) => setAtEdit({ ...atEdit, fim: e.target.value })}
                    disabled={modoAt === 'ver'}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Dias perdidos</Label>
                  <Input
                    type="number"
                    min={0}
                    value={atEdit.diasPerdidos ?? 0}
                    onChange={(e) => setAtEdit({ ...atEdit, diasPerdidos: Number(e.target.value) })}
                    disabled={modoAt === 'ver'}
                  />
                </div>
                <div>
                  <Label>CID</Label>
                  <Input
                    value={atEdit.cid || ''}
                    onChange={(e) => setAtEdit({ ...atEdit, cid: e.target.value })}
                    disabled={modoAt === 'ver'}
                  />
                </div>
              </div>
              <div>
                <Label>Tipo</Label>
                <Select
                  value={atEdit.tipo || 'atestado'}
                  onValueChange={(v) => setAtEdit({ ...atEdit, tipo: v as Atestado['tipo'] })}
                  disabled={modoAt === 'ver'}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="atestado">Atestado</SelectItem>
                    <SelectItem value="afastamento">Afastamento</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center gap-2">
                <Switch
                  checked={!!atEdit.consentimento}
                  onCheckedChange={(v) => setAtEdit({ ...atEdit, consentimento: v })}
                  disabled={modoAt === 'ver'}
                />
                <Label>Colaborador autoriza o registro (LGPD)</Label>
              </div>
              <div>
                <Label>Observações</Label>
                <Textarea
                  value={atEdit.obs || ''}
                  onChange={(e) => setAtEdit({ ...atEdit, obs: e.target.value })}
                  disabled={modoAt === 'ver'}
                  rows={2}
                />
              </div>

              {/* anexo */}
              <div>
                <Label>
                  Anexo do atestado (foto ou PDF, máx. 5 MB){' '}
                  {modoAt === 'novo' ? '— obrigatório' : ''}
                </Label>
                {atEdit.anexo && modoAt !== 'novo' && !anexoNovo && (
                  <div className="mt-1 flex items-center gap-2">
                    <a
                      href={urlAnexoAtestado(atEdit as Atestado) || '#'}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs text-sky-400 underline"
                    >
                      Ver anexo atual
                    </a>
                  </div>
                )}
                {anexoNovo ? (
                  <div className="mt-1 flex items-center gap-2 rounded border border-slate-700 p-2">
                    {anexoPrev ? (
                      <img
                        src={anexoPrev}
                        alt="Prévia do anexo"
                        className="h-16 w-16 rounded object-cover"
                        width={64}
                        height={64}
                      />
                    ) : (
                      <div className="flex h-16 w-16 items-center justify-center rounded bg-slate-800 text-[10px] text-slate-400">
                        PDF
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs text-white">{anexoNovo.name}</p>
                      <p className="text-[11px] text-slate-400">
                        {(anexoNovo.size / 1024 / 1024).toFixed(2)} MB
                      </p>
                    </div>
                    <Button size="sm" variant="outline" onClick={limparAnexo}>
                      Remover
                    </Button>
                  </div>
                ) : (
                  <>
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/heic,application/pdf"
                      onChange={(e) => escolherAnexo(e.target.files?.[0] || null)}
                      className="hidden"
                      aria-label="Anexar foto ou PDF do atestado"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      className="mt-1 w-full"
                      onClick={() => fileRef.current?.click()}
                      disabled={modoAt === 'ver'}
                    >
                      Anexar foto / PDF
                    </Button>
                  </>
                )}
                {modoAt === 'editar' && !atEdit.anexo && !anexoNovo && (
                  <p className="mt-1 text-[11px] text-amber-400">
                    Registro antigo sem anexo — pode receber o arquivo aqui.
                  </p>
                )}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setModoAt('ver')}>
              Cancelar
            </Button>
            <Button onClick={gravarAtestado} disabled={!podeGravarAqui}>
              {modoAt === 'novo' ? 'Registrar atestado' : 'Salvar'}
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setModoAt('ver')
                setImprimirAt(atEdit as Atestado)
              }}
            >
              Imprimir
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ------- Dialog ASO ------- */}
      <Dialog open={modoAso !== 'ver'} onOpenChange={(e) => !e && setModoAso('ver')}>
        <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{modoAso === 'novo' ? 'Novo ASO' : 'Editar ASO'}</DialogTitle>
          </DialogHeader>
          {asoEdit && (
            <div className="space-y-3">
              <div>
                <Label htmlFor="aso-colab">Colaborador</Label>
                <Select
                  value={colabIdDe(asoEdit.colaborador)}
                  onValueChange={(id) => setAsoEdit({ ...asoEdit, colaborador: id })}
                >
                  <SelectTrigger id="aso-colab">
                    <SelectValue placeholder="Selecione o colaborador…" />
                  </SelectTrigger>
                  <SelectContent className="max-h-64">
                    {colabs
                      .slice()
                      .sort((a, b) => a.nome.localeCompare(b.nome))
                      .map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.nome}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
                <p className="mt-1 text-[11px] text-slate-400">
                  Colaborador do cadastro (aba Colaboradores) — vínculo obrigatório.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Tipo</Label>
                  <Select
                    value={asoEdit.tipo || 'periodico'}
                    onValueChange={(v) => setAsoEdit({ ...asoEdit, tipo: v as Aso['tipo'] })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="admissional">Admissional</SelectItem>
                      <SelectItem value="periodico">Periódico</SelectItem>
                      <SelectItem value="retorno">Retorno ao trabalho</SelectItem>
                      <SelectItem value="mudanca_risco">Mudança de risco</SelectItem>
                      <SelectItem value="demissional">Demissional</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Resultado</Label>
                  <Select
                    value={asoEdit.resultado || 'apto'}
                    onValueChange={(v) =>
                      setAsoEdit({ ...asoEdit, resultado: v as Aso['resultado'] })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="apto">Apto</SelectItem>
                      <SelectItem value="apto_com_restricao">Apto com restrição</SelectItem>
                      <SelectItem value="inapto">Inapto</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Data de emissão</Label>
                  <Input
                    type="date"
                    value={asoEdit.dataEmissao || ''}
                    onChange={(e) => setAsoEdit({ ...asoEdit, dataEmissao: e.target.value })}
                  />
                </div>
                <div>
                  <Label>Validade</Label>
                  <Input
                    type="date"
                    value={asoEdit.validade || ''}
                    onChange={(e) => setAsoEdit({ ...asoEdit, validade: e.target.value })}
                  />
                </div>
                <div>
                  <Label>Médico</Label>
                  <Input
                    value={asoEdit.medico || ''}
                    onChange={(e) => setAsoEdit({ ...asoEdit, medico: e.target.value })}
                  />
                </div>
                <div>
                  <Label>CRM</Label>
                  <Input
                    value={asoEdit.crm || ''}
                    onChange={(e) => setAsoEdit({ ...asoEdit, crm: e.target.value })}
                  />
                </div>
              </div>
              <div>
                <Label>Observações</Label>
                <Textarea
                  value={asoEdit.obs || ''}
                  onChange={(e) => setAsoEdit({ ...asoEdit, obs: e.target.value })}
                  rows={2}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setModoAso('ver')}>
              Cancelar
            </Button>
            <Button onClick={gravarAso} disabled={!podeGravarAqui}>
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ------- Prontuário ------- */}
      <Dialog open={!!prontuarioDe} onOpenChange={(o) => !o && setProntuarioDe(null)}>
        <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Prontuário — {prontuarioDe}</DialogTitle>
          </DialogHeader>
          {prontuario && (
            <div className="space-y-4">
              <div>
                <h4 className="mb-1 text-sm font-semibold text-white">ASOs</h4>
                {prontuario.asos.length === 0 && (
                  <p className="text-xs text-slate-400">Nenhum ASO.</p>
                )}
                {prontuario.asos.map((a) => (
                  <p key={a.id} className="text-xs text-slate-300">
                    {a.tipo} · emitido em {dataBR(a.dataEmissao)} · válido até {dataBR(a.validade)}{' '}
                    · {a.resultado}
                  </p>
                ))}
              </div>
              <div>
                <h4 className="mb-1 text-sm font-semibold text-white">Atestados</h4>
                {prontuario.atestados.length === 0 && (
                  <p className="text-xs text-slate-400">Nenhum atestado.</p>
                )}
                {prontuario.atestados.map((at) => {
                  const url = urlAnexoAtestado(at)
                  const ehPdf = !!at.anexo && at.anexo.toLowerCase().endsWith('.pdf')
                  return (
                    <div key={at.id} className="mb-2 rounded border border-slate-700 p-2">
                      <p className="text-xs text-slate-200">
                        {at.tipo === 'afastamento' ? 'Afastamento' : 'Atestado'} ·{' '}
                        {dataBR(at.inicio)}
                        {at.fim && at.fim !== at.inicio ? ` a ${dataBR(at.fim)}` : ''} ·{' '}
                        {at.diasPerdidos ? `${at.diasPerdidos} dia(s)` : '0 dia'}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Registrado em {dataHoraBR((at as { created?: string }).created || '')}
                      </p>
                      {url ? (
                        <div className="mt-1 flex items-center gap-2">
                          {!ehPdf && (
                            <img
                              src={url}
                              alt={'Anexo de ' + nomeColab(at)}
                              className="h-14 w-14 rounded object-cover"
                              width={56}
                              height={56}
                            />
                          )}
                          <a
                            href={url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-xs text-sky-400 underline"
                          >
                            Abrir anexo
                          </a>
                        </div>
                      ) : (
                        <span className="mt-1 inline-block rounded bg-slate-200 px-1.5 py-0.5 text-[10px] text-slate-600">
                          Sem anexo
                        </span>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setProntuarioDe(null)}>
              Fechar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ------- Impressão da ficha de atestado (fora dos diálogos) ------- */}
      <ImpressaoAtestado at={imprimirAt} onFechar={() => setImprimirAt(null)} />
    </div>
  )
}

/** Modal de impressão da ficha do atestado — folha A4 clara com a logo da Planner. */
function ImpressaoAtestado({ at, onFechar }: { at: Atestado | null; onFechar: () => void }) {
  if (!at) return null
  const urlAnexo = urlAnexoAtestado(at)
  const ehPdf = !!at.anexo && at.anexo.toLowerCase().endsWith('.pdf')
  return (
    <Dialog open={!!at} onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Imprimir ficha de atestado</DialogTitle>
        </DialogHeader>
        <div
          id="folha-atestado"
          className="rounded-md border border-slate-300 bg-white p-4 text-slate-900"
        >
          <style>{`
            @media print {
              body * { visibility: hidden; }
              #folha-atestado, #folha-atestado * { visibility: visible; }
              #folha-atestado {
                position: absolute;
                inset: 0 auto auto 0;
                width: 100%;
                padding: 8mm;
                background: #fff !important;
                color: #0f172a !important;
                -webkit-print-color-adjust: exact;
                print-color-adjust: exact;
              }
              nav, aside { display: none !important; }
            }
          `}</style>
          <CabecalhoImpressao titulo="Ficha de atestado" subtitulo={nomeColab(at)} />
          <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-[11px]">
            <p>
              <strong>Colaborador:</strong> {nomeColab(at)}
            </p>
            <p>
              <strong>Tipo:</strong> {at.tipo === 'afastamento' ? 'Afastamento' : 'Atestado'}
            </p>
            <p>
              <strong>Início:</strong> {dataBR(at.inicio)}
            </p>
            <p>
              <strong>Fim:</strong> {dataBR(at.fim)}
            </p>
            <p>
              <strong>Dias perdidos:</strong> {at.diasPerdidos || 0}
            </p>
            <p>
              <strong>CID:</strong> {at.cid || '—'}
            </p>
            <p>
              <strong>Consentimento (LGPD):</strong> {at.consentimento ? 'Sim' : 'Não'}
            </p>
            <p>
              <strong>Registrado em:</strong>{' '}
              {dataHoraBR((at as { created?: string }).created || '')}
            </p>
          </div>
          {at.obs && (
            <p className="mt-2 text-[11px]">
              <strong>Obs.:</strong> {at.obs}
            </p>
          )}
          <p className="mt-2 text-[11px]">
            <strong>Anexo:</strong>{' '}
            {urlAnexo
              ? ehPdf
                ? 'PDF anexado ao registro (disponível no sistema)'
                : 'Foto anexada ao registro (disponível no sistema)'
              : 'Sem anexo'}
          </p>
          {urlAnexo && !ehPdf && (
            <img
              src={urlAnexo}
              alt={'Anexo do atestado de ' + nomeColab(at)}
              className="mt-2 max-h-40 w-auto max-w-full rounded border border-slate-300"
            />
          )}
          <p className="mt-3 text-[8px] text-slate-400">
            Documento controlado pelo PCMSO · Construtora Planner Engenharia · Emitido em{' '}
            {dataHoraBR(new Date().toISOString())}
          </p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onFechar}>
            Fechar
          </Button>
          <Button onClick={() => window.print()}>Imprimir</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
