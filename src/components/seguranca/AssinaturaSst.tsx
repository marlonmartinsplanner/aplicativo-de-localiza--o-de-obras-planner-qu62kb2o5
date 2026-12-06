/**
 * AssinaturaSst — variante CLARA do CampoAssinatura (tema escuro de
 * equipamentos): canvas de assinatura com data/hora do dispositivo, hash
 * SHA-256 do documento e PIN pessoal. Usado em entrega de EPI, termo e ata
 * de DDS. Ao confirmar devolve { assinaturaDataUrl, hash, quandoISO }.
 */
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { hashDocumento } from '@/services/seguranca'

export interface ResultadoAssinatura {
  assinaturaDataUrl: string
  hash: string
  quandoISO: string
  geoloc?: string
}

export function AssinaturaSst({
  rotulo = 'Assinatura',
  resumoDocumento,
  dono,
  pinEsperado,
  onAssinar,
  compacto,
}: {
  rotulo?: string
  /** Texto que compõe o hash — deve conter os dados do documento. */
  resumoDocumento: string
  dono: string
  pinEsperado?: string | null
  onAssinar: (r: ResultadoAssinatura) => void
  compacto?: boolean
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const desenhando = useRef(false)
  const [temTinta, setTemTinta] = useState(false)
  const [pin, setPin] = useState('')
  const [erro, setErro] = useState('')

  useEffect(() => {
    const c = canvasRef.current
    if (!c) return
    const ctx = c.getContext('2d')
    if (!ctx) return
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, c.width, c.height)
    ctx.strokeStyle = '#1e293b'
    ctx.lineWidth = 2
    ctx.lineCap = 'round'
  }, [])

  function pos(e: PointerEvent | React.PointerEvent) {
    const c = canvasRef.current!
    const r = c.getBoundingClientRect()
    return {
      x: ((e as PointerEvent).clientX - r.left) * (c.width / r.width),
      y: ((e as PointerEvent).clientY - r.top) * (c.height / r.height),
    }
  }

  function iniciar(ev: React.PointerEvent) {
    const ctx = canvasRef.current?.getContext('2d')
    if (!ctx) return
    desenhando.current = true
    const p = pos(ev)
    ctx.beginPath()
    ctx.moveTo(p.x, p.y)
  }

  function mover(ev: React.PointerEvent) {
    if (!desenhando.current) return
    const ctx = canvasRef.current?.getContext('2d')
    if (!ctx) return
    const p = pos(ev)
    ctx.lineTo(p.x, p.y)
    ctx.stroke()
    setTemTinta(true)
  }

  function terminar() {
    desenhando.current = false
  }

  function limpar() {
    const c = canvasRef.current
    const ctx = c?.getContext('2d')
    if (!c || !ctx) return
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, c.width, c.height)
    setTemTinta(false)
    setErro('')
  }

  async function confirmar() {
    setErro('')
    if (!temTinta) {
      setErro('Assine no quadro antes de confirmar.')
      return
    }
    if (pinEsperado && pin !== pinEsperado) {
      setErro('PIN pessoal incorreto.')
      return
    }
    const dataUrl = canvasRef.current!.toDataURL('image/png')
    const quandoISO = new Date().toISOString()
    let geoloc: string | undefined
    try {
      if (navigator.geolocation) {
        geoloc = await new Promise<string>((resolve) => {
          const t = setTimeout(() => resolve(''), 3000)
          navigator.geolocation.getCurrentPosition(
            (p) => {
              clearTimeout(t)
              resolve(`${p.coords.latitude.toFixed(6)},${p.coords.longitude.toFixed(6)}`)
            },
            () => {
              clearTimeout(t)
              resolve('')
            },
            { timeout: 2500 },
          )
        })
      }
    } catch {
      geoloc = ''
    }
    const hash = await hashDocumento(resumoDocumento + '|' + quandoISO + '|' + (geoloc || ''))
    onAssinar({ assinaturaDataUrl: dataUrl, hash, quandoISO, geoloc: geoloc || undefined })
  }

  return (
    <div className="rounded-lg border border-slate-300 bg-white p-3">
      <Label className="text-sm font-semibold text-slate-800">
        {rotulo} — assinatura {dono ? `de ${dono}` : ''}
      </Label>
      <canvas
        ref={canvasRef}
        width={520}
        height={compacto ? 110 : 150}
        className="mt-2 h-[110px] w-full touch-none rounded border border-slate-300 bg-white md:h-[150px]"
        onPointerDown={iniciar}
        onPointerMove={mover}
        onPointerUp={terminar}
        onPointerLeave={terminar}
      />
      <div className="mt-2 flex flex-wrap items-end gap-2">
        <div className="w-32">
          <Label htmlFor={`pin-${dono || 'sst'}`} className="text-xs text-slate-700">
            PIN pessoal
          </Label>
          <Input
            id={`pin-${dono || 'sst'}`}
            type="password"
            inputMode="numeric"
            autoComplete="one-time-code"
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
            className="mt-1"
          />
        </div>
        <Button type="button" variant="outline" onClick={limpar} className="border-slate-300">
          Limpar
        </Button>
        <Button type="button" onClick={confirmar} className="bg-blue-700 hover:bg-blue-800">
          Confirmar assinatura
        </Button>
      </div>
      <p className="mt-1 text-[11px] text-slate-500">
        A assinatura registra data e hora do servidor, hash do documento e, se autorizado, a
        localização. Alternativa: use o botão de impressão para assinar em papel.
      </p>
      {erro && <p className="mt-1 text-sm font-semibold text-red-700">{erro}</p>}
    </div>
  )
}
