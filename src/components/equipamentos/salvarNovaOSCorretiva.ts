// Grava uma nova OS corretiva aberta pelo diálogo da OS (DialogOS, modo
// criação). Se o ativo foi marcado como parado, bloqueia o ativo e registra
// o evento no histórico — mesma regra que o cartão "Abrir OS corretiva" usava.
import { agoraISO, atualizarAtivo, criarOS, registrarEvento } from '@/services/equipamentos'

interface Params {
  dados: Record<string, unknown>
  parado: boolean
  fotos: File[]
  usuarioNome: string
}

export async function salvarNovaOSCorretiva({ dados, parado, fotos, usuarioNome }: Params) {
  const completo: Record<string, unknown> = {
    ...dados,
    parado_de: parado ? agoraISO() : '',
  }
  let payload: FormData | Record<string, unknown> = completo
  if (fotos.length > 0) {
    const fd = new FormData()
    Object.entries(completo).forEach(([k, v]) => {
      if (v !== null && v !== undefined) fd.append(k, String(v))
    })
    fotos.forEach((ft) => fd.append('fotos', ft))
    payload = fd
  }
  await criarOS(payload)
  const ativoId = String(completo.ativo || '')
  if (parado && ativoId) {
    await atualizarAtivo(ativoId, {
      status: 'Em manutenção',
      bloqueado: true,
      motivo_bloqueio: 'OS corretiva aberta com ativo parado',
    })
    await registrarEvento({
      ativo: ativoId,
      tipo: 'Manutenção',
      de: '',
      para: 'Em manutenção',
      detalhe: `OS corretiva aberta (parado) — ${String(completo.problema || '')}`,
      usuario: usuarioNome,
    })
  }
}
