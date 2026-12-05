/** Cor neutra de destaque para obras sem engenheiro atribuído (cinza escuro) */
export const COR_SEM_ENGENHEIRO = '#1f2937'

// Paleta de cores distintas (tons 600–700 do Tailwind) para os pins por engenheiro.
// Evita o cinza escuro de "sem engenheiro" e tons muito claros (contraste com o texto branco do pin).
const PALETA_ENGENHEIROS = [
  '#e11d48', // rose-600
  '#2563eb', // blue-600
  '#16a34a', // green-600
  '#ea580c', // orange-600
  '#7c3aed', // violet-600
  '#0891b2', // cyan-600
  '#db2777', // pink-600
  '#4f46e5', // indigo-600
  '#4d7c0f', // lime-700
  '#0d9488', // teal-600
  '#b45309', // amber-700
]

// Hash determinístico (djb2-like): o mesmo id sempre cai na mesma cor, entre sessões
function hashTexto(texto: string): number {
  let hash = 5381
  for (let i = 0; i < texto.length; i++) {
    hash = ((hash << 5) + hash + texto.charCodeAt(i)) >>> 0
  }
  return hash
}

/** Cor estável do engenheiro, derivada do id; sem engenheiro → cor neutra */
export function corDoEngenheiro(engenheiroId?: string | null): string {
  if (!engenheiroId) return COR_SEM_ENGENHEIRO
  return PALETA_ENGENHEIROS[hashTexto(engenheiroId) % PALETA_ENGENHEIROS.length]
}

/** Iniciais (até 2 letras) do nome do engenheiro para o texto do pin */
export function iniciaisDoEngenheiro(nome?: string | null): string {
  if (!nome) return '–'
  const partes = nome.trim().split(/\s+/).filter(Boolean)
  if (partes.length === 0) return '–'
  const primeira = partes[0].charAt(0)
  const ultima = partes.length > 1 ? partes[partes.length - 1].charAt(0) : ''
  return (primeira + ultima).toUpperCase()
}
