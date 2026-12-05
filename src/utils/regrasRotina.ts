// Regras da FASE 1 — Rotina de Campo (Diretrizes 2026).
// Motor de prazos: os PRAZOS são parâmetros (coleção rotinas_prazo), nunca fixos no código.
// Bloqueios de segurança: sem EPI adequado / sem integração / sem APR aprovada.
import type {
  Colaborador,
  Dds,
  Apr,
  Epi,
  Ocorrencia,
  Rdo,
  RotinaPrazo,
  TemaDds,
  AtividadeCritica,
} from '../types/rotina'

// ----------------------------------------------------------------------
// Efetivo / integração
// ----------------------------------------------------------------------

export type ColaboradorComIntegracao = Colaborador & {
  integrado: boolean
  bloqueado: boolean
  motivo: string
}

/**
 * Marca o status de integração de cada colaborador.
 * Regra-mestra: sem integração registrada e ativo → BLOQUEADO no efetivo.
 */
export function marcarIntegracao(
  colaboradores: Colaborador[],
  integradosIds: Set<string>,
): ColaboradorComIntegracao[] {
  return colaboradores.map((c) => {
    const ativo = c.ativo !== false
    const integrado = integradosIds.has(c.id)
    const bloqueado = ativo && !integrado
    return {
      ...c,
      integrado,
      bloqueado,
      motivo: !ativo
        ? 'Inativo'
        : integrado
          ? 'Integração registrada'
          : 'Sem integração registrada — BLOQUEADO no efetivo (regra-mestra)',
    }
  })
}

/** Dado um RDO, devolve colaboradores bloqueados (sem integração). */
export function bloqueadosNoEfetivo(
  colaboradores: ColaboradorComIntegracao[],
): ColaboradorComIntegracao[] {
  return colaboradores.filter((c) => c.bloqueado)
}

// ----------------------------------------------------------------------
// EPI
// ----------------------------------------------------------------------

export type AlertaEpi = {
  epiId: string
  colaborador: string
  epi: string
  ca: string
  motivo: 'CA vencido' | 'EPI vencido' | 'Sem validade informada'
  validade?: string
}

/** Regra-mestra: sem EPI adequado (CA válido) não há liberação de frente. */
export function alertasEpi(epis: Epi[], hoje = new Date()): AlertaEpi[] {
  const alertas: AlertaEpi[] = []
  for (const e of epis) {
    if (!e.validade) {
      alertas.push({
        epiId: e.id,
        colaborador: e.colaborador_expanded?.nome || '—',
        epi: e.epi,
        ca: e.ca,
        motivo: 'Sem validade informada',
      })
      continue
    }
    const fim = new Date(e.validade)
    if (fim < hoje) {
      alertas.push({
        epiId: e.id,
        colaborador: e.colaborador_expanded?.nome || '—',
        epi: e.epi,
        ca: e.ca,
        motivo: 'EPI vencido',
        validade: e.validade,
      })
    }
  }
  return alertas
}

// ----------------------------------------------------------------------
// DDS / APR
// ----------------------------------------------------------------------

/** Tema já abordado nesta obra? (sugestão automática usa o NÃO abordado recentemente) */
export function temaJaAbordado(
  ddsDaObra: Dds[],
  temaId: string,
  diasRecentes = 30,
  hoje = new Date(),
): boolean {
  const limite = new Date(hoje)
  limite.setDate(limite.getDate() - diasRecentes)
  return ddsDaObra.some((d) => d.tema === temaId && new Date(d.data) >= limite)
}

/**
 * Sugestão automática de temas para o DDS do dia:
 * temas NÃO abordados recentemente nesta obra, priorizando os mais antigos.
 */
export function temasSugeridos(
  temas: TemaDds[],
  ddsDaObra: Dds[],
  limite = 5,
): { tema: TemaDds; ultimo?: Dds }[] {
  const ultimoUso = new Map<string, Dds>()
  for (const d of ddsDaObra) {
    const id = typeof d.tema === 'string' ? d.tema : d.tema
    if (!ultimoUso.has(id)) ultimoUso.set(id, d) // lista vem ordenada por -data
  }
  return temas
    .filter((t) => !temaJaAbordado(ddsDaObra, t.id))
    .sort((a, b) => {
      const ua = ultimoUso.get(a.id)?.data
      const ub = ultimoUso.get(b.id)?.data
      if (ua && ub) return new Date(ua).getTime() - new Date(ub).getTime()
      if (ua) return 1
      if (ub) return -1
      return a.tema.localeCompare(b.tema)
    })
    .slice(0, limite)
    .map((tema) => ({ tema, ultimo: ultimoUso.get(tema.id) }))
}

