// Sub-aba Cautelas — retirada/devolução com termo e assinatura na tela,
// transferência entre obras com status "Em trânsito" até o aceite.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  CartaoEquip,
  BadgeStatusEquip,
  Rotulo,
  inputCls,
  Carregando,
  Vazio,
  dataHoraBR,
} from '@/components/equipamentos/uiEquip'
import { CampoAssinatura } from '@/components/equipamentos/CampoAssinatura'
import {
  listarCautelas,
  devolverCautela,
  atualizarAtivo,
  registrarEvento,
  agoraISO,
} from '@/services/equipamentos'
import { listarObras as listarObrasSvc } from '@/services/obras'
import type { Cautela } from '@/types/equipamentos'
import type { Obra } from '@/types'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/hooks/use-toast'

export function AbaCautelas() {
  const { usuario } = useAuth()
  const { toast } = useToast()
  const [cautelas, setCautelas] = useState<Cautela[]>([])
  const [obras, setObras] = useState<Obra[]>([])
  const [carregando, setCarregando] = useState(true)
  const [processando, setProcessando] = useState('')
  const [assinatura, setAssinatura] = useState('')
  const [aceite, setAceite] = useState<Cautela | null>(null)

  const recarregar = useCallback(async () => {
    setCarregando(true)
    try {
      const [c, o] = await Promise.all([listarCautelas(), listarObrasSvc()])
      setCautelas(c)
      setObras(o)
    } catch (e) {
      toast({
        title: 'Erro ao carregar cautelas.',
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

  const abertas = useMemo(() => cautelas.filter((c) => !c.devolvida), [cautelas])
  const encerradas = useMemo(() => cautelas.filter((c) => c.devolvida), [cautelas])

  async function registrarEv(
    cautela: Cautela,
    tipo: 'Devolução' | 'Transferência',
    detalhe: string,
  ) {
    await registrarEvento({
      ativo: cautela.ativo,
      tipo,
      de: cautela.pessoa,
      para: 'Disponível',
      detalhe,
      usuario: usuario?.name || '—',
    })
  }

  async function devolver(c: Cautela) {
    if (!assinatura) {
      toast({ title: 'Assine o termo de devolução.', variant: 'destructive' })
      return
    }
    setProcessando(c.id)
    try {
      await devolverCautela(c.id, {
        devolvida: true,
        data_devolucao: agoraISO(),
        assinatura_devolucao: assinatura,
      })
      await atualizarAtivo(c.ativo, { status: 'Disponível', responsavel: '' })
      await registrarEv(c, 'Devolução', `Devolvida por ${c.pessoa} (aba Cautelas)`)
      toast({ title: 'Devolução registrada.' })
      setAssinatura('')
      recarregar()
    } catch (e) {
      toast({
        title: 'Erro ao devolver.',
        description: (e as Error).message,
        variant: 'destructive',
      })
    } finally {
      setProcessando('')
    }
  }

  async function confirmarAceite() {
    if (!aceite) return
    if (!assinatura) {
      toast({ title: 'Assine o aceite da transferência.', variant: 'destructive' })
      return
    }
    setProcessando(aceite.id)
    try {
      await devolverCautela(aceite.id, {
        devolvida: true,
        data_devolucao: agoraISO(),
        assinatura_devolucao: assinatura,
      })
      await atualizarAtivo(aceite.ativo, { status: 'Em uso', responsavel: aceite.pessoa })
      await registrarEvento({
        ativo: aceite.ativo,
        tipo: 'Transferência',
        de: 'Em trânsito',
        para: 'Em uso',
        detalhe: `Transferência aceita por ${aceite.pessoa}`,
        usuario: usuario?.name || '—',
      })
      toast({ title: 'Transferência aceita — ativo em uso na obra de destino.' })
      setAceite(null)
      setAssinatura('')
      recarregar()
    } catch (e) {
      toast({ title: 'Erro no aceite.', description: (e as Error).message, variant: 'destructive' })
    } finally {
      setProcessando('')
    }
  }

  if (carregando) return <Carregando />

  return (
    <div className="space-y-6">
      {/* Cautelas abertas */}
      <section>
        <h2 className="mb-2 font-semibold text-slate-800">Cautelas abertas ({abertas.length})</h2>
        {abertas.length === 0 ? (
          <Vazio>Nenhuma cautela aberta.</Vazio>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {abertas.map((c) => {
              const emTransito = c.tipo === 'Transferência' && !c.devolvida && !c.assinatura_aceite
              const ativoNome = c.expand?.ativo?.descricao || c.ativo
              const obraNome = c.expand?.obra?.nome || c.obra
              return (
                <CartaoEquip key={c.id}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700">
                      {c.tipo}
                    </span>
                    <BadgeStatusEquip status={emTransito ? 'Em trânsito' : 'Em uso'} />
                    {emTransito && (
                      <span className="text-[11px] font-semibold text-amber-600">
                        Aguardando aceite na obra de destino
                      </span>
                    )}
                  </div>
                  <p className="mt-2 font-medium text-slate-900">{ativoNome}</p>
                  <p className="text-sm text-slate-600">
                    {obraNome} · {c.pessoa} · {dataHoraBR(c.data)}
                  </p>
                  {emTransito ? (
                    <div className="mt-3 space-y-2">
                      <Button
                        size="sm"
                        className="min-h-11"
                        onClick={() => {
                          setAceite(c)
                          setAssinatura('')
                        }}
                      >
                        Aceitar transferência
                      </Button>
                    </div>
                  ) : (
                    <div className="mt-3 space-y-2">
                      <CampoAssinatura
                        valor={assinatura}
                        onChange={setAssinatura}
                        rotulo={`Assinatura da devolução — ${c.pessoa}`}
                      />
                      <div className="flex justify-end">
                        <Button
                          size="sm"
                          className="min-h-11"
                          disabled={processando === c.id}
                          onClick={() => devolver(c)}
                        >
                          Confirmar devolução
                        </Button>
                      </div>
                    </div>
                  )}
                </CartaoEquip>
              )
            })}
          </div>
        )}
      </section>

      {/* Diálogo de aceite */}
      {aceite && (
        <CartaoEquip className="border-sky-300">
          <h3 className="mb-1 font-semibold text-slate-800">Aceite da transferência</h3>
          <p className="mb-3 text-xs text-slate-600">
            Confirmo o recebimento do ativo <strong>{aceite.expand?.ativo?.descricao || ''}</strong>{' '}
            na obra <strong>{aceite.expand?.obra?.nome || ''}</strong>, em bom estado.
          </p>
          <Rotulo htmlFor="aceite-pessoa">Recebido por</Rotulo>
          <input
            id="aceite-pessoa"
            className={inputCls}
            value={aceite.pessoa}
            onChange={(e) => setAceite({ ...aceite, pessoa: e.target.value })}
            autoComplete="off"
          />
          <div className="mt-3">
            <CampoAssinatura
              valor={assinatura}
              onChange={setAssinatura}
              rotulo="Assinatura do aceite"
            />
          </div>
          <div className="mt-3 flex justify-end gap-2">
            <Button variant="ghost" size="sm" className="min-h-11" onClick={() => setAceite(null)}>
              Cancelar
            </Button>
            <Button
              size="sm"
              className="min-h-11"
              disabled={processando === aceite.id}
              onClick={confirmarAceite}
            >
              Confirmar aceite
            </Button>
          </div>
        </CartaoEquip>
      )}

      {/* Histórico */}
      <section>
        <h2 className="mb-2 font-semibold text-slate-800">Encerradas ({encerradas.length})</h2>
        {encerradas.length === 0 ? (
          <Vazio>Nenhuma cautela encerrada.</Vazio>
        ) : (
          <ul className="space-y-1.5">
            {encerradas.map((c) => (
              <li
                key={c.id}
                className="rounded-lg border border-slate-200 bg-white/95 px-3 py-2 text-sm"
              >
                <span className="mr-2 rounded bg-slate-200 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700">
                  {c.tipo}
                </span>
                {c.expand?.ativo?.descricao || c.ativo} · {c.pessoa} ·{' '}
                {c.data_devolucao
                  ? `devolvida em ${dataHoraBR(c.data_devolucao)}`
                  : 'sem devolução'}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
