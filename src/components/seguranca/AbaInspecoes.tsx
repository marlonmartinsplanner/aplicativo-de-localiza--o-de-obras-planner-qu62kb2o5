// Aba Inspeções de Canteiro — Fase 2 SST: checklist por área do canteiro,
// itens com Atende SIM/NÃO/N.A. + observação; item NÃO gera não conformidade
// com foto (comprimida ~200 KB), prazo e responsável; verificação de eficácia
// posterior (verificado_em/verificado_por). Itens gravados via JSON.stringify.

import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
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
import { listarObras } from '@/services/obras'
import type { Obra } from '@/types'
import { hojeISO, dataBR } from '@/services/seguranca2'
import { dataHoraBR } from '@/services/seguranca'
import {
  atualizarInspecaoCanteiro,
  criarInspecaoCanteiro,
  itensInspecaoDe,
  listarInspecoesCanteiro,
} from '@/services/seguranca2'
import type { AreaCanteiro, InspecaoCanteiro, ItemInspecaoCanteiro } from '@/types/seguranca2'
import { AREAS_CANTEIRO } from '@/types/seguranca2'
import { CabecalhoSst } from './CabecalhoSst'
// eslint-disable-next-line @typescript-eslint/no-unused-vars
import { CartaoEquip as CartaoSst, Rotulo as RotuloSst, inputCls as inputSst } from './uiSst'
const ALVO_FOTO_BYTES = 200 * 1024 // ~200 KB por foto (padrão das abas SST)

function comprimirFoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      const maxLado = 1280
      const escala = Math.min(1, maxLado / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = Math.round(img.width * escala)
      c.height = Math.round(img.height * escala)
      c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(url)
      let qualidade = 0.7
      let dado = c.toDataURL('image/jpeg', qualidade)
      while (dado.length > ALVO_FOTO_BYTES * 1.37 && qualidade > 0.3) {
        qualidade -= 0.1
        dado = c.toDataURL('image/jpeg', qualidade)
      }
      resolve(dado)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Falha ao ler a imagem'))
    }
    img.src = url
  })
}

type Atende = 'SIM' | 'NÃO' | 'NA'

interface ItemForm extends ItemInspecaoCanteiro {
  descricao: string
  conforme: boolean
  atende: Atende
  obs: string
  prazo: string
  responsavel: string
  foto?: string
  verificado_em?: string
  verificado_por?: string
}

/** Itens padrão de cada área do canteiro (FOR-SST-08). */
const ITENS_POR_AREA: Record<AreaCanteiro, string[]> = {
  'Áreas de vivência (NR-24)': [
    'Alojamento limpo, ventilado e com densidade adequada',
    'Vestuários e refeitório em condições de higiene',
    'Instalações sanitárias limpas e supridas',
    'Cozinha e lavanderia em conformidade',
  ],
  'Proteções coletivas': [
    'Guarda-corpo e rodapé contínuos nas periferias',
    'Gaiolas de proteção em aberturas de piso',
    'Sinalização e isolamento das áreas de risco',
    'Placas de alerta legíveis e posicionadas',
  ],
  Andaimes: [
    'Plataformas de trabalho com pranchas completas e travadas',
    'Guarda-corpo e rodapé instalados em toda a extensão',
    'Acesso seguro (escada interna) e ancoragens integrais',
    'Base apoiada, prumo e contraventamento corretos',
  ],
  Escadas: [
    'Escadas fixas com gaiola quando exigido',
    'Escadas de mão amarradas e sem degraus soltos',
    'Inclinação adequada e apoios firmes',
    'Extensão acima do patamar de desembarque',
  ],
  Escavações: [
    'Taludes/escoramento conforme profundidade',
    'Barreira de proteção a pelo menos 1 m da borda',
    'Escadas de acesso a cada trecho aberto',
    'Solo inspecionado após chuvas',
  ],
  'Instalações elétricas provisórias': [
    'Quadros de distribuição com trava e identificação',
    'DR e aterramento funcionando',
    'Cabos íntegros, sem emendas expostas',
    'Proteção mecânica de cabos em tráfego',
  ],
  'Combate a incêndio': [
    'Extintores desobstruídos, lacrados e no prazo',
    'Acesso às hidrantes livre e sinalizado',
    'Cuidados com pontos de fogo/ solda',
    'Brigada e contatos de emergência afixados',
  ],
}

