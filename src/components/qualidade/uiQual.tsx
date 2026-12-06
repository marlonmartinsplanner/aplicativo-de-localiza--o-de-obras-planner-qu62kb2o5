import {
  Carregando,
  CartaoEquip,
  Rotulo,
  inputCls,
  BadgeStatusEquip,
  Vazio,
} from '@/components/equipamentos/uiEquip'
import { cn } from '@/lib/utils'
import pb from '@/lib/pocketbase/client'
import { urlArquivoDe } from '@/services/qualidade'
import type { ReactNode } from 'react'

// ------------------------------------------------------------- paleta do módulo Qualidade
export const AZUL_QUAL = '#0b3f91'
export const VERMELHO_NC = '#d3242c'
export const VERDE_LIB = '#15803d'
export const AMBAR_PEND = '#b45309'

/** Faixa azul dominante no topo do cartão/tabela (identidade Qualidade). */
export function FaixaQual({ children, className }: { children?: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'flex items-center justify-between gap-2 rounded-t-lg px-3 py-2 text-white',
        className,
      )}
      style={{ backgroundColor: AZUL_QUAL }}
    >
      {children}
    </div>
  )
}

/** Carimbo de status da FVS: LIBERADA verde, BLOQUEADA vermelha, EM PREENCHIMENTO âmbar. */
export function CarimboFvs({ status, className }: { status: string; className?: string }) {
  const mapa: Record<string, { txt: string; cor: string; borda: string }> = {
    Liberada: { txt: 'LIBERADA', cor: VERDE_LIB, borda: 'ring-2' },
    Bloqueada: { txt: 'BLOQUEADA', cor: VERMELHO_NC, borda: 'ring-2' },
    'Em preenchimento': { txt: 'EM PREENCHIMENTO', cor: AMBAR_PEND, borda: 'ring-2' },
  }
  const m = mapa[status] || mapa['Em preenchimento']
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-white ring-offset-1',
        m.borda,
        className,
      )}
      style={{ backgroundColor: m.cor }}
    >
      {m.txt}
    </span>
  )
}

export function BadgeCriticidade({ c }: { c: string }) {
  const cor = c === 'Crítico' ? VERMELHO_NC : c === 'Médio' ? AMBAR_PEND : '#475569'
  return (
    <span
      className="inline-flex items-center rounded px-2 py-0.5 text-[11px] font-semibold text-white"
      style={{ backgroundColor: cor }}
    >
      {c}
    </span>
  )
}

export function SeloVencida() {
  return (
    <span
      className="inline-flex items-center rounded px-2 py-0.5 text-[11px] font-bold text-white"
      style={{ backgroundColor: VERMELHO_NC }}
    >
      VENCIDA
    </span>
  )
}

export function SeloReincidente() {
  return (
    <span
      className="inline-flex items-center rounded px-2 py-0.5 text-[11px] font-bold text-white"
      style={{ backgroundColor: AZUL_QUAL }}
    >
      REINCIDENTE
    </span>
  )
}

export { Carregando, CartaoEquip, Rotulo, inputCls, BadgeStatusEquip, Vazio, urlArquivoDe }

/** Comprime uma foto do campo para JPEG (~200 KB) e devolve o data-URL. */
export function comprimirFoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      const maxLado = 1280
      const escala = Math.min(1, maxLado / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = Math.round(img.width * escala)
      c.height = Math.round(img.height * escala)
      c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(url)
      let qualidade = 0.7
      let dado = c.toDataURL('image/jpeg', qualidade)
      while (dado.length > 200 * 1024 * 1.37 && qualidade > 0.3) {
        qualidade -= 0.1
        dado = c.toDataURL('image/jpeg', qualidade)
      }
      resolve(dado)
    }
    img.onerror = reject
    img.src = url
  })
}

/** Anexa um File a um registro PocketBase no campo de fotos (append). */
export async function anexarFoto(
  colecao: string,
  id: string,
  file: File,
): Promise<Record<string, unknown>> {
  const dados = await comprimirFoto(file)
  const blob = await (await fetch(dados)).blob()
  const form = new FormData()
  form.append('fotos+', blob, file.name.replace(/\.[^.]+$/, '.jpg'))
  return pb.collection(colecao).update(id, form) as Promise<Record<string, unknown>>
}
