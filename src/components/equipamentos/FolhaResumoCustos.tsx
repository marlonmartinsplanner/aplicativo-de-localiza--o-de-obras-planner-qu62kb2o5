// Folha de impressão do Resumo de custos por equipamento (aba Resumo de custos).
// Modelo: #impressao-comparativo-metas (ComparativoMetasObras) — folha print-only
// (`hidden print:block`) montada junto à aba, isolada no papel pela classe
// `so-resumo-custos` no body (só durante o print), com logo Planner
// (CabecalhoImpressao), "Emitido em", filtros ativos e assinatura a risco
// EFÊMERA (ImagemAssinaturaImpressa — nada vai ao banco).
// NÃO recalcula nada: recebe as MESMAS linhas e totais já exibidos na tela.
// O tipo de custo escolhido no filtro chega como `tipoCustoTexto` (rótulo) e
// aparece nos Filtros impressos; o TOTAL da folha segue a regra do tipo.
import { CabecalhoImpressao } from '@/components/CabecalhoImpressao'
import { ImagemAssinaturaImpressa } from '@/components/ImagemAssinaturaImpressa'
import { moedaBR } from '@/components/equipamentos/uiEquip'
import type { LinhaCustoAtivo } from '@/components/equipamentos/AbaResumoCustos'
import {
  custoDoTipo,
  tipoCustoAlteraTabela,
  ROTULO_TIPO_CUSTO,
  type TipoCusto,
} from '@/components/equipamentos/tipoCusto'

/** Coloca a classe de isolamento no body e imprime; remove no afterprint
 *  (fallback: timer, para navegadores sem afterprint). Mesma técnica da folha
 *  do comparativo de metas — as regras @media print só valem com a classe no
 *  body, então nenhuma outra impressão do app é tocada. */
export function imprimirFolhaResumoCustos() {
  const body = document.body
  body.classList.add('so-resumo-custos')
  const limpar = () => {
    body.classList.remove('so-resumo-custos')
    window.removeEventListener('afterprint', limpar)
  }
  window.addEventListener('afterprint', limpar)
  window.print()
  // Chrome dispara afterprint; Safari/older não — fallback.
  window.setTimeout(limpar, 1500)
}

interface Props {
  linhas: LinhaCustoAtivo[]
  /** Tipo de custo ativo no filtro (título destacado da folha e TOTAL). */
  tipoCusto: TipoCusto
  /** Nome da obra filtrada ('' = Todas). */
  obraFiltroNome: string
  busca: string
  totalOsGeral: number | null
  totalPlanosGeral: number | null
  totalGeral: number | null
  assinatura: string
  emitidoEm: string
}

