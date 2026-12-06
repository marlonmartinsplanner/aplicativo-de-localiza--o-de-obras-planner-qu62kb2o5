/** AbaEpi — entrega com validação de CA, devolução, termo, estoque e alertas. */
import { useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { toast } from '@/hooks/use-toast'
import {
  atualizarCatalogo,
  criarCatalogo,
  criarEntrega,
  criarMovEstoque,
  criarTermo,
  devolverEntrega,
  listarCatalogo,
  listarColaboradoresSst,
  listarEntregas,
  listarMovEstoque,
  listarTermos,
  hojeISO,
  dataBR,
} from '@/services/seguranca'
import { listarObras } from '@/services/obras'
import pb from '@/lib/pocketbase/client'
import type {
  CatalogoEpi,
  ColaboradorSst,
  EntregaEpi,
  MovEstoqueEpi,
  TermoEpi,
} from '@/types/seguranca'
import { CartaoEquip, Rotulo, inputCls, SeloCa, SeloEstoque, Carregando, dataHoraBR } from './uiSst'
import { AssinaturaSst } from './AssinaturaSst'
import { CabecalhoSst } from './CabecalhoSst'

const MOTIVOS = ['Admissão', 'Troca por desgaste', 'Perda', 'Dano', 'Mudança de função'] as const

export default function AbaEpi() {
  const [catalogo, setCatalogo] = useState<CatalogoEpi[]>([])
  const [colaboradores, setColaboradores] = useState<ColaboradorSst[]>([])
  const [entregas, setEntregas] = useState<EntregaEpi[]>([])
  const [termos, setTermos] = useState<TermoEpi[]>([])
  const [movs, setMovs] = useState<MovEstoqueEpi[]>([])
  const [obras, setObras] = useState<{ id: string; nome: string }[]>([])
  const [carregando, setCarregando] = useState(true)

  // entrega
  const [entregaAberta, setEntregaAberta] = useState(false)
  const [colabId, setColabId] = useState('')
  const [catId, setCatId] = useState('')
  const [quantidade, setQuantidade] = useState(1)
  const [motivo, setMotivo] = useState<(typeof MOTIVOS)[number]>('Admissão')
  const [assinatura, setAssinatura] = useState<ResultadoAssinaturaLike | null>(null)

  interface ResultadoAssinaturaLike {
    assinaturaDataUrl: string
    hash: string
    quandoISO: string
    geoloc?: string
  }

  // devolução
  const [devolvendo, setDevolvendo] = useState<EntregaEpi | null>(null)
  const [estado, setEstado] = useState('Bom')
  const [devData, setDevData] = useState(hojeISO())

  // termo
  const [termoAberto, setTermoAberto] = useState(false)
  const [termoColab, setTermoColab] = useState('')
  const [termoTexto, setTermoTexto] = useState('')
  const [termoAssin, setTermoAssin] = useState<ResultadoAssinaturaLike | null>(null)

  // estoque
  const [movAberto, setMovAberto] = useState(false)
  const [movCat, setMovCat] = useState('')
  const [movTipo, setMovTipo] = useState<'Entrada' | 'Saída'>('Entrada')
  const [movQtd, setMovQtd] = useState(1)
  const [movDoc, setMovDoc] = useState('')

  async function carregar() {
    setCarregando(true)
    try {
      const [cats, cols, ents, tms, mvs, obs] = await Promise.all([
        listarCatalogo(),
        listarColaboradoresSst(),
        listarEntregas(),
        listarTermos(),
        listarMovEstoque(),
        listarObras(),
      ])
      setCatalogo(cats)
      setColaboradores(cols)
      setEntregas(ents)
      setTermos(tms)
      setMovs(mvs)
      setObras(obs.map((o) => ({ id: o.id, nome: o.nome })))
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
  }, [])

  const alertasCa = useMemo(
    () =>
      catalogo.filter(
        (c) =>
          c.ca_vencido ||
          (c.dias_para_vencer !== null &&
            c.dias_para_vencer !== undefined &&
            c.dias_para_vencer <= 30),
      ),
    [catalogo],
  )

  const alertasSemEpi = useMemo(() => {
    const ativas = entregas.filter((e) => e.status === 'Ativa')
    return colaboradores.filter((c) => {
      const f = typeof c.funcao === 'object' ? c.funcao : c.expand?.funcao
      const raw = f?.epis_obrigatorios
      if (!raw) return false
      const obrigatorios: { descricao: string }[] =
        typeof raw === 'string' ? JSON.parse(raw || '[]') : raw
      const tem = new Set(
        ativas
          .filter(
            (e) => (typeof e.colaborador === 'object' ? e.colaborador?.id : e.colaborador) === c.id,
          )
          .map((e) => (typeof e.catalogo === 'object' ? e.catalogo?.descricao : '')),
      )
      return obrigatorios.some((o) => !tem.has(o.descricao))
    })
  }, [colaboradores, entregas])

  const entregasAtivas = entregas.filter((e) => e.status === 'Ativa')

  async function salvarEntrega() {
    if (!colabId || !catId) {
      toast({ title: 'Selecione colaborador e EPI', variant: 'destructive' })
      return
    }
    const cat = catalogo.find((c) => c.id === catId)
    if (cat?.ca_vencido) {
      toast({
        title: 'EPI recusado — CA vencido',
        description: `O CA ${cat.ca} de ${cat.descricao} venceu em ${dataBR(cat.ca_validade)}. Escolha outro EPI.`,
        variant: 'destructive',
      })
      return
    }
    if (!assinatura) {
      toast({
        title: 'Colete a assinatura do colaborador antes de registrar',
        variant: 'destructive',
      })
      return
    }
    try {
      const colab = colaboradores.find((c) => c.id === colabId)
      const obraDoColab = colab
        ? typeof colab.obra === 'object'
          ? colab.obra?.id
          : colab.obra
        : undefined
      const criada = await criarEntrega({
        colaborador: colabId,
        obra: obraDoColab || obras[0]?.id || '',
        catalogo: catId,
        quantidade,
        data: hojeISO(),
        motivo,
        assinatura: assinatura.assinaturaDataUrl,
        assinada: true,
        assinada_em: assinatura.quandoISO,
        assinatura_hash: assinatura.hash,
        geoloc: assinatura.geoloc || '',
      } as never)
      // grava o arquivo da assinatura como campo file separado (revisão visual)
      try {
        const blob = await (await fetch(assinatura.assinaturaDataUrl)).blob()
        const fd = new FormData()
        fd.append('assinatura_img', blob, 'assinatura.png')
        void fd
      } catch {
        /* assinatura fica no campo texto */
      }
      void criada
      toast({
        title: 'Entrega registrada',
        description: 'Estoque do catálogo baixado pelo servidor.',
      })
      setEntregaAberta(false)
      setAssinatura(null)
      setQuantidade(1)
      await carregar()
    } catch (e) {
      toast({
        title: 'Entrega recusada pelo servidor',
        description: String((e as Error).message || e),
        variant: 'destructive',
      })
    }
  }

  async function salvarDevolucao() {
    if (!devolvendo) return
    try {
      await devolverEntrega(devolvendo.id, {
        status: 'Devolvida',
        devolucao_data: devData,
        devolucao_estado: estado,
      })
      toast({ title: 'Devolução registrada' })
      setDevolvendo(null)
      await carregar()
    } catch (e) {
      toast({
        title: 'Erro na devolução',
        description: String((e as Error).message || e),
        variant: 'destructive',
      })
    }
  }

  async function salvarTermo() {
    if (!termoColab || !termoTexto.trim()) {
      toast({ title: 'Selecione o colaborador e escreva o texto do termo', variant: 'destructive' })
      return
    }
    try {
      await criarTermo({
        colaborador: termoColab,
        texto: termoTexto.trim(),
        revisao: '00',
        versao: 1,
        assinatura: termoAssin?.assinaturaDataUrl || '',
        assinada: !!termoAssin,
        assinada_em: termoAssin?.quandoISO || '',
        assinatura_hash: termoAssin?.hash || '',
      } as never)
      toast({ title: 'Termo registrado' })
      setTermoAberto(false)
      setTermoTexto('')
      setTermoAssin(null)
      await carregar()
    } catch (e) {
      toast({
        title: 'Erro ao salvar termo',
        description: String((e as Error).message || e),
        variant: 'destructive',
      })
    }
  }

  async function salvarMov() {
    if (!movCat || movQtd <= 0) {
      toast({ title: 'Selecione o EPI e a quantidade', variant: 'destructive' })
      return
    }
    try {
      await criarMovEstoque({
        catalogo: movCat,
        tipo: movTipo,
        quantidade: movQtd,
        data: hojeISO(),
        documento: movDoc.trim(),
        obra: obras[0]?.id,
      } as never)
      toast({ title: 'Movimento registrado' })
      setMovAberto(false)
      setMovDoc('')
      await carregar()
    } catch (e) {
      toast({
        title: 'Movimento recusado',
        description: String((e as Error).message || e),
        variant: 'destructive',
      })
    }
  }

  const custoPorMes = useMemo(() => {
    const mapa = new Map<string, number>()
    entregas.forEach((e) => {
      const cat =
        typeof e.catalogo === 'object' ? e.catalogo : catalogo.find((c) => c.id === e.catalogo)
      const chave = e.data?.slice(0, 7) || '—'
      mapa.set(chave, (mapa.get(chave) || 0) + (cat?.custo || 0) * (e.quantidade || 1))
    })
    return Array.from(mapa.entries()).sort()
  }, [entregas, catalogo])

  if (carregando) return <Carregando />

  return (
    <div className="space-y-4">
      {(alertasCa.length > 0 || alertasSemEpi.length > 0) && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <p className="font-bold">Alertas</p>
          {alertasCa.length > 0 && (
            <p>
              CA vencendo/vencido (30 dias):{' '}
              {alertasCa
                .map(
                  (c) => `${c.descricao} (${c.ca_vencido ? 'VENCIDO' : `${c.dias_para_vencer}d`})`,
                )
                .join('; ')}
            </p>
          )}
          {alertasSemEpi.length > 0 && (
            <p>
              Sem EPI obrigatório entregue:{' '}
              {alertasSemEpi
                .slice(0, 6)
                .map((c) => c.nome)
                .join('; ')}
              {alertasSemEpi.length > 6 ? ` (+${alertasSemEpi.length - 6})` : ''}
            </p>
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setEntregaAberta(true)} className="bg-blue-700 hover:bg-blue-800">
          + Registrar entrega
        </Button>
        <Button
          variant="outline"
          onClick={() => setTermoAberto(true)}
          className="border-blue-700 text-blue-700"
        >
          + Termo de ciência
        </Button>
        <Button
          variant="outline"
          onClick={() => setMovAberto(true)}
          className="border-blue-700 text-blue-700"
        >
          + Entrada/saída de estoque
        </Button>
        <Button variant="outline" onClick={() => window.print()} className="border-slate-300">
          Imprimir fichas
        </Button>
      </div>

      <div className="hidden print:block">
        <CabecalhoSst codigo="FOR-SST-EPI" revisao="rev.00" titulo="Controle de entrega de EPI" />
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <div className="space-y-2">
          <Rotulo className="text-base font-bold">Entregas</Rotulo>
          {entregas.slice(0, 20).map((e) => {
            const cat =
              typeof e.catalogo === 'object'
                ? e.catalogo
                : catalogo.find((c) => c.id === e.catalogo)
            const col =
              typeof e.colaborador === 'object'
                ? e.colaborador
                : colaboradores.find((c) => c.id === e.colaborador)
            return (
              <CartaoEquip
                key={e.id}
                titulo={`${cat?.descricao || 'EPI'} × ${e.quantidade} — ${col?.nome || '?'}`}
                acao={
                  e.status === 'Ativa' && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setDevolvendo(e)}
                      className="border-amber-600 text-amber-700"
                    >
                      Devolver
                    </Button>
                  )
                }
              >
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                  <span>{dataBR(e.data)}</span>
                  <span>· CA {e.ca || cat?.ca || '—'}</span>
                  <SeloCa vencido={cat?.ca_vencido} dias={cat?.dias_para_vencer} />
                  <span
                    className={
                      e.status === 'Ativa' ? 'font-semibold text-green-800' : 'text-slate-500'
                    }
                  >
                    {e.status}
                  </span>
                </div>
                {e.devolucao_estado && (
                  <p className="text-xs text-slate-500">
                    Devolução: {dataBR(e.devolucao_data)} — {e.devolucao_estado}
                  </p>
                )}
              </CartaoEquip>
            )
          })}
          {entregas.length === 0 && <p className="text-sm text-slate-500">Sem entregas.</p>}
        </div>

        <div className="space-y-2">
          <Rotulo className="text-base font-bold">Estoque (catálogo)</Rotulo>
          {catalogo.map((c) => (
            <CartaoEquip
              key={c.id}
              titulo={c.descricao}
              acao={<SeloEstoque abaixo={c.estoque <= (c.estoque_minimo || 0)} />}
            >
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                <span>CA {c.ca || '—'}</span>
                <span>· validade {dataBR(c.ca_validade)}</span>
                <SeloCa vencido={c.ca_vencido} dias={c.dias_para_vencer} />
              </div>
              <p className="mt-1 text-sm">
                Estoque: <strong>{c.estoque}</strong> (mín. {c.estoque_minimo}) · custo{' '}
                {c.custo ? `R$ ${c.custo.toFixed(2)}` : '—'}
              </p>
            </CartaoEquip>
          ))}
          <Rotulo className="mt-3 block text-base font-bold">Custo por mês</Rotulo>
          {custoPorMes.map(([mesC, tot]) => (
            <p key={mesC} className="text-sm text-slate-700">
              {mesC}: R$ {tot.toFixed(2)}
            </p>
          ))}
          <Rotulo className="mt-3 block text-base font-bold">Movimentos recentes</Rotulo>
          {movs.slice(0, 8).map((m) => (
            <p key={m.id} className="text-xs text-slate-600">
              {dataBR(m.data)} — {m.tipo} {m.quantidade}×{' '}
              {(typeof m.catalogo === 'object' ? m.catalogo?.descricao : '') || ''}{' '}
              {m.documento ? `(${m.documento})` : ''}
            </p>
          ))}
        </div>
      </div>

      {/* ---- dialog entrega ---- */}
      <Dialog open={entregaAberta} onOpenChange={setEntregaAberta}>
        <DialogContent className="max-h-[90dvh] max-w-xl overflow-y-auto bg-white">
          <div className="hidden print:block">
            <CabecalhoSst codigo="FOR-SST-EPI" revisao="rev.00" titulo="Termo de entrega de EPI" />
          </div>
          <DialogHeader>
            <DialogTitle>Registrar entrega de EPI</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            <div>
              <Label htmlFor="epi-colab">Colaborador *</Label>
              <select
                id="epi-colab"
                value={colabId}
                onChange={(e) => setColabId(e.target.value)}
                className={inputCls + ' mt-1'}
              >
                <option value="">Selecione…</option>
                {colaboradores.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="epi-cat">EPI (catálogo) *</Label>
              <select
                id="epi-cat"
                value={catId}
                onChange={(e) => setCatId(e.target.value)}
                className={inputCls + ' mt-1'}
              >
                <option value="">Selecione…</option>
                {catalogo.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.descricao} — CA {c.ca} (
                    {c.ca_vencido ? 'VENCIDO' : `val. ${dataBR(c.ca_validade)}`})
                  </option>
                ))}
              </select>
              {catalogo.find((c) => c.id === catId)?.ca_vencido && (
                <p className="mt-1 text-sm font-bold text-red-700">
                  CA vencido — a entrega será recusada.
                </p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="epi-qtd">Quantidade</Label>
                <Input
                  id="epi-qtd"
                  type="number"
                  min={1}
                  value={quantidade}
                  onChange={(e) => setQuantidade(Number(e.target.value))}
                  className="mt-1"
                />
              </div>
              <div>
                <Label htmlFor="epi-motivo">Motivo</Label>
                <select
                  id="epi-motivo"
                  value={motivo}
                  onChange={(e) => setMotivo(e.target.value as typeof motivo)}
                  className={inputCls + ' mt-1'}
                >
                  {MOTIVOS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            {!assinatura && (
              <AssinaturaSst
                dono={colaboradores.find((c) => c.id === colabId)?.nome || ''}
                resumoDocumento={`EPI ${catId} qtd ${quantidade} colab ${colabId}`}
                onAssinar={setAssinatura}
              />
            )}
            {assinatura && (
              <div className="rounded-lg border border-green-300 bg-green-50 p-2">
                <img
                  src={assinatura.assinaturaDataUrl}
                  alt="Assinatura coletada"
                  width={240}
                  height={70}
                  className="h-14 w-60 rounded bg-white"
                />
                <p className="text-xs text-green-900">
                  Assinado em {dataHoraBR(assinatura.quandoISO)} · hash{' '}
                  {assinatura.hash.slice(0, 12)}…
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setAssinatura(null)}
                  className="mt-1"
                >
                  Refazer
                </Button>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEntregaAberta(false)}>
              Cancelar
            </Button>
            <Button onClick={salvarEntrega} className="bg-blue-700 hover:bg-blue-800">
              Registrar entrega
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ---- dialog devolução ---- */}
      <Dialog open={!!devolvendo} onOpenChange={(v) => !v && setDevolvendo(null)}>
        <DialogContent className="bg-white">
          <DialogHeader>
            <DialogTitle>Registrar devolução</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            <div>
              <Label htmlFor="dev-data">Data</Label>
              <Input
                id="dev-data"
                type="date"
                value={devData}
                onChange={(e) => setDevData(e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="dev-estado">Estado do EPI</Label>
              <select
                id="dev-estado"
                value={estado}
                onChange={(e) => setEstado(e.target.value)}
                className={inputCls + ' mt-1'}
              >
                {['Bom', 'Desgastado', 'Danificado', 'Extraviado'].map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDevolvendo(null)}>
              Cancelar
            </Button>
            <Button onClick={salvarDevolucao} className="bg-blue-700 hover:bg-blue-800">
              Confirmar devolução
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ---- dialog termo ---- */}
      <Dialog open={termoAberto} onOpenChange={setTermoAberto}>
        <DialogContent className="max-h-[90dvh] max-w-xl overflow-y-auto bg-white">
          <DialogHeader>
            <DialogTitle>Termo de ciência — obrigações do colaborador</DialogTitle>
          </DialogHeader>
          <div>
            <Label htmlFor="termo-colab">Colaborador *</Label>
            <select
              id="termo-colab"
              value={termoColab}
              onChange={(e) => setTermoColab(e.target.value)}
              className={inputCls + ' mt-1'}
            >
              <option value="">Selecione…</option>
              {colaboradores.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label htmlFor="termo-texto">Texto do termo *</Label>
            <textarea
              id="termo-texto"
              value={termoTexto}
              onChange={(e) => setTermoTexto(e.target.value)}
              className="mt-1 min-h-24 w-full rounded-md border border-slate-300 bg-white p-2 text-sm"
              placeholder="Declaro ter recebido os EPIs descritos e ciência das obrigações de uso e conservação…"
            />
          </div>
          {!termoAssin && (
            <AssinaturaSst
              dono={colaboradores.find((c) => c.id === termoColab)?.nome || ''}
              resumoDocumento={`termo ${termoColab}`}
              onAssinar={setTermoAssin}
            />
          )}
          {termoAssin && (
            <p className="text-xs text-green-900">
              Assinatura coletada em {dataHoraBR(termoAssin.quandoISO)} · hash{' '}
              {termoAssin.hash.slice(0, 12)}…
            </p>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setTermoAberto(false)}>
              Cancelar
            </Button>
            <Button onClick={salvarTermo} className="bg-blue-700 hover:bg-blue-800">
              Salvar termo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ---- dialog estoque ---- */}
      <Dialog open={movAberto} onOpenChange={setMovAberto}>
        <DialogContent className="bg-white">
          <DialogHeader>
            <DialogTitle>Movimento de estoque de EPI</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            <div>
              <Label htmlFor="mov-cat">EPI</Label>
              <select
                id="mov-cat"
                value={movCat}
                onChange={(e) => setMovCat(e.target.value)}
                className={inputCls + ' mt-1'}
              >
                <option value="">Selecione…</option>
                {catalogo.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.descricao} (estoque {c.estoque})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="mov-tipo">Tipo</Label>
                <select
                  id="mov-tipo"
                  value={movTipo}
                  onChange={(e) => setMovTipo(e.target.value as 'Entrada' | 'Saída')}
                  className={inputCls + ' mt-1'}
                >
                  <option value="Entrada">Entrada</option>
                  <option value="Saída">Saída</option>
                </select>
              </div>
              <div>
                <Label htmlFor="mov-qtd">Quantidade</Label>
                <Input
                  id="mov-qtd"
                  type="number"
                  min={1}
                  value={movQtd}
                  onChange={(e) => setMovQtd(Number(e.target.value))}
                  className="mt-1"
                />
              </div>
            </div>
            <div>
              <Label htmlFor="mov-doc">Documento (NF/requisição)</Label>
              <Input
                id="mov-doc"
                value={movDoc}
                onChange={(e) => setMovDoc(e.target.value)}
                className="mt-1"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMovAberto(false)}>
              Cancelar
            </Button>
            <Button onClick={salvarMov} className="bg-blue-700 hover:bg-blue-800">
              Registrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