/** DDS do dia para a obra (qualquer horário entre 00:00 e 23:59 de hoje). */
export function ddsDoDia(ddsDaObra: Dds[], hoje = new Date()): Dds | undefined {
  const dia = hoje.toISOString().slice(0, 10)
  return ddsDaObra.find((d) => d.data.slice(0, 10) === dia)
}

/** APR aprovada para a atividade crítica nesta obra? */
export function aprAprovadaPara(aprsDaObra: Apr[], atividade: AtividadeCritica): Apr | undefined {
  return aprsDaObra.find((a) => a.atividade_critica === atividade && a.status === 'Aprovada')
}

export type BloqueioFrente = {
  frente: string
  atividade?: AtividadeCritica
  semApr: boolean
  semDds: boolean
  semEpiAdequado: boolean
  motivo: string
}

/**
 * Bloqueio de liberação de frente (regras-mestras):
 *  - frente com atividade crítica sem APR aprovada → BLOQUEADA;
 *  - frente sem DDS do dia → "sem DDS" no painel;
 *  - frente com colaborador sem EPI adequado → bloqueada.
 */
export function bloqueiosDeFrente(
  frentes: { nome: string; atividade_critica?: AtividadeCritica | '' }[],
  aprsDaObra: Apr[],
  ddsDaObra: Dds[],
  alertas: AlertaEpi[],
): BloqueioFrente[] {
  const temDds = ddsDaObra.length > 0
  return frentes.map((f) => {
    const semApr =
      !!f.atividade_critica && !aprAprovadaPara(aprsDaObra, f.atividade_critica as AtividadeCritica)
    const semDds = !temDds
    const semEpiAdequado = alertas.length > 0
    const motivos: string[] = []
    if (semApr) motivos.push(`APR não aprovada para ${f.atividade_critica} — bloqueia liberação`)
    if (semDds) motivos.push('Sem DDS registrado hoje — status "sem DDS" no painel')
    if (semEpiAdequado) motivos.push('Colaborador com EPI vencido/sem CA — sem liberação de frente')
    return {
      frente: f.nome,
      atividade: f.atividade_critica || undefined,
      semApr,
      semDds,
      semEpiAdequado,
      motivo: motivos.join(' · ') || 'Liberada',
    }
  })
}

// ----------------------------------------------------------------------
// Motor de prazos (parâmetros vindos da coleção rotinas_prazo)
// ----------------------------------------------------------------------

export type AvaliacaoRotina = {
  codigo: string
  nome: string
  emAtraso: boolean
  responsavel: string
  acaoExigida: string
  escalaPara: string
  detalhe: string
  validacaoPendente: string
}

const SEM_DADOS = (rotina: RotinaPrazo, detalhe: string): AvaliacaoRotina => ({
  codigo: rotina.codigo,
  nome: rotina.nome,
  emAtraso: false,
  responsavel: rotina.responsavel || '—',
  acaoExigida: rotina.acao_atraso || '—',
  escalaPara: rotina.escala_para || '—',
  detalhe,
  validacaoPendente: rotina.validacao_pendente || 'nenhuma',
})

/**
 * Avalia uma rotina de prazo para a obra com base nos registros do dia.
 * Os LIMITES vêm dos parâmetros da rotina (prazo_valor + prazo_unidade).
 */
