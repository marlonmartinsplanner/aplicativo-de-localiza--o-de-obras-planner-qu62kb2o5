// Assinatura desenhada na tela (dedo/mouse) — canvas com traço suave.

import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'

interface Props {
  valor: string // dataURL PNG ('' = vazia)
  onChange: (dataURL: string) => void
  rotulo?: string
}

export function CampoAssinatura({ valor, onChange, rotulo = 'Assinatura' }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const desenhando = useRef(false)
  const [temTinta, setTemTinta] = useState(!!valor)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    // fundo branco para o dataURL sair legível
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    if (valor) {
      const img = new Image()
      img.onload = () => ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      img.src = valor
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function pos(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current!
    const r = canvas.getBoundingClientRect()
    return {
      x: ((e.clientX - r.left) / r.width) * canvas.width,
      y: ((e.clientY - r.top) / r.height) * canvas.height,
    }
  }

  function iniciar(e: React.PointerEvent<HTMLCanvasElement>) {
    e.preventDefault()
    canvasRef.current?.setPointerCapture(e.pointerId)
    desenhando.current = true
    const ctx = canvasRef.current!.getContext('2d')!
    const { x, y } = pos(e)
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineWidth = 2.5
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = '#0f172a'
  }

  function mover(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!desenhando.current) return
    e.preventDefault()
    const ctx = canvasRef.current!.getContext('2d')!
    const { x, y } = pos(e)
    ctx.lineTo(x, y)
    ctx.stroke()
  }

  function terminar() {
    if (!desenhando.current) return
    desenhando.current = false
    setTemTinta(true)
    onChange(canvasRef.current!.toDataURL('image/png'))
  }

  function limpar() {
    const canvas = canvasRef.current!
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    setTemTinta(false)
    onChange('')
  }

  return (
    <div className="space-y-1.5">
      <span className="text-sm font-medium text-slate-200">{rotulo}</span>
      <canvas
        ref={canvasRef}
        width={600}
        height={200}
        data-testid="canvas-assinatura"
        className="h-40 w-full touch-none rounded-lg border border-slate-300 bg-white"
        onPointerDown={iniciar}
        onPointerMove={mover}
        onPointerUp={terminar}
        onPointerLeave={terminar}
        aria-label={rotulo}
        role="img"
      />
      <div className="flex justify-end">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={limpar}
          className="h-9 text-slate-300"
        >
          Limpar assinatura
        </Button>
      </div>
      {!temTinta && <p className="text-xs text-amber-300">Assine no campo acima para confirmar.</p>}
    </div>
  )
}
