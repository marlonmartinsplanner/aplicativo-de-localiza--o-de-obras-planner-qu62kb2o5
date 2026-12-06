// Sub-aba Locação — contrato → recebimento → parte diária → devolução.
// Alinhada ao schema real: locador, tarifa+unidade, data_inicio/data_fim,
// status Ativo|Encerrado. Tarifas/franquias nunca fixas: campos parametrizáveis.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  CartaoEquip,
  BadgeStatusEquip,
  Rotulo,
  inputCls,
  Carregando,
  Vazio,
  dataBR,
  moedaBR,
  numeroBR,
} from '@/components/equipamentos/uiEquip'
import {
  listarContratos as listarContratosLocacao,
  criarContrato as criarContratoLocacao,
  atualizarContrato as atualizarContratoLocacao,
  listarPartes,
  listarAtivos,
  atualizarAtivo,
  registrarEvento,
  hojeISO,
} from '@/services/equipamentos'
import type { Ativo, ContratoLocacao, ParteDiaria } from '@/types/equipamentos'
import type { Obra } from '@/types'
import { listarObras } from '@/services/obras'
import { alertasContratos } from '@/utils/regrasGestaoKpi'
import type { AlertaContrato } from '@/utils/regrasGestaoKpi'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/hooks/use-toast'

const UNIDADES_TARIFA = ['hora', 'dia', 'semana', 'mês'] as const