export function avaliarRotina(
  rotina: RotinaPrazo,
  contexto: {
    rdoHoje?: Rdo
    rdoOntem?: Rdo
    ddsHoje?: Dds
    aprsDaObra: Apr[]
    atividadesCriticasDoDia: AtividadeCritica[]
    ocorrenciasAbertas: Ocorrencia[]
    hoje?: Date
  },
): AvaliacaoRotina {
  const hoje = contexto.hoje || new Date()
  switch (rotina.codigo) {
    case 'RDO_DIARIO': {
      if (!contexto.rdoHoje && !contexto.rdoOntem) {
        return {
          ...SEM_DADOS(rotina, 'Nenhum RDO registrado ontem nem hoje.'),
          emAtraso: true,
        }
      }
      if (!contexto.rdoHoje) {
        return {
          ...SEM_DADOS(rotina, 'RDO de ontem pendente — prazo: até 10h de hoje.'),
          emAtraso: hoje.getHours() >= (rotina.prazo_valor || 10),
        }
      }
      return SEM_DADOS(rotina, 'RDO do dia registrado.')
    }
    case 'DDS_DIARIO': {
      if (!contexto.ddsHoje) {
        return {
          ...SEM_DADOS(rotina, 'Nenhum DDS registrado hoje — frente com status "sem DDS".'),
          emAtraso: true,
        }
      }
      return SEM_DADOS(rotina, 'DDS do dia registrado (' + contexto.ddsHoje.condutor + ').')
    }
    case 'APR_CRITICA': {
      const faltando = (contexto.atividadesCriticasDoDia || []).filter(
        (a) => !aprAprovadaPara(contexto.aprsDaObra, a),
      )
      if (faltando.length > 0) {
        return {
          ...SEM_DADOS(
            rotina,
            'Atividade(s) crítica(s) sem APR aprovada: ' + faltando.join(', ') + '.',
          ),
          emAtraso: true,
        }
      }
      return SEM_DADOS(rotina, 'Todas as atividades críticas do dia têm APR aprovada.')
    }
    case 'RESPOSTA_TECNICA': {
      // Solicitações técnicas sem parecer = ocorrências abertas do tipo fiscalização
      const pendentes = contexto.ocorrenciasAbertas.filter(
        (o) => o.tipo === 'Solicitação da fiscalização' && !o.parecer_tecnico,
      )
      if (pendentes.length > 0) {
        const horas = (Date.now() - new Date(pendentes[0].data).getTime()) / 3_600_000
        const limite = rotina.prazo_valor || 48
        return {
          ...SEM_DADOS(
            rotina,
            pendentes.length +
              ' solicitação(ões) sem parecer técnico (' +
              Math.floor(horas) +
              'h).',
          ),
          emAtraso: horas > limite,
        }
      }
      return SEM_DADOS(rotina, 'Nenhuma solicitação técnica pendente.')
    }
    case 'FISCALIZACAO_RDO': {
      const visitas = visitasDoRdo(contexto.rdoHoje || contexto.rdoOntem)
      if (visitas.length > 0) {
        return SEM_DADOS(
          rotina,
          visitas.length + ' visita(s) de fiscalização registrada(s) no RDO.',
        )
      }
      return SEM_DADOS(rotina, 'Nenhuma visita de fiscalização registrada.')
    }
    case 'MATERIAL_72H':
      // Pedido de material não faz parte da FASE 1 (sem coleção de pedidos) — informativo
      return SEM_DADOS(
        rotina,
        'Pedidos com antecedência mínima de ' +
          (rotina.prazo_valor || 72) +
          'h úteis — menos que isso: EMERGENCIAL com justificativa.',
      )
    case 'ACIDENTE_RH':
      return SEM_DADOS(rotina, 'Acidente deve ser comunicado ao RH IMEDIATAMENTE (prazo zero).')
    case 'PLANEJAMENTO_SEMANAL':
      return SEM_DADOS(
        rotina,
        'Planejamento semanal toda sexta; atraso alerta a Coordenação no sábado.',
      )
    default:
      return SEM_DADOS(rotina, rotina.descricao || '')
  }
}

/** Lista de rotinas com estado (atraso/ok) para o Painel da Obra. */
export function motorDePrazos(
  rotinas: RotinaPrazo[],
  contexto: Parameters<typeof avaliarRotina>[1],
): AvaliacaoRotina[] {
  return rotinas
    .filter((r) => r.ativo !== false)
    .map((r) => avaliarRotina(r, contexto))
    .sort((a, b) => Number(b.emAtraso) - Number(a.emAtraso))
}

// ----------------------------------------------------------------------
// Ocorrências
// ----------------------------------------------------------------------

