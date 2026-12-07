/** AbaSaude — Fase 3 SST: ASO (admissional, periódico, retorno ao trabalho,
 *  mudança de risco, demissional) com aptidões específicas e validade conforme
 *  PCMSO; atestados/afastamentos com período e CID. O CID fica visível somente
 *  para o perfil Saúde Ocupacional (o servidor zera o campo para os demais);
 *  nunca aparece em exportações (CSV/PDF). Shape real da 0025:
 *  tipo lowercase, dataEmissao, resultado lowercase, aptidoes boolean, diasPerdidos. */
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
import { usePerfis } from '@/hooks/usePerfis'
import { listarObras } from '@/services/obras'
import { listarColaboradoresSst } from '@/services/seguranca'
import {
  listarAsos,
  criarAso,
  atualizarAso,
  removerAso,
  listarAtestados,
  criarAtestado,
  atualizarAtestado,
  removerAtestado,
  dataBR,
  diasRestantes,
} from '@/services/seguranca3'
import type { Aso, AsoItemAptidao, Atestado, TipoAso, TipoAtestado } from '@/types/seguranca3'
import type { ColaboradorSst } from '@/types/seguranca'
import { CartaoEquip, Rotulo, inputCls, Carregando, Vazio } from './uiSst'

const TIPOS_ASO: { valor: TipoAso; rotulo: string }[] = [
  { valor: 'admissional', rotulo: 'Admissional' },
  { valor: 'periodico', rotulo: 'Periódico' },
  { valor: 'retorno', rotulo: 'Retorno ao trabalho' },
  { valor: 'mudanca_risco', rotulo: 'Mudança de risco' },
  { valor: 'demissional', rotulo: 'Demissional' },
]

const TIPOS_ATESTADO: { valor: TipoAtestado; rotulo: string }[] = [
  { valor: 'atestado', rotulo: 'Atestado' },
  { valor: 'afastamento', rotulo: 'Afastamento' },
]

const RESULTADOS: { valor: Aso['resultado']; rotulo: string }[] = [
  { valor: 'apto', rotulo: 'Apto' },
  { valor: 'apto_com_restricao', rotulo: 'Apto com restrição' },
  { valor: 'inapto', rotulo: 'Inapto' },
]

const APTIDOES: { campo: keyof AsoItemAptidao; rotulo: string }[] = [
  { campo: 'altura', rotulo: 'Trabalho em altura' },
  { campo: 'confinado', rotulo: 'Espaço confinado' },
  { campo: 'eletricidade', rotulo: 'Eletricidade' },
  { campo: 'maquinas', rotulo: 'Operação de máquinas' },
]

const rotuloAso = (t: string) => TIPOS_ASO.find((x) => x.valor === t)?.rotulo || t
const rotuloResultado = (r: string) => RESULTADOS.find((x) => x.valor === r)?.rotulo || r

