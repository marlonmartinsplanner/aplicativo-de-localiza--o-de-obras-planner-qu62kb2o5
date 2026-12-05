// Regras de negócio da FASE 1 — Gestão de Contratos de Empreiteiros.
// REGRA-MESTRA: "nenhum serviço é medido e pago sem inspeção aprovada".
// Bloqueios calculados a partir dos dados reais do banco (FVS + medições).
import type {
  Empreiteiro,
  DocumentoEmpreiteiro,
  Contrato,
  ItemContrato,
  Fvs,
  MedicaoTerceirizados,
  ItemMedicaoTerc,
} from '@/types/terceirizados'
import { diasRestantes } from '@/utils/terceirizados'

// ------------------------------------------------------ Documentos e status

export type AlertaDoc = 'ok' | 'vence_breve' | 'vencido'

/** Estado de um documento: vencido / vence em 30 dias / ok */
export function alertaDocumento(doc: DocumentoEmpreiteiro): AlertaDoc {
  const dias = diasRestantes(doc.validade)
  if (dias === null) return 'ok'
  if (dias < 0) return 'vencido'
  if (dias <= 30) return 'vence_breve'
  return 'ok'
}

/**
 * Status efetivo do empreiteiro considerando os documentos:
 * - Bloqueado (sempre respeita o status manual, usado nos bloqueios)
 * - Pendente quando há documento vencido ou vencendo em ≤15 dias e status é Apto
 * A lista de alertas de 30/15/0 dias é mostrada na tela de documentos.
 */
export function statusEfetivo(
  empreiteiro: Empreiteiro,
  documentos: DocumentoEmpreiteiro[],
): Empreiteiro['status'] {
  if (empreiteiro.status === 'Bloqueado') return 'Bloqueado'
  const temVencido = documentos.some((d) => alertaDocumento(d) === 'vencido')
  const temVencendo15 = documentos.some((d) => {
    const dias = diasRestantes(d.validade)
    return dias !== null && dias >= 0 && dias <= 15
  })
  if (temVencido) return 'Bloqueado'
  if (temVencendo15 || empreiteiro.status === 'Pendente') return 'Pendente'
  return 'Apto'
}

/** Empreiteiro pode receber nova medição? (Bloqueado = não) */
export function podeMedir(empreiteiro: Empreiteiro, documentos: DocumentoEmpreiteiro[]): boolean {
  return statusEfetivo(empreiteiro, documentos) !== 'Bloqueado'
}

/** Empreiteiro pode assinar novo contrato? (Bloqueado = não) */
export function podeContratar(
  empreiteiro: Empreiteiro,
  documentos: DocumentoEmpreiteiro[],
): boolean {
  return statusEfetivo(empreiteiro, documentos) !== 'Bloqueado'
}

// ------------------------------------------------------ Bloqueios de medição

export interface AcumuladoItem {
  itemContratoId: string
  contratado: number
  acumulado: number
  saldo: number
  aprovadoFvs: number
}

export interface ResultadoBloqueio {
  bloqueado: boolean
  motivos: string[]
  porItem: AcumuladoItem[]
}

interface FiltroContrato {
  contratoId: string
  empreiteiro: Empreiteiro
  documentosEmpreiteiro: DocumentoEmpreiteiro[]
  itens: ItemContrato[]
  fvsDoContrato: Fvs[]
  medicoesExistentes: MedicaoTerceirizados[]
  itensMedidos: ItemMedicaoTerc[]
  /** Quantidades sendo digitadas agora (idem item_contrato → qtd) */
  quantidadesNovas: Record<string, number>
  /** id de uma medição em edição, para excluir da própria checagem */
  ignorarMedicaoId?: string
}

/**
 * Aplica os BLOQUEIOS obrigatórios da Fase 1:
 *   1. empreiteiro Bloqueado ou com documento vencido → bloqueia medição
 *   2. por item: medido no período + acumulado > contratado → bloqueio
 *   3. por item: medido (no período + acumulado) > aprovado em FVS → bloqueio
 *      ("medido > aprovado em FVS = bloqueio")
 * A checagem é feita item a item; retorna todos os motivos de uma vez.
 */
