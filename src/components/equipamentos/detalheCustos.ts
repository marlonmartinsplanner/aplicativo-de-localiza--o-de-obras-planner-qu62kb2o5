// Detalhamento de OS e planos de manutenção da sub-aba "Resumo de custos"
// (módulo Equipamentos) — regras COMPARTILHADAS pela linha expansível na tela
// (DetalheCustosEquipamento), pela aba "Detalhamento" do .xlsx e pelas seções
// da folha impressa (FolhaResumoCustos). Somente leitura: nada grava no banco.
// Regras do módulo: custo ausente é "—" e não soma (nunca fabrica zero);
// moeda pt-BR via moedaBR; recorte de período do detalhe = data de criação da
// OS/plano (mesmo recorte do gráfico, v0.0.170).
import { moedaBR } from './uiEquip'
import type { TipoCusto } from './tipoCusto'
import type { OrdemServico, PlanoManutencao } from '@/types/equipamentos'
import type { ValorCel } from '@/lib/exportarXlsxPlanner'

const ROTULO_STATUS_OS: Record<OrdemServico['status'], string> = {
  Aberta: 'Aberta',
  'Em execução': 'Em execução',
  Concluída: 'Concluída',
  Cancelada: 'Cancelada',
}

/** Periodicidade do plano em texto curto (mesmos campos do DialogPlanoManutencao). */
export function periodicidadePlano(p: PlanoManutencao): string {
  if (p.por_tempo_dias != null) return `Cada ${p.por_tempo_dias} dias`
  if (p.por_horas != null) return `Cada ${p.por_horas} h`
  if (p.por_km != null) return `Cada ${p.por_km} km`
  if (p.referencia_manual && p.referencia_manual !== 'N.A') return p.referencia_manual
  return '—'
}

/** Dia 'dd/mm/aaaa' de uma ISO (abertura da OS); '—' quando sem data. */
export function diaBR(iso: string | undefined): string {
  if (!iso) return '—'
  const dia = iso.slice(0, 10).split('-')
  return dia.length === 3 ? `${dia[2]}/${dia[1]}/${dia[0]}` : '—'
}

/** Custo opcional em moeda pt-BR; null vira '—' (nunca fabrica zero). */
export function custoOuTraco(v: number | null): string {
  return v != null ? moedaBR(v) : '—'
}

/** Soma SOMENTE os custos preenchidos; null quando nenhum tem custo. */
export function totalOpcional(valores: (number | null)[]): number | null {
  let soma = 0
  let temCusto = false
  for (const v of valores) {
    if (v != null) {
      soma += v
      temCusto = true
    }
  }
  return temCusto ? soma : null
}

/** OS mais recentes primeiro (mesma ordem de leitura da aba Manutenção). */
export function ordenarOS(os: OrdemServico[]): OrdemServico[] {
  return [...os].sort((a, b) =>
    (b.aberta_em || b.created || '').localeCompare(a.aberta_em || a.created || ''),
  )
}

/** Planos em ordem alfabética de serviço (ordem do detalhe na tela). */
export function ordenarPlanos(planos: PlanoManutencao[]): PlanoManutencao[] {
  return [...planos].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
}

/** O tipo de custo escolhido exibe a seção de OS no detalhamento? */
export function detalheMostraOS(tipo: TipoCusto): boolean {
  return tipo === 'todos' || tipo === 'os'
}

/** O tipo de custo escolhido exibe a seção de planos no detalhamento? */
export function detalheMostraPlanos(tipo: TipoCusto): boolean {
  return tipo === 'todos' || tipo === 'planos'
}

/** Um item do detalhamento exportado: o equipamento com as OS e os planos
 *  dele — MESMOS valores do detalhe na tela (nunca recalcula). */
export type ItemDetalhamento = {
  codigo: string
  descricao: string
  obra: string
  /** OS do equipamento no recorte atual */
  os: OrdemServico[]
  /** planos do equipamento no recorte atual */
  planos: PlanoManutencao[]
}

/** Colunas da aba "Detalhamento" do .xlsx — grade única para OS e planos
 *  (planos deixam Número/Tipo vazios e usam Serviço/Status/Abertura para
 *  serviço, situação e obra). */