export default function AbaSaude() {
  const { perfil } = usePerfis()
  // Perfil Saúde Ocupacional: papel 'Segurança' OU 'RH' (mesma regra do hook sst3.pb.js),
  // ou e-mail com marcação @saude / contendo "saúde".
  const ehSaude = useMemo(() => {
    const email = perfil?.email || ''
    return perfil?.papel === 'Segurança' || perfil?.papel === 'RH' || /saude|saúde/i.test(email)
  }, [perfil])

  const [asos, setAsos] = useState<Aso[]>([])
  const [atestados, setAtestados] = useState<Atestado[]>([])
  const [colabs, setColabs] = useState<ColaboradorSst[]>([])
  const [obras, setObras] = useState<{ id: string; nome: string }[]>([])
  const [carregando, setCarregando] = useState(true)
  const [obraFiltro, setObraFiltro] = useState('')

  // ---- ASO
  const [dlgAso, setDlgAso] = useState(false)
  const [editAsoId, setEditAsoId] = useState<string | null>(null)
  const [aObra, setAObra] = useState('')
  const [aColab, setAColab] = useState('')
  const [aTipo, setATipo] = useState<TipoAso>('periodico')
  const [aDataEmissao, setADataEmissao] = useState('')
  const [aValidade, setAValidade] = useState('')
  const [aMedico, setAMedico] = useState('')
  const [aCrm, setACrm] = useState('')
  const [aResultado, setAResultado] = useState<Aso['resultado']>('apto')
  const [aAptidoes, setAAptidoes] = useState<AsoItemAptidao>({
    altura: true,
    confinado: true,
    eletricidade: true,
    maquinas: true,
  })
  const [aObs, setAObs] = useState('')

  // ---- atestado
  const [dlgAtest, setDlgAtest] = useState(false)
  const [editAtestId, setEditAtestId] = useState<string | null>(null)
  const [atObra, setAtObra] = useState('')
  const [atColab, setAtColab] = useState('')
  const [atTipo, setAtTipo] = useState<TipoAtestado>('atestado')
  const [atInicio, setAtInicio] = useState('')
  const [atFim, setAtFim] = useState('')
  const [atDias, setAtDias] = useState(0)
  const [atCid, setAtCid] = useState('')
  const [atConsentimento, setAtConsentimento] = useState(false)

  useEffect(() => {
    void (async () => {
      setCarregando(true)
      try {
        const [as, ats, cs, ob] = await Promise.all([
          listarAsos(),
          listarAtestados(),
          listarColaboradoresSst(),
          listarObras(),
        ])
        setAsos(as)
        setAtestados(ats)
        setColabs(cs)
        setObras(ob.map((o) => ({ id: o.id, nome: o.nome })))
      } catch (e) {
        toast({
          title: 'Erro ao carregar dados de saúde',
          description: String((e as Error).message || e),
          variant: 'destructive',
        })
      } finally {
        setCarregando(false)
      }
    })()
  }, [])

  const nomeDe = (id: string) => colabs.find((c) => c.id === id)?.nome || '—'

  const aptidoesVazias = (): AsoItemAptidao => ({
    altura: true,
    confinado: true,
    eletricidade: true,
    maquinas: true,
  })

  async function salvarAso() {
    if (!aObra || !aColab || !aDataEmissao) {
      toast({ title: 'Informe obra, colaborador e data de emissão do ASO', variant: 'destructive' })
      return
    }
    const dados = {
      obra: aObra,
      colaborador: aColab,
      tipo: aTipo,
      dataEmissao: aDataEmissao,
      validade: aValidade,
      medico: aMedico.trim(),
      crm: aCrm.trim(),
      resultado: aResultado,
      aptidoes: aAptidoes,
      obs: aObs.trim(),
    }
    try {
      if (editAsoId) await atualizarAso(editAsoId, dados)
      else await criarAso(dados)
      toast({ title: editAsoId ? 'ASO atualizado' : 'ASO registrado' })
      setDlgAso(false)
      setAsos(await listarAsos())
    } catch (e) {
      toast({
        title: 'Erro ao salvar ASO',
        description: String((e as Error).message || e),
        variant: 'destructive',
      })
    }
  }

  async function salvarAtestado() {
    if (!atObra || !atColab || !atInicio) {
      toast({ title: 'Informe obra, colaborador e data de início', variant: 'destructive' })
      return
    }
    // CID só é enviado quando o usuário tem o perfil Saúde Ocupacional (o servidor
    // também zera o campo para os demais — dupla barreira).
    const cid = ehSaude ? atCid.trim() : ''
    try {
      const dados = {
        obra: atObra,
        colaborador: atColab,
        tipo: atTipo,
        inicio: atInicio,
        fim: atFim || atInicio,
        diasPerdidos: atDias,
        cid,
        consentimento: ehSaude ? atConsentimento : false,
      }
      if (editAtestId) await atualizarAtestado(editAtestId, dados)
      else await criarAtestado(dados)
      toast({ title: editAtestId ? 'Atestado atualizado' : 'Atestado registrado' })
      setDlgAtest(false)
      setAtestados(await listarAtestados())
    } catch (e) {
      toast({
        title: 'Erro ao salvar atestado',
        description: String((e as Error).message || e),
        variant: 'destructive',
      })
    }
  }

  function abrirNovoAso() {
    setEditAsoId(null)
    setAObra(obras[0]?.id || '')
    setAColab('')
    setATipo('periodico')
    setADataEmissao('')
    setAValidade('')
    setAMedico('')
    setACrm('')
    setAResultado('apto')
    setAAptidoes(aptidoesVazias())
    setAObs('')
    setDlgAso(true)
  }

  function abrirEdicaoAso(a: Aso) {
    setEditAsoId(a.id)
    setAObra(typeof a.obra === 'object' ? a.obra?.id || '' : a.obra || '')
    setAColab(typeof a.colaborador === 'object' ? a.colaborador?.id || '' : a.colaborador)
    setATipo(a.tipo)
    setADataEmissao(a.dataEmissao?.slice(0, 10) || '')
    setAValidade(a.validade?.slice(0, 10) || '')
    setAMedico(a.medico || '')
    setACrm(a.crm || '')
    setAResultado(a.resultado)
    setAAptidoes(
      typeof a.aptidoes === 'object' && a.aptidoes !== null
        ? (a.aptidoes as AsoItemAptidao)
        : aptidoesVazias(),
    )
    setAObs(a.obs || '')
    setDlgAso(true)
  }

  function abrirNovoAtest() {
    setEditAtestId(null)
    setAtObra(obras[0]?.id || '')
    setAtColab('')
    setAtTipo('atestado')
    setAtInicio('')
    setAtFim('')
    setAtDias(0)
    setAtCid('')
    setAtConsentimento(false)
    setDlgAtest(true)
  }

  function abrirEdicaoAtest(a: Atestado) {
    setEditAtestId(a.id)
    setAtObra(typeof a.obra === 'object' ? a.obra?.id || '' : a.obra || '')
    setAtColab(typeof a.colaborador === 'object' ? a.colaborador?.id || '' : a.colaborador)
    setAtTipo(a.tipo)
    setAtInicio(a.inicio?.slice(0, 10) || '')
    setAtFim(a.fim?.slice(0, 10) || '')
    setAtDias(a.diasPerdidos || 0)
    setAtCid(a.cid || '')
    setAtConsentimento(!!a.consentimento)
    setDlgAtest(true)
  }

  const asosVisiveis = useMemo(
    () => (obraFiltro ? asos.filter((a) => String(a.obra) === obraFiltro) : asos),
    [asos, obraFiltro],
  )
  const atestVisiveis = useMemo(
    () => (obraFiltro ? atestados.filter((a) => String(a.obra) === obraFiltro) : atestados),
    [atestados, obraFiltro],
  )

  if (carregando) return <Carregando rotulo="Carregando dados de saúde…" />

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <select
          aria-label="Filtrar por obra"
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
          <Button variant="outline" onClick={abrirNovoAso}>
            Registrar ASO
          </Button>
          <Button onClick={abrirNovoAtest}>Registrar atestado</Button>
        </div>
      </div>

      {/* ------------------------------------ ASO */}
      <CartaoEquip titulo={`ASO — Atestado de Saúde Ocupacional (${asosVisiveis.length})`}>
        {asosVisiveis.length === 0 ? (
          <Vazio>Nenhum ASO registrado.</Vazio>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-slate-600">
                  <th className="py-1.5">Colaborador</th>
                  <th>Tipo</th>
                  <th>Emissão</th>
                  <th>Validade</th>
                  <th>Resultado</th>
                  <th>Aptidões</th>
                  <th>Médico</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {asosVisiveis.map((a) => {
                  const colabId =
                    typeof a.colaborador === 'object' ? a.colaborador?.id : a.colaborador
                  const valid = a.validade?.slice(0, 10) || ''
                  const dias = valid ? diasRestantes(valid) : null
                  const ap = (
                    a.aptidoes && typeof a.aptidoes === 'object' ? a.aptidoes : {}
                  ) as Partial<AsoItemAptidao>
                  return (
                    <tr key={a.id} className="border-b border-slate-100">
                      <td className="py-1.5 font-medium text-slate-800">{nomeDe(colabId || '')}</td>
                      <td>{rotuloAso(a.tipo)}</td>
                      <td>{dataBR(a.dataEmissao)}</td>
                      <td>
                        {valid ? dataBR(valid) : '—'}
                        {dias !== null && (
                          <span
                            className={
                              'ml-1 rounded-full px-1.5 text-[10px] font-semibold ' +
                              (dias < 0
                                ? 'bg-red-100 text-red-700'
                                : dias <= 30
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-green-100 text-green-700')
                            }
                          >
                            {dias < 0 ? `vencido ${-dias}d` : `${dias}d`}
                          </span>
                        )}
                      </td>
                      <td>
                        <span
                          className={
                            'rounded-full px-2 py-0.5 text-[11px] font-semibold ' +
                            (a.resultado === 'apto'
                              ? 'bg-green-100 text-green-800'
                              : a.resultado === 'inapto'
                                ? 'bg-red-100 text-red-800'
                                : 'bg-amber-100 text-amber-800')
                          }
                        >
                          {rotuloResultado(a.resultado)}
                        </span>
                      </td>
                      <td className="text-[11px] text-slate-600">
                        {APTIDOES.map(({ campo, rotulo }) =>
                          ap[campo] === false ? `${rotulo}: inapto` : null,
                        )
                          .filter(Boolean)
                          .join(' · ') || 'Todas aptas'}
                      </td>
                      <td>
                        {a.medico}
                        {a.crm ? ` (CRM ${a.crm})` : ''}
                      </td>
                      <td className="text-right">
                        <Button size="sm" variant="ghost" onClick={() => abrirEdicaoAso(a)}>
                          Editar
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-red-600"
                          onClick={() => {
                            void (async () => {
                              try {
                                await removerAso(a.id)
                                toast({ title: 'ASO removido' })
                                setAsos(await listarAsos())
                              } catch (e) {
                                toast({
                                  title: 'Erro ao remover',
                                  description: String((e as Error).message || e),
                                  variant: 'destructive',
                                })
                              }
                            })()
                          }}
                        >
                          Excluir
                        </Button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </CartaoEquip>

      {/* ------------------------------ atestados */}
      <CartaoEquip titulo={`Atestados e afastamentos (${atestVisiveis.length})`}>
        {atestVisiveis.length === 0 ? (
          <Vazio>Nenhum atestado registrado.</Vazio>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-slate-600">
                  <th className="py-1.5">Colaborador</th>
                  <th>Tipo</th>
                  <th>Período</th>
                  <th>Dias perdidos</th>
                  {ehSaude && <th>CID</th>}
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {atestVisiveis.map((a) => {
                  const colabId =
                    typeof a.colaborador === 'object' ? a.colaborador?.id : a.colaborador
                  return (
                    <tr key={a.id} className="border-b border-slate-100">
                      <td className="py-1.5 font-medium text-slate-800">{nomeDe(colabId || '')}</td>
                      <td>{a.tipo === 'afastamento' ? 'Afastamento' : 'Atestado'}</td>
                      <td>
                        {dataBR(a.inicio)}
                        {a.fim && a.fim !== a.inicio ? ` a ${dataBR(a.fim)}` : ''}
                      </td>
                      <td>{a.diasPerdidos ?? '—'}</td>
                      {/* CID renderizado só com o perfil Saúde Ocupacional; para os demais
                          o servidor também não envia o campo. */}
                      {ehSaude && <td>{a.cid || '—'}</td>}
                      <td className="text-right">
                        <Button size="sm" variant="ghost" onClick={() => abrirEdicaoAtest(a)}>
                          Editar
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-red-600"
                          onClick={() => {
                            void (async () => {
                              try {
                                await removerAtestado(a.id)
                                toast({ title: 'Atestado removido' })
                                setAtestados(await listarAtestados())
                              } catch (e) {
                                toast({
                                  title: 'Erro ao remover',
                                  description: String((e as Error).message || e),
                                  variant: 'destructive',
                                })
                              }
                            })()
                          }}
                        >
                          Excluir
                        </Button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {!ehSaude && (
              <p className="mt-2 text-[11px] text-slate-500">
                O CID fica visível somente para o perfil Saúde Ocupacional (ocultado também pelo
                servidor).
              </p>
            )}
          </div>
        )}
      </CartaoEquip>

      {/* dialog ASO */}
      <Dialog open={dlgAso} onOpenChange={setDlgAso}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{editAsoId ? 'Editar ASO' : 'Novo ASO'}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Rotulo htmlFor="aso-obra">Obra</Rotulo>
                <select
                  id="aso-obra"
                  aria-label="Obra"
                  className={inputCls}
                  value={aObra}
                  onChange={(e) => setAObra(e.target.value)}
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
                <Rotulo htmlFor="aso-colab">Colaborador</Rotulo>
                <select
                  id="aso-colab"
                  aria-label="Colaborador"
                  className={inputCls}
                  value={aColab}
                  onChange={(e) => setAColab(e.target.value)}
                >
                  <option value="">Selecione…</option>
                  {colabs
                    .filter((c) => c.situacao === 'Ativo')
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome}
                      </option>
                    ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Rotulo htmlFor="aso-tipo">Tipo</Rotulo>
                <select
                  id="aso-tipo"
                  aria-label="Tipo de ASO"
                  className={inputCls}
                  value={aTipo}
                  onChange={(e) => setATipo(e.target.value as TipoAso)}
                >
                  {TIPOS_ASO.map((t) => (
                    <option key={t.valor} value={t.valor}>
                      {t.rotulo}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Rotulo htmlFor="aso-data">Data de emissão</Rotulo>
                <Input
                  id="aso-data"
                  type="date"
                  className={inputCls}
                  value={aDataEmissao}
                  onChange={(e) => setADataEmissao(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Rotulo htmlFor="aso-val">Validade (conforme PCMSO)</Rotulo>
                <Input
                  id="aso-val"
                  type="date"
                  className={inputCls}
                  value={aValidade}
                  onChange={(e) => setAValidade(e.target.value)}
                />
              </div>
              <div>
                <Rotulo htmlFor="aso-res">Resultado</Rotulo>
                <select
                  id="aso-res"
                  aria-label="Resultado"
                  className={inputCls}
                  value={aResultado}
                  onChange={(e) => setAResultado(e.target.value as Aso['resultado'])}
                >
                  {RESULTADOS.map((r) => (
                    <option key={r.valor} value={r.valor}>
                      {r.rotulo}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <Rotulo>Aptidões específicas</Rotulo>
              <div className="grid grid-cols-2 gap-2">
                {APTIDOES.map(({ campo, rotulo }) => (
                  <div key={campo} className="flex items-center gap-2">
                    <Checkbox
                      id={`aso-ap-${campo}`}
                      checked={aAptidoes[campo]}
                      onCheckedChange={(v) => setAAptidoes((p) => ({ ...p, [campo]: v === true }))}
                    />
                    <label
                      htmlFor={`aso-ap-${campo}`}
                      className="cursor-pointer text-xs text-slate-700"
                    >
                      {rotulo}
                    </label>
                  </div>
                ))}
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                Desmarque as atividades para as quais o colaborador está inapto neste ASO.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Rotulo htmlFor="aso-med">Médico do trabalho</Rotulo>
                <Input
                  id="aso-med"
                  className={inputCls}
                  value={aMedico}
                  onChange={(e) => setAMedico(e.target.value)}
                />
              </div>
              <div>
                <Rotulo htmlFor="aso-crm">CRM</Rotulo>
                <Input
                  id="aso-crm"
                  className={inputCls}
                  value={aCrm}
                  onChange={(e) => setACrm(e.target.value)}
                />
              </div>
            </div>
            <div>
              <Rotulo htmlFor="aso-obs">Observações</Rotulo>
              <Textarea
                id="aso-obs"
                className={inputCls}
                rows={2}
                value={aObs}
                onChange={(e) => setAObs(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDlgAso(false)}>
              Cancelar
            </Button>
            <Button onClick={salvarAso}>Salvar ASO</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* dialog atestado */}
      <Dialog open={dlgAtest} onOpenChange={setDlgAtest}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{editAtestId ? 'Editar atestado' : 'Novo atestado'}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Rotulo htmlFor="at-obra">Obra</Rotulo>
                <select
                  id="at-obra"
                  aria-label="Obra"
                  className={inputCls}
                  value={atObra}
                  onChange={(e) => setAtObra(e.target.value)}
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
                <Rotulo htmlFor="at-colab">Colaborador</Rotulo>
                <select
                  id="at-colab"
                  aria-label="Colaborador"
                  className={inputCls}
                  value={atColab}
                  onChange={(e) => setAtColab(e.target.value)}
                >
                  <option value="">Selecione…</option>
                  {colabs
                    .filter((c) => c.situacao === 'Ativo')
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome}
                      </option>
                    ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Rotulo htmlFor="at-tipo">Tipo</Rotulo>
                <select
                  id="at-tipo"
                  aria-label="Tipo de atestado"
                  className={inputCls}
                  value={atTipo}
                  onChange={(e) => setAtTipo(e.target.value as TipoAtestado)}
                >
                  {TIPOS_ATESTADO.map((t) => (
                    <option key={t.valor} value={t.valor}>
                      {t.rotulo}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Rotulo htmlFor="at-ini">Início</Rotulo>
                <Input
                  id="at-ini"
                  type="date"
                  className={inputCls}
                  value={atInicio}
                  onChange={(e) => setAtInicio(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Rotulo htmlFor="at-fim">Fim</Rotulo>
                <Input
                  id="at-fim"
                  type="date"
                  className={inputCls}
                  value={atFim}
                  onChange={(e) => setAtFim(e.target.value)}
                />
              </div>
              <div>
                <Rotulo htmlFor="at-dias">Dias perdidos</Rotulo>
                <Input
                  id="at-dias"
                  type="number"
                  min={0}
                  className={inputCls}
                  value={atDias}
                  onChange={(e) => setAtDias(Number(e.target.value))}
                />
              </div>
            </div>
            {ehSaude && (
              <>
                <div>
                  <Rotulo htmlFor="at-cid">CID (só com o perfil Saúde Ocupacional)</Rotulo>
                  <Input
                    id="at-cid"
                    className={inputCls}
                    value={atCid}
                    onChange={(e) => setAtCid(e.target.value)}
                  />
                </div>
                <div className="flex items-center gap-2">
                  <Checkbox
                    id="at-consent"
                    checked={atConsentimento}
                    onCheckedChange={(v) => setAtConsentimento(v === true)}
                  />
                  <label htmlFor="at-consent" className="cursor-pointer text-xs text-slate-700">
                    Colaborador autoriza o registro do CID (consentimento)
                  </label>
                </div>
              </>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDlgAtest(false)}>
              Cancelar
            </Button>
            <Button onClick={salvarAtestado}>Salvar atestado</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
