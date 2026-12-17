/** AbaColaboradores — prontuário de SST por colaborador (Fase 1). */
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
import { usePerfis } from '@/hooks/usePerfis'
import { useAlcadas } from '@/contexts/AlcadasContext'
import { podeGravar } from '@/lib/alcadas'
import { listarAtestados } from '@/services/seguranca3'
import type { Atestado } from '@/types/seguranca3'
import {
  criarColaboradorSst,
  listarCatalogo,
  listarColaboradoresSst,
  listarEmpresas,
  listarEntregas,
  listarFuncoes,
  listarDdsSst,
  listarTermos,
  statusAptidao,
  dataBR,
} from '@/services/seguranca'
import { listarObras } from '@/services/obras'
import type {
  CatalogoEpi,
  ColaboradorSst,
  EntregaEpi,
  FuncaoSst,
  EmpresaSst,
  TemaDdsSst,
  TermoEpi,
  DdsSst,
} from '@/types/seguranca'
import { CartaoEquip, Rotulo, inputCls, SeloAptidao, LinhaDados, Carregando } from './uiSst'
import { CabecalhoSst } from './CabecalhoSst'
import { exportarColaboradoresXlsx } from './importacaoColaboradores'
import { DialogImportacaoColaboradores } from './DialogImportacaoColaboradores'
import { DialogEditarColaborador } from './DialogEditarColaborador'
import { DialogExcluirColaborador } from './DialogExcluirColaborador'