export function FolhaResumoCustos({
  linhas,
  tipoCusto,
  obraFiltroNome,
  busca,
  totalOsGeral,
  totalPlanosGeral,
  totalGeral,
  assinatura,
  emitidoEm,
}: Props) {
  /** Valor impresso na coluna de custo — o TIPO escolhido (null = '—'). */
  const custo = (l: LinhaCustoAtivo) => custoDoTipo(l, tipoCusto)
  const rotuloColuna = tipoCustoAlteraTabela(tipoCusto)
    ? ROTULO_TIPO_CUSTO[tipoCusto]
    : 'Custo total'

  return (
    <div id="impressao-resumo-custos" className="hidden print:block">
      <CabecalhoImpressao titulo="Resumo de custos por equipamento" />
      <p className="mt-2 text-[11px] text-slate-700">
        Emitido em {emitidoEm} · Filtros: {obraFiltroNome || 'Todas as obras'}
        {busca ? ` · busca "${busca}"` : ''}
        {` · tipo de custo: ${ROTULO_TIPO_CUSTO[tipoCusto]}`}
      </p>
      <table className="mt-2 w-full text-[11px] text-slate-900">
        <caption className="sr-only">Resumo de custos por equipamento</caption>
        <thead>
          <tr className="border-b border-slate-300 text-left">
            <th scope="col" className="py-1 pr-2 font-medium">
              Equipamento
            </th>
            <th scope="col" className="py-1 pr-2 text-right font-medium">
              OS (abertas)
            </th>
            <th scope="col" className="py-1 pr-2 text-right font-medium">
              OS (concluídas)
            </th>
            <th scope="col" className="py-1 pr-2 text-right font-medium">
              OS (total)
            </th>
            <th scope="col" className="py-1 pr-2 text-right font-medium">
              Custo OS (R$)
            </th>
            <th scope="col" className="py-1 pr-2 text-right font-medium">
              Custo planos (R$)
            </th>
            <th scope="col" className="py-1 pr-2 text-right font-medium">
              {rotuloColuna} (R$)
            </th>
            <th scope="col" className="py-1 text-right font-medium">
              Aquisição do equipamento
            </th>
          </tr>
        </thead>
        <tbody>
          {linhas.map((l) => (
            <tr key={l.ativo.id} className="border-b border-slate-200">
              <th scope="row" className="py-1 pr-2 text-left font-medium">
                <span className="font-mono">{l.ativo.codigo_caf || '—'}</span> {l.ativo.descricao}
              </th>
              <td className="py-1 pr-2 text-right">{l.qtdAbertas}</td>
              <td className="py-1 pr-2 text-right">{l.qtdConcluidas}</td>
              <td className="py-1 pr-2 text-right">{l.qtdOS}</td>
              <td className="py-1 pr-2 text-right">
                {l.custoOS != null ? moedaBR(l.custoOS) : '—'}
              </td>
              <td className="py-1 pr-2 text-right">
                {l.custoPlanos != null ? moedaBR(l.custoPlanos) : '—'}
              </td>
              <td className="py-1 pr-2 text-right font-semibold">
                {custo(l) != null ? moedaBR(custo(l)!) : '—'}
              </td>
              <td className="py-1 text-right">
                {l.ativo.valor_aquisicao != null ? moedaBR(l.ativo.valor_aquisicao) : '—'}
              </td>
            </tr>
          ))}
          <tr className="border-t-2 border-slate-400 font-semibold">
            <td className="py-1 pr-2">TOTAL</td>
            <td className="py-1 pr-2" />
            <td className="py-1 pr-2" />
            <td className="py-1 pr-2" />
            <td className="py-1 pr-2 text-right">
              {totalOsGeral != null ? moedaBR(totalOsGeral) : '—'}
            </td>
            <td className="py-1 pr-2 text-right">
              {totalPlanosGeral != null ? moedaBR(totalPlanosGeral) : '—'}
            </td>
            <td className="py-1 pr-2 text-right">
              {totalGeral != null ? moedaBR(totalGeral) : '—'}
            </td>
            <td className="py-1 text-right" />
          </tr>
        </tbody>
      </table>
      <p className="mt-1 text-[8px] text-slate-500">
        Aquisição do equipamento é exibida como referência — não entra nas somas. Equipamento sem
        custo registrado aparece como “—”.
      </p>
      <div className="mt-6 flex justify-end">
        <ImagemAssinaturaImpressa
          registro={{ assinatura_risco: assinatura }}
          rotulo="Assinatura do responsável (risco — não registrada)"
          legenda={`Assinado na emissão em ${emitidoEm}`}
        />
      </div>

      {/* Isolamento da folha no papel: as regras só valem quando a classe
          so-resumo-custos está no body (colocada pelo Exportar PDF e removida
          no afterprint) — nenhuma outra impressão do app é tocada. */}
      <style>{`
        @media print {
          body.so-resumo-custos * { visibility: hidden; }
          body.so-resumo-custos #impressao-resumo-custos,
          body.so-resumo-custos #impressao-resumo-custos * { visibility: visible; }
          body.so-resumo-custos #impressao-resumo-custos {
            position: absolute;
            inset: 0 auto auto 0;
            width: 100%;
            margin: 0;
            padding: 8mm;
            background: #fff !important;
            color: #0f172a !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          body { background: #fff !important; }
        }
      `}</style>
    </div>
  )
}
