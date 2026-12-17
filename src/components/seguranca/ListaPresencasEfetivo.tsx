/**
 * ListaPresencasEfetivo — seção nova da AbaEfetivo: lançamento NOMINAL do dia
 * (presente/falta/atestado/saída/atraso + obs por colaborador), contabilização
 * e histórico navegável por data/obra, no formato da mensagem de WhatsApp que
 * a Segurança envia hoje. Coleção sst_efetivo_presencas (mig 0056).
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toast } from '@/hooks/use-toast'
import { useAuth } from '@/contexts/AuthContext'
import pb from '@/lib/pocketbase/client'
import type { Usuario } from '@/types'
import { useAlcadas } from '@/contexts/AlcadasContext'
import { podeGravar, ehMaster } from '@/lib/alcadas'
import {
  ESTADOS_PRESENCA,
  buscarPresencas,
  excluirPresencas,
  itensPresenca,
  listarPresencas,
  nomeObraDe,
  salvarPresencas,
  totaisDeDia,
  type EstadoPresenca,
  type ItemPresenca,
  type RegistroPresencas,
} from '@/services/efetivoPresencas'
import {
  listarColaboradoresSst,
  listarFuncoes,
  listarEmpresas,
  dataBR,
  hojeISO,
} from '@/services/seguranca'
import type { ColaboradorSst, EmpresaSst, FuncaoSst } from '@/types/seguranca'
import { CartaoEquip, Carregando, inputCls } from './uiSst'
import { ImpressaoPresencasDia } from './ImpressaoPresencasDia'
import { PainelAlertasFaltas } from './PainelAlertasFaltas'
import { DialogNovoColaboradorDia } from './DialogNovoColaboradorDia'
import { exportarRelatorioDiaXlsx } from './relatorioDiaEfetivo'

function nomeFuncao(c: ColaboradorSst): string {
  const f = typeof c.funcao === 'object' ? c.funcao : c.expand?.funcao
  return f?.nome || ''
}
function nomeEmpresa(c: ColaboradorSst): string {
  const e = typeof c.empresa === 'object' ? c.empresa : c.expand?.empresa
  return e?.nome || ''
}
function idObraColab(c: ColaboradorSst): string {
  return typeof c.obra === 'object' ? c.obra?.id || '' : c.obra || ''
}

export default function ListaPresencasEfetivo() {
  const { usuario } = useAuth() as { usuario?: (Usuario & { papel?: string }) | null }
  const { nivel } = useAlcadas()
  const nivelAba = nivel('Segurança')
  const podeSalvarAba = podeGravar(nivelAba)
  const podeEditarRegistro = (criadoPor?: string) => {
    if (!usuario || !podeSalvarAba) return false
    if (ehMaster(usuario.email)) return true
    // users.papel é minúsculo no banco ('seguranca'/'rh') e o AuthContext não
    // replica o campo — compara em minúsculas, com fallback ao record original.
    const papelReal = (
      usuario.papel ||
      (pb.authStore.record as { papel?: string } | null)?.papel ||
      ''
    )
      .toString()
      .toLowerCase()
    if (
      papelReal === 'seguranca' ||
      papelReal === 'rh' ||
      papelReal === 'saúde' ||
      papelReal === 'saude'
    )
      return true
    const eu = usuario.name || usuario.email || ''
    return !!criadoPor && (criadoPor === eu || criadoPor === usuario.email)
  }

  const [obras, setObras] = useState<{ id: string; nome: string }[]>([])
  const [colaboradores, setColaboradores] = useState<ColaboradorSst[]>([])
  const [registros, setRegistros] = useState<RegistroPresencas[]>([])
  const [carregando, setCarregando] = useState(true)
  const [obrasAlerta, setObrasAlerta] = useState<{ id: string; nome: string }[]>([])
  const [salvando, setSalvando] = useState(false)

  const [obraId, setObraId] = useState('')
  const [data, setData] = useState(hojeISO())
  const [estados, setEstados] = useState<Record<string, EstadoPresenca>>({})
  const [obs, setObs] = useState<Record<string, string>>({})
  const [editandoId, setEditandoId] = useState<string | null>(null) // lançamento aberto (histórico)
  const [editandoCriadoPor, setEditandoCriadoPor] = useState('')
  const [assinaturaRascunho, setAssinaturaRascunho] = useState('')
  const [novoColabAberto, setNovoColabAberto] = useState(false)
  const [funcoes, setFuncoes] = useState<FuncaoSst[]>([])
  const [empresas, setEmpresas] = useState<EmpresaSst[]>([])

  const carregar = useCallback(async () => {
    setCarregando(true)
    try {
      const [cols, regs, obrasLista, fns, emps] = await Promise.all([
        listarColaboradoresSst(),
        listarPresencas(),
        import('@/services/obras').then((m) => m.listarObras()),
        listarFuncoes(),
        listarEmpresas(),
      ])
      setColaboradores(cols)
      setRegistros(regs)
      setFuncoes(fns)
      setEmpresas(emps)
      const obrasMap = obrasLista.map((o) => ({ id: o.id, nome: o.nome }))
      setObras(obrasMap)
      setObrasAlerta(obrasMap)
      setObraId((atual) => atual || obrasMap[0]?.id || '')
    } catch (e) {
      toast({
        title: 'Erro ao carregar presenças',
        description: String((e as Error).message || e),
        variant: 'destructive',
      })
    } finally {
      setCarregando(false)
    }
  }, [])

  useEffect(() => {
    void carregar()
  }, [carregar])

  // Colaboradores ATIVOS da obra selecionada (base do rascunho do dia).
  const daObra = useMemo(
    () => colaboradores.filter((c) => idObraColab(c) === obraId && c.situacao === 'Ativo'),
    [colaboradores, obraId],
  )

  /** Recarrega o rascunho do dia (limpa estados/obs). Em modo edição
   *  (lançamento aberto pelo histórico), recarrega os estados gravados. */
  const recarregarRascunho = useCallback(async () => {
    setAssinaturaRascunho('')
    if (!obraId) {
      setEstados({})
      setObs({})
      setEditandoId(null)
      setEditandoCriadoPor('')
      return
    }
    const reg = await buscarPresencas(obraId, data)
    if (reg) {
      const itens = itensPresenca(reg.presencas)
      const mapEst: Record<string, EstadoPresenca> = {}
      const mapObs: Record<string, string> = {}
      itens.forEach((i) => {
        if (i.colaborador) {
          mapEst[i.colaborador] = i.estado
          mapObs[i.colaborador] = i.obs || ''
        }
      })
      setEstados(mapEst)
      setObs(mapObs)
      setEditandoId(reg.id)
      setEditandoCriadoPor(reg.criado_por || '')
    } else {
      setEstados({})
      setObs({})
      setEditandoId(null)
      setEditandoCriadoPor('')
    }
  }, [obraId, data])

  useEffect(() => {
    void recarregarRascunho()
  }, [recarregarRascunho])

  function mudarEstado(id: string, novo: EstadoPresenca) {
    if (!podeSalvarAba) return
    setEstados((old) => ({ ...old, [id]: novo }))
  }
  function mudarObs(id: string, v: string) {
    if (!podeSalvarAba) return
    setObs((old) => ({ ...old, [id]: v }))
  }

  const itensRascunho: ItemPresenca[] = useMemo(
    () =>
      daObra.map((c) => ({
        colaborador: c.id,
        nome: c.nome,
        funcao: nomeFuncao(c),
        empresa: nomeEmpresa(c),
        estado: estados[c.id] || 'presente',
        obs: obs[c.id] || '',
      })),
    [daObra, estados, obs],
  )

  const totais = useMemo(() => totaisDeDia(itensRascunho), [itensRascunho])

  async function salvar() {
    if (!obraId) {
      toast({ title: 'Selecione a obra', variant: 'destructive' })
      return
    }
    setSalvando(true)
    try {
      const { novo } = await salvarPresencas(
        obraId,
        data,
        itensRascunho,
        usuario?.name || usuario?.email || '',
      )
      toast({
        title: novo ? 'Presenças do dia lançadas' : 'Presenças do dia atualizadas',
        description: `${totais.presencas} presenças de ${totais.previstos} previstos.`,
      })
      await carregar()
      await recarregarRascunho()
    } catch (e) {
      toast({
        title: 'Erro ao salvar presenças',
        description: String((e as Error).message || e),
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }

  /** Abre no formulário um lançamento já gravado (do histórico) — visualização,
   *  e edição se a alçada permitir. */
  function abrirRegistro(reg: RegistroPresencas) {
    const itens = itensPresenca(reg.presencas)
    const mapEst: Record<string, EstadoPresenca> = {}
    const mapObs: Record<string, string> = {}
    itens.forEach((i) => {
      if (i.colaborador) {
        mapEst[i.colaborador] = i.estado
        mapObs[i.colaborador] = i.obs || ''
      }
    })
    setEstados(mapEst)
    setObs(mapObs)
    setObraId(typeof reg.obra === 'object' ? reg.obra?.id || '' : reg.obra)
    setData(reg.data?.slice(0, 10) || hojeISO())
    setEditandoId(reg.id)
    setEditandoCriadoPor(reg.criado_por || '')
    setAssinaturaRascunho('')
  }

  const imprimir = () => {
    toast({
      title: 'Escolha "Salvar como PDF"',
      description:
        'No diálogo de impressão do navegador, selecione "Salvar como PDF" como destino para gerar o arquivo.',
    })
    // Padrão ComparativoMetasObras.imprimirComparativo: isola a folha no body
    // (so-presencas-dia) e limpa no afterprint — sem isso sai a página inteira.
    const body = document.body
    body.classList.add('so-presencas-dia')
    const limpar = () => {
      body.classList.remove('so-presencas-dia')
      window.removeEventListener('afterprint', limpar)
    }
    window.addEventListener('afterprint', limpar)
    window.print()
    // Chrome dispara afterprint; Safari/older não — fallback.
    window.setTimeout(limpar, 1500)
  }

  async function excluir(reg: RegistroPresencas) {
    try {
      await excluirPresencas(reg.id)
      toast({ title: 'Lançamento excluído' })
      await carregar()
      await recarregarRascunho()
    } catch (e) {
      toast({
        title: 'Erro ao excluir',
        description: String((e as Error).message || e),
        variant: 'destructive',
      })
    }
  }

  const obraNome = obras.find((o) => o.id === obraId)?.nome || ''
  const responsavel = usuario?.name || usuario?.email || ''
  const podeNeste = podeEditarRegistro(editandoCriadoPor)

  // ----- Histórico: filtro por obra e/ou data (parciais permitidos) -----
  const [filtroObraHist, setFiltroObraHist] = useState('')
  const [filtroDataHist, setFiltroDataHist] = useState('')
  const historico = useMemo(
    () =>
      registros.filter(
        (r) =>
          (!filtroObraHist ||
            (typeof r.obra === 'object' ? r.obra?.id : r.obra) === filtroObraHist) &&
          (!filtroDataHist || r.data?.slice(0, 10) === filtroDataHist),
      ),
    [registros, filtroObraHist, filtroDataHist],
  )

  if (carregando) return <Carregando />

  return (
    <div className="space-y-4">
      {/* ---------------- Lançamento do dia ---------------- */}
      <CartaoEquip
        titulo="Lançamento do dia — presenças e faltas nominais"
        acao={
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={imprimir}
              disabled={daObra.length === 0}
              className="border-slate-300"
            >
              Relatório do dia (PDF/Impressão)
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                exportarRelatorioDiaXlsx({
                  obraNome,
                  data,
                  itens: itensRascunho,
                  totais,
                })
              }
              disabled={daObra.length === 0}
              className="border-slate-300"
            >
              Relatório do dia (Excel)
            </Button>
            {podeSalvarAba && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setNovoColabAberto(true)}
                className="border-blue-700 text-blue-700"
              >
                + Novo colaborador
              </Button>
            )}
            <Button
              size="sm"
              onClick={salvar}
              disabled={!podeSalvarAba || !obraId || salvando}
              className="bg-blue-700 hover:bg-blue-800"
            >
              {salvando ? 'Salvando…' : editandoId ? 'Atualizar lançamento' : 'Salvar lançamento'}
            </Button>
          </div>
        }
      >
        <div className="grid gap-2 sm:grid-cols-2">
          <div>
            <Label htmlFor="pres-obra">Obra *</Label>
            <select
              id="pres-obra"
              value={obraId}
              onChange={(e) => setObraId(e.target.value)}
              disabled={!podeSalvarAba}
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
            <Label htmlFor="pres-data">Data *</Label>
            <Input
              id="pres-data"
              type="date"
              value={data}
              onChange={(e) => setData(e.target.value)}
              disabled={!podeSalvarAba}
              className="mt-1"
            />
          </div>
        </div>

        {/* Contadores do dia (KPIs) — atualizam junto com o rascunho */}
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { t: 'Previstos', v: totais.previstos, cor: 'text-slate-800' },
            { t: 'Presenças', v: totais.presencas, cor: 'text-green-700' },
            { t: 'Faltas + atestados', v: totais.faltasAtestados, cor: 'text-red-700' },
            { t: 'Saídas', v: totais.saidas, cor: 'text-violet-700' },
            { t: 'Atrasos', v: totais.atrasos, cor: 'text-amber-700' },
            {
              t: 'Taxa de presença',
              v: totais.taxaPct === null ? '—' : `${totais.taxaPct.toFixed(1).replace('.', ',')}%`,
              cor: 'text-blue-700',
            },
          ].map((k) => (
            <div key={k.t} className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                {k.t}
              </p>
              <p className={'text-lg font-bold ' + k.cor}>{k.v}</p>
            </div>
          ))}
        </div>

        {/* Lista nominal — os botões de estado, espelhando a mensagem do WhatsApp */}
        <div className="mt-3 max-h-96 overflow-y-auto rounded border border-slate-200">
          <table className="w-full min-w-[640px] text-sm">
            <caption className="sr-only">Colaboradores da obra e estado do dia</caption>
            <thead>
              <tr className="border-b bg-slate-100 text-left text-[11px] uppercase tracking-wide text-slate-500">
                <th scope="col" className="px-2 py-1.5">
                  Colaborador
                </th>
                <th scope="col" className="px-2 py-1.5">
                  Função
                </th>
                <th scope="col" className="px-2 py-1.5">
                  Empresa
                </th>
                <th scope="col" className="px-2 py-1.5">
                  Estado do dia
                </th>
                <th scope="col" className="px-2 py-1.5">
                  Observação
                </th>
              </tr>
            </thead>
            <tbody>
              {daObra.map((c) => {
                const est = estados[c.id] || 'presente'
                const cfg = ESTADOS_PRESENCA.find((e) => e.valor === est)!
                return (
                  <tr key={c.id} className="border-b border-slate-100">
                    <th scope="row" className="px-2 py-1.5 text-left font-medium text-slate-800">
                      {c.nome}
                    </th>
                    <td className="px-2 py-1.5 text-slate-600">{nomeFuncao(c) || '—'}</td>
                    <td className="px-2 py-1.5 text-slate-600">{nomeEmpresa(c) || '—'}</td>
                    <td className="px-2 py-1.5">
                      <div
                        role="radiogroup"
                        aria-label={`Estado do dia de ${c.nome}`}
                        className="flex flex-wrap gap-1"
                      >
                        {ESTADOS_PRESENCA.map((e) => {
                          const ativo = est === e.valor
                          return (
                            <button
                              key={e.valor}
                              type="button"
                              role="radio"
                              aria-checked={ativo}
                              disabled={!podeSalvarAba}
                              onClick={() => mudarEstado(c.id, e.valor)}
                              className={
                                'min-h-8 rounded-full border px-2 py-0.5 text-[11px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-sky-600 disabled:cursor-not-allowed disabled:opacity-50 ' +
                                (ativo
                                  ? 'border-transparent text-white shadow-sm'
                                  : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50')
                              }
                              style={ativo ? { backgroundColor: cfg.cor } : undefined}
                            >
                              {e.rotulo}
                            </button>
                          )
                        })}
                      </div>
                    </td>
                    <td className="px-2 py-1.5">
                      <Input
                        value={obs[c.id] || ''}
                        onChange={(ev) => mudarObs(c.id, ev.target.value)}
                        disabled={!podeSalvarAba}
                        aria-label={`Observação de ${c.nome}`}
                        placeholder="Obs…"
                        className="h-8 min-w-[140px] text-xs"
                      />
                    </td>
                  </tr>
                )
              })}
              {daObra.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-2 py-4 text-center text-sm text-slate-500">
                    Nenhum colaborador ativo alocado nesta obra — cadastre na aba Colaboradores.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {editandoId && (
          <p className="mt-2 text-xs text-amber-700">
            Editando o lançamento já gravado de {dataBR(data)} — alterações atualizam o registro do
            dia.
          </p>
        )}
        {!podeSalvarAba && (
          <p className="mt-2 text-xs text-amber-700" role="note">
            Alçada de leitura em Segurança: você pode consultar e imprimir, mas não gravar
            lançamentos.
          </p>
        )}
      </CartaoEquip>

      {/* ---------------- Histórico navegável ---------------- */}
      <CartaoEquip titulo="Histórico de lançamentos">
        <div className="flex flex-wrap items-end gap-2">
          <div>
            <Label htmlFor="hist-obra">Obra</Label>
            <select
              id="hist-obra"
              value={filtroObraHist}
              onChange={(e) => setFiltroObraHist(e.target.value)}
              className={inputCls + ' mt-1'}
            >
              <option value="">Todas as obras</option>
              {obras.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.nome}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label htmlFor="hist-data">Data</Label>
            <Input
              id="hist-data"
              type="date"
              value={filtroDataHist}
              onChange={(e) => setFiltroDataHist(e.target.value)}
              className="mt-1 w-44"
            />
          </div>
          {(filtroObraHist || filtroDataHist) && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setFiltroObraHist('')
                setFiltroDataHist('')
              }}
              className="border-slate-300"
            >
              Limpar filtros
            </Button>
          )}
        </div>

        <div className="mt-3 overflow-x-auto rounded border border-slate-200">
          <table className="w-full min-w-[640px] text-sm">
            <caption className="sr-only">Histórico de lançamentos de presenças por dia</caption>
            <thead>
              <tr className="border-b bg-slate-100 text-left text-[11px] uppercase tracking-wide text-slate-500">
                <th scope="col" className="px-2 py-1.5">
                  Data
                </th>
                <th scope="col" className="px-2 py-1.5">
                  Obra
                </th>
                <th scope="col" className="px-2 py-1.5 text-center">
                  Previstos
                </th>
                <th scope="col" className="px-2 py-1.5 text-center">
                  Presenças
                </th>
                <th scope="col" className="px-2 py-1.5 text-center">
                  Faltas + atest.
                </th>
                <th scope="col" className="px-2 py-1.5 text-center">
                  Saídas
                </th>
                <th scope="col" className="px-2 py-1.5 text-center">
                  Atrasos
                </th>
                <th scope="col" className="px-2 py-1.5 text-center">
                  Taxa
                </th>
                <th scope="col" className="px-2 py-1.5 text-right">
                  Ações
                </th>
              </tr>
            </thead>
            <tbody>
              {historico.map((r) => {
                const t = totaisDeDia(itensPresenca(r.presencas))
                const idObra = typeof r.obra === 'object' ? r.obra?.id || '' : r.obra
                const pode = podeEditarRegistro(r.criado_por)
                return (
                  <tr key={r.id} className="border-b border-slate-100">
                    <th scope="row" className="px-2 py-1.5 text-left font-medium text-slate-800">
                      {dataBR(r.data)}
                    </th>
                    <td className="px-2 py-1.5 text-slate-600">{nomeObraDe(r.obra, r.expand)}</td>
                    <td className="px-2 py-1.5 text-center">{t.previstos}</td>
                    <td className="px-2 py-1.5 text-center font-semibold text-green-700">
                      {t.presencas}
                    </td>
                    <td className="px-2 py-1.5 text-center font-semibold text-red-700">
                      {t.faltasAtestados}
                    </td>
                    <td className="px-2 py-1.5 text-center">{t.saidas}</td>
                    <td className="px-2 py-1.5 text-center">{t.atrasos}</td>
                    <td className="px-2 py-1.5 text-center font-semibold text-blue-700">
                      {t.taxaPct === null ? '—' : `${t.taxaPct.toFixed(1).replace('.', ',')}%`}
                    </td>
                    <td className="px-2 py-1.5 text-right whitespace-nowrap">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => abrirRegistro(r)}
                        className="border-blue-700 text-blue-700"
                        aria-label={`Abrir lançamento de ${dataBR(r.data)}`}
                      >
                        Abrir
                      </Button>{' '}
                      {pode && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => excluir(r)}
                          className="border-red-600 text-red-700"
                          aria-label={`Excluir lançamento de ${dataBR(r.data)}`}
                        >
                          Excluir
                        </Button>
                      )}
                    </td>
                  </tr>
                )
              })}
              {historico.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-2 py-4 text-center text-sm text-slate-500">
                    Nenhum lançamento gravado ainda
                    {filtroObraHist || filtroDataHist ? ' para os filtros escolhidos' : ''}.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </CartaoEquip>

      {/* Alertas de faltas recorrentes — só leitura, seletor próprio de mês/obra */}
      <PainelAlertasFaltas registros={registros} obras={obrasAlerta} className="print:hidden" />

      {/* Assinatura a risco no ato da impressão (EFÊMERA — nada vai ao banco). */}
      <section aria-label="Assinatura da folha diária" className="print:hidden">
        <div className="rounded-xl border border-slate-200 bg-white/95 p-4 shadow-sm">
          <p className="mb-2 text-sm font-semibold text-slate-800">Assinatura na folha impressa</p>
          <AssinaturaBloco
            podeAssinar={podeNeste}
            aoDesenhar={setAssinaturaRascunho}
            responsavel={responsavel}
          />
        </div>
      </section>

      {/* Folha de impressão do dia */}
      <ImpressaoPresencasDia
        obraNome={obraNome}
        data={data}
        itens={itensRascunho}
        assinatura={assinaturaRascunho}
        responsavel={responsavel}
      />

      {/* Novo colaborador direto no lançamento do dia (gated por alçada). */}
      <DialogNovoColaboradorDia
        open={novoColabAberto}
        onOpenChange={setNovoColabAberto}
        obraId={obraId}
        funcoes={funcoes}
        empresas={empresas}
        obras={obras}
        onCriado={(c) => {
          // entra direto no state — aparece na lista do dia na hora, sem
          // recarregar nada (os estados/obs já marcados no rascunho ficam)
          setColaboradores((old) => [...old, c])
        }}
      />
    </div>
  )
}

/** Bloco de assinatura efêmera — wrapper fino para deixar o arquivo pequeno. */
import { AssinaturaRascunho } from '@/components/AssinaturaRascunho'

function AssinaturaBloco({
  podeAssinar,
  aoDesenhar,
}: {
  podeAssinar: boolean
  aoDesenhar: (v: string) => void
  responsavel: string
}) {
  return (
    <AssinaturaRascunho
      papel="Responsável pelo lançamento do dia"
      podeAssinar={podeAssinar}
      avisoSemAlcada="Sem alçada de gravação em Segurança: você pode imprimir a folha, mas a área de assinatura sai em branco."
      aoDesenhar={aoDesenhar}
    />
  )
}
