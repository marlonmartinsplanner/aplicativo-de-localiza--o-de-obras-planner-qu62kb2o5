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

/** Descrição do equipamento: "CÓDIGO — descrição" ou fallback. */
function descAtivo(ativo?: Ativo, fallback = 'Sem ativo vinculado'): string {
  if (!ativo) return fallback
  return ativo.codigo_caf ? `${ativo.codigo_caf} — ${ativo.descricao}` : ativo.descricao
}

/** Nome da obra exibido no chip da tela ('' = Sem obra / Almoxarifado central). */
function nomeObra(obraExp?: { nome: string }): string {
  return obraExp?.nome || 'Sem obra / Almoxarifado central'
}

/** Periodicidade do plano, no mesmo formato do cartão da tela. */
function periodicidadePlano(p: PlanoManutencao): string {
  const partes = [
    p.por_tempo_dias && `a cada ${p.por_tempo_dias} dias`,
    p.por_horas && `a cada ${p.por_horas} h`,
    p.por_km && `a cada ${p.por_km} km`,
  ].filter(Boolean)
  return partes.join(' · ') || 'Sem critério'
}

/** Situação do plano: VENCIDA (vermelho na tela) ou Em dia. */
function situacaoPlano(vencida: boolean): string {
  return vencida ? 'VENCIDA' : 'Em dia'
}

/** Custo da OS como texto em moeda (moedaBR já devolve '—' quando nulo). */
function custoOS(os: OrdemServico): string {
  return os.custo != null ? moedaBR(os.custo) : '—'
}

/** Aquisição do ativo como texto em moeda ('—' sem ativo/valor). */
function aquisicaoAtivo(ativo?: Ativo): string {
  return ativo?.valor_aquisicao != null ? moedaBR(ativo.valor_aquisicao) : '—'
}

/** Soma os custos numéricos exibidos (ignora null — não inventa zero na linha). */
function somarCustos(valores: Array<number | null>): number {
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
      descAtivo(ativo),
      periodicidadePlano(plano),
      situacaoPlano(vencida),
      ultimaConcluidaEm ? dataHoraBR(ultimaConcluidaEm) : 'Nunca realizada',
      nomeObra(plano.obra_expanded),
      plano.ativo_plano ? 'Sim' : 'Não',
      plano.custo != null ? moedaBR(plano.custo) : '—',
      aquisicaoAtivo(ativo),
    ]),
  }
  // TOTAL da aba de planos: soma dos custos dos planos exibidos (mesma regra
  // da aba de OS — a linha só aparece quando algum custo está preenchido; sem
  // custo nenhum, a célula fica vazia, nada de zero inventado). A coluna
  // "Aquisição do equipamento" continua fora da soma (contextual; o mesmo
  // ativo pode repetir em vários planos e inflaria o total).
  const custosPlanos = planos.map(({ plano }) => (plano.custo != null ? plano.custo : null))
  const totalPlanos = somarCustos(custosPlanos)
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
      descAtivo(ativo, (os.ativo || '—') as string),
      os.problema || '',
      os.status,
      responsavel || '—',
      os.ativo_parado || !!os.parado_de ? 'Sim' : 'Não',
      os.aberta_em ? dataHoraBR(os.aberta_em) : '',
      os.concluida_em ? dataHoraBR(os.concluida_em) : '',
      nomeObra(os.obra_expanded),
      custoOS(os),
      aquisicaoAtivo(ativo),
    ]),
  }
  // TOTAL da aba: soma dos custos de OS preenchidos (— entra como vazio);
  // sem nenhum custo registrado, a célula fica vazia (nada de zero inventado)
  const custosOS = listaOs.map(({ os }) => (os.custo != null ? os.custo : null))
  const totalOS = somarCustos(custosOS)
  const totalOSTxt = custosOS.some((c) => c != null) ? moedaBR(totalOS) : ''
  abaOS.linhas.push(['TOTAL', '', '', '', '', '', '', '', '', '', totalOSTxt, ''])

  baixarXlsxPlannerAbas(nomeArquivo, [abaPlanos, abaOS])
}