export default function AbaColaboradores() {
  const { perfil } = usePerfis()
  // Alçadas: importar (grava) só com alçada de gravação em Segurança.
  // Exportar é leitura — fica sempre visível.
  const { nivel } = useAlcadas()
  const podeSalvar = podeGravar(nivel('Segurança'))
  // Perfil Saúde Ocupacional: papel 'Segurança' OU 'RH' (mesma regra do hook sst3.pb.js),
  // ou e-mail com marcação @saude / contendo "saúde" — igual à AbaSaude.
  const ehSaude = useMemo(() => {
    const email = perfil?.email || ''
    return perfil?.papel === 'Segurança' || perfil?.papel === 'RH' || /saude|saúde/i.test(email)
  }, [perfil])

  const [colaboradores, setColaboradores] = useState<ColaboradorSst[]>([])
  const [funcoes, setFuncoes] = useState<FuncaoSst[]>([])
  const [empresas, setEmpresas] = useState<EmpresaSst[]>([])
  const [obras, setObras] = useState<{ id: string; nome: string }[]>([])
  const [entregas, setEntregas] = useState<EntregaEpi[]>([])
  const [termos, setTermos] = useState<TermoEpi[]>([])
  const [dds, setDds] = useState<DdsSst[]>([])
  const [atestados, setAtestados] = useState<Atestado[]>([])
  const [catalogo, setCatalogo] = useState<CatalogoEpi[]>([])
  const [carregando, setCarregando] = useState(true)
  const [busca, setBusca] = useState('')
  const [aberto, setAberto] = useState(false)
  const [abertoImport, setAbertoImport] = useState(false)
  const [ficha, setFicha] = useState<ColaboradorSst | null>(null)
  const [editando, setEditando] = useState<ColaboradorSst | null>(null)
  const [excluindo, setExcluindo] = useState<ColaboradorSst | null>(null)

  // formulário novo colaborador
  const [nome, setNome] = useState('')
  const [cpf, setCpf] = useState('')
  const [funcaoId, setFuncaoId] = useState('')
  const [empresaId, setEmpresaId] = useState('')
  const [obraId, setObraId] = useState('')

  async function carregar() {
    setCarregando(true)
    try {
      const [cols, fns, emps, obs, ents, tms, ddss, cats, ats] = await Promise.all([
        listarColaboradoresSst(),
        listarFuncoes(),
        listarEmpresas(),
        listarObras(),
        listarEntregas(),
        listarTermos(),
        listarDdsSst(),
        listarCatalogo(),
        listarAtestados(),
      ])
      setColaboradores(cols)
      setFuncoes(fns)
      setEmpresas(emps)
      setObras(obs.map((o) => ({ id: o.id, nome: o.nome })))
      setEntregas(ents)
      setTermos(tms)
      setDds(ddss)
      setAtestados(ats)
      setCatalogo(cats)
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

  const aptidaoPorId = useMemo(() => {
    const ativas = entregas.filter((e) => e.status === 'Ativa')
    const map = new Map<string, ReturnType<typeof statusAptidao>>()
    colaboradores.forEach((c) => map.set(c.id, statusAptidao(c, { entregasAtivas: ativas })))
    return map
  }, [colaboradores, entregas])

  const listaFiltrada = useMemo(() => {
    const q = busca.trim().toLowerCase()
    if (!q) return colaboradores
    return colaboradores.filter(
      (c) => c.nome.toLowerCase().includes(q) || (c.cpf || '').includes(q),
    )
  }, [colaboradores, busca])

  async function salvarNovo() {
    if (!nome.trim() || !funcaoId || !obraId) {
      toast({ title: 'Preencha nome, função e obra', variant: 'destructive' })
      return
    }
    try {
      const criado = await criarColaboradorSst({
        nome: nome.trim(),
        cpf: cpf.replace(/\D/g, ''),
        funcao: funcaoId,
        empresa: empresaId || undefined,
        obra: obraId,
        situacao: 'Ativo',
        os_assinada: false,
      } as never)
      toast({
        title: 'Colaborador cadastrado',
        description: 'Registre ASO, treinamento e assinatura da OS no prontuário.',
      })
      // entra direto no state — sem recarregar a página inteira
      setColaboradores((old) => [...old, criado])
      setAberto(false)
      setNome('')
      setCpf('')
      setFuncaoId('')
      setEmpresaId('')
      setObraId('')
    } catch (e) {
      toast({
        title: 'Erro ao salvar',
        description: String((e as Error).message || e),
        variant: 'destructive',
      })
    }
  }

  async function salvarDocumento(campo: 'aso_validade' | 'treinamento_validade', valor: string) {
    if (!ficha) return
    try {
      await atualizarDoc(ficha.id, { [campo]: valor })
      toast({ title: 'Documento atualizado' })
      await carregar()
      setFicha({ ...ficha, [campo]: valor })
    } catch (e) {
      toast({
        title: 'Erro ao salvar documento',
        description: String((e as Error).message || e),
        variant: 'destructive',
      })
    }
  }

  async function atualizarDoc(id: string, dados: Record<string, unknown>) {
    const { atualizarColaboradorSst } = await import('@/services/seguranca')
    await atualizarColaboradorSst(id, dados as never)
  }

  async function excluirColab(c: ColaboradorSst) {
    if (!podeSalvar) return
    setExcluindo(c)
  }

  async function assinarOs(c: ColaboradorSst) {
    try {
      await atualizarDoc(c.id, { os_assinada: true })
      toast({ title: 'OS marcada como assinada' })
      await carregar()
    } catch (e) {
      toast({
        title: 'Erro',
        description: String((e as Error).message || e),
        variant: 'destructive',
      })
    }
  }

  const entregaDe = (colabId: string) =>
    entregas.filter(
      (e) => (typeof e.colaborador === 'object' ? e.colaborador?.id : e.colaborador) === colabId,
    )
  const termosDe = (colabId: string) =>
    termos.filter(
      (t) => (typeof t.colaborador === 'object' ? t.colaborador?.id : t.colaborador) === colabId,
    )
  const ddsDe = (colabId: string) =>
    dds.filter((d) => {
      const presencas =
        typeof d.presencas === 'string'
          ? (JSON.parse(d.presencas || '[]') as { colaborador?: string }[])
          : d.presencas || []
      return presencas.some((p) => p.colaborador === colabId)
    })
  const atestadosDe = (colabId: string) =>
    atestados
      .filter(
        (a) => (typeof a.colaborador === 'object' ? a.colaborador?.id : a.colaborador) === colabId,
      )
      .sort((x, y) => (x.inicio < y.inicio ? 1 : -1))
  const epiObrigatorios = (c: ColaboradorSst): { descricao: string; ca: string }[] => {
    const f = typeof c.funcao === 'object' ? c.funcao : c.expand?.funcao
    const raw = f?.epis_obrigatorios
    if (!raw) return []
    return typeof raw === 'string'
      ? (JSON.parse(raw || '[]') as { descricao: string; ca: string }[])
      : raw
  }

  if (carregando) return <Carregando />

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          placeholder="Buscar por nome ou CPF…"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          className="max-w-xs bg-white"
          aria-label="Buscar colaborador"
        />
        <Button onClick={() => setAberto(true)} className="bg-blue-700 hover:bg-blue-800">
          + Novo colaborador
        </Button>
        <Button
          variant="outline"
          className="border-blue-700 text-blue-700 hover:bg-blue-50"
          onClick={() => exportarColaboradoresXlsx(listaFiltrada)}
        >
          Exportar
        </Button>
        {podeSalvar && (
          <Button
            variant="outline"
            className="border-blue-700 text-blue-700 hover:bg-blue-50"
            onClick={() => setAbertoImport(true)}
          >
            Importar
          </Button>
        )}
        <span className="ml-auto text-sm text-slate-600">
          {listaFiltrada.length} colaborador(es)
        </span>
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {listaFiltrada.map((c) => {
          const ap = aptidaoPorId.get(c.id)
          const f = typeof c.funcao === 'object' ? c.funcao : c.expand?.funcao
          return (
            <CartaoEquip
              key={c.id}
              titulo={c.nome}
              acao={
                <SeloAptidao
                  nivel={ap?.nivel || 'atencao'}
                  motivos={[...(ap?.motivos || []), ...(ap?.faltando || [])]}
                />
              }
            >
              <div className="grid grid-cols-2 gap-2">
                <LinhaDados rotulo="Função">{f?.nome || '—'}</LinhaDados>
                <LinhaDados rotulo="Empresa">
                  {(typeof c.empresa === 'object' ? c.empresa?.nome : c.expand?.empresa?.nome) ||
                    '—'}
                </LinhaDados>
                <LinhaDados rotulo="ASO">
                  {c.aso_validade ? dataBR(c.aso_validade) : 'não registrado'}
                </LinhaDados>
                <LinhaDados rotulo="Treinamento">
                  {c.treinamento_validade ? dataBR(c.treinamento_validade) : 'não registrado'}
                </LinhaDados>
                <LinhaDados rotulo="OS">{c.os_assinada ? 'assinada' : 'não assinada'}</LinhaDados>
                <LinhaDados rotulo="EPI ativos">
                  {entregaDe(c.id).filter((e) => e.status === 'Ativa').length}
                </LinhaDados>
              </div>
              {ap && ap.motivos.length > 0 && (
                <ul className="mt-2 list-disc pl-5 text-xs font-semibold text-red-700">
                  {ap.motivos.slice(0, 3).map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="border-blue-700 text-blue-700 hover:bg-blue-50"
                  onClick={() => setFicha(c)}
                >
                  Abrir prontuário
                </Button>
                {podeSalvar && (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      className="border-blue-700 text-blue-700 hover:bg-blue-50"
                      onClick={() => setEditando(c)}
                    >
                      Editar
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="border-red-700 text-red-700 hover:bg-red-50"
                      onClick={() => excluirColab(c)}
                    >
                      Excluir
                    </Button>
                  </>
                )}
              </div>
            </CartaoEquip>
          )
        })}
        {listaFiltrada.length === 0 && (
          <p className="text-sm text-slate-600">Nenhum colaborador encontrado.</p>
        )}
      </div>

      {/* cadastro rápido */}
      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="bg-white">
          <DialogHeader>
            <DialogTitle>Novo colaborador (SST)</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            <div>
              <Label htmlFor="col-nome">Nome completo *</Label>
              <Input
                id="col-nome"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                autoComplete="off"
                className="mt-1"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="col-cpf">CPF</Label>
                <Input
                  id="col-cpf"
                  value={cpf}
                  onChange={(e) => setCpf(e.target.value)}
                  inputMode="numeric"
                  autoComplete="off"
                  className="mt-1"
                />
              </div>
              <div>
                <Label htmlFor="col-funcao">Função *</Label>
                <select
                  id="col-funcao"
                  value={funcaoId}
                  onChange={(e) => setFuncaoId(e.target.value)}
                  className={inputCls + ' mt-1'}
                >
                  <option value="">Selecione…</option>
                  {funcoes.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.nome}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="col-emp">Empresa</Label>
                <select
                  id="col-emp"
                  value={empresaId}
                  onChange={(e) => setEmpresaId(e.target.value)}
                  className={inputCls + ' mt-1'}
                >
                  <option value="">Selecione…</option>
                  {empresas.map((em) => (
                    <option key={em.id} value={em.id}>
                      {em.nome}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Label htmlFor="col-obra">Obra *</Label>
                <select
                  id="col-obra"
                  value={obraId}
                  onChange={(e) => setObraId(e.target.value)}
                  className={inputCls + ' mt-1'}
                >
                  <option value="">Selecione…</option>
                  {obras.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.nome}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAberto(false)}>
              Cancelar
            </Button>
            <Button onClick={salvarNovo} className="bg-blue-700 hover:bg-blue-800">
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* importação por planilha */}
      <DialogImportacaoColaboradores
        open={abertoImport}
        onOpenChange={setAbertoImport}
        onImportados={carregar}
        funcoes={funcoes}
        empresas={empresas}
        obras={obras}
      />

      {/* edição completa do colaborador — só com alçada de gravação */}
      {podeSalvar && (
        <DialogEditarColaborador
          open={!!editando}
          onOpenChange={(v) => !v && setEditando(null)}
          colaborador={editando}
          funcoes={funcoes}
          empresas={empresas}
          obras={obras}
          onSalvo={() => void carregar()}
        />
      )}

      {/* exclusão com confirmação e aviso de vínculos */}
      {podeSalvar && (
        <DialogExcluirColaborador
          open={!!excluindo}
          onOpenChange={(v) => !v && setExcluindo(null)}
          colaborador={excluindo}
          onExcluido={() => {
            setFicha(null)
            void carregar()
          }}
        />
      )}

      {/* prontuário */}
      <Dialog open={!!ficha} onOpenChange={(v) => !v && setFicha(null)}>
        <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto bg-white">
          <div className="hidden print:block">
            {ficha && (
              <>
                <CabecalhoSst
                  codigo="FOR-SST-EPI"
                  revisao="rev.00"
                  titulo="Ficha de EPI e prontuário de SST"
                  subtitulo={ficha.nome}
                />
                <div className="mt-2 text-sm">
                  <p>
                    <strong>Colaborador:</strong> {ficha.nome} — <strong>Função:</strong>{' '}
                    {typeof ficha.funcao === 'object' ? ficha.funcao?.nome : ''}
                  </p>
                </div>
              </>
            )}
          </div>
          {ficha && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  {ficha.nome}
                  <SeloAptidao
                    nivel={aptidaoPorId.get(ficha.id)?.nivel || 'atencao'}
                    motivos={[
                      ...(aptidaoPorId.get(ficha.id)?.motivos || []),
                      ...(aptidaoPorId.get(ficha.id)?.faltando || []),
                    ]}
                  />
                </DialogTitle>
              </DialogHeader>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                <div>
                  <Rotulo>ASO — validade</Rotulo>
                  <Input
                    type="date"
                    value={ficha.aso_validade?.slice(0, 10) || ''}
                    onChange={(e) => void salvarDocumento('aso_validade', e.target.value)}
                    className="mt-1"
                  />
                </div>
                <div>
                  <Rotulo>Treinamento — validade</Rotulo>
                  <Input
                    type="date"
                    value={ficha.treinamento_validade?.slice(0, 10) || ''}
                    onChange={(e) => void salvarDocumento('treinamento_validade', e.target.value)}
                    className="mt-1"
                  />
                </div>
                <div className="flex items-end">
                  {ficha.os_assinada ? (
                    <span className="rounded-full border border-green-300 bg-green-100 px-2 py-1 text-xs font-semibold text-green-800">
                      OS assinada
                    </span>
                  ) : (
                    <Button
                      size="sm"
                      onClick={() => void assinarOs(ficha)}
                      className="bg-blue-700 hover:bg-blue-800"
                    >
                      Marcar OS como assinada
                    </Button>
                  )}
                </div>
              </div>

              <div className="mt-2">
                <Rotulo>EPI obrigatórios da função</Rotulo>
                <ul className="mt-1 list-disc pl-5 text-sm text-slate-700">
                  {epiObrigatorios(ficha).map((e) => (
                    <li key={e.descricao}>
                      {e.descricao} {e.ca ? `(CA ${e.ca})` : ''}
                    </li>
                  ))}
                  {epiObrigatorios(ficha).length === 0 && (
                    <li className="list-none text-slate-500">Nenhum cadastrado para a função.</li>
                  )}
                </ul>
              </div>

              <div className="mt-2">
                <Rotulo>Ficha de EPI (entregas)</Rotulo>
                <table className="mt-1 w-full text-xs">
                  <thead>
                    <tr className="border-b text-left text-slate-500">
                      <th className="py-1">EPI</th>
                      <th>Data</th>
                      <th>CA</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {entregaDe(ficha.id).map((e) => {
                      const cat =
                        typeof e.catalogo === 'object'
                          ? e.catalogo
                          : catalogo.find((c) => c.id === e.catalogo)
                      return (
                        <tr key={e.id} className="border-b">
                          <td className="py-1 font-medium">{cat?.descricao || '—'}</td>
                          <td>{dataBR(e.data)}</td>
                          <td>{e.ca || cat?.ca || '—'}</td>
                          <td>{e.status}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              <div className="mt-2">
                <Rotulo>Termos de ciência</Rotulo>
                <ul className="mt-1 space-y-1 text-sm">
                  {termosDe(ficha.id).map((t) => (
                    <li key={t.id} className="flex items-center gap-2">
                      <span
                        className={
                          t.cancelado
                            ? 'text-red-700 line-through'
                            : t.assinada
                              ? 'text-green-800'
                              : 'text-slate-600'
                        }
                      >
                        rev.{t.revisao || '00'} v{t.versao || 1} —{' '}
                        {t.assinada
                          ? `assinado em ${dataBR(t.assinada_em)}`
                          : 'pendente de assinatura'}
                      </span>
                    </li>
                  ))}
                  {termosDe(ficha.id).length === 0 && (
                    <li className="text-slate-500">Nenhum termo.</li>
                  )}
                </ul>
              </div>

              <div className="mt-2">
                <Rotulo>DDS participados</Rotulo>
                <ul className="mt-1 list-disc pl-5 text-sm text-slate-700">
                  {ddsDe(ficha.id)
                    .slice(0, 8)
                    .map((d) => (
                      <li key={d.id}>
                        {dataBR(d.data)} — {typeof d.tema === 'object' ? d.tema?.titulo : 'tema'}
                      </li>
                    ))}
                  {ddsDe(ficha.id).length === 0 && (
                    <li className="list-none text-slate-500">Nenhum DDS participado.</li>
                  )}
                </ul>
              </div>

              {/* Atestados/afastamentos — histórico somente leitura; registro na aba Saúde */}
              {(() => {
                const ats = atestadosDe(ficha.id)
                const hoje = new Date().toISOString().slice(0, 10)
                const limite12m = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000)
                  .toISOString()
                  .slice(0, 10)
                const ult12m = ats.filter(
                  (a) => (a.fim || a.inicio) >= limite12m && a.inicio <= hoje,
                )
                return (
                  <div className="mt-2">
                    <Rotulo>Atestados e afastamentos</Rotulo>
                    <p className="mt-1 text-xs text-slate-600">
                      Últimos 12 meses: <strong>{ult12m.length}</strong> registro(s) ·{' '}
                      <strong>{ult12m.reduce((s, a) => s + (a.diasPerdidos || 0), 0)}</strong>{' '}
                      dia(s) perdidos · Total geral: {ats.length} registro(s)
                    </p>
                    {ats.length === 0 ? (
                      <p className="mt-1 text-sm text-slate-500">Nenhum atestado registrado.</p>
                    ) : (
                      <div className="mt-1 overflow-x-auto">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="border-b text-left text-slate-500">
                              <th className="py-1">Tipo</th>
                              <th>Período</th>
                              <th>Dias perdidos</th>
                              {ehSaude && <th>CID</th>}
                            </tr>
                          </thead>
                          <tbody>
                            {ats.map((a) => (
                              <tr key={a.id} className="border-b border-slate-100">
                                <td className="py-1 font-medium">
                                  {a.tipo === 'afastamento' ? 'Afastamento' : 'Atestado'}
                                </td>
                                <td>
                                  {dataBR(a.inicio)}
                                  {a.fim && a.fim !== a.inicio ? ` a ${dataBR(a.fim)}` : ''}
                                </td>
                                <td>{a.diasPerdidos ?? '—'}</td>
                                {/* CID renderizado só com o perfil Saúde Ocupacional;
                                    para os demais o servidor também não envia o campo. */}
                                {ehSaude && <td>{a.cid || '—'}</td>}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        {!ehSaude && (
                          <p className="mt-2 text-[11px] text-slate-500">
                            O CID fica visível somente para o perfil Saúde Ocupacional (ocultado
                            também pelo servidor).
                          </p>
                        )}
                      </div>
                    )}
                    <p className="mt-1 text-[11px] text-slate-500">
                      Registro de novos atestados na aba <strong>Saúde</strong> (acesso restrito).
                    </p>
                  </div>
                )
              })()}
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