export const CABECALHO_DETALHAMENTO = [
  'Equipamento',
  'Seção',
  'Número',
  'Tipo',
  'Serviço',
  'Status',
  'Abertura',
  'Custo (R$)',
]

const AVISO_VAZIO = (periodoAtivo: boolean) =>
  periodoAtivo ? 'Nenhum registro criado no período.' : 'Nenhum registro.'

/** Aba "Detalhamento" do .xlsx: linhas da planilha no formato aoa. Para cada
 *  equipamento do recorte, bloco "Ordens de serviço" (número, tipo, serviço,
 *  status, abertura, custo) com TOTAL de OS; bloco "Planos de manutenção"
 *  (serviço, situação, obra, custo) com TOTAL de planos; e SUBTOTAL do
 *  equipamento (OS + planos no recorte). Respeita o tipo de custo (só a(s)
 *  seção(ões) que o tipo exibe; "Aquisição" traz o aviso) e mostra as MESMAS
 *  listas e totais do DetalheCustosEquipamento. */
export function linhasAbaDetalhamento(
  itens: ItemDetalhamento[],
  tipoCusto: TipoCusto,
  periodoAtivo: boolean,
): ValorCel[][] {
  const mostraOS = detalheMostraOS(tipoCusto)
  const mostraPlanos = detalheMostraPlanos(tipoCusto)
  const linhas: ValorCel[][] = []

  for (const it of itens) {
    const nomeEquip = `${it.codigo || '—'} — ${it.descricao}${it.obra ? ` · ${it.obra}` : ''}`
    const osDet = ordenarOS(it.os)
    const planosDet = ordenarPlanos(it.planos)

    if (tipoCusto === 'aquisicao') {
      linhas.push([
        nomeEquip,
        'Aquisição',
        '',
        '',
        '',
        '',
        '',
        'Custo de aquisição — sem detalhamento de OS/planos.',
      ])
      continue
    }

    if (mostraOS) {
      if (osDet.length > 0) {
        for (const o of osDet) {
          linhas.push([
            nomeEquip,
            'Ordens de serviço',
            o.numero || '—',
            o.tipo,
            o.problema || '—',
            ROTULO_STATUS_OS[o.status],
            diaBR(o.aberta_em || o.created),
            custoOuTraco(o.custo),
          ])
        }
        linhas.push([
          '',
          `Total de OS (${osDet.length})`,
          '',
          '',
          '',
          '',
          '',
          custoOuTraco(totalOpcional(osDet.map((o) => o.custo))),
        ])
      } else {
        linhas.push([nomeEquip, 'Ordens de serviço', '', '', '', '', '', AVISO_VAZIO(periodoAtivo)])
      }
    }

    if (mostraPlanos) {
      if (planosDet.length > 0) {
        for (const p of planosDet) {
          linhas.push([
            nomeEquip,
            'Planos de manutenção',
            '',
            '',
            p.nome,
            p.ativo_plano ? 'Ativo' : 'Inativo',
            p.obra_expanded?.nome || 'Sem obra',
            custoOuTraco(p.custo),
          ])
        }
        linhas.push([
          '',
          `Total de planos (${planosDet.length})`,
          '',
          '',
          '',
          '',
          '',
          custoOuTraco(totalOpcional(planosDet.map((p) => p.custo))),
        ])
      } else {
        linhas.push([
          nomeEquip,
          'Planos de manutenção',
          '',
          '',
          '',
          '',
          '',
          AVISO_VAZIO(periodoAtivo),
        ])
      }
    }

    // Subtotal do equipamento: OS + planos no recorte (null = nenhum tem custo)
    const totOS = mostraOS && it.os.length > 0 ? totalOpcional(it.os.map((o) => o.custo)) : null
    const totPlanos =
      mostraPlanos && it.planos.length > 0 ? totalOpcional(it.planos.map((p) => p.custo)) : null
    const subtotal = totOS == null && totPlanos == null ? null : (totOS ?? 0) + (totPlanos ?? 0)
    linhas.push([`Subtotal — ${nomeEquip}`, '', '', '', '', '', '', custoOuTraco(subtotal)])
  }
  return linhas
}
