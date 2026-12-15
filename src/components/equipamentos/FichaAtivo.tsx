// Ficha do ativo — dados, etiqueta QR, ações rápidas (retirada/devolução/transferência/
// inspeção/manutenção) e histórico completo de eventos (log imutável).

import { useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { EtiquetaQR } from '@/components/equipamentos/EtiquetaQR'
import { CampoAssinatura } from '@/components/equipamentos/CampoAssinatura'
import {
  BadgeStatusEquip,
  CartaoEquip,
  Rotulo,
  dataHoraBR,
  inputCls,
  moedaBR,
  numeroBR,
  Vazio,
} from '@/components/equipamentos/uiEquip'
import {
  registrarEvento,
  atualizarAtivo,
  listarEventos,
  listarCautelas,
  criarCautela,
  devolverCautela,
  listarTransferenciasAtivo,
  exportarTransferenciasXlsx,
  agoraISO,
} from '@/services/equipamentos'
import { DialogBaixaExclusao, type TipoBaixaExclusao } from './DialogBaixaExclusao'
import ComboboxDestinoEquipamento from './ComboboxDestinoEquipamento'
import { ChecklistsAtivo } from './ChecklistsAtivo'
import { podeBaixaExclusao } from '@/lib/setores'
import { usePerfis } from '@/hooks/usePerfis'
import { listarObras as listarObrasSvc } from '@/services/obras'
import type { Ativo, Cautela, EventoEquip, TransferenciaEquip } from '@/types/equipamentos'
import type { Obra } from '@/types'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/hooks/use-toast'
import { ALMOX_DESTINO } from './ComboboxDestinoEquipamento'

interface Props {
  ativo: Ativo
  aberto: boolean
  onFechar: () => void
  aoMudar: () => void
  urlFicha: (a: Ativo) => string
}

export function FichaAtivo({ ativo, aberto, onFechar, aoMudar, urlFicha }: Props) {
  const { usuario } = useAuth()
  const { toast } = useToast()
  const [eventos, setEventos] = useState<EventoEquip[]>([])
  const [transferencias, setTransferencias] = useState<TransferenciaEquip[]>([])
  const [cautelas, setCautelas] = useState<Cautela[]>([])
  const [acao, setAcao] = useState<null | 'retirada' | 'devolucao' | 'transferencia'>(null)
  const [pessoa, setPessoa] = useState('')
  const [obraDestino, setObraDestino] = useState('')
  /** destino da transferência: obra (id) ou almoxarifado central ("__almoxarifado__") */
  const [destino, setDestino] = useState('')
  const [assinatura, setAssinatura] = useState('')
  const [obras, setObras] = useState<Obra[]>([])
  const [processando, setProcessando] = useState(false)
  const { papel } = usePerfis()
  const podeBaixa = podeBaixaExclusao(papel, usuario?.email)
  const [baixaTipo, setBaixaTipo] = useState<TipoBaixaExclusao | null>(null)

  const cautelaAberta = useMemo(() => cautelas.find((c) => !c.devolvida), [cautelas])

  /** Rótulo de origem/destino na lista de transferências: "Almoxarifado central"
   * quando o marcador está gravado, senão o nome da obra (ou "—"). */
  function rotuloLugar(almox: boolean, nomeObra?: string) {
    return almox || !nomeObra ? 'Almoxarifado central' : nomeObra
  }

  useEffect(() => {
    if (!aberto || !ativo?.id) return
    setPessoa('')
    setAssinatura('')
    setAcao(null)
    listarEventos(`ativo = "${ativo.id}"`)
      .then(setEventos)
      .catch(() => setEventos([]))
    listarCautelas(`ativo = "${ativo.id}"`)
      .then(setCautelas)
      .catch(() => setCautelas([]))
    listarTransferenciasAtivo(ativo.id)
      .then(setTransferencias)
      .catch(() => setTransferencias([]))
    listarObrasSvc()
      .then(setObras)
      .catch(() => setObras([]))
  }, [aberto, ativo?.id])

  if (!ativo) return null

  async function registrar(
    tipo: 'Retirada' | 'Devolução' | 'Transferência',
    de: string,
    para: string,
    detalhe: string,
  ) {
    if (!ativo) return
    await registrarEvento({
      ativo: ativo.id,
      tipo,
      de,
      para,
      detalhe,
      usuario: usuario?.name || '—',
    })
  }

  async function concluirAcao() {
    if (!acao || !ativo) return
    if (!pessoa.trim()) {
      toast({ title: 'Informe a pessoa responsável.', variant: 'destructive' })
      return
    }
    if (!assinatura) {
      toast({ title: 'Assine o termo de responsabilidade.', variant: 'destructive' })
      return
    }
    setProcessando(true)
    try {
      if (acao === 'retirada') {
        await criarCautela({
          ativo: ativo.id,
          obra: ativo.obra || '',
          tipo: 'Retirada',
          pessoa,
          data: agoraISO(),
          assinatura,
          devolvida: false,
          criado_por: usuario?.id || '',
        })
        await registrar(
          'Retirada',
          ativo.status,
          `Em uso — ${pessoa}`,
          `Cautela assinada por ${pessoa}`,
        )
        await atualizarAtivo(ativo.id, { status: 'Em uso', responsavel: pessoa })
      } else if (acao === 'devolucao' && cautelaAberta) {
        await devolverCautela(cautelaAberta.id, {
          devolvida: true,
          data_devolucao: agoraISO(),
          assinatura_devolucao: assinatura,
        })
        await registrar(
          'Devolução',
          `Em uso — ${cautelaAberta.pessoa}`,
          'Disponível',
          `Devolvida por ${pessoa}`,
        )
        await atualizarAtivo(ativo.id, { status: 'Disponível', responsavel: '' })
      } else if (acao === 'transferencia') {
        const paraAlmox = destino === ALMOX_DESTINO
        if (!destino) {
          toast({ title: 'Escolha a obra de destino ou o Almoxarifado.', variant: 'destructive' })
          setProcessando(false)
          return
        }
        if (cautelaAberta) {
          await devolverCautela(cautelaAberta.id, {
            devolvida: true,
            data_devolucao: agoraISO(),
            assinatura_devolucao: assinatura,
          })
        }
        const nomeDestino = paraAlmox
          ? 'Almoxarifado central'
          : (obras.find((o) => o.id === destino)?.nome ?? 'obra destino')
        await criarCautela({
          ativo: ativo.id,
          obra: paraAlmox ? '' : destino,
          tipo: 'Transferência',
          pessoa,
          data: agoraISO(),
          assinatura,
          devolvida: false,
          criado_por: usuario?.id || '',
          ...(paraAlmox ? { almoxarifado: true } : {}),
        })
        await registrar(
          'Transferência',
          ativo.obra || '—',
          paraAlmox ? 'Almoxarifado central' : destino,
          `Transferido para ${nomeDestino}, recebido por ${pessoa} (em trânsito até o aceite)`,
        )
        await atualizarAtivo(ativo.id, {
          status: 'Em trânsito',
          ...(paraAlmox
            ? { obra: '', almoxarifado: true }
            : { obra: destino, almoxarifado: false }),
          responsavel: pessoa,
        })
      }
      toast({
        title:
          acao === 'retirada'
            ? 'Retirada registrada.'
            : acao === 'devolucao'
              ? 'Devolução registrada.'
              : destino === ALMOX_DESTINO
                ? 'Transferência para o Almoxarifado registrada (em trânsito).'
                : 'Transferência registrada (em trânsito).',
      })
      setAcao(null)
      setAssinatura('')
      setPessoa('')
      setDestino('')
      aoMudar()
    } catch (e) {
      toast({
        title: 'Erro ao registrar.',
        description: (e as Error).message,
        variant: 'destructive',
      })
    } finally {
      setProcessando(false)
    }
  }

  const bloqueado = ativo.bloqueado
  const podeRetirar = ativo.status === 'Disponível' && !bloqueado

  return (
    <>
      <Dialog open={aberto} onOpenChange={(v) => (!v ? onFechar() : null)}>
        <DialogContent className="max-h-[92dvh] w-[calc(100vw-1rem)] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex flex-wrap items-center gap-2 text-left">
              <span className="font-mono">{ativo.codigo_caf || '—'}</span>
              <span className="text-base font-medium">{ativo.descricao}</span>
              <BadgeStatusEquip status={ativo.status} />
              {bloqueado && (
                <span className="rounded-full border border-red-300 bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-800">
                  Bloqueado: {ativo.motivo_bloqueio || 'verificar'}
                </span>
              )}
            </DialogTitle>
            <DialogDescription>
              Ficha do ativo — classe {ativo.classe} · {ativo.origem}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {/* Ações rápidas */}
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                className="min-h-11"
                disabled={!podeRetirar}
                onClick={() => setAcao('retirada')}
              >
                Retirar (cautela)
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="min-h-11"
                disabled={!cautelaAberta}
                onClick={() => setAcao('devolucao')}
              >
                Devolver
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="min-h-11"
                disabled={bloqueado || ativo.status === 'Baixado'}
                onClick={() => setAcao('transferencia')}
              >
                Transferir de obra
              </Button>
            </div>
            {bloqueado && (
              <p className="rounded-md bg-red-50 p-2 text-sm text-red-700">
                Ativo bloqueado — não pode ser retirado. Resolva o motivo e registre o desbloqueio
                em Manutenção/Inspeção.
              </p>
            )}

            {/* Termo com assinatura */}
            {acao && (
              <CartaoEquip className="border-sky-300">
                <h3 className="mb-1 font-semibold text-slate-800">
                  {acao === 'retirada' && 'Termo de responsabilidade — retirada'}
                  {acao === 'devolucao' && 'Devolução do ativo'}
                  {acao === 'transferencia' && 'Transferência de equipamento'}
                </h3>
                <p className="mb-3 text-xs text-slate-600">
                  Declaro que recebi o ativo <strong>{ativo.descricao}</strong> (
                  {ativo.codigo_caf || 'sem CAF'}) em bom estado e me responsabilizo pelo seu uso
                  adequado, devolução e comunicação imediata de qualquer dano ou perda.
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <Rotulo htmlFor="ficha-pessoa">
                      {acao === 'devolucao' ? 'Quem está devolvendo' : 'Responsável pela custódia'}
                    </Rotulo>
                    <input
                      id="ficha-pessoa"
                      className={inputCls}
                      value={pessoa}
                      onChange={(e) => setPessoa(e.target.value)}
                      autoComplete="off"
                    />
                  </div>
                  {acao === 'transferencia' && (
                    <div>
                      <Rotulo htmlFor="ficha-obra-dest">Destino (obra ou Almoxarifado)</Rotulo>
                      <ComboboxDestinoEquipamento
                        obras={obras}
                        valor={destino}
                        aoEscolher={(d) =>
                          setDestino(d.tipo === 'almoxarifado' ? ALMOX_DESTINO : d.id)
                        }
                      />
                    </div>
                  )}
                </div>
                <div className="mt-3">
                  <CampoAssinatura
                    valor={assinatura}
                    onChange={setAssinatura}
                    rotulo="Assinatura (desenhe com o dedo ou mouse)"
                  />
                </div>
                <div className="mt-3 flex justify-end gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="min-h-11"
                    onClick={() => setAcao(null)}
                  >
                    Cancelar
                  </Button>
                  <Button
                    size="sm"
                    className="min-h-11"
                    disabled={processando}
                    onClick={concluirAcao}
                  >
                    Confirmar {acao}
                  </Button>
                </div>
              </CartaoEquip>
            )}

            {/* Baixa / Exclusão — restrito a Diretoria/Logística/Gerência/Compras + master */}
            {podeBaixa && ativo.status !== 'Baixado' && !ativo.deletado && (
              <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-3">
                <Button
                  size="sm"
                  variant="outline"
                  className="min-h-11"
                  onClick={() => setBaixaTipo('baixa')}
                >
                  Baixa do ativo
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  className="min-h-11"
                  onClick={() => setBaixaTipo('exclusao')}
                >
                  Exclusão (soft delete)
                </Button>
              </div>
            )}
            {ativo.status === 'Baixado' && (
              <p className="rounded-md bg-slate-100 p-2 text-sm text-slate-600">
                Ativo baixado em{' '}
                {ativo.baixa_data ? ativo.baixa_data.split('-').reverse().join('/') : '—'}
                {ativo.baixa_motivo ? ` — motivo: ${ativo.baixa_motivo}` : ''} por{' '}
                {ativo.baixa_por || '—'}.
              </p>
            )}

            {/* Dados + QR */}
            <div className="grid gap-4 sm:grid-cols-[auto_1fr]">
              <div className="flex items-start justify-center">
                <EtiquetaQR ativo={ativo} urlFicha={urlFicha(ativo)} />
              </div>
              <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-sm">
                <dt className="text-slate-500">Categoria</dt>
                <dd className="font-medium">{ativo.categoria_expanded?.nome || '—'}</dd>
                <dt className="text-slate-500">Fabricante / Modelo</dt>
                <dd className="font-medium">
                  {[ativo.fabricante, ativo.modelo].filter(Boolean).join(' ') || '—'}
                </dd>
                <dt className="text-slate-500">Nº série / chassi</dt>
                <dd className="font-medium font-mono">
                  {ativo.numero_serie || ativo.chassi || '—'}
                </dd>
                <dt className="text-slate-500">Placa / Ano</dt>
                <dd className="font-medium">
                  {[ativo.placa, ativo.ano].filter(Boolean).join(' · ') || '—'}
                </dd>
                <dt className="text-slate-500">Obra atual</dt>
                <dd className="font-medium">{ativo.obra_expanded?.nome || '—'}</dd>
                <dt className="text-slate-500">Responsável</dt>
                <dd className="font-medium">{ativo.responsavel || '—'}</dd>
                <dt className="text-slate-500">Horímetro / Odômetro</dt>
                <dd className="font-medium">
                  {ativo.classe === 'D'
                    ? `${numeroBR(ativo.horimetro)} h · ${numeroBR(ativo.odometro, 0)} km`
                    : '—'}
                </dd>
                <dt className="text-slate-500">Aquisição</dt>
                <dd className="font-medium">
                  {ativo.data_aquisicao
                    ? `${ativo.data_aquisicao.split('-').reverse().join('/')} · ${moedaBR(ativo.valor_aquisicao)}`
                    : '—'}
                </dd>
                <dt className="text-slate-500">Dispositivos de segurança</dt>
                <dd className="col-span-2 font-medium">{ativo.dispositivos_seguranca || '—'}</dd>
              </dl>
            </div>

            {/* Histórico de transferências (coleção equip_transferencias, escrita só no hook) */}
            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold text-slate-800">Histórico de transferências</h3>
                {transferencias.length > 0 && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="min-h-9"
                    onClick={() => exportarTransferenciasXlsx(transferencias, ativo.descricao)}
                  >
                    Exportar (.xlsx)
                  </Button>
                )}
              </div>
              {transferencias.length === 0 ? (
                <Vazio>Nenhuma transferência registrada.</Vazio>
              ) : (
                <ol className="space-y-1.5">
                  {transferencias.map((t) => (
                    <li
                      key={t.id}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                    >
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="text-slate-700">
                          <span className="font-medium">
                            {rotuloLugar(t.origem_almoxarifado, t.expand?.obra_origem?.nome)}
                          </span>
                          <span className="mx-1.5 text-slate-400">→</span>
                          <span className="font-medium">
                            {rotuloLugar(t.destino_almoxarifado, t.expand?.obra_destino?.nome)}
                          </span>
                        </span>
                        {t.observacao && (
                          <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[11px] font-semibold text-sky-800">
                            {t.observacao}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {dataHoraBR(t.data)} · por {t.usuario}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </div>

            {/* Histórico — log imutável */}
            <div>
              <h3 className="mb-2 font-semibold text-slate-800">Histórico completo</h3>
              {eventos.length === 0 ? (
                <Vazio>Nenhum evento registrado ainda.</Vazio>
              ) : (
                <ol className="space-y-1.5">
                  {eventos.map((ev) => (
                    <li
                      key={ev.id}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700">
                          {ev.tipo}
                        </span>
                        <span className="text-slate-700">{ev.detalhe}</span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {dataHoraBR(ev.data)} · por {ev.usuario}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>

          {/* Checklists do ativo (NR) */}
          <ChecklistsAtivo ativo={ativo} />
        </DialogContent>
      </Dialog>
      {baixaTipo && (
        <DialogBaixaExclusao
          ativo={ativo}
          tipo={baixaTipo}
          onFechar={() => setBaixaTipo(null)}
          aoConcluir={() => {
            setBaixaTipo(null)
            aoMudar()
          }}
        />
      )}
    </>
  )
}
