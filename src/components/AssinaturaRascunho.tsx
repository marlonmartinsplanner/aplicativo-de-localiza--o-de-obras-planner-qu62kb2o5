// Bloco de assinatura manuscrita EFÊMERA — para RELATÓRIOS impressos, no ato
// da impressão. Desenha num <canvas> (mouse/dedo/caneta, Pointer Events, mesma
// técnica do AssinaturaRisco) e devolve o PNG (data URL) por callback. NÃO
// grava nada: nem banco, nem coleção, nem registro — ao fechar/finalizar a
// impressão o desenho é descartado (o pai limpa o estado).
import { useRef } from 'react'
import { Eraser, PenLine } from 'lucide-react'
import { cn } from '@/lib/utils'

const LARGURA = 600
const ALTURA = 180
const COR_TINTA = '#0f172a'
const FUNDO = '#ffffff'

/** Traço fino tipo caneta entre dois pontos. */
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

interface Props {
  /** Papel/significado da assinatura (ex.: 'Responsável pelo relatório'). */
  papel?: string
  /** Quem pode assinar — sem alçada o canvas fica desabilitado com aviso. */
  podeAssinar: boolean
  /** Mensagem para quem não pode assinar. */
  avisoSemAlcada?: string
  /** Chamado a cada traço concluído, com o PNG atual do canvas. */
  aoDesenhar?: (dataUrl: string) => void
  /** PNG atual — usado para "assinar" o bloco quando o desenho já existe. */
  className?: string
}

export function AssinaturaRascunho({
  papel = 'Responsável',
  podeAssinar,
  avisoSemAlcada = 'Sem alçada de gravação neste módulo: você pode consultar o relatório, mas não assinar a impressão.',
  aoDesenhar,
  className,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const desenhando = useRef(false)
  const ultimo = useRef<{ x: number; y: number; p: number } | null>(null)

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
    if (!podeAssinar) return
    e.preventDefault()
    canvasRef.current?.setPointerCapture(e.pointerId)
    desenhando.current = true
    ultimo.current = pos(e)
  }

  const aoMover = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!desenhando.current || !podeAssinar) return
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
    aoDesenhar?.(canvasRef.current?.toDataURL('image/png') || '')
  }

  const limpar = () => {
    const c = canvasRef.current
    const ctx = c?.getContext('2d')
    if (!c || !ctx) return
    ctx.fillStyle = FUNDO
    ctx.fillRect(0, 0, LARGURA, ALTURA)
    aoDesenhar?.('')
  }

  return (
    <div className={cn('rounded-md border border-slate-200 p-3 print:hidden', className)}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-slate-700">
          <PenLine size={15} className="mr-1 inline" aria-hidden="true" />
          Assinatura — {papel}
        </p>
        {podeAssinar && (
          <button
            type="button"
            onClick={limpar}
            className="min-h-9 rounded-md border border-slate-300 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-sky-600"
          >
            <Eraser size={13} className="mr-1 inline" aria-hidden="true" />
            Limpar
          </button>
        )}
      </div>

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

      {!podeAssinar && (
        <p role="note" className="mt-2 text-xs text-amber-700">
          {avisoSemAlcada}
        </p>
      )}
      {podeAssinar && (
        <p className="mt-1 text-[11px] text-slate-500">
          Desenhe com o mouse, o dedo ou a caneta e use “Imprimir” — a assinatura sai na folha e é
          descartada ao fechar (nada é gravado).
        </p>
      )}
    </div>
  )
}

export default AssinaturaRascunho
