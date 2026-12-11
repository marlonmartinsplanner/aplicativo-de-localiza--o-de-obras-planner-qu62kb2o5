// Sub-aba Relatórios de Locação — consolidação de contratos, medições e
// divergências do período, pronta para impressão com o CabecalhoImpressao
// (logo da Planner Engenharia). Somente leitura: sem edição de registros.
import { useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAlcadas } from '@/contexts/AlcadasContext'
import { podeGravar } from '@/lib/alcadas'
import { AssinaturaRascunho } from '@/components/AssinaturaRascunho'
import { ImagemAssinaturaImpressa } from '@/components/ImagemAssinaturaImpressa'
import { CabecalhoImpressao } from '@/components/CabecalhoImpressao'
import {
  CartaoEquip,
  Carregando,
  Vazio,
  dataBR,
  moedaBR,
  numeroBR,
} from '@/components/equipamentos/uiEquip'
import {
  listarContratos,
  listarAtivos,
  listarMedicoesEquip,
  listarPartes,
  hojeISO,
} from '@/services/equipamentos'
import { listarObras } from '@/services/obras'
import type { Ativo, ContratoLocacao, MedicaoEquip, ParteDiaria } from '@/types/equipamentos'
import type { Obra } from '@/types'
import { valorDivergencia } from '@/utils/regrasGestaoKpi'

/** Rótulo e classe de cor da divergência (regras de AbaMedicao/regrasGestaoKpi). */
function rotuloDiv(div: number | null): { texto: string; classe: string } {
  if (div == null || !isFinite(div)) return { texto: '—', classe: 'text-slate-500' }
  if (Math.abs(div) < 0.005) return { texto: 'Sem divergência', classe: 'text-emerald-700' }
  return {
    texto: `${moedaBR(Math.abs(div))} ${div > 0 ? 'a favor do locador' : 'a favor da Planner'}`,
    classe: div > 0 ? 'text-red-700' : 'text-amber-700',
  }
}

/** Situação textual da divergência pela tolerância padrão de faturamento. */
function situacaoDiv(div: number | null, justificativa: string): string {
  if (div == null || !isFinite(div) || Math.abs(div) < 0.005) return 'Dentro da tolerância'
  return justificativa || 'Acima da tolerância — tratar com o locador'
}

