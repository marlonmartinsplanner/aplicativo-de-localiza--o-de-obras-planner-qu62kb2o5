// Validação local do algoritmo QR (roda com tsx/node). Uso pontual de desenvolvimento.

import { qrMatriz } from '../src/components/equipamentos/EtiquetaQR'

function mostrar(m: boolean[][]) {
  console.log(m.map((linha) => linha.map((c) => (c ? '██' : '  ')).join('')).join('\n'))
}

const urls = [
  'https://app.planner.example/eq/a01',
  'https://app.planner.example/eq/a02?ficha',
  'https://app.planner.example/eq/x'.repeat(3),
]

for (const u of urls) {
  try {
    const m = qrMatriz(u)
    mostrar(m)
    console.log('OK', u.slice(0, 40), '— matriz', m.length + 'x' + m.length)
  } catch (e) {
    console.log('ERRO', (e as Error).message)
  }
}
