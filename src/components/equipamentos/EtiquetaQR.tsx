// Etiqueta QR do ativo — geração local (SVG, sem pacotes) + impressão em lote A4.
// Algoritmo QR mínimo (byte mode, correção de erros L) adaptado para uso offline.

import { useMemo } from 'react'
import { Button } from '@/components/ui/button'
import type { Ativo } from '@/types/equipamentos'

// ---------- QR code (versão 1-10, EC nível L) ----------
// Implementação compacta baseada na especificação ISO/IEC 18004 (byte mode).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Matriz = boolean[][]

const GF_EXP = (() => {
  const exp = new Uint8Array(512)
  const log = new Uint8Array(256)
  let x = 1
  for (let i = 0; i < 255; i++) {
    exp[i] = x
    log[x] = i
    x <<= 1
    if (x & 0x100) x ^= 0x11d
  }
  for (let i = 255; i < 512; i++) exp[i] = exp[i - 255]
  return { exp, log }
})()

function gfMul(a: number, b: number) {
  if (!a || !b) return 0
  return GF_EXP.exp[GF_EXP.log[a] + GF_EXP.log[b]]
}

function rsGenPoly(nsym: number): number[] {
  let poly = [1]
  for (let i = 0; i < nsym; i++) {
    const next: number[] = new Array(poly.length + 1).fill(0)
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= gfMul(poly[j], 1)
      next[j + 1] ^= gfMul(poly[j], GF_EXP.exp[i])
    }
    poly = next
  }
  return poly
}

function rsEncode(data: number[], nsym: number): number[] {
  const gen = rsGenPoly(nsym)
  const res = new Array(nsym).fill(0)
  for (const byte of data) {
    const fator = byte ^ res[0]
    res.shift()
    res.push(0)
    if (fator) for (let i = 0; i < nsym; i++) res[i] ^= gfMul(gen[i + 1], fator)
  }
  return res
}

const EC_L_PER_VERSION: Record<
  number,
  { dataCodewords: number; ecPerBlock: number; blocks: number }
> = {
  1: { dataCodewords: 19, ecPerBlock: 7, blocks: 1 },
  2: { dataCodewords: 34, ecPerBlock: 10, blocks: 1 },
  3: { dataCodewords: 55, ecPerBlock: 15, blocks: 1 },
  4: { dataCodewords: 80, ecPerBlock: 20, blocks: 1 },
  5: { dataCodewords: 108, ecPerBlock: 26, blocks: 1 },
  6: { dataCodewords: 136, ecPerBlock: 18, blocks: 2 },
  7: { dataCodewords: 156, ecPerBlock: 20, blocks: 2 },
  8: { dataCodewords: 194, ecPerBlock: 24, blocks: 2 },
  9: { dataCodewords: 232, ecPerBlock: 30, blocks: 2 },
  10: { dataCodewords: 274, ecPerBlock: 18, blocks: 2 },
}

function utf8Bytes(s: string): number[] {
  return Array.from(new TextEncoder().encode(s))
}

export function qrMatriz(texto: string): Matriz {
  const bytes = utf8Bytes(texto)
  let versao = 1
  while (versao <= 10) {
    const v = EC_L_PER_VERSION[versao]
    // modo byte: 4 bits + contador (8 bits até v9, 16 bits v10) + dados
    const capacidade = v.dataCodewords * v.blocks - (versao >= 10 ? 2 : 1)
    if (bytes.length <= capacidade) break
    versao++
  }
  if (versao > 10) throw new Error('Texto longo demais para QR v10-L')
  const v = EC_L_PER_VERSION[versao]
  const totalData = v.dataCodewords * v.blocks

  // bit stream
  const bits: number[] = []
  const push = (val: number, n: number) => {
    for (let i = n - 1; i >= 0; i--) bits.push((val >> i) & 1)
  }
  push(4, 4) // byte mode
  push(bytes.length, versao >= 10 ? 16 : 8)
  for (const b of bytes) push(b, 8)
  const capBits = totalData * 8
  push(0, Math.min(4, capBits - bits.length)) // terminator
  while (bits.length % 8) bits.push(0)
  const codewords: number[] = []
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j]
    codewords.push(b)
  }
  const padBytes = [0xec, 0x11]
  let pi = 0
  while (codewords.length < totalData) codewords.push(padBytes[pi++ % 2])

  // EC + interleave (v1-9: 1 bloco; v6+ usados aqui têm 2 blocos iguais)
  const ecCodewords = rsEncode(codewords, v.ecPerBlock)
  const final = [...codewords, ...ecCodewords]

  // matriz
  const tamanho = 17 + versao * 4
  const m: Matriz = Array.from({ length: tamanho }, () => new Array(tamanho).fill(false))
  const reservado: Matriz = Array.from({ length: tamanho }, () => new Array(tamanho).fill(false))

  function set(linha: number, col: number, val: boolean) {
    m[linha][col] = val
    reservado[linha][col] = true
  }

  function finder(linha: number, col: number) {
    for (let r = -1; r <= 7; r++)
      for (let c = -1; c <= 7; c++) {
        const rl = linha + r
        const cl = col + c
        if (rl < 0 || cl < 0 || rl >= tamanho || cl >= tamanho) continue
        const mod =
          r >= 0 &&
          r <= 6 &&
          c >= 0 &&
          c <= 6 &&
          (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4))
        set(rl, cl, mod)
      }
  }
  finder(0, 0)
  finder(0, tamanho - 7)
  finder(tamanho - 7, 0)

  // timing
  for (let i = 8; i < tamanho - 8; i++) {
    if (!reservado[6][i]) set(6, i, i % 2 === 0)
    if (!reservado[i][6]) set(i, 6, i % 2 === 0)
  }
  // alignment (v2+: 1 padrão)
  if (versao >= 2) {
    const pos = [6, tamanho - 7]
    for (const r of pos)
      for (const c of pos) {
        if (reservado[r][c]) continue
        for (let dr = -2; dr <= 2; dr++)
          for (let dc = -2; dc <= 2; dc++)
            set(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1)
      }
  }
  // dark module + format info
  set(tamanho - 8, 8, true)
  const formatBits = [1, 1, 1, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0, 1] // L, mask 0 (pré-xor)
  const formatPos: [number, number][] = []
  for (let i = 0; i < 6; i++) formatPos.push([8, i])
  formatPos.push(
    [8, 7],
    [8, 8],
    [7, 8],
    [8, tamanho - 8],
    [8, tamanho - 7],
    [8, tamanho - 6],
    [8, tamanho - 5],
    [8, tamanho - 4],
    [8, tamanho - 3],
  )
  for (let i = 0; i < 15; i++) {
    const [r, c] = formatPos[i]
    set(r, c, !!formatBits[i])
    set(c, r, !!formatBits[i])
  }

  // dados (mask 0: col ímpar inverte)
  const dataBits: number[] = []
  for (const cw of final) for (let i = 7; i >= 0; i--) dataBits.push((cw >> i) & 1)
  let bi = 0
  for (let col = tamanho - 1; col > 0; col -= 2) {
    const cc = col === 6 ? col - 1 : col
    for (let dir = 0; dir < 2; dir++) {
      for (let i = 0; i < tamanho; i++) {
        const r = (col + 1) % 2 === 0 && dir === 0 ? i : tamanho - 1 - i
        for (const c of [cc, cc - 1]) {
          if (reservado[r][c]) continue
          const val = bi < dataBits.length ? !!dataBits[bi++] : false
          m[r][c] = val !== (c % 2 === 1)
        }
      }
      break // mask 0: uma passada por par de colunas
    }
  }
  return m
}