export function verificarBloqueiosMedicao(f: FiltroContrato): ResultadoBloqueio {
  const motivos: string[] = []

  // 1. Empreiteiro bloqueado ou documento vencido
  if (!podeMedir(f.empreiteiro, f.documentosEmpreiteiro)) {
    if (f.empreiteiro.status === 'Bloqueado') {
      motivos.push(
        `Empreiteiro ${f.empreiteiro.nome_razao} está BLOQUEADO — regularize a documentação antes de medir.`,
      )
    } else {
      motivos.push(
        `Empreiteiro ${f.empreiteiro.nome_razao} tem documento vencido — medição bloqueada.`,
      )
    }
  }

  const medicoesValidas = f.medicoesExistentes.filter(
    (m) => m.id !== f.ignorarMedicaoId && m.status !== 'Rascunho',
  )
  const idsMedidas = new Set(medicoesValidas.map((m) => m.id))
  const medidasAnteriores = f.itensMedidos.filter((im) => idsMedidas.has(im.medicao))

  const aprovadoPorServico = new Map<string, number>()
  for (const insp of f.fvsDoContrato) {
    // Reprovada não soma quantidade aprovada
    if (insp.resultado === 'Reprovada') continue
    const sid = typeof insp.servico === 'string' ? insp.servico : insp.servico?.id
    aprovadoPorServico.set(sid, (aprovadoPorServico.get(sid) || 0) + (insp.qtd_aprovada || 0))
  }

  const porItem: AcumuladoItem[] = f.itens.map((item) => {
    const contratado = item.quantidade || 0
    const acumulado = medidasAnteriores
      .filter((im) => im.item_contrato === item.id)
      .reduce((acc, im) => acc + (im.qtd_medida || 0), 0)
    const nova = f.quantidadesNovas[item.id] || 0
    const totalApos = acumulado + nova
    const saldo = Math.max(0, contratado - acumulado - nova)
    const sid = typeof item.servico === 'string' ? item.servico : item.servico?.id
    const aprovadoFvs = aprovadoPorServico.get(sid || '') || 0

    if (totalApos > contratado + 1e-6) {
      motivos.push(
        `Item ${item.item} (${item.descricao}): quantidade acumulada (${totalApos.toLocaleString('pt-BR')}) ficaria acima da contratada (${contratado.toLocaleString('pt-BR')} ${item.unidade}) — bloqueio.`,
      )
    }
    if (totalApos > aprovadoFvs + 1e-6) {
      motivos.push(
        `Item ${item.item} (${item.descricao}): quantidade a medir/acumulada (${totalApos.toLocaleString('pt-BR')}) maior que a aprovada em FVS (${aprovadoFvs.toLocaleString('pt-BR')}) — REGRA-MESTRA: nenhum serviço é medido sem inspeção aprovada.`,
      )
    }
    return { itemContratoId: item.id, contratado, acumulado, saldo, aprovadoFvs }
  })

  return { bloqueado: motivos.length > 0, motivos, porItem }
}

// ------------------------------------------------------ Cálculos de medição

export interface TotaisMedicao {
  bruto: number
  retencao: number
  liquido: number
}

/** Total, retenção técnica contratual (%) e valor líquido */
export function calcularTotaisMedicao(
  itens: { itemContrato: ItemContrato; qtdMedida: number }[],
  retencaoPercentual: number,
): TotaisMedicao {
  const bruto = itens.reduce(
    (acc, i) => acc + (i.qtdMedida || 0) * (i.itemContrato.preco_unitario || 0),
    0,
  )
  const retencao = (bruto * (retencaoPercentual || 0)) / 100
  return { bruto, retencao, liquido: bruto - retencao }
}

// ------------------------------------------------------ Alertas (módulo 2.8)

export interface AlertaInconsistencia {
  nivel: 'erro' | 'atencao'
  mensagem: string
}

/**
 * Alertas básicos aplicáveis à Fase 1 (módulo 2.8):
 * - medição sem FVS aprovada no período
 * - acumulado acima do contratado
 * - empreiteiro bloqueado / documento vencido
 * - contrato vencido com medição em andamento
 */