function itensPadraoDaArea(area: AreaCanteiro): ItemForm[] {
  return ITENS_POR_AREA[area].map((descricao) => ({
    descricao,
    conforme: true,
    atende: 'SIM' as Atende,
    obs: '',
    prazo: '',
    responsavel: '',
  }))
}

const SeloAtende = ({ atende }: { atende: Atende }) =>
  atende === 'SIM' ? (
    <Badge className="border-green-300 bg-green-100 text-green-800">Atende</Badge>
  ) : atende === 'NÃO' ? (
    <Badge className="border-red-300 bg-red-100 text-red-800">Não atende</Badge>
  ) : (
    <Badge className="border-slate-300 bg-slate-100 text-slate-700">N.A.</Badge>
  )

export default function AbaInspecoes({
  idAbrir,
  aoConsumirAbrir,
}: {
  idAbrir?: string
  aoConsumirAbrir?: () => void
}) {
  const [obras, setObras] = useState<Obra[]>([])
  const [inspecoes, setInspecoes] = useState<InspecaoCanteiro[]>([])
  const [carregando, setCarregando] = useState(true)

  const [filtroObra, setFiltroObra] = useState('all')

  // ----- modal nova inspeção
  const [modalNova, setModalNova] = useState(false)
  const [obraId, setObraId] = useState('')
  const [data, setData] = useState(hojeISO())
  const [inspetor, setInspetor] = useState('')
  const [area, setArea] = useState<AreaCanteiro>('Proteções coletivas')
  const [itens, setItens] = useState<ItemForm[]>(() => itensPadraoDaArea('Proteções coletivas'))

  // ----- modal detalhes + verificação de eficácia
  const [detalhe, setDetalhe] = useState<InspecaoCanteiro | null>(null)
  const [verifIdx, setVerifIdx] = useState<number | null>(null)
  const [verifEm, setVerifEm] = useState(hojeISO())
  const [verifPor, setVerifPor] = useState('')

  // ----- impressão
  const [imprimir, setImprimir] = useState<InspecaoCanteiro | null>(null)

  const carregar = useCallback(async () => {
    setCarregando(true)
    try {
      const [o, insp] = await Promise.all([listarObras(), listarInspecoesCanteiro()])
      setObras(o)
      setInspecoes(insp)
      if (idAbrir) {
        const alvo = insp.find((x) => x.id === idAbrir)
        if (alvo) setDetalhe(alvo)
        aoConsumirAbrir?.()
      }
    } catch (e) {
      toast({
        title: 'Erro ao carregar inspeções',
        description: String((e as Error).message),
        variant: 'destructive',
      })
    } finally {
      setCarregando(false)
    }
  }, [idAbrir, aoConsumirAbrir])

  useEffect(() => {
    void carregar()
  }, [carregar])

  const filtradas = useMemo(
    () =>
      inspecoes.filter(
        (i) =>
          filtroObra === 'all' || (typeof i.obra === 'object' ? i.obra?.id : i.obra) === filtroObra,
      ),
    [inspecoes, filtroObra],
  )

  const nomeObra = (v: InspecaoCanteiro['obra']) =>
    typeof v === 'object'
      ? v?.nome || '—'
      : (v && obras.find((o) => o.id === v)?.nome) || (v && v === filtroObra ? '—' : '') || '—'

  function abrirModalNova() {
    setObraId('')
    setData(hojeISO())
    setInspetor('')
    setArea('Proteções coletivas')
    setItens(itensPadraoDaArea('Proteções coletivas'))
    setModalNova(true)
  }

  function trocarArea(a: string) {
    const aa = a as AreaCanteiro
    setArea(aa)
    setItens(itensPadraoDaArea(aa))
  }

  function editarItem(idx: number, patch: Partial<ItemForm>) {
    setItens((xs) => xs.map((x, j) => (j === idx ? { ...x, ...patch } : x)))
  }

  async function fotoNaoAtende(file: File, idx: number) {
    try {
      const dataUrl = await comprimirFoto(file)
      editarItem(idx, { foto: dataUrl })
      toast({ title: 'Foto da não conformidade anexada' })
    } catch {
      toast({ title: 'Não foi possível anexar a foto', variant: 'destructive' })
    }
  }

  async function salvar() {
    if (!obraId || !inspetor.trim()) {
      toast({ title: 'Preencha obra e inspetor', variant: 'destructive' })
      return
    }
    const naoAtendem = itens.filter((x) => x.atende === 'NÃO')
    const faltantes = naoAtendem.filter((x) => !x.prazo || !x.responsavel.trim())
    if (faltantes.length > 0) {
      toast({
        title: 'Não conformidade exige prazo e responsável',
        description: `${faltantes.length} item(ns) marcado(s) NÃO sem prazo/responsável.`,
        variant: 'destructive',
      })
      return
    }
    const itensJson: ItemInspecaoCanteiro[] = itens.map((x) => ({
      descricao: x.descricao,
      conforme: x.atende === 'SIM',
      obs: x.obs || undefined,
      ...(x.atende === 'NÃO'
        ? { prazo: x.prazo, responsavel: x.responsavel.trim(), foto: x.foto || undefined }
        : {}),
    }))
    try {
      await criarInspecaoCanteiro({
        obra: obraId,
        data: data || hojeISO(),
        area,
        inspetor: inspetor.trim(),
        itens: JSON.stringify(itensJson),
        conforme: naoAtendem.length === 0,
        fotos: itensJson.filter((x) => x.foto).map((x) => x.foto as string),
      })
      toast({ title: 'Inspeção registrada', description: `Área: ${area}.` })
      setModalNova(false)
      void carregar()
    } catch (e) {
      toast({
        title: 'Erro ao salvar inspeção',
        description: String((e as Error).message),
        variant: 'destructive',
      })
    }
  }

  async function salvarVerificacao() {
    if (detalhe === null || verifIdx === null) return
    if (!verifEm || !verifPor.trim()) {
      toast({ title: 'Preencha data e responsável da verificação', variant: 'destructive' })
      return
    }
    const lista = itensInspecaoDe(detalhe)
    if (!lista[verifIdx]) return
    const novo = lista.map((x, j) =>
      j === verifIdx ? { ...x, verificado_em: verifEm, verificado_por: verifPor.trim() } : x,
    )
    try {
      await atualizarInspecaoCanteiro(detalhe.id, { itens: JSON.stringify(novo) })
      toast({ title: 'Verificação de eficácia registrada' })
      setVerifIdx(null)
      setVerifPor('')
      setDetalhe(null)
      void carregar()
    } catch (e) {
      toast({
        title: 'Erro ao registrar verificação',
        description: String((e as Error).message),
        variant: 'destructive',
      })
    }
  }

  if (carregando) {
    return <p className="text-sm text-slate-600">Carregando inspeções…</p>
  }

  return (
    <div className="space-y-4">
      <CabecalhoSst
        codigo="FOR-SST-08"
        revisao="rev.00"
        titulo="Inspeção de Canteiro"
        subtitulo="Checklist por área · não conformidade com foto, prazo e responsável · verificação de eficácia"
      />

      <div className="flex flex-wrap items-center gap-2">
        <Button className="bg-emerald-700 hover:bg-emerald-600" onClick={abrirModalNova}>
          Nova inspeção
        </Button>
        <div className="ml-auto">
          <Select value={filtroObra} onValueChange={setFiltroObra}>
            <SelectTrigger className={cn(inputSst, 'w-56')}>
              <SelectValue placeholder="Todas as obras" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas as obras</SelectItem>
              {obras.map((o) => (
                <SelectItem key={o.id} value={o.id}>
                  {o.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <CartaoSst titulo={`Inspeções registradas (${filtradas.length})`}>
        {filtradas.length === 0 ? (
          <p className="text-sm text-slate-500">Nenhuma inspeção registrada ainda.</p>
        ) : (
          <div className="space-y-2">
            {filtradas.map((i) => {
              const its = itensInspecaoDe(i)
              const nc = its.filter((x) => !x.conforme)
              const pendentes = nc.filter((x) => !x.verificado_em)
              return (
                <div key={i.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-slate-800">{i.area}</span>
                    {i.conforme ? (
                      <Badge className="border-green-300 bg-green-100 text-green-800">
                        Conforme
                      </Badge>
                    ) : (
                      <Badge className="border-red-300 bg-red-100 text-red-800">
                        {nc.length} não conformidade(s)
                      </Badge>
                    )}
                    {pendentes.length > 0 && (
                      <Badge className="border-amber-300 bg-amber-100 text-amber-800">
                        {pendentes.length} sem verificação de eficácia
                      </Badge>
                    )}
                    <span className="ml-auto text-xs text-slate-500">
                      {nomeObra(i.obra)} · {dataBR(i.data)} · inspetor {i.inspetor}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" onClick={() => setDetalhe(i)}>
                      Detalhes
                    </Button>
                    {nc.some((x) => !x.verificado_em) && (
                      <Button
                        size="sm"
                        className="bg-sky-700 hover:bg-sky-600"
                        onClick={() => {
                          setDetalhe(i)
                          const idx = its.findIndex((x) => !x.conforme && !x.verificado_em)
                          setVerifIdx(idx)
                          setVerifEm(hojeISO())
                          setVerifPor('')
                        }}
                      >
                        Verificar eficácia
                      </Button>
                    )}
                    <Button size="sm" variant="outline" onClick={() => setImprimir(i)}>
                      Imprimir
                    </Button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </CartaoSst>

      {/* -------- modal nova inspeção -------- */}
      <Dialog open={modalNova} onOpenChange={setModalNova}>
        <DialogContent className="max-h-[90dvh] max-w-3xl overflow-y-auto border-slate-200 bg-white">
          <DialogHeader>
            <DialogTitle>Nova inspeção de canteiro</DialogTitle>
            <DialogDescription>
              Marque Atende para cada item — item NÃO exige foto, prazo e responsável.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <RotuloSst htmlFor="insp-obra">Obra *</RotuloSst>
                <Select value={obraId} onValueChange={setObraId}>
                  <SelectTrigger id="insp-obra" className={inputSst}>
                    <SelectValue placeholder="Selecione…" />
                  </SelectTrigger>
                  <SelectContent>
                    {obras.map((o) => (
                      <SelectItem key={o.id} value={o.id}>
                        {o.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <RotuloSst htmlFor="insp-data">Data *</RotuloSst>
                <Input
                  id="insp-data"
                  type="date"
                  className={inputSst}
                  value={data}
                  onChange={(e) => setData(e.target.value)}
                />
              </div>
              <div>
                <RotuloSst htmlFor="insp-inspetor">Inspetor *</RotuloSst>
                <Input
                  id="insp-inspetor"
                  className={inputSst}
                  value={inspetor}
                  onChange={(e) => setInspetor(e.target.value)}
                />
              </div>
              <div>
                <RotuloSst htmlFor="insp-area">Área do canteiro *</RotuloSst>
                <Select value={area} onValueChange={trocarArea}>
                  <SelectTrigger id="insp-area" className={inputSst}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {AREAS_CANTEIRO.map((a) => (
                      <SelectItem key={a} value={a}>
                        {a}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* itens por área */}
            <div>
              <RotuloSst>Itens da área — {area}</RotuloSst>
              <div className="space-y-3">
                {itens.map((it, idx) => (
                  <div
                    key={idx}
                    className={cn(
                      'rounded-lg border p-3',
                      it.atende === 'NÃO'
                        ? 'border-red-300 bg-red-50'
                        : 'border-slate-200 bg-white',
                    )}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <Label
                        htmlFor={`it-${idx}`}
                        className="flex-1 text-sm font-medium text-slate-800"
                      >
                        {it.descricao}
                      </Label>
                      <div className="flex items-center gap-1">
                        {(['SIM', 'NÃO', 'NA'] as Atende[]).map((op) => (
                          <label
                            key={op}
                            className={cn(
                              'cursor-pointer rounded-full border px-2 py-0.5 text-[11px] font-semibold',
                              it.atende === op
                                ? op === 'SIM'
                                  ? 'border-green-500 bg-green-100 text-green-800'
                                  : op === 'NÃO'
                                    ? 'border-red-500 bg-red-100 text-red-800'
                                    : 'border-slate-400 bg-slate-100 text-slate-700'
                                : 'border-slate-200 text-slate-500',
                            )}
                          >
                            <input
                              type="radio"
                              id={op === 'SIM' ? `it-${idx}` : undefined}
                              name={`it-${idx}-atende`}
                              className="sr-only"
                              checked={it.atende === op}
                              onChange={() => editarItem(idx, { atende: op })}
                            />
                            {op === 'NA' ? 'N.A.' : op}
                          </label>
                        ))}
                      </div>
                    </div>
                    <Textarea
                      aria-label={`Observação do item ${it.descricao}`}
                      placeholder="Observação…"
                      className={cn(inputSst, 'mt-2')}
                      rows={1}
                      value={it.obs}
                      onChange={(e) => editarItem(idx, { obs: e.target.value })}
                    />
                    {it.atende === 'NÃO' && (
                      <div className="mt-2 grid gap-2 md:grid-cols-2">
                        <div>
                          <RotuloSst htmlFor={`it-${idx}-prazo`}>Prazo *</RotuloSst>
                          <Input
                            id={`it-${idx}-prazo`}
                            type="date"
                            className={inputSst}
                            value={it.prazo}
                            onChange={(e) => editarItem(idx, { prazo: e.target.value })}
                          />
                        </div>
                        <div>
                          <RotuloSst htmlFor={`it-${idx}-resp`}>Responsável *</RotuloSst>
                          <Input
                            id={`it-${idx}-resp`}
                            className={inputSst}
                            value={it.responsavel}
                            onChange={(e) => editarItem(idx, { responsavel: e.target.value })}
                          />
                        </div>
                        <div className="md:col-span-2">
                          <RotuloSst htmlFor={`it-${idx}-foto`}>
                            Foto da não conformidade *
                          </RotuloSst>
                          <Input
                            id={`it-${idx}-foto`}
                            type="file"
                            accept="image/*"
                            className={inputSst}
                            onChange={(e) => {
                              const f = e.target.files?.[0]
                              if (f) void fotoNaoAtende(f, idx)
                            }}
                          />
                          {it.foto && (
                            <img
                              src={it.foto}
                              alt={`Foto da não conformidade: ${it.descricao}`}
                              width={80}
                              height={60}
                              className="mt-1 h-16 w-24 rounded border border-slate-300 object-cover"
                            />
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setModalNova(false)}>
              Cancelar
            </Button>
            <Button className="bg-emerald-700 hover:bg-emerald-600" onClick={() => void salvar()}>
              Registrar inspeção
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* -------- modal detalhes + verificação de eficácia -------- */}
      <Dialog open={!!detalhe} onOpenChange={(v) => !v && setDetalhe(null)}>
        <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto border-slate-200 bg-white">
          <DialogHeader>
            <DialogTitle>{detalhe?.area}</DialogTitle>
            <DialogDescription>
              {detalhe
                ? `${nomeObra(detalhe.obra)} · ${dataBR(detalhe.data)} · ${detalhe.inspetor}`
                : ''}
            </DialogDescription>
          </DialogHeader>
          {detalhe && (
            <div className="space-y-3">
              {itensInspecaoDe(detalhe).length === 0 && (
                <p className="text-sm text-slate-500">Sem itens gravados.</p>
              )}
              {itensInspecaoDe(detalhe).map((it, idx) => (
                <div
                  key={idx}
                  className={cn(
                    'rounded-lg border p-3',
                    it.conforme ? 'border-slate-200 bg-white' : 'border-red-300 bg-red-50',
                  )}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="flex-1 text-sm font-medium text-slate-800">
                      {it.descricao}
                    </span>
                    <SeloAtende atende={it.conforme ? 'SIM' : 'NÃO'} />
                  </div>
                  {it.obs && <p className="mt-1 text-xs text-slate-600">{it.obs}</p>}
                  {!it.conforme && (
                    <div className="mt-2 space-y-1 text-xs text-slate-700">
                      <p>
                        <strong>Prazo:</strong> {it.prazo ? dataBR(it.prazo) : '—'} ·{' '}
                        <strong>Responsável:</strong> {it.responsavel || '—'}
                      </p>
                      {it.foto && (
                        <img
                          src={it.foto}
                          alt={`Foto da não conformidade: ${it.descricao}`}
                          width={200}
                          height={150}
                          className="h-32 w-auto max-w-xs rounded border border-slate-300 object-cover"
                        />
                      )}
                      {it.verificado_em ? (
                        <p className="text-green-700">
                          Eficácia verificada em {dataBR(it.verificado_em)} por {it.verificado_por}
                        </p>
                      ) : (
                        <p className="text-amber-700">Sem verificação de eficácia.</p>
                      )}
                    </div>
                  )}
                </div>
              ))}
              {verifIdx !== null && itensInspecaoDe(detalhe)[verifIdx] && (
                <div className="rounded-lg border border-sky-300 bg-sky-50 p-3">
                  <p className="text-sm font-semibold text-slate-800">
                    Verificação de eficácia — {itensInspecaoDe(detalhe)[verifIdx].descricao}
                  </p>
                  <div className="mt-2 grid gap-2 md:grid-cols-2">
                    <div>
                      <RotuloSst htmlFor="verif-em">Verificado em *</RotuloSst>
                      <Input
                        id="verif-em"
                        type="date"
                        className={inputSst}
                        value={verifEm}
                        onChange={(e) => setVerifEm(e.target.value)}
                      />
                    </div>
                    <div>
                      <RotuloSst htmlFor="verif-por">Verificado por *</RotuloSst>
                      <Input
                        id="verif-por"
                        className={inputSst}
                        value={verifPor}
                        onChange={(e) => setVerifPor(e.target.value)}
                      />
                    </div>
                  </div>
                  <Button
                    className="mt-2 bg-sky-700 hover:bg-sky-600"
                    onClick={() => void salvarVerificacao()}
                  >
                    Confirmar verificação
                  </Button>
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDetalhe(null)}>
              Voltar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* -------- impressão -------- */}
      <Dialog open={!!imprimir} onOpenChange={(v) => !v && setImprimir(null)}>
        <DialogContent className="max-w-3xl border-slate-200 bg-white">
          <DialogHeader>
            <DialogTitle>Imprimir inspeção</DialogTitle>
            <DialogDescription>FOR-SST-08 rev.00</DialogDescription>
          </DialogHeader>
          {imprimir && (
            <div className="mx-auto w-full max-w-[210mm] bg-white p-6 text-slate-900">
              <div className="flex items-stretch border-2 border-slate-800">
                <div className="flex w-1/3 flex-col justify-center border-r-2 border-slate-800 px-3 py-2">
                  <span className="text-sm font-bold tracking-wide">PLANNER</span>
                  <span className="text-[10px] font-semibold text-slate-600">
                    Construtora Planner Engenharia
                  </span>
                </div>
                <div className="flex flex-1 flex-col justify-center px-3 py-2">
                  <span className="text-sm font-bold">Inspeção de Canteiro — {imprimir.area}</span>
                  <span className="text-[10px] text-slate-600">
                    {nomeObra(imprimir.obra)} · {dataBR(imprimir.data)} · inspetor{' '}
                    {imprimir.inspetor}
                  </span>
                </div>
                <div className="flex w-32 flex-col justify-center border-l-2 border-slate-800 px-3 py-2 text-[10px]">
                  <span className="font-bold">FOR-SST-08</span>
                  <span>rev.00</span>
                </div>
              </div>
              <table className="mt-3 w-full border-collapse text-[10px]">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="border border-slate-300 px-1 py-0.5 text-left">Item</th>
                    <th className="border border-slate-300 px-1 py-0.5 text-left">Atende</th>
                    <th className="border border-slate-300 px-1 py-0.5 text-left">Observação</th>
                    <th className="border border-slate-300 px-1 py-0.5 text-left">
                      Não conformidade (prazo · resp. · eficácia)
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {itensInspecaoDe(imprimir).map((it, idx) => (
                    <tr key={idx}>
                      <td className="border border-slate-300 px-1 py-0.5">{it.descricao}</td>
                      <td className="border border-slate-300 px-1 py-0.5">
                        {it.conforme ? 'SIM' : 'NÃO'}
                      </td>
                      <td className="border border-slate-300 px-1 py-0.5">{it.obs || '—'}</td>
                      <td className="border border-slate-300 px-1 py-0.5">
                        {it.conforme
                          ? '—'
                          : `prazo ${dataBR(it.prazo)} · ${it.responsavel || '—'} · ${
                              it.verificado_em
                                ? `verificado ${dataBR(it.verificado_em)} por ${it.verificado_por}`
                                : 'sem verificação'
                            }`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-3 text-[8px] text-slate-400">
                FOR-SST-08 rev.00 · Documento controlado pelo PGR da Construtora Planner Engenharia
                · Emitida em {dataHoraBR(imprimir.created)}
              </p>
            </div>
          )}
          <DialogFooter>
            <Button className="bg-sky-700 hover:bg-sky-600" onClick={() => window.print()}>
              Imprimir
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
