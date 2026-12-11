// Sub-aba Locação — contrato completo (DialogContratoLocacao), recebimento e
// devolução com foto de horímetro obrigatória e checklist
// (DialogRecebimentoDevolucao). Regra de edição: criador, superior do setor ou
// master.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  CartaoEquip,
  BadgeStatusEquip,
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
  agoraISO,
} from '@/services/equipamentos'
import type { Ativo, ContratoLocacao, ParteDiaria } from '@/types/equipamentos'
import { listarObras } from '@/services/obras'
import { AssinaturaRisco } from '@/components/AssinaturaRisco'
import { ImagemAssinaturaImpressa } from '@/components/ImagemAssinaturaImpressa'
import { CabecalhoImpressao } from '@/components/CabecalhoImpressao'
import { alertasContratos } from '@/utils/regrasGestaoKpi'
import type { AlertaContrato } from '@/utils/regrasGestaoKpi'
import { DialogContratoLocacao, contratoVazio, contratoParaForm } from './DialogContratoLocacao'
import type { FormContrato } from './DialogContratoLocacao'
import { DialogRecebimentoDevolucao } from './DialogRecebimentoDevolucao'
import type { ResultMovto } from './DialogRecebimentoDevolucao'
import { useAuth } from '@/contexts/AuthContext'
import { ehMaster } from '@/lib/alcadas'
import { MSG_SEM_ALCADA_BAIXA } from '@/lib/setores'
import { useToast } from '@/hooks/use-toast'