export function alertasDoSistema(dados: {
  empreiteiros: Empreiteiro[]
  documentosPorEmpreiteiro: Record<string, DocumentoEmpreiteiro[]>
  contratos: Contrato[]
  fvs: Fvs[]
  medicoes: MedicaoTerceirizados[]
  itensMedidos: ItemMedicaoTerc[]
  itensContrato: ItemContrato[]
}): AlertaInconsistencia[] {
  const alertas: AlertaInconsistencia[] = []
  const hoje = new Date().toISOString().slice(0, 10)

  // Empreiteiro bloqueado / documento vencido
  for (const e of dados.empreiteiros) {
    const docs = dados.documentosPorEmpreiteiro[e.id] || []
    const st = statusEfetivo(e, docs)
    if (st === 'Bloqueado' && e.status !== 'Bloqueado') {
      alertas.push({
        nivel: 'erro',
        mensagem: `${e.nome_razao}: documento vencido — empreiteiro tratado como Bloqueado (medições e novos contratos bloqueados).`,
      })
    } else if (st === 'Bloqueado') {
      alertas.push({
        nivel: 'erro',
        mensagem: `${e.nome_razao}: BLOQUEADO manualmente — medições e novos contratos bloqueados.`,
      })
    } else if (st === 'Pendente') {
      alertas.push({
        nivel: 'atencao',
        mensagem: `${e.nome_razao}: documentação pendente ou vencendo em até 15 dias.`,
      })
    }
  }

  // Contratos: vencidos com medição em andamento; acumulado acima do contratado
  const contratosPorId = new Map(dados.contratos.map((c) => [c.id, c]))
  const emAndamento = new Set(
    dados.medicoes.filter((m) => m.status === 'Rascunho').map((m) => m.contrato),
  )
  for (const c of dados.contratos) {
    if (c.vigencia_fim && c.vigencia_fim < hoje && emAndamento.has(c.id)) {
      const nome = contratosPorId.get(c.id)?.numero || c.id
      alertas.push({
        nivel: 'atencao',
        mensagem: `Contrato ${nome}: vigência encerrada mas há medição em rascunho.`,
      })
    }
  }

  // Acumulado acima do contratado / medição sem FVS aprovada
  const aprovadoPorContratoServico = new Map<string, number>()
  for (const insp of dados.fvs) {
    if (insp.resultado === 'Reprovada') continue
    const cid = typeof insp.contrato === 'string' ? insp.contrato : insp.contrato?.id
    const sid = typeof insp.servico === 'string' ? insp.servico : insp.servico?.id
    aprovadoPorContratoServico.set(
      `${cid}|${sid}`,
      (aprovadoPorContratoServico.get(`${cid}|${sid}`) || 0) + (insp.qtd_aprovada || 0),
    )
  }
  const medidasPorItem = new Map<string, number>()
  const medicoesValidas = dados.medicoes.filter((m) => m.status !== 'Rascunho')
  const idsValidos = new Set(medicoesValidas.map((m) => m.id))
  for (const im of dados.itensMedidos) {
    if (!idsValidos.has(im.medicao)) continue
    medidasPorItem.set(
      im.item_contrato,
      (medidasPorItem.get(im.item_contrato) || 0) + (im.qtd_medida || 0),
    )
  }
  for (const item of dados.itensContrato) {
    const contratado = item.quantidade || 0
    const acumulado = medidasPorItem.get(item.id) || 0
    const chave = `${item.contrato}|${item.servico}`
    const aprovado = aprovadoPorContratoServico.get(chave) || 0
    if (acumulado > aprovado + 1e-6) {
      const c = contratosPorId.get(item.contrato)
      alertas.push({
        nivel: 'erro',
        mensagem: `Contrato ${c?.numero || item.contrato}, item ${item.item} (${item.descricao}): medido acumulado (${acumulado.toLocaleString('pt-BR')}) sem FVS aprovada suficiente (${aprovado.toLocaleString('pt-BR')}) — regra-mestra violada.`,
      })
    }
    if (acumulado > contratado + 1e-6) {
      const c = contratosPorId.get(item.contrato)
      alertas.push({
        nivel: 'erro',
        mensagem: `Contrato ${c?.numero || item.contrato}, item ${item.item}: acumulado (${acumulado.toLocaleString('pt-BR')}) acima da quantidade contratada (${contratado.toLocaleString('pt-BR')}).`,
      })
    }
  }

  return alertas
}