export function AbaRelatoriosLocacao() {
  const { nivel } = useAlcadas()
  const podeAssinarImpressao = podeGravar(nivel('Equipamentos'))
  const [assinaturaRascunho, setAssinaturaRascunho] = useState('')
  const [contratos, setContratos] = useState<ContratoLocacao[]>([])
  const [medicoes, setMedicoes] = useState<MedicaoEquip[]>([])
  const [partes, setPartes] = useState<ParteDiaria[]>([])
  const [ativos, setAtivos] = useState<Ativo[]>([])
  const [obras, setObras] = useState<Obra[]>([])
  const [carregando, setCarregando] = useState(true)

  // Período do relatório (padrão: ano corrente até hoje)
  const hoje = hojeISO()
  const [de, setDe] = useState(`${hoje.slice(0, 4)}-01-01`)
  const [ate, setAte] = useState(hoje)

  useEffect(() => {
    let vivo = true
    setCarregando(true)
    Promise.all([
      listarContratos(),
      listarMedicoesEquip(),
      listarPartes(),
      listarAtivos(),
      listarObras(),
    ])
      .then(([c, m, p, a, o]) => {
        if (!vivo) return
        setContratos(c)
        setMedicoes(m)
        setPartes(p)
        setAtivos(a)
        setObras(o)
      })
      .finally(() => {
        if (vivo) setCarregando(false)
      })
    return () => {
      vivo = false
    }
  }, [])

  const noPeriodo = useMemo(
    () => (data: string) => {
      const d = (data || '').slice(0, 10)
      return !!d && d >= de && d <= ate
    },
    [de, ate],
  )

  const contratosPeriodo = useMemo(
    () =>
      contratos.filter((c) => noPeriodo(c.data_inicio) || (c.data_fim && noPeriodo(c.data_fim))),
    [contratos, noPeriodo],
  )

  const medicoesPeriodo = useMemo(
    () => medicoes.filter((m) => noPeriodo(m.periodo_fim || m.periodo_inicio)),
    [medicoes, noPeriodo],
  )

  const partesPeriodo = useMemo(() => partes.filter((p) => noPeriodo(p.data)), [partes, noPeriodo])

  const divergencias = useMemo(() => {
    return medicoesPeriodo
      .map((m) => {
        const contrato = contratos.find((c) => c.id === m.contrato)
        const faturado = m.valor_faturado ?? m.valor
        const div = valorDivergencia(faturado, m.valor)
        return { medicao: m, contrato, faturado, divergencia: div }
      })
      .filter(
        (d) => d.divergencia != null && isFinite(d.divergencia) && Math.abs(d.divergencia) >= 0.005,
      )
  }, [medicoesPeriodo, contratos])

  const totalMedido = useMemo(
    () => medicoesPeriodo.reduce((s, m) => s + (m.valor || 0), 0),
    [medicoesPeriodo],
  )
  const totalFaturado = useMemo(
    () =>
      medicoesPeriodo.reduce((s, m) => {
        const f = m.valor_faturado
        return s + (f != null && isFinite(f) ? f : m.valor || 0)
      }, 0),
    [medicoesPeriodo],
  )
  const horasFaturaveis = useMemo(
    () => medicoesPeriodo.reduce((s, m) => s + (m.horas_faturaveis || 0), 0),
    [medicoesPeriodo],
  )
  const horasParadas = useMemo(
    () =>
      partesPeriodo.reduce((s, p) => {
        const parados = Array.isArray(p.minutos_parados) ? p.minutos_parados : []
        return s + parados.reduce((t, mp) => t + (mp.minutos || 0), 0)
      }, 0),
    [partesPeriodo],
  )

  const nomeObra = (id: string) => obras.find((o) => o.id === id)?.nome || ''
  const nomeAtivo = (id: string) => {
    const a = ativos.find((x) => x.id === id)
    return a ? `${a.codigo_caf} — ${a.descricao}` : ''
  }

  if (carregando) return <Carregando />

  return (
    <div className="space-y-6">
      <section aria-label="Período do relatório" className="print:hidden">
        <CartaoEquip>
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1">
              <Label htmlFor="rel-loc-de">De</Label>
              <Input
                id="rel-loc-de"
                type="date"
                value={de}
                onChange={(e) => setDe(e.target.value)}
                className="w-44"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="rel-loc-ate">Até</Label>
              <Input
                id="rel-loc-ate"
                type="date"
                value={ate}
                onChange={(e) => setAte(e.target.value)}
                className="w-44"
              />
            </div>
            <Button className="min-h-11" onClick={() => window.print()}>
              Imprimir relatório
            </Button>
            <p className="text-xs text-slate-500">
              Assinatura apenas na folha impressa — não é gravada no sistema.
            </p>
          </div>
        </CartaoEquip>
      </section>

      {/* Cabeçalho exclusivo da impressão, com a logo da Planner Engenharia */}
      <CabecalhoImpressao
        titulo="Relatório de Locação de Equipamentos"
        subtitulo={`Período de ${dataBR(de)} a ${dataBR(ate)}`}
      />

      <section
        aria-label="Resumo do período"
        className="rounded-lg border border-slate-200 bg-white/90 p-4"
      >
        <h2 className="mb-2 font-semibold text-slate-800">Resumo do período</h2>
        <dl className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
          <div>
            <dt className="text-slate-500">Contratos no período</dt>
            <dd className="text-lg font-bold text-slate-900">{contratosPeriodo.length}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Medições no período</dt>
            <dd className="text-lg font-bold text-slate-900">{medicoesPeriodo.length}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Horas faturáveis</dt>
            <dd className="text-lg font-bold text-slate-900">{numeroBR(horasFaturaveis)} h</dd>
          </div>
          <div>
            <dt className="text-slate-500">Horas paradas (parte diária)</dt>
            <dd className="text-lg font-bold text-slate-900">{numeroBR(horasParadas / 60)} h</dd>
          </div>
          <div>
            <dt className="text-slate-500">Valor medido</dt>
            <dd className="text-lg font-bold text-slate-900">{moedaBR(totalMedido)}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Valor faturado</dt>
            <dd className="text-lg font-bold text-slate-900">{moedaBR(totalFaturado)}</dd>
          </div>
          <div className="col-span-2">
            <dt className="text-slate-500">Divergência total (faturado − medido)</dt>
            <dd
              className={`text-lg font-bold ${rotuloDiv(valorDivergencia(totalFaturado || null, totalMedido)).classe}`}
            >
              {rotuloDiv(valorDivergencia(totalFaturado || null, totalMedido)).texto}
            </dd>
          </div>
        </dl>
      </section>

      <section aria-label="Contratos do período" className="space-y-2">
        <h2 className="font-semibold text-slate-800">
          Contratos do período ({contratosPeriodo.length})
        </h2>
        {contratosPeriodo.length === 0 ? (
          <Vazio>Nenhum contrato no período selecionado.</Vazio>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white/90 print:bg-white">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Contratos de locação no período</caption>
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <th scope="col" className="px-3 py-2">
                    Nº
                  </th>
                  <th scope="col" className="px-3 py-2">
                    Locador
                  </th>
                  <th scope="col" className="px-3 py-2">
                    Equipamento
                  </th>
                  <th scope="col" className="px-3 py-2">
                    Obra
                  </th>
                  <th scope="col" className="px-3 py-2">
                    Período
                  </th>
                  <th scope="col" className="px-3 py-2 text-right">
                    Tarifa
                  </th>
                  <th scope="col" className="px-3 py-2">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody>
                {contratosPeriodo.map((c) => (
                  <tr key={c.id} className="border-b border-slate-100">
                    <td className="px-3 py-2 font-mono text-xs">{c.numero || '—'}</td>
                    <td className="px-3 py-2">{c.locador}</td>
                    <td className="px-3 py-2">
                      {c.ativo ? nomeAtivo(c.ativo) : c.descricao_equipamento}
                    </td>
                    <td className="px-3 py-2">{c.expand?.obra?.nome || nomeObra(c.obra)}</td>
                    <td className="px-3 py-2 text-xs">
                      {dataBR(c.data_inicio)}
                      {c.data_fim ? ` → ${dataBR(c.data_fim)}` : ' → em aberto'}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {moedaBR(c.tarifa)}/{c.unidade}
                    </td>
                    <td className="px-3 py-2">{c.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section aria-label="Medições do período" className="space-y-2">
        <h2 className="font-semibold text-slate-800">
          Medições do período ({medicoesPeriodo.length})
        </h2>
        {medicoesPeriodo.length === 0 ? (
          <Vazio>Nenhuma medição no período selecionado.</Vazio>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white/90 print:bg-white">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Medições de locação no período</caption>
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <th scope="col" className="px-3 py-2">
                    Contrato
                  </th>
                  <th scope="col" className="px-3 py-2">
                    Período
                  </th>
                  <th scope="col" className="px-3 py-2 text-right">
                    Horas fat.
                  </th>
                  <th scope="col" className="px-3 py-2 text-right">
                    Extras
                  </th>
                  <th scope="col" className="px-3 py-2 text-right">
                    Descontos
                  </th>
                  <th scope="col" className="px-3 py-2 text-right">
                    Valor medido
                  </th>
                  <th scope="col" className="px-3 py-2 text-right">
                    Faturado
                  </th>
                  <th scope="col" className="px-3 py-2 text-right">
                    Divergência
                  </th>
                </tr>
              </thead>
              <tbody>
                {medicoesPeriodo.map((m) => {
                  const c = contratos.find((x) => x.id === m.contrato)
                  const faturado = m.valor_faturado ?? m.valor
                  const div = valorDivergencia(faturado, m.valor)
                  const rot = rotuloDiv(div)
                  return (
                    <tr key={m.id} className="border-b border-slate-100">
                      <td className="px-3 py-2">{c?.numero || '—'}</td>
                      <td className="px-3 py-2 text-xs">
                        {dataBR(m.periodo_inicio)} → {dataBR(m.periodo_fim)}
                      </td>
                      <td className="px-3 py-2 text-right">{numeroBR(m.horas_faturaveis)}</td>
                      <td className="px-3 py-2 text-right">{moedaBR(m.extras)}</td>
                      <td className="px-3 py-2 text-right">{moedaBR(m.descontos)}</td>
                      <td className="px-3 py-2 text-right font-medium">{moedaBR(m.valor)}</td>
                      <td className="px-3 py-2 text-right">
                        {faturado != null && isFinite(faturado) ? moedaBR(faturado) : '—'}
                      </td>
                      <td className={`px-3 py-2 text-right font-medium ${rot.classe}`}>
                        {rot.texto}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section aria-label="Divergências do período" className="space-y-2">
        <h2 className="font-semibold text-slate-800">
          Divergências de faturamento ({divergencias.length})
        </h2>
        {divergencias.length === 0 ? (
          <Vazio>Nenhuma divergência de faturamento no período.</Vazio>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white/90 print:bg-white">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Divergências de faturamento no período</caption>
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <th scope="col" className="px-3 py-2">
                    Contrato
                  </th>
                  <th scope="col" className="px-3 py-2">
                    Locador
                  </th>
                  <th scope="col" className="px-3 py-2">
                    Período da medição
                  </th>
                  <th scope="col" className="px-3 py-2 text-right">
                    Divergência
                  </th>
                  <th scope="col" className="px-3 py-2">
                    Situação
                  </th>
                </tr>
              </thead>
              <tbody>
                {divergencias.map((d) => (
                  <tr key={d.medicao.id} className="border-b border-slate-100">
                    <td className="px-3 py-2">{d.contrato?.numero || '—'}</td>
                    <td className="px-3 py-2">{d.contrato?.locador || '—'}</td>
                    <td className="px-3 py-2 text-xs">
                      {dataBR(d.medicao.periodo_inicio)} → {dataBR(d.medicao.periodo_fim)}
                    </td>
                    <td
                      className={`px-3 py-2 text-right font-medium ${rotuloDiv(d.divergencia).classe}`}
                    >
                      {rotuloDiv(d.divergencia).texto}
                    </td>
                    <td className="px-3 py-2 text-xs">
                      {situacaoDiv(d.divergencia, d.medicao.justificativa_divergencia || '')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Assinatura no ato da impressão (EFÊMERA — nada vai para o banco).
         Na tela: canvas para desenhar; na folha: imagem no rodapé, acima da
         linha de data/responsável. Fechar/reabrir a aba descarta o desenho. */}
      <section aria-label="Assinatura do relatório" className="print:hidden">
        <CartaoEquip>
          <AssinaturaRascunho
            papel="Responsável pelo relatório"
            podeAssinar={podeAssinarImpressao}
            avisoSemAlcada="Sem alçada de gravação em Equipamentos: você pode imprimir o relatório, mas a área de assinatura sai em branco."
            aoDesenhar={setAssinaturaRascunho}
          />
        </CartaoEquip>
      </section>

      {/* Rodapé da folha impressa: assinatura (se desenhada) + data/responsável */}
      <div className="hidden print:block">
        <div className="mt-6 flex justify-end">
          <ImagemAssinaturaImpressa
            registro={{ assinatura_risco: assinaturaRascunho }}
            rotulo="Assinatura do responsável (risco — não registrada)"
            legenda={`Assinado na emissão em ${dataBR(hoje)}`}
          />
        </div>
        <div className="mt-4 flex items-end justify-between gap-6 text-[11px] text-slate-600">
          <p>
            Emitido em {dataBR(hoje)} · Período de {dataBR(de)} a {dataBR(ate)}
          </p>
          <p>Responsável: ____________________________________</p>
        </div>
      </div>
    </div>
  )
}
