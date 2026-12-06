// Sub-aba Inspeções — checklists por modelo (Pré-uso, Recebimento, Periódico,
// Devolução, Lote). Item crítico "Não" bloqueia o ativo automaticamente.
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
  listarInspecoes,
  listarModelosChecklist,
  listarAtivos,
  listarLotes,
  criarInspecao,
  atualizarAtivo,
  atualizarLote,
  registrarEvento,
  agoraISO,
} from '@/services/equipamentos'
import type {
  Ativo,
  AtivoLote,
  Inspecao,
  ModeloChecklist,
  RespostaInspecao,
} from '@/types/equipamentos'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/hooks/use-toast'

export function AbaInspecoes() {
  const { usuario } = useAuth()
  const { toast } = useToast()
  const [inspecoes, setInspecoes] = useState<Inspecao[]>([])
  const [modelos, setModelos] = useState<ModeloChecklist[]>([])
  const [ativos, setAtivos] = useState<Ativo[]>([])
  const [lotes, setLotes] = useState<AtivoLote[]>([])
  const [carregando, setCarregando] = useState(true)
  const [processando, setProcessando] = useState(false)

  // form de nova inspeção
  const [modeloId, setModeloId] = useState('')
  const [alvo, setAlvo] = useState('') // "a:<id>" ou "l:<id>"
  const [respostas, setRespostas] = useState<RespostaInspecao[]>([])
  const [assinatura, setAssinatura] = useState('')

  const recarregar = useCallback(async () => {
    setCarregando(true)
    try {
      const [i, m, a, l] = await Promise.all([
        listarInspecoes(),
        listarModelosChecklist(),
        listarAtivos(),
        listarLotes(),
      ])
      setInspecoes(i)
      setModelos(m)
      setAtivos(a)
      setLotes(l)
    } catch (e) {
      toast({
        title: 'Erro ao carregar inspeções.',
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

  const modelo = useMemo(() => modelos.find((m) => m.id === modeloId) || null, [modelos, modeloId])

  function escolherModelo(id: string) {
    setModeloId(id)
    const m = modelos.find((x) => x.id === id)
    setRespostas(
      (m?.itens || []).map(
        (it): RespostaInspecao => ({
          ...it,
          resposta: 'Sim',
          observacao: '',
          data_reparo: '',
        }),
      ),
    )
  }

  const criticosNao = respostas.filter((r) => r.critico && r.resposta === 'Não')
  const resultado =
    criticosNao.length > 0
      ? 'Inapto'
      : respostas.length && respostas.every((r) => r.resposta)
        ? 'Apto'
        : ''

  async function salvar() {
    if (!modelo || !alvo || respostas.some((r) => !r.resposta)) {
      toast({ title: 'Preencha o modelo, o alvo e todas as respostas.', variant: 'destructive' })
      return
    }
    if (!assinatura) {
      toast({ title: 'Assine a inspeção.', variant: 'destructive' })
      return
    }
    setProcessando(true)
    try {
      const [tipo, id] = alvo.split(':')
      const nomeAlvo =
        tipo === 'a'
          ? ativos.find((a) => a.id === id)?.descricao || ''
          : lotes.find((l) => l.id === id)?.nome || ''
      await criarInspecao({
        [tipo === 'a' ? 'ativo' : 'lote']: id,
        modelo: modelo.id,
        tipo: modelo.tipo,
        data: agoraISO(),
        respostas,
        resultado,
        responsavel: usuario?.name || '—',
        assinatura,
        criado_por: usuario?.id || '',
      })
      await registrarEvento({
        [tipo === 'a' ? 'ativo' : 'lote']: id,
        tipo: 'Inspeção',
        de: '',
        para: resultado,
        detalhe: `${modelo.tipo} "${modelo.nome}" — resultado ${resultado}${
          criticosNao.length ? ` (${criticosNao.length} item(ns) crítico(s) "Não")` : ''
        }`,
        usuario: usuario?.name || '—',
      })
      if (tipo === 'a') {
        if (resultado === 'Inapto') {
          await atualizarAtivo(id, {
            status: 'Bloqueado',
            bloqueado: true,
            motivo_bloqueio: `Checklist com item crítico "Não" — ${modelo.nome}`,
          })
        } else if (resultado === 'Apto') {
          // Aprovação limpa bloqueio por checklist (mantém outros motivos se houver)
          const ativo = ativos.find((a) => a.id === id)
          if (ativo?.motivo_bloqueio?.includes('Checklist')) {
            await atualizarAtivo(id, {
              status: 'Disponível',
              bloqueado: false,
              motivo_bloqueio: '',
            })
          }
        }
      } else {
        await atualizarLote(id, { resultado_ultima_inspecao: resultado })
      }
      toast({
        title:
          resultado === 'Inapto'
            ? 'Inspeção registrada — ATIVO BLOQUEADO (item crítico "Não").'
            : 'Inspeção registrada — ativo apto.',
        variant: resultado === 'Inapto' ? 'destructive' : 'default',
      })
      setModeloId('')
      setAlvo('')
      setRespostas([])
      setAssinatura('')
      recarregar()
    } catch (e) {
      toast({
        title: 'Erro ao salvar inspeção.',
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
      {/* Nova inspeção */}
      <CartaoEquip>
        <h2 className="mb-3 font-semibold text-slate-800">Nova inspeção (checklist)</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Rotulo htmlFor="insp-modelo">Modelo de checklist</Rotulo>
            <select
              id="insp-modelo"
              className={inputCls}
              value={modeloId}
              onChange={(e) => escolherModelo(e.target.value)}
            >
              <option value="">Selecione…</option>
              {modelos.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nome} ({m.tipo})
                </option>
              ))}
            </select>
          </div>
          <div>
            <Rotulo htmlFor="insp-alvo">Ativo ou lote</Rotulo>
            <select
              id="insp-alvo"
              className={inputCls}
              value={alvo}
              onChange={(e) => setAlvo(e.target.value)}
            >
              <option value="">Selecione…</option>
              <optgroup label="Ativos serializados (B, C, D)">
                {ativos
                  .filter((a) => a.classe !== 'A' && a.status !== 'Baixado')
                  .map((a) => (
                    <option key={a.id} value={`a:${a.id}`}>
                      {a.codigo_caf} — {a.descricao}
                    </option>
                  ))}
              </optgroup>
              <optgroup label="Lotes (classe A)">
                {lotes.map((l) => (
                  <option key={l.id} value={`l:${l.id}`}>
                    {l.nome} (×{l.quantidade})
                  </option>
                ))}
              </optgroup>
            </select>
          </div>
        </div>

        {modelo && respostas.length > 0 && (
          <div className="mt-4 space-y-2">
            {respostas.map((r, idx) => (
              <div key={idx} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-medium text-slate-800">
                    {r.critico && (
                      <span className="mr-1.5 rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-700">
                        CRÍTICO
                      </span>
                    )}
                    {r.texto}
                  </span>
                  <div className="flex gap-1" role="radiogroup" aria-label={`Resposta: ${r.texto}`}>
                    {(['Sim', 'Não', 'N.A.'] as const).map((v) => (
                      <button
                        key={v}
                        type="button"
                        role="radio"
                        aria-checked={r.resposta === v}
                        onClick={() =>
                          setRespostas((rs) =>
                            rs.map((x, i) => (i === idx ? { ...x, resposta: v } : x)),
                          )
                        }
                        className={`min-h-9 rounded-md border px-3 text-sm font-medium ${
                          r.resposta === v
                            ? v === 'Não'
                              ? 'border-red-400 bg-red-500 text-white'
                              : 'border-sky-500 bg-sky-500 text-white'
                            : 'border-slate-300 bg-white text-slate-700'
                        }`}
                      >
                        {v}
                      </button>
                    ))}
                  </div>
                </div>
                {r.resposta === 'Não' && (
                  <input
                    className={`${inputCls} mt-2`}
                    placeholder="Observação / reparo necessário (opcional)"
                    value={r.observacao}
                    onChange={(e) =>
                      setRespostas((rs) =>
                        rs.map((x, i) => (i === idx ? { ...x, observacao: e.target.value } : x)),
                      )
                    }
                    aria-label={`Observação do item: ${r.texto}`}
                  />
                )}
              </div>
            ))}

            {criticosNao.length > 0 && (
              <p className="rounded-md bg-red-50 p-2 text-sm font-medium text-red-700">
                {criticosNao.length} item(ns) crítico(s) com "Não" — o ativo será BLOQUEADO ao
                salvar.
              </p>
            )}

            <CampoAssinatura
              valor={assinatura}
              onChange={setAssinatura}
              rotulo="Assinatura do inspetor"
            />
            <div className="flex justify-end">
              <Button className="min-h-11" disabled={processando} onClick={salvar}>
                Registrar inspeção{resultado ? ` — ${resultado}` : ''}
              </Button>
            </div>
          </div>
        )}
      </CartaoEquip>

      {/* Histórico */}
      <section>
        <h2 className="mb-2 font-semibold text-slate-800">Inspeções recentes</h2>
        {inspecoes.length === 0 ? (
          <Vazio>Nenhuma inspeção registrada.</Vazio>
        ) : (
          <ul className="space-y-1.5">
            {inspecoes.slice(0, 30).map((i) => {
              const alvoNome =
                i.expand?.ativo?.descricao || i.lote_expanded?.nome || i.ativo || i.lote || '—'
              return (
                <li
                  key={i.id}
                  className="rounded-lg border border-slate-200 bg-white/95 px-3 py-2 text-sm"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700">
                      {i.tipo}
                    </span>
                    <BadgeStatusEquip
                      status={i.resultado === 'Inapto' ? 'Bloqueado' : 'Disponível'}
                    />
                    <span className="font-medium text-slate-800">{alvoNome}</span>
                    <span className="text-slate-600">{i.modelo_expanded?.nome || ''}</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {dataHoraBR(i.data)} · por {i.responsavel}
                  </p>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
