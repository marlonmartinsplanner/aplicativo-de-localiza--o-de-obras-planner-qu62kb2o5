// Relatório do dia — exportação .xlsx no padrão Planner (baixarXlsxPlannerAbas).
// Duas abas: "Presenças" (Nome/Função/Empresa/Estado/Obs) e "Resumo"
// (totais + taxa de presença). Não grava nada no banco; usa os MESMOS dados do
// rascunho do dia (itensRascunho / totaisDeDia) que alimentam a folha impressa.
import { baixarXlsxPlannerAbas, type ValorCel } from '@/lib/exportarXlsxPlanner'
import { ESTADOS_PRESENCA, type ItemPresenca, type TotaisDia } from '@/services/efetivoPresencas'
import { dataBR } from '@/services/seguranca'

const ROTULO_ESTADO: Record<string, string> = Object.fromEntries(
  ESTADOS_PRESENCA.map((e) => [e.valor, e.rotulo]),
)

export function exportarRelatorioDiaXlsx(args: {
  obraNome: string
  data: string
  itens: ItemPresenca[]
  totais: TotaisDia
}): void {
  const { obraNome, data, itens, totais } = args
  const quando = dataBR(data)

  baixarXlsxPlannerAbas('relatorio-presencas-dia.xlsx', [
    {
      nomeAba: 'Presenças',
      titulo: 'Controle diário de presenças — Efetivo',
      subtitulo: `${obraNome} · ${quando}`,
      cabecalho: ['Colaborador', 'Função', 'Empresa', 'Estado', 'Observação'],
      linhas: itens.map((i): ValorCel[] => [
        i.nome,
        i.funcao || '',
        i.empresa || '',
        ROTULO_ESTADO[i.estado] || i.estado,
        i.obs || '',
      ]),
    },
    {
      nomeAba: 'Resumo',
      titulo: 'Resumo do dia — Efetivo',
      subtitulo: `${obraNome} · ${quando}`,
      cabecalho: ['Indicador', 'Valor'],
      linhas: [
        ['Previstos', totais.previstos],
        ['Presenças', totais.presencas],
        ['Faltas + atestados', totais.faltasAtestados],
        ['Saídas', totais.saidas],
        ['Atrasos', totais.atrasos],
        ['Taxa de presença (%)', totais.taxaPct === null ? '—' : Number(totais.taxaPct.toFixed(1))],
      ] as ValorCel[][],
    },
  ])
}
