/** AbaDds — ata de DDS diário com presença assinada do efetivo e PDF. */
import { useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { toast } from '@/hooks/use-toast'
import {
  criarDdsSst,
  criarTema,
  listarColaboradoresSst,
  listarDdsSst,
  listarEfetivo,
  listarTemas,
  hojeISO,
  dataBR,
  dataHoraBR,
} from '@/services/seguranca'
import { listarObras } from '@/services/obras'
import type {
  ColaboradorSst,
  DdsSst,
  EfetivoDiario,
  PresencaDds,
  TemaDdsSst,
} from '@/types/seguranca'
import { CartaoEquip, Rotulo, inputCls, Carregando } from './uiSst'
import { AssinaturaSst } from './AssinaturaSst'
import { CabecalhoSst } from './CabecalhoSst'

export default function AbaDds() {
  const [dds, setDds] = useState<DdsSst[]>([])
  const [temas, setTemas] = useState<TemaDdsSst[]>([])
  const [colaboradores, setColaboradores] = useState<ColaboradorSst[]>([])
  const [efetivos, setEfetivos] = useState<EfetivoDiario[]>([])
  const [obras, setObras] = useState<{ id: string; nome: string }[]>([])
  const [carregando, setCarregando] = useState(true)

  const [aberto, setAberto] = useState(false)
  const [novoTemaAberto, setNovoTemaAberto] = useState(false)
  const [ficha, setFicha] = useState<DdsSst | null>(null)

  const [obraId, setObraId] = useState('')
  const [data, setData] = useState(hojeISO())
  const [hora, setHora] = useState('07:00')
  const [encarregado, setEncarregado] = useState('')
  const [condutor, setCondutor] = useState('')
  const [condutorFuncao, setCondutorFuncao] = useState('')
  const [duracao, setDuracao] = useState(10)
  const [temaId, setTemaId] = useState('')
  const [temaCritico, setTemaCritico] = useState(false)
  const [materialUsado, setMaterialUsado] = useState('')
  const [desenvolvimento, setDesenvolvimento] = useState('')
  const [presencas, setPresencas] = useState<PresencaDds[]>([])
  const [assinatura, setAssinatura] = useState<{
    assinaturaDataUrl: string
    hash: string
    quandoISO: string
    geoloc?: string
  } | null>(null)

  const [novoTemaTitulo, setNovoTemaTitulo] = useState('')
  const [novoTemaDesc, setNovoTemaDesc] = useState('')
  const [novoTemaCritico, setNovoTemaCritico] = useState(false)

  async function carregar() {
    setCarregando(true)
    try {
      const [ds, ts, cols, efs, obs] = await Promise.all([
        listarDdsSst(),
        listarTemas(),
        listarColaboradoresSst(),
        listarEfetivo(),
        listarObras(),
      ])
      setDds(ds)
      setTemas(ts)
      setColaboradores(cols)
      setEfetivos(efs)
      setObras(obs.map((o) => ({ id: o.id, nome: o.nome })))
      if (obs.length && !obraId) setObraId(obs[0].id)
    } catch (e) {
      toast({
        title: 'Erro ao carregar',
        description: String((e as Error).message || e),
        variant: 'destructive',
      })
    } finally {
      setCarregando(false)
    }
  }

  useEffect(() => {
    void carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function trocarData(novaData: string) {
    setData(novaData)
    // pré-carrega a presença com o efetivo do dia (obra selecionada)
    const doDia = efetivos.find(
      (e) =>
        e.data?.slice(0, 10) === novaData &&
        (typeof e.obra === 'object' ? e.obra?.id : e.obra) === obraId,
    )
    if (!doDia) {
      setPresencas([])
      return
    }
    const itens =
      typeof doDia.itens === 'string'
        ? (JSON.parse(doDia.itens || '[]') as {
            funcao: string
            proprio: number
            terceiro: number
          }[])
        : doDia.itens || []
    const lista: PresencaDds[] = []
    itens.forEach((i) => {
      for (let k = 0; k < (i.proprio || 0); k++)
        lista.push({ nome: `Próprio — ${i.funcao}`, empresa: 'Planner', funcao: i.funcao })
      for (let k = 0; k < (i.terceiro || 0); k++)
        lista.push({ nome: `Terceiro — ${i.funcao}`, empresa: 'Terceirizado', funcao: i.funcao })
    })
    // nomes reais dos colaboradores cadastrados da obra entram primeiro
    const daObra = colaboradores.filter(
      (c) =>
        (typeof c.obra === 'object' ? c.obra?.id : c.obra) === obraId && c.situacao === 'Ativo',
    )
    setPresencas([
      ...daObra.map((c) => ({
        colaborador: c.id,
        nome: c.nome,
        empresa: (typeof c.empresa === 'object' ? c.empresa?.nome : '') || '—',
        funcao: (typeof c.funcao === 'object' ? c.funcao?.nome : '') || '',
      })),
      ...lista,
    ])
  }

  const pctDiasComDds = useMemo(() => {
    if (!data) return 0
    const diasUteis = new Set(efetivos.map((e) => e.data?.slice(0, 10)))
    if (diasUteis.size === 0) return 0
    const diasComDds = new Set(dds.filter((d) => !d.cancelado).map((d) => d.data?.slice(0, 10)))
    let com = 0
    diasUteis.forEach((d) => {
      if (diasComDds.has(d)) com++
    })
    return Math.round((com / diasUteis.size) * 100)
  }, [dds, efetivos])

  async function salvar() {
    if (!obraId || !temaId || !condutor.trim()) {
      toast({ title: 'Obra, tema e condutor são obrigatórios', variant: 'destructive' })
      return
    }
    try {
      const tema = temas.find((t) => t.id === temaId)
      const criado = await criarDdsSst({
        obra: obraId,
        data,
        hora,
        encarregado: encarregado.trim(),
        condutor: condutor.trim(),
        condutor_funcao: condutorFuncao.trim(),
        duracao_min: duracao,
        tema: temaId,
        tema_critico: temaCritico || !!tema?.critico,
        material_usado: materialUsado.trim(),
        desenvolvimento: desenvolvimento.trim(),
        presencas,
        participantes: presencas.length,
        assinatura_condutor: assinatura?.assinaturaDataUrl || '',
        assinada: !!assinatura,
        assinada_em: assinatura?.quandoISO || '',
        assinatura_hash: assinatura?.hash || '',
        geoloc: assinatura?.geoloc || '',
      } as never)
      toast({ title: 'DDS registrado', description: `${presencas.length} participantes.` })
      setAberto(false)
      setAssinatura(null)
      setDesenvolvimento('')
      setPresencas([])
      void criado
      await carregar()
    } catch (e) {
      toast({
        title: 'Erro ao salvar DDS',
        description: String((e as Error).message || e),
        variant: 'destructive',
      })
    }
  }

  async function salvarNovoTema() {
    if (!novoTemaTitulo.trim()) {
      toast({ title: 'Informe o título do tema', variant: 'destructive' })
      return
    }
    try {
      await criarTema({
        titulo: novoTemaTitulo.trim(),
        descricao: novoTemaDesc.trim(),
        critico: novoTemaCritico,
      })
      toast({ title: 'Tema criado' })
      setNovoTemaAberto(false)
      setNovoTemaTitulo('')
      setNovoTemaDesc('')
      setNovoTemaCritico(false)
      await carregar()
    } catch (e) {
      toast({
        title: 'Erro ao criar tema',
        description: String((e as Error).message || e),
        variant: 'destructive',
      })
    }
  }

  const presencasDe = (d: DdsSst): PresencaDds[] =>
    typeof d.presencas === 'string'
      ? (JSON.parse(d.presencas || '[]') as PresencaDds[])
      : d.presencas || []

  if (carregando) return <Carregando />

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => setAberto(true)} className="bg-blue-700 hover:bg-blue-800">
          + Novo DDS
        </Button>
        <Button
          variant="outline"
          onClick={() => setNovoTemaAberto(true)}
          className="border-blue-700 text-blue-700"
        >
          + Tema na biblioteca
        </Button>
        <span className="ml-auto rounded-full bg-slate-100 px-3 py-1 text-sm font-semibold text-slate-700">
          {pctDiasComDds}% dos dias com DDS
        </span>
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {dds.map((d) => (
          <CartaoEquip
            key={d.id}
            titulo={`${dataBR(d.data)} ${d.hora || ''} — ${typeof d.tema === 'object' ? d.tema?.titulo : 'tema'}`}
            acao={
              <Button
                size="sm"
                variant="outline"
                onClick={() => setFicha(d)}
                className="border-blue-700 text-blue-700"
              >
                Ata / PDF
              </Button>
            }
          >
            <div className="flex flex-wrap gap-2 text-xs text-slate-600">
              <span>Obra: {(typeof d.obra === 'object' ? d.obra?.nome : '') || '—'}</span>
              <span>· Condutor: {d.condutor || '—'}</span>
              <span>· {d.duracao_min} min (meta 10)</span>
              {d.tema_critico && <span className="font-bold text-red-700">tema crítico</span>}
            </div>
            <p className="mt-1 text-sm text-slate-700">
              {d.assinada ? `Assinado em ${dataHoraBR(d.assinada_em)}` : 'Pendente de assinatura'}
              {' · '}
              {d.participantes} participantes
            </p>
            {d.cancelado && (
              <p className="text-xs font-semibold text-red-700">
                Cancelado: {d.cancelamento_justificativa}
              </p>
            )}
          </CartaoEquip>
        ))}
        {dds.length === 0 && <p className="text-sm text-slate-500">Nenhum DDS registrado.</p>}
      </div>

      {/* ---- novo DDS ---- */}
      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="max-h-[92dvh] max-w-2xl overflow-y-auto bg-white">
          <DialogHeader>
            <DialogTitle>Novo DDS — ata</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="dds-obra">Obra *</Label>
                <select
                  id="dds-obra"
                  value={obraId}
                  onChange={(e) => {
                    setObraId(e.target.value)
                    trocarData(data)
                  }}
                  className={inputCls + ' mt-1'}
                >
                  {obras.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.nome}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Label htmlFor="dds-data">Data *</Label>
                <Input
                  id="dds-data"
                  type="date"
                  value={data}
                  onChange={(e) => trocarData(e.target.value)}
                  className="mt-1"
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <Label htmlFor="dds-hora">Hora</Label>
                <Input
                  id="dds-hora"
                  type="time"
                  value={hora}
                  onChange={(e) => setHora(e.target.value)}
                  className="mt-1"
                />
              </div>
              <div>
                <Label htmlFor="dds-enc">Encarregado</Label>
                <Input
                  id="dds-enc"
                  value={encarregado}
                  onChange={(e) => setEncarregado(e.target.value)}
                  className="mt-1"
                  autoComplete="off"
                />
              </div>
              <div>
                <Label htmlFor="dds-dur">Duração (min, meta 10)</Label>
                <Input
                  id="dds-dur"
                  type="number"
                  min={1}
                  value={duracao}
                  onChange={(e) => setDuracao(Number(e.target.value))}
                  className="mt-1"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="dds-cond">Condutor *</Label>
                <Input
                  id="dds-cond"
                  value={condutor}
                  onChange={(e) => setCondutor(e.target.value)}
                  className="mt-1"
                  autoComplete="off"
                />
              </div>
              <div>
                <Label htmlFor="dds-condf">Função do condutor</Label>
                <Input
                  id="dds-condf"
                  value={condutorFuncao}
                  onChange={(e) => setCondutorFuncao(e.target.value)}
                  className="mt-1"
                  autoComplete="off"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 items-end gap-3">
              <div>
                <Label htmlFor="dds-tema">Tema *</Label>
                <select
                  id="dds-tema"
                  value={temaId}
                  onChange={(e) => setTemaId(e.target.value)}
                  className={inputCls + ' mt-1'}
                >
                  <option value="">Selecione…</option>
                  {temas.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.titulo}
                      {t.critico ? ' (crítico)' : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-2 pb-2">
                <Switch id="dds-critico" checked={temaCritico} onCheckedChange={setTemaCritico} />
                <Label htmlFor="dds-critico">Tema crítico</Label>
              </div>
            </div>
            <div>
              <Label htmlFor="dds-material">Material de apoio</Label>
              <Input
                id="dds-material"
                value={materialUsado}
                onChange={(e) => setMaterialUsado(e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="dds-desenv">Desenvolvimento</Label>
              <textarea
                id="dds-desenv"
                value={desenvolvimento}
                onChange={(e) => setDesenvolvimento(e.target.value)}
                className="mt-1 min-h-20 w-full rounded-md border border-slate-300 bg-white p-2 text-sm"
              />
            </div>
            <div>
              <Rotulo>Presença (pré-carregada do efetivo do dia) — {presencas.length}</Rotulo>
              <div className="mt-1 max-h-48 space-y-1 overflow-y-auto rounded border border-slate-200 p-2">
                {presencas.map((p, i) => (
                  <div key={i} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={!!p.colaborador || p.assinatura !== undefined}
                      onChange={(e) =>
                        setPresencas((old) =>
                          old.map((o, j) =>
                            i === j
                              ? {
                                  ...o,
                                  assinada_em: e.target.checked
                                    ? new Date().toISOString()
                                    : undefined,
                                }
                              : o,
                          ),
                        )
                      }
                      aria-label={`Presença de ${p.nome}`}
                    />
                    <span className="flex-1 truncate text-slate-800">{p.nome}</span>
                    <span className="text-xs text-slate-500">{p.empresa}</span>
                  </div>
                ))}
                {presencas.length === 0 && (
                  <p className="text-xs text-slate-500">
                    Sem efetivo lançado para a data — adicione manualmente no prontuário.
                  </p>
                )}
              </div>
            </div>
            {!assinatura && (
              <AssinaturaSst
                dono={condutor}
                resumoDocumento={`DDS ${data} ${temaId} ${obraId}`}
                onAssinar={setAssinatura}
              />
            )}
            {assinatura && (
              <p className="text-xs text-green-900">
                Assinado em {dataHoraBR(assinatura.quandoISO)} · hash {assinatura.hash.slice(0, 12)}
                …
              </p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAberto(false)}>
              Cancelar
            </Button>
            <Button onClick={salvar} className="bg-blue-700 hover:bg-blue-800">
              Registrar DDS
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ---- novo tema ---- */}
      <Dialog open={novoTemaAberto} onOpenChange={setNovoTemaAberto}>
        <DialogContent className="bg-white">
          <DialogHeader>
            <DialogTitle>Novo tema de DDS</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            <div>
              <Label htmlFor="nt-titulo">Título *</Label>
              <Input
                id="nt-titulo"
                value={novoTemaTitulo}
                onChange={(e) => setNovoTemaTitulo(e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="nt-desc">Descrição</Label>
              <textarea
                id="nt-desc"
                value={novoTemaDesc}
                onChange={(e) => setNovoTemaDesc(e.target.value)}
                className="mt-1 min-h-16 w-full rounded-md border border-slate-300 bg-white p-2 text-sm"
              />
            </div>
            <div className="flex items-center gap-2">
              <Switch
                id="nt-critico"
                checked={novoTemaCritico}
                onCheckedChange={setNovoTemaCritico}
              />
              <Label htmlFor="nt-critico">Tema crítico</Label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNovoTemaAberto(false)}>
              Cancelar
            </Button>
            <Button onClick={salvarNovoTema} className="bg-blue-700 hover:bg-blue-800">
              Salvar tema
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ---- ata / PDF ---- */}
      <Dialog open={!!ficha} onOpenChange={(v) => !v && setFicha(null)}>
        <DialogContent className="max-h-[92dvh] max-w-2xl overflow-y-auto bg-white">
          <div className="hidden print:block">
            {ficha && (
              <CabecalhoSst
                codigo="FOR-SST-DDS"
                revisao="rev.00"
                titulo="Ata de Diálogo Diário de Segurança"
                subtitulo={dataBR(ficha.data)}
              />
            )}
          </div>
          {ficha && (
            <>
              <DialogHeader>
                <DialogTitle>Ata de DDS — {dataBR(ficha.data)}</DialogTitle>
              </DialogHeader>
              <div className="grid grid-cols-2 gap-2 text-sm md:grid-cols-3">
                <div>
                  <Rotulo>Obra</Rotulo>
                  <p>{(typeof ficha.obra === 'object' ? ficha.obra?.nome : '') || '—'}</p>
                </div>
                <div>
                  <Rotulo>Data / hora</Rotulo>
                  <p>
                    {dataBR(ficha.data)} {ficha.hora}
                  </p>
                </div>
                <div>
                  <Rotulo>Duração</Rotulo>
                  <p>{ficha.duracao_min} min (meta 10)</p>
                </div>
                <div>
                  <Rotulo>Encarregado</Rotulo>
                  <p>{ficha.encarregado || '—'}</p>
                </div>
                <div>
                  <Rotulo>Condutor</Rotulo>
                  <p>
                    {ficha.condutor} {ficha.condutor_funcao ? `(${ficha.condutor_funcao})` : ''}
                  </p>
                </div>
                <div>
                  <Rotulo>Tema</Rotulo>
                  <p>
                    {typeof ficha.tema === 'object' ? ficha.tema?.titulo : '—'}{' '}
                    {ficha.tema_critico ? '(crítico)' : ''}
                  </p>
                </div>
                <div className="col-span-2 md:col-span-3">
                  <Rotulo>Material de apoio</Rotulo>
                  <p>{ficha.material_usado || '—'}</p>
                </div>
                <div className="col-span-2 md:col-span-3">
                  <Rotulo>Desenvolvimento</Rotulo>
                  <p className="whitespace-pre-wrap">{ficha.desenvolvimento || '—'}</p>
                </div>
              </div>
              <div>
                <Rotulo>Presença assinada — {presencasDe(ficha).length} participantes</Rotulo>
                <div className="mt-1 grid gap-1 md:grid-cols-2">
                  {presencasDe(ficha).map((p, i) => (
                    <div
                      key={i}
                      className="flex items-center gap-2 border-b border-slate-200 py-1 text-sm"
                    >
                      <span className="flex-1">{p.nome}</span>
                      <span className="text-xs text-slate-500">{p.empresa}</span>
                      {p.assinatura ? (
                        <img
                          src={p.assinatura}
                          alt={`Assinatura de ${p.nome}`}
                          width={72}
                          height={24}
                          className="h-6 w-18 object-contain"
                        />
                      ) : (
                        <span
                          className="h-6 w-18 border-b border-dashed border-slate-400"
                          aria-hidden
                        />
                      )}
                    </div>
                  ))}
                </div>
              </div>
              {ficha.assinatura_condutor && (
                <div>
                  <Rotulo>Assinatura do condutor</Rotulo>
                  <img
                    src={ficha.assinatura_condutor}
                    alt="Assinatura do condutor"
                    width={200}
                    height={60}
                    className="mt-1 h-14 w-48 rounded border border-slate-200 bg-white object-contain"
                  />
                  <p className="text-xs text-slate-500">
                    Assinado em {dataHoraBR(ficha.assinada_em)} · hash{' '}
                    {ficha.assinatura_hash?.slice(0, 16)}…
                  </p>
                </div>
              )}
              <DialogFooter>
                <Button variant="outline" onClick={() => setFicha(null)}>
                  Fechar
                </Button>
                <Button onClick={() => window.print()} className="bg-blue-700 hover:bg-blue-800">
                  Imprimir ata
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
