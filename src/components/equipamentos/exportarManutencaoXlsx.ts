// Exportação do relatório de manutenção (.xlsx) da aba Manutenção —
// duas abas (Planos de manutenção e Ordens de serviço) com o MESMO estado
// filtrado atual das listas da tela (obra, busca, status, ativo parado e
// período dos gráficos). Identidade Planner via baixarXlsxPlannerAbas.
import { baixarXlsxPlannerAbas, type AbaXlsx, type ValorCel } from '@/lib/exportarXlsxPlanner'
import { dataHoraBR, moedaBR } from '@/components/equipamentos/uiEquip'
import type { Ativo, OrdemServico, PlanoManutencao } from '@/types/equipamentos'

export type LinhaPlanoRel = {
  plano: PlanoManutencao
  ativo?: Ativo
  vencida: boolean
  ultimaConcluidaEm: string | null
}

export type LinhaOsRel = {
  os: OrdemServico
  ativo?: Ativo
  /** Nome do responsável (usuário criador, equip_os.criado_por) já resolvido
   * pela tela — cai para o id quando a lista de nomes não trouxe o usuário. */
  responsavel: string
}

/** Descrição do equipamento: "CÓDIGO — descrição" ou fallback.
 *  EXPORTADA também para a folha PDF (FolhaRelatorioManutencao) — a folha
 *  não recalcula nada: formata com os MESMOS helpers, então o PDF não
 *  diverge do Excel. */
export function descAtivoRel(ativo?: Ativo, fallback = 'Sem ativo vinculado'): string {
  if (!ativo) return fallback
  return ativo.codigo_caf ? `${ativo.codigo_caf} — ${ativo.descricao}` : ativo.descricao
}

/** Nome da obra exibido no chip da tela ('' = Sem obra / Almoxarifado central). */
export function nomeObraRel(obraExp?: { nome: string }): string {
  return obraExp?.nome || 'Sem obra / Almoxarifado central'
}

/** Periodicidade do plano, no mesmo formato do cartão da tela. */
export function periodicidadePlanoRel(p: PlanoManutencao): string {
  const partes = [
    p.por_tempo_dias && `a cada ${p.por_tempo_dias} dias`,
    p.por_horas && `a cada ${p.por_horas} h`,
    p.por_km && `a cada ${p.por_km} km`,
  ].filter(Boolean)
  return partes.join(' · ') || 'Sem critério'
}

/** Situação do plano: VENCIDA (vermelho na tela) ou Em dia. */
export function situacaoPlanoRel(vencida: boolean): string {
  return vencida ? 'VENCIDA' : 'Em dia'
}

/** Custo da OS como texto em moeda (— quando nulo; nunca fabrica zero). */
export function custoOsRel(os: OrdemServico): string {
  return os.custo != null ? moedaBR(os.custo) : '—'
}

/** Aquisição do ativo como texto em moeda ('—' sem ativo/valor). */
export function aquisicaoAtivoRel(ativo?: Ativo): string {
  return ativo?.valor_aquisicao != null ? moedaBR(ativo.valor_aquisicao) : '—'
}

/** Custo do plano como texto em moeda (— quando nulo; nunca fabrica zero). */
export function custoPlanoRel(p: PlanoManutencao): string {
  return p.custo != null ? moedaBR(p.custo) : '—'
}

/** Soma os custos numéricos exibidos (ignora null — não inventa zero na linha). */
export function somarCustosRel(valores: Array<number | null>): number {
  return valores.reduce<number>((s, v) => (v != null ? s + v : s), 0)
}

export function exportarManutencaoXlsx(planos: LinhaPlanoRel[], listaOs: LinhaOsRel[]): void {
  const emitidoEm = `Emitido em ${dataHoraBR(new Date().toISOString())}`
  const nomeArquivo = `relatorio-manutencao-${new Date().toISOString().slice(0, 10)}.xlsx`

  const abaPlanos: AbaXlsx = {
    nomeAba: 'Planos de manutenção',
    titulo: 'Relatório de manutenção — Planos preventivos',
    subtitulo: `${emitidoEm} — Planner Engenharia`,
    cabecalho: [
      'Plano',
      'Equipamento',
      'Periodicidade',
      'Situação',
      'Última execução',
      'Obra',
      'Ativo no plano',
      'Custo (R$)',
      'Aquisição do equipamento',
    ],
    linhas: planos.map<ValorCel[]>(({ plano, ativo, vencida, ultimaConcluidaEm }) => [
      plano.nome,
      descAtivoRel(ativo),
      periodicidadePlanoRel(plano),
      situacaoPlanoRel(vencida),
      ultimaConcluidaEm ? dataHoraBR(ultimaConcluidaEm) : 'Nunca realizada',
      nomeObraRel(plano.obra_expanded),
      plano.ativo_plano ? 'Sim' : 'Não',
      custoPlanoRel(plano),
      aquisicaoAtivoRel(ativo),
    ]),
  }
  // TOTAL da aba de planos: soma dos custos dos planos exibidos (mesma regra
  // da aba de OS — a linha só aparece quando algum custo está preenchido; sem
  // custo nenhum, a célula fica vazia, nada de zero inventado). A coluna
  // "Aquisição do equipamento" continua fora da soma (contextual; o mesmo
  // ativo pode repetir em vários planos e inflaria o total).
  const custosPlanos = planos.map(({ plano }) => (plano.custo != null ? plano.custo : null))
  const totalPlanos = somarCustosRel(custosPlanos)
  const totalPlanosTxt = custosPlanos.some((c) => c != null) ? moedaBR(totalPlanos) : ''
  abaPlanos.linhas.push(['TOTAL', '', '', '', '', '', '', totalPlanosTxt, ''])

  const abaOS: AbaXlsx = {
    nomeAba: 'Ordens de serviço',
    titulo: 'Relatório de manutenção — Ordens de serviço',
    subtitulo: `${emitidoEm} — Planner Engenharia`,
    cabecalho: [
      'Nº OS',
      'Tipo',
      'Equipamento',
      'Serviço / solicitação',
      'Status',
      'Responsável',
      'Ativo parado',
      'Aberta em',
      'Concluída em',
      'Obra',
      'Custo (R$)',
      'Aquisição do equipamento',
    ],
    linhas: listaOs.map<ValorCel[]>(({ os, ativo, responsavel }) => [
      os.numero,
      os.tipo,
      descAtivoRel(ativo, (os.ativo || '—') as string),
      os.problema || '',
      os.status,
      responsavel || '—',
      os.ativo_parado || !!os.parado_de ? 'Sim' : 'Não',
      os.aberta_em ? dataHoraBR(os.aberta_em) : '',
      os.concluida_em ? dataHoraBR(os.concluida_em) : '',
      nomeObraRel(os.obra_expanded),
      custoOsRel(os),
      aquisicaoAtivoRel(ativo),
    ]),
  }
  // TOTAL da aba: soma dos custos de OS preenchidos (— entra como vazio);
  // sem nenhum custo registrado, a célula fica vazia (nada de zero inventado)
  const custosOS = listaOs.map(({ os }) => (os.custo != null ? os.custo : null))
  const totalOS = somarCustosRel(custosOS)
  const totalOSTxt = custosOS.some((c) => c != null) ? moedaBR(totalOS) : ''
  abaOS.linhas.push(['TOTAL', '', '', '', '', '', '', '', '', '', totalOSTxt, ''])

  baixarXlsxPlannerAbas(nomeArquivo, [abaPlanos, abaOS])
}