export function AbaLocacao() {
  const { usuario } = useAuth()
  const { toast } = useToast()
  const [contratos, setContratos] = useState<ContratoLocacao[]>([])
  const [partes, setPartes] = useState<ParteDiaria[]>([])
  const [ativos, setAtivos] = useState<Ativo[]>([])
  const [obras, setObras] = useState<{ id: string; nome: string }[]>([])
  const [carregando, setCarregando] = useState(true)
  const [processando, setProcessando] = useState(false)
  const [erroForm, setErroForm] = useState<string | null>(null)

  // diálogos
  const [dialogContrato, setDialogContrato] = useState(false)
  const [contratoEditando, setContratoEditando] = useState<ContratoLocacao | null>(null)
  const [dialogMovto, setDialogMovto] = useState(false)
  const [tipoMovto, setTipoMovto] = useState<'recebimento' | 'devolucao'>('recebimento')
  const [contratoMovto, setContratoMovto] = useState<ContratoLocacao | null>(null)
  // Assinatura a risco: contrato em destaque na folha de impressão.
  const [idContratoImpresso, setIdContratoImpresso] = useState<string | null>(null)
  const contratoImpresso = contratos.find((c) => c.id === idContratoImpresso) || null
  const [assinaturaImpresso, setAssinaturaImpresso] = useState('')
  const [idContratoAberto, setIdContratoAberto] = useState<string | null>(null)
  const [assinaturaAberta, setAssinaturaAberta] = useState('')
  const aoAssinarContrato = (id: string, dataUrl: string) =>
    setContratos((xs) => xs.map((x) => (x.id === id ? { ...x, assinatura_risco: dataUrl } : x)))

  const recarregar = useCallback(async () => {
    setCarregando(true)
    try {
      const [c, a, p] = await Promise.all([
        listarContratosLocacao(),
        listarAtivos(),
        listarPartes(),
      ])
      setContratos(c)
      setAtivos(a)
      setPartes(p)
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

  // Obras para o dropdown do contrato de locação (listarObras de @/services/obras).
  useEffect(() => {
    let vivo = true
    listarObras()
      .then((lista) => {
        if (vivo) setObras(lista.map((o) => ({ id: o.id, nome: o.nome })))
      })
      .catch(() => {
        /* dropdown de obra fica vazio, mas a aba continua funcionando */
      })
    return () => {
      vivo = false
    }
  }, [])

  const alertas = useMemo(() => alertasContratos(contratos, partes, hojeISO()), [contratos, partes])

  /** Regra de edição permanente: criador, superior do setor ou master. */
  const podeEditar = useCallback(
    (c: ContratoLocacao) => !!usuario && (c.criado_por === usuario.id || ehMaster(usuario.email)),
    [usuario],
  )

  async function salvarContrato(form: FormContrato) {
    setErroForm(null)
    if (!form.locador.trim() || !form.ativo) {
      setErroForm('Informe o locador e o equipamento (ativo).')
      return
    }
    if (!form.tarifa || form.tarifa <= 0) {
      setErroForm('Informe a tarifa (R$).')
      return
    }
    if (!form.data_inicio) {
      setErroForm('Informe a data de início do contrato.')
      return
    }
    setProcessando(true)
    try {
      const dados: Record<string, unknown> = {
        numero: form.numero.trim(),
        locador: form.locador.trim(),
        ativo: form.ativo,
        descricao_equipamento: form.descricao_equipamento.trim(),
        obra: form.obra,
        unidade: form.unidade,
        tarifa: form.tarifa,
        franquia_horas_mes: form.franquia_horas_mes || null,
        pro_rata: form.pro_rata,
        dias_uteis_apenas: form.dias_uteis_apenas,
        valor_mobilizacao: form.valor_mobilizacao || 0,
        valor_desmobilizacao: form.valor_desmobilizacao || 0,
        com_operador: form.com_operador,
        com_combustivel: form.com_combustivel,
        seguro: form.seguro.trim(),
        caucao: form.caucao || 0,
        data_inicio: form.data_inicio,
        data_fim: form.data_fim || '',
        status: 'Ativo',
        criado_por: contratoEditando?.criado_por || usuario?.id || '',
      }
      if (contratoEditando) {
        await atualizarContratoLocacao(contratoEditando.id, dados)
        toast({ title: `Contrato ${form.numero || ''} atualizado.` })
      } else {
        await criarContratoLocacao(dados)
        toast({ title: 'Contrato criado. Registre o recebimento com foto do horímetro.' })
      }
      setDialogContrato(false)
      setContratoEditando(null)
      recarregar()
    } catch (e) {
      setErroForm((e as Error).message)
    } finally {
      setProcessando(false)
    }
  }

  function abrirNovoContrato() {
    setContratoEditando(null)
    setErroForm(null)
    setDialogContrato(true)
  }

  function editarContrato(c: ContratoLocacao) {
    if (!podeEditar(c)) {
      toast({ title: MSG_SEM_ALCADA_BAIXA, variant: 'destructive' })
      return
    }
    setContratoEditando(c)
    setErroForm(null)
    setDialogContrato(true)
  }

  function abrirMovto(c: ContratoLocacao, tipo: 'recebimento' | 'devolucao') {
    if (!podeEditar(c)) {
      toast({ title: MSG_SEM_ALCADA_BAIXA, variant: 'destructive' })
      return
    }
    setTipoMovto(tipo)
    setContratoMovto(c)
    setDialogMovto(true)
  }

  async function confirmarMovto(r: ResultMovto) {
    const c = contratoMovto
    if (!c) return
    if (!r.foto_horimetro) {
      toast({ title: 'A foto do horímetro é obrigatória.', variant: 'destructive' })
      return
    }
    setProcessando(true)
    try {
      const isDev = tipoMovto === 'devolucao'
      const fd = new FormData()
      const checklist = r.checklist.map((i) => ({
        item: i.texto,
        resultado: i.ok ? 'Conforme' : 'Não conforme',
        observacao: i.obs || '',
      }))
      if (isDev) {
        fd.append('status', 'Encerrado')
        fd.append('data_fim', hojeISO())
        fd.append('devolucao_observacoes', r.observacoes.trim())
        fd.append('devolucao_por', usuario?.name || '—')
        fd.append('devolucao_data', agoraISO())
        fd.append('devolucao_checklist', JSON.stringify(checklist))
        fd.append('devolucao_foto_horimetro', r.foto_horimetro)
        if (r.documento) fd.append('recebimento_documento', r.documento)
      } else {
        fd.append('recebimento_observacoes', r.observacoes.trim())
        fd.append('recebimento_por', usuario?.name || '—')
        fd.append('recebimento_checklist', JSON.stringify(checklist))
        fd.append('recebimento_foto_horimetro', r.foto_horimetro)
        if (r.documento) fd.append('recebimento_documento', r.documento)
      }
      await atualizarContratoLocacao(c.id, fd)
      await atualizarAtivo(
        c.ativo,
        isDev ? { status: 'Disponível', obra: '' } : { status: 'Em uso', obra: c.obra },
      )
      await registrarEvento({
        ativo: c.ativo,
        tipo: 'Locação',
        de: isDev ? 'Em uso' : '',
        para: isDev ? 'Disponível' : 'Em uso',
        detalhe: isDev
          ? `Devolução ao locador ${c.locador} — checklist gravado, foto do horímetro anexada`
          : `Recebimento na obra (contrato com ${c.locador}) — checklist gravado, foto do horímetro anexada`,
        usuario: usuario?.name || '—',
        foto: null,
      })
      toast({
        title: isDev
          ? 'Devolução registrada — contrato encerrado, checklist e foto gravados.'
          : 'Recebimento confirmado — checklist e foto do horímetro gravados.',
      })
      setDialogMovto(false)
      setContratoMovto(null)
      recarregar()
    } catch (e) {
      toast({
        title: 'Erro ao registrar movimentação.',
        description: (e as Error).message,
        variant: 'destructive',
      })
    } finally {
      setProcessando(false)
    }
  }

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

      <div className="flex justify-end">
        <Button className="min-h-11" onClick={abrirNovoContrato}>
          + Novo contrato de locação
        </Button>
      </div>

      <section aria-label="Contratos de locação">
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
                    {c.numero && (
                      <span className="font-mono text-xs text-slate-700">{c.numero}</span>
                    )}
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
                  <p className="text-[11px] text-slate-500">
                    {[
                      (c.recebimento_foto_horimetro || []).length > 0
                        ? 'recebimento com foto ✓'
                        : '',
                      (c.devolucao_foto_horimetro || []).length > 0 ? 'devolução com foto ✓' : '',
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'sem movimentações registradas'}
                  </p>
                  {idContratoAberto === c.id && (
                    <AssinaturaRisco
                      colecao="equip_contratos_locacao"
                      fichaId={c.id}
                      papel="Responsável pelo contrato de locação"
                      assinatura={assinaturaAberta}
                      podeAssinar={podeEditar(c)}
                      avisoSemAlcada="Sem alçada de edição neste contrato: você pode consultar a assinatura, mas não assinar."
                      aoAssinar={(dataUrl) => {
                        setAssinaturaAberta(dataUrl)
                        aoAssinarContrato(c.id, dataUrl)
                      }}
                    />
                  )}
                  <div className="mt-2 flex flex-wrap gap-2">
                    {c.status === 'Ativo' && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          className="min-h-11"
                          disabled={processando}
                          onClick={() => abrirMovto(c, 'recebimento')}
                        >
                          Recebimento
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="min-h-11"
                          disabled={processando}
                          onClick={() => abrirMovto(c, 'devolucao')}
                        >
                          Devolução
                        </Button>
                      </>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      className="min-h-11"
                      disabled={processando}
                      onClick={() => {
                        setIdContratoAberto(c.id)
                        setAssinaturaAberta(c.assinatura_risco || '')
                      }}
                    >
                      Assinar
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="min-h-11"
                      disabled={processando}
                      onClick={() => {
                        setIdContratoImpresso(c.id)
                        setAssinaturaImpresso(c.assinatura_risco || '')
                      }}
                    >
                      Imprimir
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="min-h-11"
                      disabled={processando}
                      onClick={() => editarContrato(c)}
                    >
                      Editar
                    </Button>
                  </div>
                </CartaoEquip>
              )
            })}
          </div>
        )}
      </section>

      <DialogContratoLocacao
        aberto={dialogContrato}
        onOpenChange={(a) => {
          setDialogContrato(a)
          if (!a) setContratoEditando(null)
        }}
        inicial={contratoEditando ? contratoParaForm(contratoEditando) : contratoVazio()}
        ativos={ativos.filter((a) => a.classe === 'D' || a.status === 'Disponível')}
        obras={obras}
        aoSalvar={salvarContrato}
        salvando={processando}
        erro={erroForm}
      />

      <DialogRecebimentoDevolucao
        aberto={dialogMovto}
        onOpenChange={(a) => {
          setDialogMovto(a)
          if (!a) setContratoMovto(null)
        }}
        tipo={tipoMovto}
        contrato={contratoMovto}
        aoConfirmar={confirmarMovto}
        salvando={processando}
        erro={null}
      />

      {/* Folha de impressão do contrato em destaque — fora do fluxo (padrão folha-apr). */}
      {contratoImpresso && (
        <div
          id="impressao-contrato-loc"
          className="hidden print:block"
          role="figure"
          aria-label="Impressão do contrato de locação"
        >
          <CabecalhoImpressao
            titulo="Contrato de locação de equipamento"
            subtitulo={contratoImpresso.numero || ''}
          />
          <div className="mt-3 space-y-1 text-[13px] text-slate-900">
            <p className="font-semibold">
              {contratoImpresso.numero || 'Contrato'} —{' '}
              {contratoImpresso.expand?.ativo
                ? `${contratoImpresso.expand.ativo.codigo_caf} — ${contratoImpresso.expand.ativo.descricao}`
                : contratoImpresso.descricao_equipamento}
            </p>
            <p>
              Locador: {contratoImpresso.locador} · Obra:{' '}
              {contratoImpresso.expand?.obra?.nome || contratoImpresso.obra || '—'}
            </p>
            <p>
              Tarifa: {moedaBR(contratoImpresso.tarifa)}/{contratoImpresso.unidade}
              {contratoImpresso.franquia_horas_mes
                ? ` · Franquia: ${numeroBR(contratoImpresso.franquia_horas_mes)} h/mês${contratoImpresso.pro_rata ? ' (pro rata)' : ''}`
                : ''}
              {contratoImpresso.valor_mobilizacao
                ? ` · Mobilização: ${moedaBR(contratoImpresso.valor_mobilizacao)}`
                : ''}
              {contratoImpresso.valor_desmobilizacao
                ? ` · Desmobilização: ${moedaBR(contratoImpresso.valor_desmobilizacao)}`
                : ''}
            </p>
            <p>
              Vigência: {dataBR(contratoImpresso.data_inicio)}
              {contratoImpresso.data_fim
                ? ` a ${dataBR(contratoImpresso.data_fim)}`
                : ' em diante'}{' '}
              · Status: {contratoImpresso.status}
            </p>
            <p className="text-[11px] text-slate-600">
              {[
                contratoImpresso.com_operador ? 'com operador' : '',
                contratoImpresso.com_combustivel ? 'com combustível' : '',
                contratoImpresso.seguro ? `seguro: ${contratoImpresso.seguro}` : '',
                contratoImpresso.caucao ? `caução: ${moedaBR(contratoImpresso.caucao)}` : '',
              ]
                .filter(Boolean)
                .join(' · ') || '—'}
            </p>
            <p className="whitespace-pre-line">
              Observações do recebimento: {contratoImpresso.recebimento_observacoes || '—'}
            </p>
            <p className="whitespace-pre-line">
              Observações da devolução: {contratoImpresso.devolucao_observacoes || '—'}
            </p>
            <ImagemAssinaturaImpressa
              registro={{ assinatura_risco: assinaturaImpresso }}
              rotulo="Assinatura do responsável pelo contrato (risco)"
            />
          </div>
        </div>
      )}

      <style>{`
       @media print {
         body * { visibility: hidden; }
         #impressao-contrato-loc, #impressao-contrato-loc * { visibility: visible; }
         #impressao-contrato-loc {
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
         body { background: #fff !important; }
       }
     `}</style>
    </div>
  )
}
