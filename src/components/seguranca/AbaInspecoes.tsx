// Aba Inspeções de Canteiro — Fase 2 SST (FOR-SST-08 rev.00): checklist por
// ÁREA do catálogo SST-001..SST-288 (lançamento por combobox com busca),
// itens com Atende SIM/NÃO/N.A. + observação; item NÃO gera não conformidade
// com ORIGEM da falha (OFS-01..OFS-20, sem texto livre), foto (~200 KB), prazo
// e responsável; verificação de eficácia posterior. Itens gravados via
// JSON.stringify na coleção sst_inspecao_canteiro.
// Alçadas (padrão AbaPt/AbaOs): gravar exige podeGravar(nivel('Segurança'));
// alterar registro existente — verificação de eficácia — só o criador, papel
// Segurança/RH ou masters Marlon/Carla (ehMaster).

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Plus, Upload } from 'lucide-react'
import { toast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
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
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { listarObras } from '@/services/obras'
import type { Obra } from '@/types'
import { useAuth } from '@/contexts/AuthContext'
import { useAlcadas } from '@/contexts/AlcadasContext'
import { podeGravar, ehMaster } from '@/lib/alcadas'
import type { Usuario } from '@/types'
import { hojeISO, dataBR } from '@/services/seguranca2'
import { dataHoraBR } from '@/services/seguranca'
import {
  atualizarInspecaoCanteiro,
  criarInspecaoCanteiro,
  itensInspecaoDe,
  listarInspecoesCanteiro,
} from '@/services/seguranca2'
import {
  listarItensCatalogoSst,
  listarOrigensCatalogoSst,
  type ItemCatalogoSst,
  type OrigemCatalogoSst,
} from '@/services/catalogoSst'
import type { InspecaoCanteiro } from '@/types/seguranca2'
import { CabecalhoSst } from './CabecalhoSst'
import { CartaoEquip as CartaoSst, inputCls as inputSst } from './uiSst'
import ComboboxItemSst from './ComboboxItemSst'
import ComboboxOrigemSst from './ComboboxOrigemSst'
import DialogItemAvulsoSst from './DialogItemAvulsoSst'
import { criarItemAvulsoCatalogoSst, type DadosItemAvulsoSst } from '@/services/catalogoSst'
import DialogImportacaoCatalogoFvs from '@/components/qualidade/DialogImportacaoCatalogoFvs'
import {
  agruparPorArea,
  areaNormalizada,
  CabecaArea,
  LinhaItemChecklist,
  type Atende,
  type ItemChecklistArea,
} from './ChecklistPorArea'
import { ImpressaoInspecao } from './ImpressaoInspecao'
import { AssinaturaRisco } from '@/components/AssinaturaRisco'
import { ImagemAssinaturaImpressa } from '@/components/ImagemAssinaturaImpressa'
import { MODELOS_INSPECAO_SST, type ItemModeloInspecaoSst } from '@/utils/modelosInspecaoSeguranca'
import { Wrench } from 'lucide-react'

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

interface ItemForm {
  cat: ItemCatalogoSst
  atende: Atende
  obs: string
  prazo: string
  responsavel: string
  origemId: string
  foto?: string
  verificado_em?: string
  verificado_por?: string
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
  const { usuario } = useAuth() as { usuario?: (Usuario & { papel?: string }) | null }
  const { nivel } = useAlcadas()
  // Alçadas (mesma regra da AbaPt/AbaOs): gravar exige EDITAR/MODIFICAR na aba
  // Segurança (podeGravar); alterar registro existente — verificação de
  // eficácia — só pelo criador, papel Segurança/RH ou master (Marlon/Carla via
  // ehMaster). Regra permanente do projeto.
  const podeSalvarAba = podeGravar(nivel('Segurança'))
  const podeEditarRegistro = (criadoPor?: string) => {
    if (!usuario || !podeSalvarAba) return false
    if (ehMaster(usuario.email)) return true
    if (usuario.papel === 'Segurança' || usuario.papel === 'RH') return true
    const eu = usuario.name || ''
    return !!criadoPor && (criadoPor === eu || criadoPor === usuario.email)
  }

  const [obras, setObras] = useState<Obra[]>([])
  const [inspecoes, setInspecoes] = useState<InspecaoCanteiro[]>([])
  const [itensCatalogo, setItensCatalogo] = useState<ItemCatalogoSst[]>([])
  const [origensCatalogo, setOrigensCatalogo] = useState<OrigemCatalogoSst[]>([])
  const [carregando, setCarregando] = useState(true)

  const [filtroObra, setFiltroObra] = useState('all')

  // ----- modal nova inspeção
  const [modalNova, setModalNova] = useState(false)
  const [obraId, setObraId] = useState('')
  const [data, setData] = useState(hojeISO())
  const [inspetor, setInspetor] = useState('')
  const [modeloId, setModeloId] = useState('')
  const [itens, setItens] = useState<ItemForm[]>([])

  // ----- modal detalhes + verificação de eficácia
  const [detalhe, setDetalhe] = useState<InspecaoCanteiro | null>(null)
  const [verifIdx, setVerifIdx] = useState<number | null>(null)
  const [verifEm, setVerifEm] = useState(hojeISO())
  const [verifPor, setVerifPor] = useState('')

  // ----- impressão
  const [imprimir, setImprimir] = useState<InspecaoCanteiro | null>(null)

  const [importarAberto, setImportarAberto] = useState(false)

  const carregar = useCallback(async () => {
    setCarregando(true)
    try {
      const [o, insp, catIt, catOf] = await Promise.all([
        listarObras(),
        listarInspecoesCanteiro(),
        listarItensCatalogoSst(),
        listarOrigensCatalogoSst(),
      ])
      setObras(o)
      setInspecoes(insp)
      setItensCatalogo(catIt)
      setOrigensCatalogo(catOf)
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

  // Agrupamento por área memoizado no TOPO do componente (rules-of-hooks):
  // agruparPorArea é função pura e nunca é chamada dentro de JSX condicional.
  const itensAgrupadosPorArea = useMemo(
    () => agruparPorArea(itens.map((x) => ({ itemCatalogo: x.cat, atende: x.atende }))),
    [itens],
  )
  const itemPorId = useMemo(() => new Map(itensCatalogo.map((i) => [i.id, i])), [itensCatalogo])
  const origemPorId = useMemo(
    () => new Map(origensCatalogo.map((o) => [o.id, o])),
    [origensCatalogo],
  )
  const codigoNoCatalogo = useMemo(
    () => new Set(itensCatalogo.map((i) => i.codigo)),
    [itensCatalogo],
  )
  const areasCatalogo = useMemo(
    () =>
      [...new Set(itensCatalogo.map((i) => areaNormalizada(i.area)))]
        .filter((a) => a !== '—')
        .sort(),
    [itensCatalogo],
  )

  function abrirModalNova() {
    setObraId('')
    setData(hojeISO())
    setInspetor('')
    setModeloId('')
    setItens([])
    setModalNova(true)
  }

  /** Converte um item de modelo (util) no formato de catálogo que a aba usa —
   * id próprio `mod:<codigo>` para não colidir com o catálogo SST do banco. */
  function catDeItemModelo(m: ItemModeloInspecaoSst): ItemCatalogoSst {
    return {
      id: `mod:${m.codigo}`,
      codigo: m.codigo,
      descricao: m.descricao,
      area: m.area,
      ativo: true,
    }
  }

  /** Carrega um modelo pronto: substitui os itens do checklist pelos do modelo
   * (mesma regra dos modelos de FVS — o modelo define a lista inicial e o
   * usuário ajusta). Gravação segue exatamente o fluxo existente. */
  function carregarModelo(id: string) {
    setModeloId(id)
    const modelo = MODELOS_INSPECAO_SST.find((m) => m.nome === id)
    if (!modelo) return // '' = em branco — mantém o que já está na tela
    setItens(
      modelo.itens.map((m) => ({
        cat: catDeItemModelo(m),
        atende: 'SIM' as Atende,
        obs: '',
        prazo: '',
        responsavel: '',
        origemId: '',
      })),
    )
  }

  function incluirItem(cat: ItemCatalogoSst) {
    if (itens.some((x) => x.cat.id === cat.id)) {
      toast({ title: `Item ${cat.codigo} já está na inspeção` })
      return
    }
    setItens((xs) => [
      ...xs,
      { cat, atende: 'SIM', obs: '', prazo: '', responsavel: '', origemId: '' },
    ])
  }

  function removerItem(catId: string) {
    setItens((xs) => xs.filter((x) => x.cat.id !== catId))
  }

  // ----- item avulso: cria no catálogo (código SST-NNN vem do servidor) e
  // insere no checklist da inspeção em edição, mesma estrutura dos outros.
  const [avulsoAberto, setAvulsoAberto] = useState(false)
  const [salvandoCatalogo, setSalvandoCatalogo] = useState(false)
  async function criarAvulso(dados: DadosItemAvulsoSst) {
    setSalvandoCatalogo(true)
    try {
      const novo = await criarItemAvulsoCatalogoSst(
        dados,
        usuario?.name || usuario?.email || 'não identificado',
      )
      const cat: ItemCatalogoSst = { ...novo, ativo: true }
      setItensCatalogo((cs) => [...cs, cat].sort((a, b) => (a.codigo < b.codigo ? -1 : 1)))
      incluirItem(cat)
      return cat
    } finally {
      setSalvandoCatalogo(false)
    }
  }
  /** Área sugerida no diálogo: a do checklist quando homogênea, senão a primeira. */
  const areaAtual = itensAgrupadosPorArea.length === 1 ? itensAgrupadosPorArea[0][0] : ''

  // ----- item avulso DENTRO da ficha aberta (modal detalhes): cria no catálogo
  // (código SST-NNN vem do servidor), atualiza o combobox e inclui o item no
  // JSON gravado da inspeção, com o mesmo formato ItemInspecaoCanteiro.
  const [avulsoFichaAberto, setAvulsoFichaAberto] = useState(false)
  const [salvandoAvulsoFicha, setSalvandoAvulsoFicha] = useState(false)
  // Mesmo gate do resto da ficha: editar registro existente segue
  // podeEditarRegistro (que já exige podeSalvarAba = podeGravar('Segurança')).
  const podeEditarFicha = !!detalhe && podeEditarRegistro(detalhe.criado_por)
  /** Área sugerida no diálogo da ficha: a do primeiro item da ficha que existe
   * no catálogo; sem match, o diálogo fica sem sugestão. */
  const areaSugeridaFicha = useMemo(() => {
    if (!detalhe) return ''
    const areaPorCodigo = new Map(itensCatalogo.map((i) => [i.codigo, areaNormalizada(i.area)]))
    for (const it of itensInspecaoDe(detalhe)) {
      const a = it.codigo ? areaPorCodigo.get(it.codigo) : undefined
      if (a && a !== '—') return a
    }
    return ''
  }, [detalhe, itensCatalogo])

  async function criarAvulsoNaFicha(dados: DadosItemAvulsoSst) {
    if (!detalhe) throw new Error('Nenhuma ficha de inspeção aberta')
    setSalvandoAvulsoFicha(true)
    try {
      const novo = await criarItemAvulsoCatalogoSst(
        dados,
        usuario?.name || usuario?.email || 'não identificado',
      )
      const cat: ItemCatalogoSst = { ...novo, ativo: true }
      setItensCatalogo((cs) => [...cs, cat].sort((a, b) => (a.codigo < b.codigo ? -1 : 1)))
      const lista = itensInspecaoDe(detalhe)
      const atualizado = [
        ...lista,
        { codigo: cat.codigo, descricao: cat.descricao || cat.codigo, conforme: true },
      ]
      await atualizarInspecaoCanteiro(detalhe.id, { itens: JSON.stringify(atualizado) })
      const detalheAtualizado = { ...detalhe, itens: atualizado }
      setDetalhe(detalheAtualizado)
      setInspecoes((xs) => xs.map((x) => (x.id === detalhe.id ? detalheAtualizado : x)))
      toast({
        title: `Item ${cat.codigo} incluído na inspeção`,
        description: 'Também já aparece no combobox de itens SST.',
      })
      return cat
    } finally {
      setSalvandoAvulsoFicha(false)
    }
  }

  function editarItem(catId: string, patch: Partial<ItemForm>) {
    setItens((xs) => xs.map((x) => (x.cat.id === catId ? { ...x, ...patch } : x)))
  }

  async function fotoNaoAtende(file: File, catId: string) {
    try {
      const dataUrl = await comprimirFoto(file)
      editarItem(catId, { foto: dataUrl })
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
    if (itens.length === 0) {
      toast({ title: 'Inclua pelo menos um item do catálogo SST', variant: 'destructive' })
      return
    }
    const naoAtendem = itens.filter((x) => x.atende === 'NÃO')
    const faltantes = naoAtendem.filter((x) => !x.prazo || !x.responsavel.trim() || !x.origemId)
    if (faltantes.length > 0) {
      toast({
        title: 'Não conformidade exige origem, prazo e responsável',
        description: `${faltantes.length} item(ns) marcado(s) NÃO sem origem/prazo/responsável.`,
        variant: 'destructive',
      })
      return
    }
    const itensJson = itens.map((x) => ({
      codigo: x.cat.codigo,
      descricao: x.cat.descricao || x.cat.codigo,
      conforme: x.atende === 'SIM',
      obs: x.obs || undefined,
      ...(x.atende === 'NÃO'
        ? {
            origem_codigo: origemPorId.get(x.origemId)?.codigo,
            origem_descricao: origemPorId.get(x.origemId)?.descricao,
            prazo: x.prazo,
            responsavel: x.responsavel.trim(),
            foto: x.foto || undefined,
          }
        : {}),
    }))
    try {
      await criarInspecaoCanteiro({
        obra: obraId,
        data: data || hojeISO(),
        area: areasDaInspecao(itens),
        inspetor: inspetor.trim(),
        itens: JSON.stringify(itensJson),
        conforme: naoAtendem.length === 0,
        fotos: itensJson.filter((x) => x.foto).map((x) => x.foto as string),
        criado_por: usuario?.name || usuario?.email || '',
      })
      toast({ title: 'Inspeção registrada', description: `${itens.length} item(ns).` })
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

  /** Rótulo de área do cabeçalho da inspeção gravada (campo `area` do banco). */
  function areasDaInspecao(itensForm: ItemForm[]): string {
    const areas = [...new Set(itensForm.map((x) => areaNormalizada(x.cat.area)))].sort()
    if (areas.length === 1) return `Área ${areas[0]}`
    return `${areas.length} áreas (01–${areas[areas.length - 1] || '—'})`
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
        subtitulo="Itens SST-001…SST-288 por área · não conformidade com origem OFS, foto, prazo e responsável · verificação de eficácia"
      />

      <div className="flex flex-wrap items-center gap-2">
        <Button
          className="bg-emerald-700 hover:bg-emerald-600"
          onClick={abrirModalNova}
          disabled={!podeSalvarAba}
          title={podeSalvarAba ? undefined : 'Sem alçada para gravar na aba Segurança'}
        >
          Nova inspeção
        </Button>
        {podeSalvarAba && (
          <Button
            variant="outline"
            className="border-sky-300 text-sky-800 hover:bg-sky-50"
            onClick={() => setImportarAberto(true)}
          >
            <Upload className="mr-2 h-4 w-4" aria-hidden="true" />
            Importar planilha
          </Button>
        )}
        {!podeSalvarAba && (
          <span className="text-xs text-amber-700">
            Alçada LER na aba Segurança — registro de inspeção e verificação de eficácia bloqueados.
          </span>
        )}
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
                      {i.criado_por ? ` · criado por ${i.criado_por}` : ''}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" onClick={() => setDetalhe(i)}>
                      Detalhes
                    </Button>
                    {nc.some((x) => !x.verificado_em) &&
                      (podeEditarRegistro(i.criado_por) ? (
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
                      ) : (
                        <span className="self-center text-xs text-amber-700">
                          Verificação restrita ao criador, Segurança/RH ou master
                        </span>
                      ))}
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
              Busque o item do catálogo (SST-001…SST-288), marque Atende por item — item NÃO exige
              origem (OFS), foto, prazo e responsável.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <label
                  htmlFor="insp-obra"
                  className="mb-1 block text-sm font-medium text-slate-700"
                >
                  Obra *
                </label>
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
                <label
                  htmlFor="insp-data"
                  className="mb-1 block text-sm font-medium text-slate-700"
                >
                  Data *
                </label>
                <Input
                  id="insp-data"
                  type="date"
                  className={inputSst}
                  value={data}
                  onChange={(e) => setData(e.target.value)}
                />
              </div>
              <div>
                <label
                  htmlFor="insp-inspetor"
                  className="mb-1 block text-sm font-medium text-slate-700"
                >
                  Inspetor *
                </label>
                <Input
                  id="insp-inspetor"
                  className={inputSst}
                  value={inspetor}
                  onChange={(e) => setInspetor(e.target.value)}
                />
              </div>
            </div>

            {/* modelo pronto por tipo de serviço */}
            <div>
              <label
                htmlFor="insp-modelo"
                className="mb-1 block text-sm font-medium text-slate-700"
              >
                Carregar modelo pronto (opcional)
              </label>
              <div className="flex items-center gap-2">
                <Wrench className="h-4 w-4 shrink-0 text-sky-700" aria-hidden="true" />
                <Select value={modeloId} onValueChange={carregarModelo}>
                  <SelectTrigger id="insp-modelo" className={inputSst}>
                    <SelectValue placeholder="Em branco — itens lançados manualmente" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">Em branco</SelectItem>
                    <SelectGroup>
                      <SelectLabel>Modelos por tipo de serviço (normas técnicas)</SelectLabel>
                      {MODELOS_INSPECAO_SST.map((m) => (
                        <SelectItem key={m.nome} value={m.nome}>
                          {m.nome}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Pré-preenche o checklist com os itens de segurança do tipo de serviço, com a norma
                citada na descrição — dá para remover itens e marcar Atende depois.
              </p>
            </div>

            {/* lançamento de itens pelo catálogo */}
            <div>
              <label
                htmlFor="insp-busca-item"
                className="mb-1 block text-sm font-medium text-slate-700"
              >
                Item do catálogo (SST)
              </label>
              <div className="flex items-start gap-2">
                <div id="insp-busca-item" className="min-w-0 flex-1">
                  <ComboboxItemSst itens={itensCatalogo} valor="" aoEscolher={incluirItem} />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  className="shrink-0 border-sky-300 text-sky-800 hover:bg-sky-50"
                  disabled={!podeSalvarAba || salvandoCatalogo}
                  title={podeSalvarAba ? undefined : 'Sem alçada para gravar na aba Segurança'}
                  onClick={() => setAvulsoAberto(true)}
                >
                  <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
                  Item avulso
                </Button>
              </div>
              {!podeSalvarAba && (
                <p role="note" className="mt-1 text-xs text-amber-700">
                  Alçada LER na aba Segurança — cadastro de item avulso no catálogo bloqueado.
                </p>
              )}
              <p className="mt-1 text-xs text-slate-500">
                Digite para buscar por código ou descrição — o item entra no checklist agrupado por
                área. Precisa de um requisito que não existe? "Item avulso" cadastra no catálogo com
                o próximo código SST livre.
              </p>
            </div>

            {/* checklist agrupado por área */}
            <div>
              <p className="mb-2 text-sm font-semibold text-slate-800">
                Checklist da inspeção ({itens.length} item(ns))
              </p>
              {itens.length === 0 ? (
                <p className="text-sm text-slate-500">
                  Nenhum item incluído — busque acima e adicione os itens inspecionados.
                </p>
              ) : (
                <div className="space-y-4">
                  {itensAgrupadosPorArea.map(([area, grupo]) => (
                    <div key={area} className="overflow-hidden rounded-lg border border-slate-200">
                      <CabecaArea area={area} total={grupo.length} />
                      <div className="space-y-2 p-2">
                        {grupo.map(({ itemCatalogo: cat }) => {
                          const form = itens.find((x) => x.cat.id === cat.id)
                          if (!form) return null
                          const idx = itens.findIndex((x) => x.cat.id === cat.id)
                          return (
                            <div key={cat.id}>
                              <LinhaItemChecklist
                                it={{ itemCatalogo: cat, atende: form.atende }}
                                idx={idx}
                                uid="insp"
                                onAtende={(atende) => editarItem(cat.id, { atende })}
                              >
                                <div className="mt-2 flex items-start gap-2">
                                  <Textarea
                                    aria-label={`Observação do item ${cat.codigo}`}
                                    placeholder="Observação…"
                                    className={cn(inputSst, 'flex-1')}
                                    rows={1}
                                    value={form.obs}
                                    onChange={(e) => editarItem(cat.id, { obs: e.target.value })}
                                  />
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="border-red-300 text-red-700 hover:bg-red-50"
                                    onClick={() => removerItem(cat.id)}
                                    aria-label={`Remover item ${cat.codigo} da inspeção`}
                                  >
                                    Remover
                                  </Button>
                                </div>
                                {form.atende === 'NÃO' && (
                                  <div className="mt-2 space-y-2 rounded-md border border-red-200 bg-red-50/60 p-2">
                                    <div>
                                      <p className="mb-1 block text-sm font-medium text-slate-700">
                                        Origem da falha (OFS) *
                                      </p>
                                      <ComboboxOrigemSst
                                        origens={origensCatalogo}
                                        valor={form.origemId}
                                        aoEscolher={(o) => editarItem(cat.id, { origemId: o.id })}
                                      />
                                    </div>
                                    <div className="grid gap-2 md:grid-cols-2">
                                      <div>
                                        <label
                                          htmlFor={`insp-${cat.id}-prazo`}
                                          className="mb-1 block text-sm font-medium text-slate-700"
                                        >
                                          Prazo *
                                        </label>
                                        <Input
                                          id={`insp-${cat.id}-prazo`}
                                          type="date"
                                          className={inputSst}
                                          value={form.prazo}
                                          onChange={(e) =>
                                            editarItem(cat.id, { prazo: e.target.value })
                                          }
                                        />
                                      </div>
                                      <div>
                                        <label
                                          htmlFor={`insp-${cat.id}-resp`}
                                          className="mb-1 block text-sm font-medium text-slate-700"
                                        >
                                          Responsável *
                                        </label>
                                        <Input
                                          id={`insp-${cat.id}-resp`}
                                          className={inputSst}
                                          value={form.responsavel}
                                          onChange={(e) =>
                                            editarItem(cat.id, { responsavel: e.target.value })
                                          }
                                        />
                                      </div>
                                    </div>
                                    <div>
                                      <label
                                        htmlFor={`insp-${cat.id}-foto`}
                                        className="mb-1 block text-sm font-medium text-slate-700"
                                      >
                                        Foto da não conformidade *
                                      </label>
                                      <Input
                                        id={`insp-${cat.id}-foto`}
                                        type="file"
                                        accept="image/*"
                                        className={inputSst}
                                        onChange={(e) => {
                                          const f = e.target.files?.[0]
                                          if (f) void fotoNaoAtende(f, cat.id)
                                        }}
                                      />
                                      {form.foto && (
                                        <img
                                          src={form.foto}
                                          alt={`Foto da não conformidade: ${cat.codigo}`}
                                          width={80}
                                          height={60}
                                          className="mt-1 h-16 w-24 rounded border border-slate-300 object-cover"
                                        />
                                      )}
                                    </div>
                                  </div>
                                )}
                              </LinhaItemChecklist>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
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
              {/* item avulso na ficha aberta: mesmo botão/fluxo do diálogo de
                  nova inspeção — grava no catálogo e entra no checklist */}
              <div className="flex items-start gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="shrink-0 border-sky-300 text-sky-800 hover:bg-sky-50"
                  disabled={!podeEditarFicha || salvandoAvulsoFicha}
                  title={
                    podeEditarFicha
                      ? undefined
                      : 'Edição restrita ao criador, Segurança/RH ou master (e exige alçada de gravação)'
                  }
                  onClick={() => setAvulsoFichaAberto(true)}
                >
                  <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
                  Item avulso
                </Button>
                {!podeEditarFicha && (
                  <p role="note" className="mt-1 text-xs text-amber-700">
                    Edição restrita ao criador, Segurança/RH ou master — item avulso bloqueado.
                  </p>
                )}
              </div>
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
                    {it.codigo && codigoNoCatalogo.has(it.codigo) && (
                      <span className="font-mono text-xs font-semibold text-slate-600">
                        {it.codigo}
                      </span>
                    )}
                    <span className="flex-1 text-sm font-medium text-slate-800">
                      {it.descricao}
                    </span>
                    <SeloAtende atende={it.conforme ? 'SIM' : 'NÃO'} />
                  </div>
                  {it.obs && <p className="mt-1 text-xs text-slate-600">{it.obs}</p>}
                  {!it.conforme && (
                    <div className="mt-2 space-y-1 text-xs text-slate-700">
                      {(it.origem_codigo || it.origem_descricao) && (
                        <p>
                          <strong>Origem:</strong> {it.origem_codigo || '—'}
                          {it.origem_descricao ? ` — ${it.origem_descricao}` : ''}
                        </p>
                      )}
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
              {/* assinatura manuscrita ("risco") da ficha de inspeção */}
              <AssinaturaRisco
                colecao="sst_inspecao_canteiro"
                fichaId={detalhe.id}
                papel="Inspetor / Responsável"
                assinatura={detalhe.assinatura_risco || ''}
                podeAssinar={podeEditarFicha}
                avisoSemAlcada="Edição restrita ao criador, Segurança/RH ou master — assinatura bloqueada."
                aoAssinar={(dataUrl) => {
                  const nova = { ...detalhe, assinatura_risco: dataUrl }
                  setDetalhe(nova)
                  setInspecoes((xs) => xs.map((x) => (x.id === nova.id ? nova : x)))
                }}
              />

              {verifIdx !== null && itensInspecaoDe(detalhe)[verifIdx] && (
                <div className="rounded-lg border border-sky-300 bg-sky-50 p-3">
                  <p className="text-sm font-semibold text-slate-800">
                    Verificação de eficácia — {itensInspecaoDe(detalhe)[verifIdx].descricao}
                  </p>
                  <div className="mt-2 grid gap-2 md:grid-cols-2">
                    <div>
                      <label
                        htmlFor="verif-em"
                        className="mb-1 block text-sm font-medium text-slate-700"
                      >
                        Verificado em *
                      </label>
                      <Input
                        id="verif-em"
                        type="date"
                        className={inputSst}
                        value={verifEm}
                        onChange={(e) => setVerifEm(e.target.value)}
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="verif-por"
                        className="mb-1 block text-sm font-medium text-slate-700"
                      >
                        Verificado por *
                      </label>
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

      {/* -------- impressão (folha FORA do DialogContent: não é cortada) -------- */}
      <Dialog open={!!imprimir} onOpenChange={(v) => !v && setImprimir(null)}>
        <DialogContent className="max-w-3xl border-slate-200 bg-white">
          <DialogHeader>
            <DialogTitle>Imprimir inspeção</DialogTitle>
            <DialogDescription>FOR-SST-08 rev.00 — cabeçalho com logo Planner</DialogDescription>
          </DialogHeader>
          {imprimir && <ImpressaoInspecao inspecao={imprimir} nomeObra={nomeObra(imprimir.obra)} />}
          <DialogFooter>
            <Button className="bg-sky-700 hover:bg-sky-600" onClick={() => window.print()}>
              Imprimir
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <DialogImportacaoCatalogoFvs
        aberto={importarAberto}
        onAbrirMudou={setImportarAberto}
        aoImportar={() => void carregar()}
      />

      {/* -------- item avulso: cadastra no catálogo e entra no checklist -------- */}
      <DialogItemAvulsoSst
        aberto={avulsoAberto}
        onAbrirMudou={setAvulsoAberto}
        areas={areasCatalogo}
        areaSugerida={areaAtual}
        criadoPor={usuario?.name || usuario?.email || ''}
        aoCriar={criarAvulso}
      />

      {/* -------- item avulso DENTRO da ficha aberta (modal detalhes) -------- */}
      <DialogItemAvulsoSst
        aberto={avulsoFichaAberto}
        onAbrirMudou={setAvulsoFichaAberto}
        areas={areasCatalogo}
        areaSugerida={areaSugeridaFicha}
        criadoPor={usuario?.name || usuario?.email || ''}
        aoCriar={criarAvulsoNaFicha}
      />
    </div>
  )
}
