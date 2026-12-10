// Bloco de assinatura manuscrita ("risco") para fichas — usado por todos os
// módulos. Desenha num <canvas> com mouse, toque e caneta (Pointer Events),
// converte para PNG (data URL) e grava no registro da ficha via serviço
// `salvarAssinatura`. Quem já assinou vê a prévia; quem não pode editar o
// registro vê o bloco desabilitado com aviso (mesmo gate das fichas).

import { useEffect, useRef, useState } from 'react'
import { Eraser, PenLine } from 'lucide-react'
import { cn } from '@/lib/utils'
import { salvarAssinatura } from '@/services/assinaturas'

interface Props {
  /** Nome da coleção PocketBase da ficha (ex.: 'qual_fvs'). */
  colecao: string
  /** Id do registro da ficha. */
  fichaId: string
  /** Papel/significado da assinatura (ex.: 'Responsável pela inspeção'). */
  papel?: string
  /** Assinatura já gravada (data URL PNG) — aparece como prévia. */
  assinatura?: string
  /** Quem pode editar o registro (mesmo gate das fichas). */
  podeAssinar: boolean
  /** Mensagem para quem não pode assinar. */
  avisoSemAlcada?: string
  /** Chamado após gravar, com a nova assinatura. */
  aoAssinar?: (dataUrl: string) => void
  className?: string
}

const LARGURA = 600
const ALTURA = 180
const COR_TINTA = '#0f172a'
const FUNDO = '#ffffff'

/** Desenha o traço fino tipo caneta entre dois pontos no contexto dado. */
function traco(
  ctx: CanvasRenderingContext2D,
  de: { x: number; y: number; p: number },
  para: { x: number; y: number; p: number },
) {
  ctx.strokeStyle = COR_TINTA
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.lineWidth = 1.4 + para.p * 1.2
  ctx.beginPath()
  ctx.moveTo(de.x, de.y)
  ctx.lineTo(para.x, para.y)
  ctx.stroke()
}

export function AssinaturaRisco({
  colecao,
  fichaId,
  papel = 'Responsável',
  assinatura = '',
  podeAssinar,
  avisoSemAlcada = 'Sem alçada de edição neste registro: você pode consultar a assinatura, mas não assinar.',
  aoAssinar,
  className,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const desenhando = useRef(false)
  const ultimo = useRef<{ x: number; y: number; p: number } | null>(null)
  const [rascunho, setRascunho] = useState('')
  const [gravando, setGravando] = useState(false)
  const [tocado, setTocado] = useState(false)
  const atual = tocado ? rascunho : assinatura

  useEffect(() => {
    const c = canvasRef.current
    if (!c) return
    const ctx = c.getContext('2d')
    if (!ctx) return
    ctx.fillStyle = FUNDO
    ctx.fillRect(0, 0, LARGURA, ALTURA)
    setRascunho('')
    setTocado(false)
  }, [fichaId, colecao])

  const limpar = () => {
    const c = canvasRef.current
    const ctx = c?.getContext('2d')
    if (!c || !ctx) return
    ctx.fillStyle = FUNDO
    ctx.fillRect(0, 0, LARGURA, ALTURA)
    setRascunho('')
    setTocado(false)
  }

  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current!
    const r = c.getBoundingClientRect()
    return {
      x: ((e.clientX - r.left) / r.width) * LARGURA,
      y: ((e.clientY - r.top) / r.height) * ALTURA,
      p: e.pressure > 0 ? e.pressure : 0.5,
    }
  }

  const aoDescer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!podeAssinar || gravando) return
    e.preventDefault()
    canvasRef.current?.setPointerCapture(e.pointerId)
    desenhando.current = true
    ultimo.current = pos(e)
    setTocado(true)
  }

  const aoMover = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!desenhando.current || !podeAssinar || gravando) return
    e.preventDefault()
    const p = pos(e)
    const ctx = canvasRef.current?.getContext('2d')
    if (!ctx || !ultimo.current) return
    traco(ctx, ultimo.current, p)
    ultimo.current = p
  }

  const aoSubir = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!desenhando.current) return
    desenhando.current = false
    ultimo.current = null
    try {
      canvasRef.current?.releasePointerCapture(e.pointerId)
    } catch {
      /* pointer já solto */
    }
    setRascunho(canvasRef.current?.toDataURL('image/png') || '')
  }

  const confirmar = async () => {
    const c = canvasRef.current
    if (!c || !podeAssinar || gravando) return
    setGravando(true)
    try {
      const dataUrl = c.toDataURL('image/png')
      await salvarAssinatura(colecao, fichaId, dataUrl)
      setRascunho(dataUrl)
      setTocado(false)
      aoAssinar?.(dataUrl)
    } catch (err) {
      console.error('Falha ao gravar assinatura', err)
    } finally {
      setGravando(false)
    }
  }

  return (
    <div className={cn('rounded-md border border-slate-200 p-3', className)}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-slate-700">
          <PenLine size={15} className="mr-1 inline" aria-hidden="true" />
          Assinatura — {papel}
        </p>
        {podeAssinar && (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={limpar}
              className="min-h-9 rounded-md border border-slate-300 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              <Eraser size={13} className="mr-1 inline" aria-hidden="true" />
              Limpar
            </button>
            <button
              type="button"
              onClick={confirmar}
              disabled={gravando || !tocado}
              className="min-h-9 rounded-md bg-emerald-700 px-3 text-xs font-bold text-white disabled:opacity-50"
            >
              {gravando ? 'Gravando…' : 'Confirmar assinatura'}
            </button>
          </div>
        )}
      </div>

      {atual && !tocado ? (
        <div className="rounded border border-slate-300 bg-white p-2">
          <img
            src={atual}
            alt={'Assinatura manuscrita — ' + papel}
            width={LARGURA}
            height={ALTURA}
            className="h-28 w-full max-w-md object-contain"
          />
        </div>
      ) : (
        <canvas
          ref={canvasRef}
          width={LARGURA}
          height={ALTURA}
          role="img"
          aria-label={'Área de assinatura manuscrita — ' + papel}
          onPointerDown={aoDescer}
          onPointerMove={aoMover}
          onPointerUp={aoSubir}
          onPointerLeave={aoSubir}
          className={cn(
            'h-36 w-full max-w-md touch-none rounded border border-dashed border-slate-300 bg-white',
            podeAssinar ? 'cursor-crosshair' : 'cursor-not-allowed opacity-60',
          )}
        />
      )}

      {!podeAssinar && (
        <p role="note" className="mt-2 text-xs text-amber-700">
          {avisoSemAlcada}
        </p>
      )}
      {podeAssinar && !atual && (
        <p className="mt-1 text-[11px] text-slate-500">
          Desenhe com o mouse, o dedo ou a caneta. Use “Limpar” para refazer e “Confirmar” para
          gravar na ficha.
        </p>
      )}
      {podeAssinar && atual && !tocado && (
        <p className="mt-1 text-[11px] text-slate-500">
          Assinatura gravada nesta ficha. Para refazer, limpe e desenhe de novo.
        </p>
      )}
    </div>
  )
}

export default AssinaturaRisco
