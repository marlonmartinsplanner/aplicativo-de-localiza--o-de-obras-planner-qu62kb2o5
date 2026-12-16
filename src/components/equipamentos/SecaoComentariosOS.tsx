// Seção Comentários da OS — histórico imutável de andamento dentro do
// DialogOS: lista cronológica (autor, data/hora pt-BR, texto) + caixa de
// texto para quem tem alçada de edição em Equipamentos (o MESMO gate
// podeEditarOS do diálogo). Grava via rota do hook equip_os_comentarios.pb.js
// (autor resolvido no servidor, token); sem edição/exclusão depois de gravado.

import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Rotulo, inputCls, dataHoraBR } from '@/components/equipamentos/uiEquip'
import { comentarOS, listarComentariosOS, type ComentarioOS } from '@/services/equipamentos'
import { useToast } from '@/hooks/use-toast'

interface Props {
  osId: string
  numero: string
  /** MESMO gate de edição da OS (podeEditarOS do DialogOS). */
  podeComentar: boolean
  /** Versão para a folha impressa (sem caixa de escrita). */
  comentarios?: ComentarioOS[]
  /** Avisa o pai (DialogOS) quando um comentário é gravado — a folha de
   *  impressão imprime a lista do pai, precisa do novo comentário. */
  aoComentar?: (c: ComentarioOS) => void
  soImpressao?: boolean
}

const MAX_TEXTO = 2000

export function SecaoComentariosOS({
  osId,
  numero,
  podeComentar,
  comentarios: comentariosProp,
  aoComentar,
  soImpressao = false,
}: Props) {
  const { toast } = useToast()
  const [lista, setLista] = useState<ComentarioOS[]>(comentariosProp || [])
  const [texto, setTexto] = useState('')
  const [gravando, setGravando] = useState(false)
  const [carregando, setCarregando] = useState(false)

  // Carrega a lista ao abrir a OS (modo interativo). Quando os comentários
  // vêm de fora (impressão), usa o prop e não busca.
  useEffect(() => {
    if (soImpressao) {
      setLista(comentariosProp || [])
      return
    }
    let vivo = true
    if (!osId || comentariosProp) return
    setCarregando(true)
    listarComentariosOS(osId)
      .then((cs) => {
        if (vivo) setLista(cs)
      })
      .catch(() => {
        if (vivo) setLista([])
      })
      .finally(() => {
        if (vivo) setCarregando(false)
      })
    return () => {
      vivo = false
    }
    // recarrega a cada reabertura da OS (osId muda) — e após gravar, abaixo
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [osId, soImpressao, comentariosProp])

  async function comentar() {
    const t = texto.trim()
    if (!t || !osId) return
    setGravando(true)
    try {
      const c = await comentarOS(osId, t)
      setLista((p) => [...p, c])
      aoComentar?.(c)
      setTexto('')
      toast({ title: 'Comentário gravado.' })
    } catch (e) {
      toast({
        title: 'Erro ao gravar comentário.',
        description: (e as Error).message,
        variant: 'destructive',
      })
    } finally {
      setGravando(false)
    }
  }

  // Folha impressa: lista simples, sem caixa de escrita.
  if (soImpressao) {
    if (!lista.length) return null
    return (
      <div>
        <h3 className="mb-1.5 font-semibold uppercase tracking-wide text-[11px] text-slate-600">
          Comentários
        </h3>
        <ul className="space-y-1">
          {lista.map((c) => (
            <li key={c.id} className="border-b border-slate-200 pb-1 text-sm">
              <span className="font-medium text-slate-800">{c.autor_nome || c.autor}</span>
              <span className="text-slate-500"> · {dataHoraBR(c.created)}</span>
              <span className="text-slate-800"> — {c.texto}</span>
            </li>
          ))}
        </ul>
      </div>
    )
  }

  return (
    <div>
      <h3 className="mb-2 font-semibold text-slate-800">
        Comentários{' '}
        {carregando ? (
          <span className="text-xs font-normal text-slate-500">carregando…</span>
        ) : (
          <span className="text-xs font-normal text-slate-500">({lista.length})</span>
        )}
      </h3>
      {lista.length === 0 && !carregando ? (
        <p className="text-sm text-slate-500">Sem comentários nesta OS.</p>
      ) : (
        <ul className="space-y-1.5">
          {lista.map((c) => (
            <li
              key={c.id}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
            >
              <p className="whitespace-pre-wrap text-slate-800">{c.texto}</p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                {c.autor_nome || c.autor} · {dataHoraBR(c.created)} · histórico imutável
              </p>
            </li>
          ))}
        </ul>
      )}
      {podeComentar && (
        <div className="mt-2.5">
          <Rotulo htmlFor={`osx-comentario-${numero}`}>Novo comentário</Rotulo>
          <textarea
            id={`osx-comentario-${numero}`}
            className={inputCls + ' min-h-16'}
            value={texto}
            onChange={(e) => setTexto(e.target.value.slice(0, MAX_TEXTO))}
            placeholder="Andamento, pendência ou observação da OS…"
            disabled={gravando}
            maxLength={MAX_TEXTO}
          />
          <div className="mt-1.5 flex items-center justify-between">
            <p className="text-[11px] text-slate-500">
              {texto.length}/{MAX_TEXTO} caracteres · não pode ser editado depois
            </p>
            <Button
              className="min-h-9"
              size="sm"
              disabled={gravando || !texto.trim()}
              onClick={() => void comentar()}
              aria-label={`Comentar na OS ${numero}`}
            >
              Comentar
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