export function AbaLocacao() {
  const { usuario } = useAuth()
  const { toast } = useToast()
  const [contratos, setContratos] = useState<ContratoLocacao[]>([])
  const [partes, setPartes] = useState<ParteDiaria[]>([])
  const [ativos, setAtivos] = useState<Ativo[]>([])
  const [obras, setObras] = useState<Obra[]>([])
  const [carregando, setCarregando] = useState(true)
  const [processando, setProcessando] = useState(false)
  const [abaForm, setAbaForm] = useState<'novo' | 'recebimento'>('novo')

  // form novo contrato
  const [ativoId, setAtivoId] = useState('')
  const [obraId, setObraId] = useState('')
  const [locador, setLocador] = useState('')
  const [descricaoEquip, setDescricaoEquip] = useState('')
  const [unidade, setUnidade] = useState<(typeof UNIDADES_TARIFA)[number]>('hora')
  const [tarifa, setTarifa] = useState('')
  const [franquiaHoras, setFranquiaHoras] = useState('')
  const [proRata, setProRata] = useState(true)
  const [valorMobilizacao, setValorMobilizacao] = useState('')
  const [valorDesmobilizacao, setValorDesmobilizacao] = useState('')
  const [comOperador, setComOperador] = useState(false)
  const [comCombustivel, setComCombustivel] = useState(false)
  const [dataInicio, setDataInicio] = useState(hojeISO())
  const [dataFim, setDataFim] = useState('')

  // recebimento
  const [contratoReceb, setContratoReceb] = useState('')
  const [horimetroInicial, setHorimetroInicial] = useState('')

  const recarregar = useCallback(async () => {
    setCarregando(true)
    try {
      const [c, a, o, p] = await Promise.all([
        listarContratosLocacao(),
        listarAtivos(),
        listarObras(),
        listarPartes(),
      ])
      setContratos(c)
      setPartes(p)
      setAtivos(a)
      setObras(o)
    } catch (e) {
      toast({
        title: 'Erro ao carregar locações.',
        description: (e as Error).message,
        variant: 'destructive',
      })
    } finally {
      setCarregando(false)
    }
  }, [toast])

  useEffect(() => {
    recarregar()
  }, [recarregar])

  const ativosDisponiveis = useMemo(
    () => ativos.filter((a) => a.classe === 'D' || a.status === 'Disponível'),
    [ativos],
  )
  const alertas = useMemo(() => alertasContratos(contratos, partes, hojeISO()), [contratos, partes])

  async function salvarContrato() {
    if (!ativoId || !obraId || !locador.trim()) {
      toast({ title: 'Informe ativo, obra e locador.', variant: 'destructive' })
      return
    }
    const t = Number(tarifa.replace(',', '.'))
    if (!tarifa || isNaN(t) || t <= 0) {
      toast({ title: 'Informe a tarifa (R$).', variant: 'destructive' })
      return
    }
    setProcessando(true)
    try {
      await criarContratoLocacao({
        ativo: ativoId,
        obra: obraId,
        locador,
        descricao_equipamento: descricaoEquip,
        unidade,
        tarifa: t,
        franquia_horas_mes:
          unidade === 'hora' && franquiaHoras ? Number(franquiaHoras.replace(',', '.')) : null,
        pro_rata: proRata,
        valor_mobilizacao: valorMobilizacao ? Number(valorMobilizacao.replace(',', '.')) : 0,
        valor_desmobilizacao: valorDesmobilizacao
          ? Number(valorDesmobilizacao.replace(',', '.'))
          : 0,
        com_operador: comOperador,
        com_combustivel: comCombustivel,
        data_inicio: dataInicio,
        data_fim: dataFim || '',
        status: 'Ativo',
        criado_por: usuario?.id || '',
      })
      toast({ title: 'Contrato criado. Registre o recebimento com horímetro inicial.' })
      limparForm()
      recarregar()
    } catch (e) {
      toast({
        title: 'Erro ao criar contrato.',
        description: (e as Error).message,
        variant: 'destructive',
      })
    } finally {
      setProcessando(false)
    }
  }

  function limparForm() {
    setAtivoId('')
    setObraId('')
    setLocador('')
    setDescricaoEquip('')
    setTarifa('')
    setFranquiaHoras('')
    setValorMobilizacao('')
    setValorDesmobilizacao('')
    setComOperador(false)
    setComCombustivel(false)
    setDataInicio(hojeISO())
    setDataFim('')
  }

  async function confirmarRecebimento() {
    const c = contratos.find((x) => x.id === contratoReceb)
    if (!c) {
      toast({ title: 'Selecione o contrato.', variant: 'destructive' })
      return
    }
    const h = Number(horimetroInicial.replace(',', '.'))
    if (isNaN(h) || h < 0) {
      toast({ title: 'Informe o horímetro inicial (1 casa decimal).', variant: 'destructive' })
      return
    }
    setProcessando(true)
    try {
      await atualizarContratoLocacao(c.id, { horimetro_inicial: h })
      await atualizarAtivo(c.ativo, { status: 'Em uso', obra: c.obra })
      await registrarEvento({
        ativo: c.ativo,
        tipo: 'Locação',
        de: '',
        para: 'Em uso',
        detalhe: `Recebimento na obra (contrato com ${c.locador}) — horímetro inicial ${numeroBR(h)} h`,
        usuario: usuario?.name || '—',
      })
      toast({ title: 'Recebimento confirmado — ativo locado.' })
      setContratoReceb('')
      setHorimetroInicial('')
      recarregar()
    } catch (e) {
      toast({
        title: 'Erro no recebimento.',
        description: (e as Error).message,
        variant: 'destructive',
      })
    } finally {
      setProcessando(false)
    }
  }

  async function devolver(c: ContratoLocacao) {
    if (!confirm('Confirmar devolução do ativo ao locador? O contrato será encerrado.')) return
    setProcessando(true)
    try {
      await atualizarContratoLocacao(c.id, { status: 'Encerrado', data_fim: hojeISO() })
      await atualizarAtivo(c.ativo, { status: 'Disponível', obra: '' })
      await registrarEvento({
        ativo: c.ativo,
        tipo: 'Locação',
        de: 'Em uso',
        para: 'Disponível',
        detalhe: `Devolução ao locador ${c.locador}`,
        usuario: usuario?.name || '—',
      })
      toast({ title: 'Devolução registrada — contrato encerrado.' })
      recarregar()
    } catch (e) {
      toast({
        title: 'Erro na devolução.',
        description: (e as Error).message,
        variant: 'destructive',
      })
    } finally {
      setProcessando(false)
    }
  }

  const contratosAtivos = contratos.filter((c) => c.status === 'Ativo')

  if (carregando) return <Carregando />

  const COR_SEV: Record<AlertaContrato['severidade'], string> = {
    alta: 'border-red-300 bg-red-50 text-red-800',
    media: 'border-amber-300 bg-amber-50 text-amber-800',
    baixa: 'border-sky-300 bg-sky-50 text-sky-800',
  }

  return (
    <div className="space-y-6">
      {alertas.length > 0 && (
        <section aria-label="Alertas de contratos de locação" className="space-y-2">
          <h2 className="font-semibold text-slate-800">Alertas de locação ({alertas.length})</h2>
          {alertas.map((al, i) => (
            <div
              key={`${al.contratoId}-${al.tipo}-${i}`}
              className={
                'flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 text-sm ' +
                COR_SEV[al.severidade]
              }
            >
              <span className="rounded bg-white/70 px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide">
                {al.tipo}
              </span>
              <span className="font-medium">
                {al.numero !== '—' ? `Contrato ${al.numero} · ${al.locador}` : al.locador}
              </span>
              <span className="text-xs">{al.mensagem}</span>
            </div>
          ))}
        </section>
      )}
      <div className="flex gap-2">
        <Button
          size="sm"
          variant={abaForm === 'novo' ? 'default' : 'outline'}
          className="min-h-11"
          onClick={() => setAbaForm('novo')}
        >
          Novo contrato
        </Button>
        <Button
          size="sm"
          variant={abaForm === 'recebimento' ? 'default' : 'outline'}
          className="min-h-11"
          onClick={() => setAbaForm('recebimento')}
        >
          Recebimento
        </Button>
      </div>

      {abaForm === 'novo' ? (
        <CartaoEquip>
          <h3 className="mb-3 font-semibold text-slate-800">Novo contrato de locação</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Rotulo htmlFor="loc-ativo">Ativo</Rotulo>
              <select
                id="loc-ativo"
                className={inputCls}
                value={ativoId}
                onChange={(e) => setAtivoId(e.target.value)}
              >
                <option value="">Selecione…</option>
                {ativosDisponiveis.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.codigo_caf} — {a.descricao}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Rotulo htmlFor="loc-obra">Obra</Rotulo>
              <select
                id="loc-obra"
                className={inputCls}
                value={obraId}
                onChange={(e) => setObraId(e.target.value)}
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
              <Rotulo htmlFor="loc-locador">Locador</Rotulo>
              <input
                id="loc-locador"
                className={inputCls}
                value={locador}
                onChange={(e) => setLocador(e.target.value)}
                autoComplete="off"
              />
            </div>
            <div>
              <Rotulo htmlFor="loc-desc-equip">Descrição do equipamento no contrato</Rotulo>
              <input
                id="loc-desc-equip"
                className={inputCls}
                value={descricaoEquip}
                onChange={(e) => setDescricaoEquip(e.target.value)}
                autoComplete="off"
              />
            </div>
            <div>
              <Rotulo htmlFor="loc-unidade">Unidade da tarifa</Rotulo>
              <select
                id="loc-unidade"
                className={inputCls}
                value={unidade}
                onChange={(e) => setUnidade(e.target.value as (typeof UNIDADES_TARIFA)[number])}
              >
                {UNIDADES_TARIFA.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Rotulo htmlFor="loc-tarifa">Tarifa (R$ por {unidade})</Rotulo>
              <input
                id="loc-tarifa"
                inputMode="decimal"
                className={inputCls}
                value={tarifa}
                onChange={(e) => setTarifa(e.target.value)}
                placeholder={unidade === 'hora' ? '180,50' : '25000,00'}
              />
            </div>
            {unidade === 'hora' && (
              <>
                <div>
                  <Rotulo htmlFor="loc-franquia">Franquia mensal (horas)</Rotulo>
                  <input
                    id="loc-franquia"
                    inputMode="decimal"
                    className={inputCls}
                    value={franquiaHoras}
                    onChange={(e) => setFranquiaHoras(e.target.value)}
                    placeholder="200"
                  />
                </div>
                <div className="flex items-end pb-1">
                  <label className="flex items-center gap-2 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={proRata}
                      onChange={(e) => setProRata(e.target.checked)}
                    />
                    Franquia proporcional aos dias do período (pro rata)
                  </label>
                </div>
              </>
            )}
            <div>
              <Rotulo htmlFor="loc-mobi">Mobilização (R$)</Rotulo>
              <input
                id="loc-mobi"
                inputMode="decimal"
                className={inputCls}
                value={valorMobilizacao}
                onChange={(e) => setValorMobilizacao(e.target.value)}
                placeholder="0,00"
              />
            </div>
            <div>
              <Rotulo htmlFor="loc-desm">Desmobilização (R$)</Rotulo>
              <input
                id="loc-desm"
                inputMode="decimal"
                className={inputCls}
                value={valorDesmobilizacao}
                onChange={(e) => setValorDesmobilizacao(e.target.value)}
                placeholder="0,00"
              />
            </div>
            <div className="flex items-end pb-1">
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={comOperador}
                  onChange={(e) => setComOperador(e.target.checked)}
                />
                Contrato inclui operador
              </label>
            </div>
            <div className="flex items-end pb-1">
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={comCombustivel}
                  onChange={(e) => setComCombustivel(e.target.checked)}
                />
                Contrato inclui combustível
              </label>
            </div>
            <div>
              <Rotulo htmlFor="loc-inicio">Data de início</Rotulo>
              <input
                id="loc-inicio"
                type="date"
                className={inputCls}
                value={dataInicio}
                onChange={(e) => setDataInicio(e.target.value)}
              />
            </div>
            <div>
              <Rotulo htmlFor="loc-fim">Data de fim (opcional)</Rotulo>
              <input
                id="loc-fim"
                type="date"
                className={inputCls}
                value={dataFim}
                onChange={(e) => setDataFim(e.target.value)}
              />
            </div>
          </div>
          <div className="mt-3 flex justify-end">
            <Button className="min-h-11" disabled={processando} onClick={salvarContrato}>
              Criar contrato
            </Button>
          </div>
        </CartaoEquip>
      ) : (
        <CartaoEquip>
          <h3 className="mb-3 font-semibold text-slate-800">Recebimento do equipamento locado</h3>
          <p className="mb-3 text-xs text-slate-600">
            Confirme o recebimento com checklist visual (pré-uso) e o horímetro inicial de
            faturamento.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Rotulo htmlFor="rec-contrato">Contrato</Rotulo>
              <select
                id="rec-contrato"
                className={inputCls}
                value={contratoReceb}
                onChange={(e) => setContratoReceb(e.target.value)}
              >
                <option value="">Selecione…</option>
                {contratosAtivos.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.locador} — {c.expand?.ativo?.descricao || c.descricao_equipamento}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Rotulo htmlFor="rec-horimetro">Horímetro inicial (h)</Rotulo>
              <input
                id="rec-horimetro"
                inputMode="decimal"
                className={inputCls}
                value={horimetroInicial}
                onChange={(e) => setHorimetroInicial(e.target.value)}
                placeholder="0,0"
              />
            </div>
          </div>
          <div className="mt-3 flex justify-end">
            <Button
              className="min-h-11"
              disabled={processando || !contratoReceb}
              onClick={confirmarRecebimento}
            >
              Confirmar recebimento
            </Button>
          </div>
        </CartaoEquip>
      )}

      <section>
        <h2 className="mb-2 font-semibold text-slate-800">Contratos ({contratos.length})</h2>
        {contratos.length === 0 ? (
          <Vazio>Nenhum contrato de locação.</Vazio>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {contratos.map((c) => {
              const ativo = ativos.find((a) => a.id === c.ativo)
              return (
                <CartaoEquip key={c.id}>
                  <div className="flex flex-wrap items-center gap-2">
                    <BadgeStatusEquip status={c.status === 'Ativo' ? 'Em uso' : 'Disponível'} />
                    <span className="text-xs text-slate-500">{c.status}</span>
                  </div>
                  <p className="mt-2 font-medium text-slate-900">
                    {ativo ? `${ativo.codigo_caf} — ${ativo.descricao}` : c.descricao_equipamento}
                  </p>
                  <p className="text-sm text-slate-600">
                    {c.locador} · {c.expand?.obra?.nome || ''}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {[
                      `${moedaBR(c.tarifa)}/${c.unidade}`,
                      c.franquia_horas_mes
                        ? `franquia ${numeroBR(c.franquia_horas_mes)} h/mês${c.pro_rata ? ' (pro rata)' : ''}`
                        : '',
                      c.valor_mobilizacao ? `mobil. ${moedaBR(c.valor_mobilizacao)}` : '',
                      c.com_operador ? 'com operador' : '',
                      c.com_combustivel ? 'com combustível' : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  <p className="text-xs text-slate-500">
                    {dataBR(c.data_inicio)}
                    {c.data_fim ? ` · encerrado ${dataBR(c.data_fim)}` : ''}
                  </p>
                  {c.status === 'Ativo' && (
                    <div className="mt-2">
                      <Button
                        size="sm"
                        variant="outline"
                        className="min-h-11"
                        disabled={processando}
                        onClick={() => devolver(c)}
                      >
                        Registrar devolução
                      </Button>
                    </div>
                  )}
                </CartaoEquip>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