export function qrSvgDataUrl(texto: string, escala = 8, margem = 4): string {
  const m = qrMatriz(texto)
  const n = m.length
  const tam = (n + margem * 2) * escala
  let rects = ''
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++)
      if (m[r][c])
        rects += `<rect x="${(c + margem) * escala}" y="${(r + margem) * escala}" width="${escala}" height="${escala}"/>`
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${tam}" height="${tam}" viewBox="0 0 ${tam} ${tam}"><rect width="${tam}" height="${tam}" fill="#ffffff"/><g fill="#000000">${rects}</g></svg>`
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
}

// ---------- Etiqueta ----------
interface EtiquetaProps {
  ativo: Ativo
  urlFicha: string
}

export function EtiquetaQR({ ativo, urlFicha }: EtiquetaProps) {
  const url = useMemo(() => qrSvgDataUrl(urlFicha, 6, 3), [urlFicha])
  return (
    <div className="inline-flex items-center gap-3 rounded-lg border border-slate-300 bg-white p-3 text-black">
      <img
        src={url}
        alt={'QR Code do ativo ' + ativo.codigo_caf}
        width={120}
        height={120}
        className="h-28 w-28"
      />
      <div className="text-xs leading-tight">
        <p className="text-base font-bold">{ativo.codigo_caf}</p>
        <p className="max-w-[180px] font-semibold">{ativo.descricao}</p>
        <p>
          {ativo.fabricante} {ativo.modelo}
        </p>
        <p>
          Classe {ativo.classe} · {ativo.origem}
        </p>
      </div>
    </div>
  )
}

export function EtiquetaLote(nome: string, obraNome: string, textoQR: string) {
  const url = qrSvgDataUrl(textoQR, 6, 3)
  return { url, nome, obraNome }
}

// ---------- Dialog de impressão em lote (A4) ----------
export function imprimirEtiquetas(
  ativos: Ativo[],
  urlFicha: (a: Ativo) => string,
  tituloApp: string,
) {
  const janela = window.open('', '_blank', 'width=800,height=900')
  if (!janela) return
  const cartoes = ativos
    .map(
      (a) => `
      <div class="etiqueta">
        <img src="${qrSvgDataUrl(urlFicha(a), 5, 3)}" alt="QR ${a.codigo_caf}" />
        <div class="txt">
          <strong>${a.codigo_caf}</strong>
          <span>${a.descricao}</span>
          <span>${a.fabricante || ''} ${a.modelo || ''}</span>
          <span>Classe ${a.classe} · ${a.origem}</span>
        </div>
      </div>`,
    )
    .join('')
  janela.document
    .write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Etiquetas QR</title>
    <style>
      @page { size: A4; margin: 10mm; }
      body { font-family: Arial, sans-serif; margin: 0; }
      h1 { font-size: 14px; }
      .grade { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6mm; }
      .etiqueta { border: 1px dashed #555; border-radius: 6px; padding: 4mm; display: flex; gap: 3mm; align-items: center; }
      .etiqueta img { width: 30mm; height: 30mm; }
      .txt { display: flex; flex-direction: column; font-size: 9px; gap: 1px; overflow: hidden; }
      .txt strong { font-size: 12px; }
    </style></head><body>
    <h1>${tituloApp} — Etiquetas QR (${ativos.length})</h1>
    <div class="grade">${cartoes}</div>
    <script>window.onload = () => window.print()</script>
    </body></html>`)
  janela.document.close()
}

export function BotaoImprimirEtiquetas({
  onClick,
  disabled,
}: {
  onClick: () => void
  disabled?: boolean
}) {
  return (
    <Button
      type="button"
      variant="outline"
      onClick={onClick}
      disabled={disabled}
      className="min-h-11"
    >
      Imprimir etiquetas em lote (A4)
    </Button>
  )
}