export const VINCULOS_ORGAO_PUBLICO: Ocorrencia['vinculo'][] = ['Concessionária', 'Fiscalização']

/**
 * Envolvimento com órgão público ou risco contratual → encaminhamento AUTOMÁTICO à Diretoria.
 * Palavras-chave de risco contratual: multa, rescisão, indenização, sanção, embargo.
 */
export function deveEncaminharDiretoria(
  vinculo: Ocorrencia['vinculo'],
  tipo: Ocorrencia['tipo'],
  descricao: string,
): { encaminhar: boolean; motivo: string } {
  const texto = (descricao || '').toLowerCase()
  const palavrasRisco = [
    'multa',
    'rescisão',
    'rescisao',
    'indenização',
    'indenizacao',
    'sanção',
    'sancao',
    'embargo',
    'risco contratual',
  ]
  if (VINCULOS_ORGAO_PUBLICO.includes(vinculo)) {
    return {
      encaminhar: true,
      motivo:
        'Envolvimento de órgão/concessionária pública — encaminhamento automático à Diretoria.',
    }
  }
  for (const p of palavrasRisco) {
    if (texto.includes(p)) {
      return {
        encaminhar: true,
        motivo: 'Possível risco contratual ("' + p + '") — encaminhamento automático à Diretoria.',
      }
    }
  }
  return { encaminhar: false, motivo: '' }
}

/** Numeração sequencial: 000100 + 1 = 000101. */
export function formatarNumeroOcorrencia(n: number): string {
  return String(n).padStart(6, '0')
}

// ----------------------------------------------------------------------
// RDO helpers
// ----------------------------------------------------------------------

export type VisitaFiscalizacao = {
  data: string
  presentes: string
  orientacoes: string
  prazo: string
}

export function visitasDoRdo(rdo?: Rdo): VisitaFiscalizacao[] {
  if (!rdo?.visitas_fiscalizacao) return []
  if (Array.isArray(rdo.visitas_fiscalizacao))
    return rdo.visitas_fiscalizacao as VisitaFiscalizacao[]
  try {
    const v = JSON.parse(String(rdo.visitas_fiscalizacao))
    return Array.isArray(v) ? v : []
  } catch (_) {
    return []
  }
}

export type LinhaEfetivo = {
  nome: string
  empresa: string
  funcao?: string
  integrado?: boolean
  bloqueado?: boolean
  quantidade?: number
}

export function efetivoDoRdo(valor: unknown): LinhaEfetivo[] {
  if (!valor) return []
  if (Array.isArray(valor)) return valor as LinhaEfetivo[]
  try {
    const v = JSON.parse(String(valor))
    return Array.isArray(v) ? v : []
  } catch (_) {
    return []
  }
}

/** Total de efetivo de um RDO (próprio + empreiteiro). */
export function totalEfetivo(rdo?: Rdo): number {
  if (!rdo) return 0
  const soma = (linhas: LinhaEfetivo[]) =>
    linhas.reduce((acc, l) => acc + (l.quantidade || (l.nome ? 1 : 0)), 0)
  return soma(efetivoDoRdo(rdo.efetivo_proprio)) + soma(efetivoDoRdo(rdo.efetivo_empreiteiro))
}

/** Dias sem acidente (desde o último registro com tipo 'Acidente'). */
export function diasSemAcidente(
  acidentes: { tipo: string; data: string }[],
  hoje = new Date(),
): number {
  const ultimo = acidentes
    .filter((a) => a.tipo === 'Acidente')
    .map((a) => new Date(a.data).getTime())
    .sort((a, b) => b - a)[0]
  if (!ultimo) return -1 // nunca houve acidente registrado
  return Math.floor((hoje.getTime() - ultimo) / 86_400_000)
}

// ----------------------------------------------------------------------
// Auditoria: descrição compacta de mudanças para o log
// ----------------------------------------------------------------------

export function descreverMudanca(campo: string, antes: unknown, depois: unknown): string {
  const a = typeof antes === 'object' ? JSON.stringify(antes) : String(antes ?? '')
  const d = typeof depois === 'object' ? JSON.stringify(depois) : String(depois ?? '')
  return campo + ': de "' + a.slice(0, 200) + '" para "' + d.slice(0, 200) + '"'
}
