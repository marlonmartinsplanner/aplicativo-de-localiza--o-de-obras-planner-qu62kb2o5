// Helpers do ciclo de fotos da OS (equip_os.fotos — campo FILE múltiplo,
// maxSelect 6). Mesmo padrão de compressão das abas SST/Almoxarifado:
// fotos ~200KB via canvas, leitura por pb.files.getURL.
import { urlArquivoDe } from '@/services/equipamentos'
import type { OrdemServico } from '@/types/equipamentos'

export const MAX_FOTOS_OS = 6
const ALVO_FOTO_BYTES = 200 * 1024 // ~200 KB por foto

/** Fotos já gravadas no registro: nome real + URL (padrão fotosOcorrencia). */
export function fotosOS(o: Pick<OrdemServico, 'id' | 'fotos'>): { nome: string; url: string }[] {
  const nomes = Array.isArray(o.fotos)
    ? o.fotos
    : typeof o.fotos === 'string' && o.fotos
      ? [o.fotos]
      : []
  return nomes
    .filter((n): n is string => !!n)
    .map((n) => ({
      nome: n,
      url: urlArquivoDe({ id: o.id, collectionName: 'equip_os' }, n),
    }))
}

/** URLs das fotos gravadas (padrão urlsFotosOcorrencia). */
export function urlsFotosOS(o: Pick<OrdemServico, 'id' | 'fotos'>): string[] {
  return fotosOS(o).map((f) => f.url)
}

/** Comprime a foto e devolve um File pronto para o campo file do PocketBase. */
export function comprimirFotoOS(file: File): Promise<File> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader()
    fr.onload = () => {
      const img = new Image()
      img.onload = () => {
        let { width, height } = img
        const max = 1280
        if (width > max || height > max) {
          const f = max / Math.max(width, height)
          width = Math.round(width * f)
          height = Math.round(height * f)
        }
        const c = document.createElement('canvas')
        c.width = width
        c.height = height
        c.getContext('2d')?.drawImage(img, 0, 0, width, height)
        let qualidade = 0.7
        let dado = c.toDataURL('image/jpeg', qualidade)
        while (dado.length * 0.75 > ALVO_FOTO_BYTES && qualidade > 0.3) {
          qualidade -= 0.1
          dado = c.toDataURL('image/jpeg', qualidade)
        }
        c.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error('Falha ao comprimir a foto'))
              return
            }
            resolve(new File([blob], `os_foto_${Date.now()}.jpg`, { type: 'image/jpeg' }))
          },
          'image/jpeg',
          qualidade,
        )
      }
      img.onerror = () => reject(new Error('Formato de imagem não suportado'))
      img.src = String(fr.result)
    }
    fr.onerror = () => reject(new Error('Falha ao ler a foto'))
    fr.readAsDataURL(file)
  })
}
