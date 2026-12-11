/** AbaTreinamentos — Fase 3 SST: catálogo de treinamentos (carga horária e
 *  periodicidade lidas dos parâmetros normativos/da própria ficha — nunca fixas
 *  no código), turmas com instrutor/resp. técnico/conteúdo, lista de presença
 *  com assinatura e certificado em PDF conforme NR-01. */
import { useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { toast } from '@/hooks/use-toast'
import { listarObras } from '@/services/obras'
import { listarColaboradoresSst, hashDocumento } from '@/services/seguranca'
import {
  listarTreinamentos,
  criarTreinamento,
  atualizarTreinamento,
  removerTreinamento,
  listarTurmas,
  criarTurma,
  atualizarTurma,
  itensPresencaDe,
  dataBR,
  dataHoraBR,
  diasRestantes,
} from '@/services/seguranca3'
import type { Treinamento, TurmaItemPresenca, TurmaTreinamento } from '@/types/seguranca3'
import type { ColaboradorSst } from '@/types/seguranca'
import { CartaoEquip, Rotulo, inputCls, Carregando, Vazio } from './uiSst'
import { CabecalhoSst } from './CabecalhoSst'
import { AssinaturaSst } from './AssinaturaSst'
import { useAlcadas } from '@/contexts/AlcadasContext'
import { useAuth } from '@/contexts/AuthContext'
import type { Usuario } from '@/types'
import { podeGravar, ehMaster } from '@/lib/alcadas'
import { AssinaturaRisco } from '@/components/AssinaturaRisco'
import { ImagemAssinaturaImpressa } from '@/components/ImagemAssinaturaImpressa'

/** Validade de reciclagem: fim da turma + periodicidade (meses). 0 = sem reciclagem. */
export function validadeDaTurma(t: TurmaTreinamento, periodicidadeMeses: number): string {
  if (!periodicidadeMeses || !t.fim) return ''
  const d = new Date(t.fim.slice(0, 10) + 'T00:00:00')
  if (Number.isNaN(d.getTime())) return ''
  d.setMonth(d.getMonth() + periodicidadeMeses)
  return d.toISOString().slice(0, 10)
}

const MODALIDADES = [
  { v: 'presencial', t: 'Presencial' },
  { v: 'ead', t: 'EAD' },
  { v: 'distancia', t: 'Semipresencial' },
  { v: 'palestra', t: 'Palestra' },
] as const

export default function AbaTreinamentos() {
  const [treins, setTreins] = useState<Treinamento[]>([])
  const [turmas, setTurmas] = useState<TurmaTreinamento[]>([])
  const [colabs, setColabs] = useState<ColaboradorSst[]>([])
  const [obras, setObras] = useState<{ id: string; nome: string }[]>([])
  const [carregando, setCarregando] = useState(true)
  const [obraFiltro, setObraFiltro] = useState('')

  // ---- formulário catálogo
  const [dlgTrein, setDlgTrein] = useState(false)
  const [editTreinId, setEditTreinId] = useState<string | null>(null)
  const [fNome, setFNome] = useState('')
  const [fNr, setFNr] = useState('')
  const [fModalidade, setFModalidade] = useState<(typeof MODALIDADES)[number]['v']>('presencial')
  const [fCarga, setFCarga] = useState(0)
  const [fPeriodicidade, setFPeriodicidade] = useState(12)

  // ---- formulário turma
  const [dlgTurma, setDlgTurma] = useState(false)
  const [editTurmaId, setEditTurmaId] = useState<string | null>(null)
  const [tObra, setTObra] = useState('')
  const [tTreinId, setTTreinId] = useState('')
  const [tInicio, setTInicio] = useState('')
  const [tFim, setTFim] = useState('')
  const [tInstrutor, setTInstrutor] = useState('')
  const [tQualif, setTQualif] = useState('')
  const [tRespTec, setTRespTec] = useState('')
  const [tConteudo, setTConteudo] = useState('')
  const [tConcluida, setTConcluida] = useState(false)
  const [presencas, setPresencas] = useState<TurmaItemPresenca[]>([])
  const [busca, setBusca] = useState('')

  // certificado
  const [certTurma, setCertTurma] = useState<TurmaTreinamento | null>(null)

  // Alçada de assinatura (mesmo gate das outras abas SST): criador do registro,
  // papel Segurança/RH ou masters Marlon/Carla; assinatura gravada é leitura para todos.
  const { usuario } = useAuth() as { usuario?: (Usuario & { papel?: string }) | null }
  const { nivel } = useAlcadas()
  const podeSalvarAba = podeGravar(nivel('Segurança'))
  const podeEditarRegistro = (criadoPor?: string) => {
    if (!usuario || !podeSalvarAba) return false
    if (ehMaster(usuario.email)) return true
    if (usuario.papel === 'Segurança' || usuario.papel === 'RH') return true
    const eu = usuario.name || ''
    return !!criadoPor && (criadoPor === eu || criadoPor === usuario.email)
  }

  async function carregar() {
    setCarregando(true)
    try {
      const [ts, tu, cs, ob] = await Promise.all([
        listarTreinamentos(),
        listarTurmas(),
        listarColaboradoresSst(),
        listarObras(),
      ])
      setTreins(ts)
      setTurmas(tu)
      setColabs(cs)
      setObras(ob.map((o) => ({ id: o.id, nome: o.nome })))
    } catch (e) {
      toast({
        title: 'Erro ao carregar treinamentos',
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

  function abrirNovoTreinamento() {
    setEditTreinId(null)
    setFNome('')
    setFNr('')
    setFModalidade('presencial')
    setFCarga(0)
    setFPeriodicidade(12)
    setDlgTrein(true)
  }
  function abrirEdicaoTreinamento(t: Treinamento) {
    setEditTreinId(t.id)
    setFNome(t.nome)
    setFNr(t.nr || '')
    setFModalidade(t.modalidade)
    setFCarga(t.cargaHoraria || 0)
    setFPeriodicidade(t.periodicidadeMeses || 0)
    setDlgTrein(true)
  }
  async function salvarTreinamento() {
    if (!fNome.trim()) {
      toast({ title: 'Informe o nome do treinamento', variant: 'destructive' })
      return
    }
    const dados = {
      nome: fNome.trim(),
      nr: fNr.trim(),
      modalidade: fModalidade,
      cargaHoraria: fCarga,
      periodicidadeMeses: fPeriodicidade,
      ativo: true,
    }
    try {
      if (editTreinId) await atualizarTreinamento(editTreinId, dados)
      else await criarTreinamento(dados)
      toast({ title: editTreinId ? 'Treinamento atualizado' : 'Treinamento cadastrado' })
      setDlgTrein(false)
      void carregar()
    } catch (e) {
      toast({
        title: 'Erro ao salvar',
        description: String((e as Error).message || e),
        variant: 'destructive',
      })
    }
  }

  function abrirNovaTurma() {
    setEditTurmaId(null)
    setTObra(obras[0]?.id || '')
    setTTreinId(treins[0]?.id || '')
    setTInicio('')
    setTFim('')
    setTInstrutor('')
    setTQualif('')
    setTRespTec('')
    setTConteudo('')
    setTConcluida(false)
    setPresencas([])
    setBusca('')
    setDlgTurma(true)
  }
  function abrirEdicaoTurma(tu: TurmaTreinamento) {
    setEditTurmaId(tu.id)
    setTObra(typeof tu.obra === 'object' ? tu.obra?.id || '' : tu.obra)
    setTTreinId(typeof tu.treinamento === 'object' ? tu.treinamento?.id || '' : tu.treinamento)
    setTInicio(tu.inicio?.slice(0, 10) || '')
    setTFim(tu.fim?.slice(0, 10) || '')
    setTInstrutor(tu.instrutor || '')
    setTQualif(tu.qualificacaoInstrutor || '')
    setTRespTec(tu.respTecnico || '')
    setTConteudo(tu.conteudo || '')
    setTConcluida(tu.concluida)
    setPresencas(itensPresencaDe(tu))
    setBusca('')
    setDlgTurma(true)
  }

  const colabFiltrados = useMemo(() => {
    const q = busca.trim().toLowerCase()
    const jaNasPresencas = new Set(presencas.map((p) => p.colaborador))
    return colabs
      .filter((c) => c.situacao === 'Ativo')
      .filter((c) => !q || c.nome.toLowerCase().includes(q))
      .filter((c) => !jaNasPresencas.has(c.id))
      .slice(0, 12)
  }, [colabs, busca, presencas])

  function incluirColab(c: ColaboradorSst) {
    setPresencas((p) => [
      ...p,
      { colaborador: c.id, nome: c.nome, status: 'presente', resultado: '' },
    ])
  }
  async function salvarTurma() {
    if (!tObra || !tTreinId || !tInicio) {
      toast({ title: 'Informe obra, treinamento e data de início', variant: 'destructive' })
      return
    }
    if (!tRespTec.trim()) {
      toast({ title: 'Informe o responsável técnico (exigido pela NR-01)', variant: 'destructive' })
      return
    }
    const dados = {
      obra: tObra,
      treinamento: tTreinId,
      inicio: tInicio,
      fim: tFim || tInicio,
      instrutor: tInstrutor.trim(),
      qualificacaoInstrutor: tQualif.trim(),
      respTecnico: tRespTec.trim(),
      conteudo: tConteudo.trim(),
      itens: presencas,
      concluida: tConcluida,
    }
    try {
      if (editTurmaId) await atualizarTurma(editTurmaId, dados)
      else await criarTurma(dados)
      toast({ title: editTurmaId ? 'Turma atualizada' : 'Turma criada' })
      setDlgTurma(false)
      void carregar()
    } catch (e) {
      toast({
        title: 'Erro ao salvar turma',
        description: String((e as Error).message || e),
        variant: 'destructive',
      })
    }
  }

  const turmasVisiveis = useMemo(
    () => (obraFiltro ? turmas.filter((t) => String(t.obra) === obraFiltro) : turmas),
    [turmas, obraFiltro],
  )
  // Turma aberta no formulário (para assinatura e alçada do registro)
  const turmaEditada = editTurmaId ? turmas.find((t) => t.id === editTurmaId) || null : null

  if (carregando) return <Carregando />

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <select
          aria-label="Filtrar turmas por obra"
          value={obraFiltro}
          onChange={(e) => setObraFiltro(e.target.value)}
          className={inputCls + ' max-w-xs'}
        >
          <option value="">Todas as obras</option>
          {obras.map((o) => (
            <option key={o.id} value={o.id}>
              {o.nome}
            </option>
          ))}
        </select>
        <div className="flex gap-2">
          <Button variant="outline" onClick={abrirNovoTreinamento}>
            Novo treinamento
          </Button>
          <Button onClick={abrirNovaTurma}>Abrir turma</Button>
        </div>
      </div>

      {/* -------------------------- catálogo -------------------------- */}
      <CartaoEquip titulo="Catálogo de treinamentos (carga horária e reciclagem parametrizadas)">
        {treins.length === 0 ? (
          <Vazio>Nenhum treinamento cadastrado.</Vazio>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-slate-600">
                  <th className="py-1.5">Treinamento</th>
                  <th>NR</th>
                  <th>Modalidade</th>
                  <th>Carga (h)</th>
                  <th>Reciclagem</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {treins.map((t) => (
                  <tr key={t.id} className="border-b border-slate-100">
                    <td className="py-1.5 font-medium text-slate-800">{t.nome}</td>
                    <td>{t.nr || '—'}</td>
                    <td>{MODALIDADES.find((m) => m.v === t.modalidade)?.t || t.modalidade}</td>
                    <td>{t.cargaHoraria || '—'}</td>
                    <td>
                      {t.periodicidadeMeses ? `${t.periodicidadeMeses} meses` : 'Sem reciclagem'}
                    </td>
                    <td className="text-right">
                      <Button size="sm" variant="ghost" onClick={() => abrirEdicaoTreinamento(t)}>
                        Editar
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CartaoEquip>

      {/* -------------------------- turmas -------------------------- */}
      <CartaoEquip titulo={`Turmas (${turmasVisiveis.length})`}>
        {turmasVisiveis.length === 0 ? (
          <Vazio>Nenhuma turma registrada.</Vazio>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {turmasVisiveis.map((tu) => {
              const nomeTrein =
                typeof tu.treinamento === 'object' ? tu.treinamento?.nome || '—' : '—'
              const per = treins.find(
                (x) =>
                  String(tu.treinamento) === x.id ||
                  (typeof tu.treinamento === 'object' && tu.treinamento?.id === x.id),
              )
              const validade = validadeDaTurma(tu, per?.periodicidadeMeses || 0)
              const dias = validade ? diasRestantes(validade) : null
              const presencasTurma = itensPresencaDe(tu)
              return (
                <div key={tu.id} className="rounded-lg border border-slate-200 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-slate-800">{nomeTrein}</p>
                      <p className="text-xs text-slate-500">
                        {dataBR(tu.inicio)}
                        {tu.fim && tu.fim !== tu.inicio ? ` a ${dataBR(tu.fim)}` : ''} ·{' '}
                        {presencasTurma.length} participante(s) ·{' '}
                        {tu.concluida ? 'Concluída' : 'Em andamento'}
                      </p>
                    </div>
                    {dias !== null && (
                      <span
                        className={
                          'rounded-full border px-2 py-0.5 text-[11px] font-semibold ' +
                          (dias < 0
                            ? 'border-red-300 bg-red-100 text-red-800'
                            : dias <= 30
                              ? 'border-amber-300 bg-amber-100 text-amber-800'
                              : 'border-green-300 bg-green-100 text-green-800')
                        }
                      >
                        {dias < 0 ? `Reciclagem vencida há ${-dias}d` : `Reciclagem em ${dias}d`}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    Instrutor: {tu.instrutor || '—'}
                    {tu.respTecnico ? ` · Resp. técnico: ${tu.respTecnico}` : ''}
                  </p>
                  <div className="mt-2 flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => abrirEdicaoTurma(tu)}>
                      Editar
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setCertTurma(tu)}
                      disabled={!tu.concluida}
                    >
                      Certificado (PDF)
                    </Button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </CartaoEquip>

      {/* dialog catálogo */}
      <Dialog open={dlgTrein} onOpenChange={setDlgTrein}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editTreinId ? 'Editar treinamento' : 'Novo treinamento'}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            <div>
              <Rotulo htmlFor="tr-nome">Nome</Rotulo>
              <Input
                id="tr-nome"
                className={inputCls}
                value={fNome}
                onChange={(e) => setFNome(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Rotulo htmlFor="tr-nr">NR</Rotulo>
                <Input
                  id="tr-nr"
                  className={inputCls}
                  placeholder="Ex.: NR-35"
                  value={fNr}
                  onChange={(e) => setFNr(e.target.value)}
                />
              </div>
              <div>
                <Rotulo htmlFor="tr-mod">Modalidade</Rotulo>
                <select
                  id="tr-mod"
                  aria-label="Modalidade"
                  className={inputCls}
                  value={fModalidade}
                  onChange={(e) => setFModalidade(e.target.value as typeof fModalidade)}
                >
                  {MODALIDADES.map((m) => (
                    <option key={m.v} value={m.v}>
                      {m.t}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Rotulo htmlFor="tr-carga">Carga horária (h)</Rotulo>
                <Input
                  id="tr-carga"
                  type="number"
                  min={0}
                  className={inputCls}
                  value={fCarga}
                  onChange={(e) => setFCarga(Number(e.target.value))}
                />
              </div>
              <div>
                <Rotulo htmlFor="tr-per">Reciclagem (meses, 0 = sem)</Rotulo>
                <Input
                  id="tr-per"
                  type="number"
                  min={0}
                  className={inputCls}
                  value={fPeriodicidade}
                  onChange={(e) => setFPeriodicidade(Number(e.target.value))}
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDlgTrein(false)}>
              Cancelar
            </Button>
            <Button onClick={salvarTreinamento}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* dialog turma */}
      <Dialog open={dlgTurma} onOpenChange={setDlgTurma}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editTurmaId ? 'Editar turma' : 'Nova turma'}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Rotulo htmlFor="tu-obra">Obra</Rotulo>
                <select
                  id="tu-obra"
                  aria-label="Obra"
                  className={inputCls}
                  value={tObra}
                  onChange={(e) => setTObra(e.target.value)}
                >
                  <option value="">Selecione…</option>
                  {obras.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.nome}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Rotulo htmlFor="tu-trein">Treinamento</Rotulo>
                <select
                  id="tu-trein"
                  aria-label="Treinamento"
                  className={inputCls}
                  value={tTreinId}
                  onChange={(e) => setTTreinId(e.target.value)}
                >
                  <option value="">Selecione…</option>
                  {treins.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nome}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Rotulo htmlFor="tu-ini">Início</Rotulo>
                <Input
                  id="tu-ini"
                  type="date"
                  className={inputCls}
                  value={tInicio}
                  onChange={(e) => setTInicio(e.target.value)}
                />
              </div>
              <div>
                <Rotulo htmlFor="tu-fim">Fim</Rotulo>
                <Input
                  id="tu-fim"
                  type="date"
                  className={inputCls}
                  value={tFim}
                  onChange={(e) => setTFim(e.target.value)}
                />
              </div>
            </div>
            <div>
              <Rotulo htmlFor="tu-instr">Instrutor</Rotulo>
              <Input
                id="tu-instr"
                className={inputCls}
                value={tInstrutor}
                onChange={(e) => setTInstrutor(e.target.value)}
              />
            </div>
            <div>
              <Rotulo htmlFor="tu-qual">Qualificação do instrutor</Rotulo>
              <Input
                id="tu-qual"
                className={inputCls}
                value={tQualif}
                onChange={(e) => setTQualif(e.target.value)}
              />
            </div>
            <div>
              <Rotulo htmlFor="tu-resp">Responsável técnico</Rotulo>
              <Input
                id="tu-resp"
                className={inputCls}
                value={tRespTec}
                onChange={(e) => setTRespTec(e.target.value)}
              />
            </div>
            <div>
              <Rotulo htmlFor="tu-cont">Conteúdo programático</Rotulo>
              <Textarea
                id="tu-cont"
                className={inputCls}
                rows={3}
                value={tConteudo}
                onChange={(e) => setTConteudo(e.target.value)}
              />
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                id="tu-conc"
                checked={tConcluida}
                onCheckedChange={(v) => setTConcluida(v === true)}
              />
              <Rotulo htmlFor="tu-conc" className="mb-0">
                Turma concluída
              </Rotulo>
            </div>

            <div>
              <Rotulo>Lista de presença</Rotulo>
              <div className="rounded-lg border border-slate-200 p-2">
                {presencas.length === 0 && (
                  <p className="text-sm text-slate-500">Nenhum participante.</p>
                )}
                {presencas.map((p, i) => (
                  <div
                    key={p.colaborador}
                    className="flex flex-wrap items-center gap-2 border-b py-1.5 last:border-0"
                  >
                    <span className="min-w-[140px] flex-1 text-sm font-medium text-slate-800">
                      {p.nome}
                    </span>
                    <select
                      aria-label={`Presença de ${p.nome}`}
                      className={inputCls + ' w-auto'}
                      value={p.status}
                      onChange={(e) =>
                        setPresencas((arr) =>
                          arr.map((x, xi) =>
                            xi === i
                              ? { ...x, status: e.target.value as TurmaItemPresenca['status'] }
                              : x,
                          ),
                        )
                      }
                    >
                      <option value="presente">Presente</option>
                      <option value="falta">Falta</option>
                      <option value="justificado">Justificado</option>
                    </select>
                    <select
                      aria-label={`Resultado de ${p.nome}`}
                      className={inputCls + ' w-auto'}
                      value={p.resultado}
                      onChange={(e) =>
                        setPresencas((arr) =>
                          arr.map((x, xi) =>
                            xi === i
                              ? {
                                  ...x,
                                  resultado: e.target.value as TurmaItemPresenca['resultado'],
                                }
                              : x,
                          ),
                        )
                      }
                    >
                      <option value="">Resultado…</option>
                      <option value="aprovado">Aprovado</option>
                      <option value="reprovado">Reprovado</option>
                    </select>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setPresencas((arr) => arr.filter((_, xi) => xi !== i))}
                    >
                      Remover
                    </Button>
                  </div>
                ))}
                <div className="mt-2 flex gap-2">
                  <Input
                    aria-label="Buscar colaborador ativo"
                    placeholder="Buscar colaborador ativo…"
                    className={inputCls}
                    value={busca}
                    onChange={(e) => setBusca(e.target.value)}
                  />
                </div>
                {busca.trim() !== '' && (
                  <div className="mt-1 rounded border border-slate-200">
                    {colabFiltrados.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        className="block w-full px-2 py-1 text-left text-sm hover:bg-slate-50"
                        onClick={() => {
                          incluirColab(c)
                          setBusca('')
                        }}
                      >
                        {c.nome}
                      </button>
                    ))}
                    {colabFiltrados.length === 0 && (
                      <p className="px-2 py-1 text-sm text-slate-500">
                        Nenhum colaborador encontrado.
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>

            {turmaEditada && (
              <AssinaturaRisco
                colecao="sst_fase3_turmas"
                fichaId={turmaEditada.id}
                papel="Responsável pela turma"
                assinatura={turmaEditada.assinatura_risco || ''}
                podeAssinar={podeEditarRegistro(turmaEditada.criado_por)}
                avisoSemAlcada="Sem alçada de edição nesta turma: você pode consultar a assinatura, mas não assinar."
                aoAssinar={(dataUrl) => {
                  // A gravação em si é update de campo único (salvarAssinatura);
                  // aqui só atualiza o estado local (lista otimista + certificado aberto).
                  setTurmas((xs) =>
                    xs.map((x) =>
                      x.id === turmaEditada.id ? { ...x, assinatura_risco: dataUrl } : x,
                    ),
                  )
                  setCertTurma((c) =>
                    c && c.id === turmaEditada.id ? { ...c, assinatura_risco: dataUrl } : c,
                  )
                }}
              />
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDlgTurma(false)}>
              Cancelar
            </Button>
            <Button onClick={salvarTurma}>Salvar turma</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* dialog certificado */}
      {certTurma && (
        <Dialog open onOpenChange={(v) => !v && setCertTurma(null)}>
          <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
            <DialogHeader>
              <DialogTitle>Certificado (imprimir/salvar PDF)</DialogTitle>
            </DialogHeader>
            <CertificadoPdf turma={certTurma} treins={treins} />
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}

/** Certificado NR-01: conteúdo, carga horária, instrutor e responsável técnico. */
function CertificadoPdf({ turma, treins }: { turma: TurmaTreinamento; treins: Treinamento[] }) {
  const per = treins.find(
    (x) =>
      x.id === (typeof turma.treinamento === 'object' ? turma.treinamento?.id : turma.treinamento),
  )
  const carga = per?.cargaHoraria || 0
  const presencasOk = itensPresencaDe(turma).filter((p) => p.status !== 'falta')
  const conteudo = turma.conteudo || per?.nome || ''

  async function imprimir() {
    const hash = await hashDocumento(
      `${turma.id}|${carga}|${turma.instrutor}|${turma.respTecnico}|${presencasOk.length}`,
    )
    const el = document.getElementById('cert-corpo')
    if (!el) return
    el.setAttribute('data-hash', hash)
    window.print()
  }

  return (
    <div id="cert-folha">
      {/* CSS de impressão do certificado: só a folha sai na página, com fundo
          branco e texto escuro (mesma técnica da APR/OS). */}
      <style>{`
        @media print {
          body * { visibility: hidden; }
          #cert-folha, #cert-folha * { visibility: visible; }
          #cert-folha {
            position: absolute;
            inset: 0 auto auto 0;
            width: 100%;
            margin: 0;
            padding: 8mm;
            background: #fff !important;
            color: #0f172a !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          [data-slot="dialog-content"], [role="dialog"] {
            background: transparent !important;
            border: 0 !important;
            box-shadow: none !important;
            overflow: visible !important;
            max-height: none !important;
            max-width: none !important;
            inset: auto !important;
            position: static !important;
            transform: none !important;
          }
          body { background: #fff !important; }
          nav, aside { display: none !important; }
        }
      `}</style>
      <CabecalhoSst
        codigo="FOR-SST-06"
        revisao="rev.00"
        titulo="Certificado de Treinamento"
        subtitulo="NR-01 — elemento do programa de treinamento"
      />
      <div
        id="cert-corpo"
        className="space-y-3 rounded-lg border border-slate-200 p-4 print:border-0"
      >
        <p className="text-sm">
          Certificamos que os colaboradores abaixo participaram do treinamento{' '}
          <strong>{per?.nome || '—'}</strong>
          {per?.nr ? ` (${per.nr})` : ''}, com o seguinte conteúdo programático:
        </p>
        <p className="whitespace-pre-line text-sm text-slate-700">{conteudo}</p>
        <ul className="ml-4 list-disc space-y-0.5 text-sm text-slate-700">
          <li>
            Carga horária: <strong>{carga} horas</strong>
          </li>
          <li>
            Período: {dataBR(turma.inicio)}
            {turma.fim && turma.fim !== turma.inicio ? ` a ${dataBR(turma.fim)}` : ''}
          </li>
          <li>
            Modalidade:{' '}
            {per?.modalidade === 'ead'
              ? 'EAD'
              : per?.modalidade === 'distancia'
                ? 'Semipresencial'
                : per?.modalidade === 'palestra'
                  ? 'Palestra'
                  : 'Presencial'}
          </li>
        </ul>
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div>
            <span className="font-semibold">Instrutor:</span> {turma.instrutor || '—'}
            {turma.qualificacaoInstrutor ? ` — ${turma.qualificacaoInstrutor}` : ''}
          </div>
          <div>
            <span className="font-semibold">Responsável técnico:</span> {turma.respTecnico || '—'}
          </div>
        </div>
        <div>
          <p className="mb-1 font-semibold text-slate-800">Participantes</p>
          <ol className="ml-4 list-decimal text-sm">
            {presencasOk.map((p) => (
              <li key={p.colaborador}>{p.nome}</li>
            ))}
          </ol>
        </div>
        <div className="flex items-end justify-between gap-6 pt-6">
          <div className="border-t border-slate-400 px-8 pt-1 text-center text-xs">
            {turma.instrutor || 'Instrutor'}
            <div className="text-[10px] text-slate-500">Instrutor</div>
          </div>
          <div className="border-t border-slate-400 px-8 pt-1 text-center text-xs">
            {turma.respTecnico || 'Responsável técnico'}
            <div className="text-[10px] text-slate-500">
              Responsável técnico — Planner Engenharia
            </div>
          </div>
        </div>
        <ImagemAssinaturaImpressa
          registro={turma}
          rotulo="Assinatura (risco)"
          legenda="Responsável pelo registro da turma — Planner Engenharia"
        />
        <p className="text-right text-[10px] text-slate-400">
          Verificação de autenticidade: {dataHoraBR(new Date().toISOString())}
        </p>
      </div>
      <div className="mt-3 flex justify-end print:hidden">
        <Button onClick={() => void imprimir()}>Imprimir / salvar PDF</Button>
      </div>
    </div>
  )
}
