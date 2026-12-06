// Sub-aba Locação — contratos com tarifa/franquia/regras de parada,
// recebimento com checklist + horímetro inicial, devolução.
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
  listarContratos,
  criarContrato as criarContratoLocacao,
  atualizarContrato as atualizarContratoLocacao,
  listarAtivos,
  atualizarAtivo,
  registrarEvento,
  hojeISO,
} from '@/services/equipamentos'
import type { Ativo, ContratoLocacao } from '@/types/equipamentos'
import type { Obra } from '@/types'
import { listarObras } from '@/services/obras'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/hooks/use-toast'

export function AbaLocacao() {
  const { usuario } = useAuth()
  const { toast } = useToast()
  const [contratos, setContratos] = useState<ContratoLocacao[]>([])
  const [ativos, setAtivos] = useState<Ativo[]>([])
  const [obras, setObras] = useState<Obra[]>([])
  const [carregando, setCarregando] = useState(true)
  const [processando, setProcessando] = useState(false)
  const [abaForm, setAbaForm] = useState<'novo' | 'recebimento'>('novo')

  // form novo contrato
  const [ativoId, setAtivoId] = useState('')
  const [obraId, setObraId] = useState('')
  const [fornecedor, setFornecedor] = useState('')
  const [tarifaHora, setTarifaHora] = useState('')
  const [tarifaMes, setTarifaMes] = useState('')
  const [franquiaHoras, setFranquiaHoras] = useState('')
  const [inicio, setInicio] = useState(hojeISO())

  // recebimento
  const [contratoReceb, setContratoReceb] = useState('')
  const [horimetroInicial, setHorimetroInicial] = useState('')

  const recarregar = useCallback(async () => {
    setCarregando(true)
    try {
      const [c, a, o] = await Promise.all([listarContratosLocacao(), listarAtivos(), listarObras()])
      setContratos(c)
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

  async function salvarContrato() {
    if (!ativoId || !obraId || !fornecedor.trim()) {
      toast({ title: 'Informe ativo, obra e fornecedor.', variant: 'destructive' })
      return
    }
    if (!tarifaHora && !tarifaMes) {
      toast({ title: 'Informe tarifa por hora ou por mês.', variant: 'destructive' })
      return
    }
    setProcessando(true)
    try {
      await criarContratoLocacao({
        ativo: ativoId,
        obra: obraId,
        fornecedor,
        tarifa_hora: tarifaHora ? Number(tarifaHora.replace(',', '.')) : null,
        tarifa_mes: tarifaMes ? Number(tarifaMes.replace(',', '.')) : null,
        franquia_horas_mes: franquiaHoras ? Number(franquiaHoras.replace(',', '.')) : null,
        inicio,
        status: 'Aguardando recebimento',
        criado_por: usuario?.id || '',
      })
      toast({ title: 'Contrato criado. Registre o recebimento com horímetro inicial.' })
      setAtivoId('')
      setObraId('')
      setFornecedor('')
      setTarifaHora('')
      setTarifaMes('')
      setFranquiaHoras('')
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
      await atualizarContratoLocacao(c.id, {
        status: 'Em vigor',
        horimetro_inicial: h,
        data_recebimento: hojeISO(),
      })
      await atualizarAtivo(c.ativo, { status: 'Locado', obra: c.obra })
      await registrarEvento({
        ativo: c.ativo,
        tipo: 'Locação',
        de: '',
        para: 'Locado',
        detalhe: `Recebimento na obra (contrato com ${c.fornecedor}) — horímetro inicial ${numeroBR(h)} h`,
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
    if (!confirm('Confirmar devolução do ativo ao fornecedor? O contrato será encerrado.')) return
    setProcessando(true)
    try {
      await atualizarContratoLocacao(c.id, { status: 'Encerrado', fim: hojeISO() })
      await atualizarAtivo(c.ativo, { status: 'Disponível', obra: '' })
      await registrarEvento({
        ativo: c.ativo,
        tipo: 'Locação',
        de: 'Locado',
        para: 'Disponível',
        detalhe: `Devolução ao fornecedor ${c.fornecedor}`,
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

  if (carregando) return <Carregando />

  return (
    <div className="space-y-6">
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
              <Rotulo htmlFor="loc-forn">Fornecedor</Rotulo>
              <input
                id="loc-forn"
                className={inputCls}
                value={fornecedor}
                onChange={(e) => setFornecedor(e.target.value)}
                autoComplete="off"
              />
            </div>
            <div>
              <Rotulo htmlFor="loc-inicio">Início</Rotulo>
              <input
                id="loc-inicio"
                type="date"
                className={inputCls}
                value={inicio}
                onChange={(e) => setInicio(e.target.value)}
              />
            </div>
            <div>
              <Rotulo htmlFor="loc-tarifa-h">Tarifa por hora (R$)</Rotulo>
              <input
                id="loc-tarifa-h"
                inputMode="decimal"
                className={inputCls}
                value={tarifaHora}
                onChange={(e) => setTarifaHora(e.target.value)}
                placeholder="180,50"
              />
            </div>
            <div>
              <Rotulo htmlFor="loc-tarifa-m">Tarifa mensal (R$)</Rotulo>
              <input
                id="loc-tarifa-m"
                inputMode="decimal"
                className={inputCls}
                value={tarifaMes}
                onChange={(e) => setTarifaMes(e.target.value)}
                placeholder="25000,00"
              />
            </div>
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
                {contratos
                  .filter((c) => c.status === 'Aguardando recebimento')
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fornecedor} — {c.expand?.ativo?.descricao || ''}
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
                    <BadgeStatusEquip
                      status={
                        c.status === 'Em vigor'
                          ? 'Em uso'
                          : c.status === 'Encerrado'
                            ? 'Disponível'
                            : 'Em trânsito'
                      }
                    />
                    <span className="text-xs text-slate-500">{c.status}</span>
                  </div>
                  <p className="mt-2 font-medium text-slate-900">
                    {ativo ? `${ativo.codigo_caf} — ${ativo.descricao}` : 'Ativo não encontrado'}
                  </p>
                  <p className="text-sm text-slate-600">
                    {c.fornecedor} · {c.expand?.obra?.nome || ''}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {[
                      c.tarifa_hora ? `${moedaBR(c.tarifa_hora)}/h` : '',
                      c.tarifa_mes ? `${moedaBR(c.tarifa_mes)}/mês` : '',
                      c.franquia_horas_mes
                        ? `franquia ${numeroBR(c.franquia_horas_mes)} h/mês`
                        : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  <p className="text-xs text-slate-500">
                    {dataBR(c.inicio)}
                    {c.data_recebimento ? ` · recebido ${dataBR(c.data_recebimento)}` : ''}
                    {c.fim ? ` · encerrado ${dataBR(c.fim)}` : ''}
                  </p>
                  {c.status === 'Em vigor' && (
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
