/** AbaAcompanhamentoAso — Fase 3 SST: controle de acompanhamento dos ASOs.
 *  Visão de MONITORAMENTO por colaborador (não é cadastro — isso fica na AbaSaude):
 *  último ASO de cada colaborador ativo, validade calculada (campo `validade` do
 *  ASO ou dataEmissao + periodicidade por tipo) e status semáforo
 *  válido / vence em X dias (7/15/30) / vencido / sem ASO registrado.
 *  PRIVACIDADE: nenhum dado clínico (CID, laudo) nesta tela — só aptidão e datas. */
import { useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { toast } from '@/hooks/use-toast'
import { listarObras } from '@/services/obras'
import { listarColaboradoresSst } from '@/services/seguranca'
import { listarAsos, dataBR, diasRestantes } from '@/services/seguranca3'
import type { Aso, AsoItemAptidao } from '@/types/seguranca3'
import type { ColaboradorSst } from '@/types/seguranca'
import { CartaoEquip, Carregando, Vazio, baixarCsv } from './uiSst'

type StatusAso =
  | 'sem_aso'
  | 'vencido'
  | 'vence_7'
  | 'vence_15'
  | 'vence_30'
  | 'sem_validade'
  | 'valido'

interface LinhaAso {
  colabId: string
  nome: string
  funcao: string
  empresa: string
  empresaTipo: string
  obraId: string
  obra: string
  aso: Aso | null
  validade: string | null
  validadeCalculada: boolean
  dias: number | null
  status: StatusAso
  aptidoes: Partial<AsoItemAptidao>
}

const ROTULO_STATUS: Record<StatusAso, string> = {
  sem_aso: 'Sem ASO registrado',
  vencido: 'Vencido',
  vence_7: 'Vence em até 7 dias',
  vence_15: 'Vence em até 15 dias',
  vence_30: 'Vence em até 30 dias',
  sem_validade: 'Validade a definir',
  valido: 'Válido',
}

const CLS_STATUS: Record<StatusAso, string> = {
  sem_aso: 'border-red-300 bg-red-100 text-red-800',
  vencido: 'border-red-300 bg-red-100 text-red-800',
  vence_7: 'border-red-300 bg-red-100 text-red-800',
  vence_15: 'border-amber-300 bg-amber-100 text-amber-800',
  vence_30: 'border-sky-300 bg-sky-100 text-sky-800',
  sem_validade: 'border-amber-300 bg-amber-100 text-amber-800',
  valido: 'border-green-300 bg-green-100 text-green-800',
}

/** Ordem de gravidade para a lista (piores primeiro). */
const RANK: Record<StatusAso, number> = {
  sem_aso: 0,
  vencido: 1,
  vence_7: 2,
  vence_15: 3,
  vence_30: 4,
  sem_validade: 5,
  valido: 6,
}

const APTIDOES: { campo: keyof AsoItemAptidao; rotulo: string }[] = [
  { campo: 'altura', rotulo: 'Altura' },
  { campo: 'confinado', rotulo: 'Confinado' },
  { campo: 'eletricidade', rotulo: 'Eletricidade' },
  { campo: 'maquinas', rotulo: 'Máquinas' },
]

const ROTULO_TIPO_ASO: Record<string, string> = {
  admissional: 'Admissional',
  periodico: 'Periódico',
  retorno: 'Retorno ao trabalho',
  mudanca_risco: 'Mudança de risco',
  demissional: 'Demissional',
}

const ROTULO_RESULTADO: Record<string, string> = {
  apto: 'Apto',
  apto_com_restricao: 'Apto com restrição',
  inapto: 'Inapto',
}

/** Periodicidade padrão por tipo de exame (em meses).
 *  ⚠ PERIODICIDADE A VALIDAR COM O RESPONSÁVEL TÉCNICO (PCMSO): admissional e
 *  periódico = 12 meses (prática comum NR-07); retorno ao trabalho, mudança de
 *  risco e demissional não têm periodicidade — a validade vem do campo
 *  `validade` do ASO (conforme evento/PCMSO), sem cálculo automático. */
const PERIODICIDADE_MESES: Partial<Record<Aso['tipo'], number>> = {
  admissional: 12,
  periodico: 12,
}

function parseAptidoes(a: Aso): Partial<AsoItemAptidao> {
  if (a.aptidoes && typeof a.aptidoes === 'object') return a.aptidoes as Partial<AsoItemAptidao>
  try {
    return JSON.parse((a.aptidoes as string) || '{}') as Partial<AsoItemAptidao>
  } catch {
    return {}
  }
}

function statusDe(dias: number | null, temAso: boolean): StatusAso {
  if (!temAso) return 'sem_aso'
  if (dias === null) return 'sem_validade'
  if (dias < 0) return 'vencido'
  if (dias <= 7) return 'vence_7'
  if (dias <= 15) return 'vence_15'
  if (dias <= 30) return 'vence_30'
  return 'valido'
}

export default function AbaAcompanhamentoAso() {
  const [carregando, setCarregando] = useState(true)
  const [linhas, setLinhas] = useState<LinhaAso[]>([])
  const [obras, setObras] = useState<{ id: string; nome: string }[]>([])

  const [fObra, setFObra] = useState('')
  const [fFuncao, setFFuncao] = useState('')
  const [fEmpresa, setFEmpresa] = useState('')
  const [fStatus, setFStatus] = useState('')
  const [busca, setBusca] = useState('')

  useEffect(() => {
    void (async () => {
      setCarregando(true)
      try {
        const [cs, asos, ob] = await Promise.all([
          listarColaboradoresSst(),
          listarAsos(),
          listarObras(),
        ])
        setObras(ob.map((o) => ({ id: o.id, nome: o.nome })))
        setLinhas(montarLinhas(cs, asos))
      } catch (e) {
        toast({
          title: 'Erro ao carregar acompanhamento de ASOs',
          description: String((e as Error).message || e),
          variant: 'destructive',
        })
      } finally {
        setCarregando(false)
      }
    })()
  }, [])

  const funcoes = useMemo(
    () => Array.from(new Set(linhas.map((l) => l.funcao).filter(Boolean))).sort(),
    [linhas],
  )
  const empresas = useMemo(
    () => Array.from(new Set(linhas.map((l) => l.empresa).filter(Boolean))).sort(),
    [linhas],
  )

  const contadores = useMemo(() => {
    const c = { vencidos: 0, d7: 0, d15: 0, d30: 0, semAso: 0, aptos: 0, comAso: 0 }
    for (const l of linhas) {
      if (l.status === 'sem_aso') c.semAso++
      if (l.status === 'vencido') c.vencidos++
      if (l.status === 'vence_7') c.d7++
      if (l.status === 'vence_15') c.d15++
      if (l.status === 'vence_30') c.d30++
      if (l.status !== 'sem_aso') {
        c.comAso++
        if (l.aso?.resultado === 'apto') c.aptos++
      }
    }
    return { ...c, pctAptos: c.comAso ? Math.round((c.aptos / c.comAso) * 100) : 0 }
  }, [linhas])

  const filtradas = useMemo(() => {
    const termo = busca.trim().toLowerCase()
    return linhas
      .filter((l) => {
        if (fObra && l.obraId !== fObra) return false
        if (fFuncao && l.funcao !== fFuncao) return false
        if (fEmpresa && l.empresa !== fEmpresa) return false
        if (fStatus === 'vencendo') {
          if (!['vence_7', 'vence_15', 'vence_30'].includes(l.status)) return false
        } else if (fStatus && l.status !== fStatus) return false
        if (termo && !l.nome.toLowerCase().includes(termo)) return false
        return true
      })
      .sort(
        (a, b) =>
          RANK[a.status] - RANK[b.status] ||
          (a.dias ?? 9999) - (b.dias ?? 9999) ||
          a.nome.localeCompare(b.nome),
      )
  }, [linhas, fObra, fFuncao, fEmpresa, fStatus, busca])

  function exportarCsv() {
    const cab = [
      'Colaborador',
      'Função',
      'Empresa',
      'Tipo empresa',
      'Obra',
      'Último ASO (tipo)',
      'Emissão',
      'Validade',
      'Dias para vencer',
      'Status',
      'Resultado',
      'Altura',
      'Confinado',
      'Eletricidade',
      'Máquinas',
    ]
    const sn = (v?: boolean) => (v === undefined || v === null ? '—' : v ? 'Apto' : 'Inapto')
    const corpo = filtradas.map((l) => {
      const celulas: (string | number)[] = [
        l.nome,
        l.funcao || '—',
        l.empresa || '—',
        l.empresaTipo || '—',
        l.obra || '—',
        l.aso ? ROTULO_TIPO_ASO[l.aso.tipo] || l.aso.tipo : 'Sem ASO',
        l.aso ? dataBR(l.aso.dataEmissao) : '—',
        l.validade ? dataBR(l.validade) : '—',
        l.dias === null ? '—' : String(l.dias),
        ROTULO_STATUS[l.status],
        l.aso ? ROTULO_RESULTADO[l.aso.resultado] || l.aso.resultado : '—',
        sn(l.aptidoes.altura),
        sn(l.aptidoes.confinado),
        sn(l.aptidoes.eletricidade),
        sn(l.aptidoes.maquinas),
      ]
      return celulas.map((v) => (String(v).includes(';') ? `"${String(v)}"` : String(v))).join(';')
    })
    const corpoStr = corpo as string[]
    baixarCsv('acompanhamento-aso.csv', [cab.join(';'), ...corpoStr].join('\r\n') + '\r\n')
  }

  if (carregando) return <Carregando />

  return (
    <div className="space-y-4">
      {/* ------------ Contadores / alertas 7 / 15 / 30 dias ------------ */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Contador titulo="Vencidos" valor={contadores.vencidos} cls="bg-red-600 text-white" />
        <Contador titulo="Vencem em 7d" valor={contadores.d7} cls="bg-red-100 text-red-800" />
        <Contador titulo="Vencem em 15d" valor={contadores.d15} cls="bg-amber-100 text-amber-800" />
        <Contador titulo="Vencem em 30d" valor={contadores.d30} cls="bg-sky-100 text-sky-800" />
        <Contador titulo="Sem ASO" valor={contadores.semAso} cls="bg-red-800 text-white" />
        <Contador
          titulo="% aptos"
          valor={`${contadores.pctAptos}%`}
          cls="bg-green-100 text-green-800"
        />
      </div>

      {/* ------------ Filtros ------------ */}
      <CartaoEquip titulo="Filtros">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <select
            aria-label="Filtrar por obra"
            value={fObra}
            onChange={(e) => setFObra(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm"
          >
            <option value="">Todas as obras</option>
            {obras.map((o) => (
              <option key={o.id} value={o.id}>
                {o.nome}
              </option>
            ))}
          </select>
          <select
            aria-label="Filtrar por função"
            value={fFuncao}
            onChange={(e) => setFFuncao(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm"
          >
            <option value="">Todas as funções</option>
            {funcoes.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
          <select
            aria-label="Filtrar por empresa"
            value={fEmpresa}
            onChange={(e) => setFEmpresa(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm"
          >
            <option value="">Todas as empresas</option>
            {empresas.map((e) => (
              <option key={e} value={e}>
                {e}
              </option>
            ))}
          </select>
          <select
            aria-label="Filtrar por status"
            value={fStatus}
            onChange={(e) => setFStatus(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm"
          >
            <option value="">Todos os status</option>
            <option value="sem_aso">Sem ASO registrado</option>
            <option value="vencido">Vencido</option>
            <option value="vencendo">Vencendo (7/15/30 dias)</option>
            <option value="valido">Válido</option>
          </select>
          <Input
            aria-label="Buscar por nome"
            placeholder="Buscar por nome…"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            className="bg-white"
          />
        </div>
      </CartaoEquip>

      {/* ------------ Lista por colaborador ------------ */}
      <CartaoEquip
        titulo={`Acompanhamento de ASOs por colaborador (${filtradas.length})`}
        acao={
          <Button variant="outline" onClick={exportarCsv} className="border-blue-700 text-blue-700">
            Exportar CSV
          </Button>
        }
      >
        {filtradas.length === 0 ? (
          <Vazio>Nenhum colaborador no filtro atual.</Vazio>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] text-sm">
              <thead>
                <tr className="border-b text-left text-slate-600">
                  <th className="py-1.5">Colaborador</th>
                  <th>Função</th>
                  <th>Empresa</th>
                  <th>Obra</th>
                  <th>Último ASO</th>
                  <th>Emissão</th>
                  <th>Validade</th>
                  <th>Status</th>
                  <th>Resultado</th>
                  <th>Aptidões</th>
                </tr>
              </thead>
              <tbody>
                {filtradas.map((l) => (
                  <tr
                    key={l.colabId}
                    className={
                      'border-b border-slate-100 ' +
                      (l.status === 'vencido' || l.status === 'sem_aso'
                        ? 'bg-red-50'
                        : 'bg-transparent')
                    }
                  >
                    <td className="py-1.5 font-medium text-slate-800">{l.nome}</td>
                    <td className="text-slate-700">{l.funcao || '—'}</td>
                    <td className="text-slate-700">
                      {l.empresa || '—'}
                      {l.empresaTipo && (
                        <span className="ml-1 text-[10px] uppercase text-slate-500">
                          ({l.empresaTipo})
                        </span>
                      )}
                    </td>
                    <td className="text-slate-700">{l.obra || '—'}</td>
                    <td className="text-slate-700">
                      {l.aso ? ROTULO_TIPO_ASO[l.aso.tipo] || l.aso.tipo : '—'}
                    </td>
                    <td className="text-slate-700">{l.aso ? dataBR(l.aso.dataEmissao) : '—'}</td>
                    <td className="text-slate-700">
                      {l.validade ? dataBR(l.validade) : 'Conforme PCMSO'}
                      {l.validadeCalculada && (
                        <span className="ml-1 text-[10px] text-slate-500">(calculada)</span>
                      )}
                    </td>
                    <td>
                      <span
                        className={
                          'inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ' +
                          CLS_STATUS[l.status]
                        }
                      >
                        {l.status === 'vencido' && l.dias !== null
                          ? `Vencido há ${-l.dias}d`
                          : l.status.startsWith('vence_')
                            ? `Vence em ${l.dias}d`
                            : ROTULO_STATUS[l.status]}
                      </span>
                    </td>
                    <td>
                      {l.aso ? (
                        <span
                          className={
                            'rounded-full px-2 py-0.5 text-[11px] font-semibold ' +
                            (l.aso.resultado === 'apto'
                              ? 'bg-green-100 text-green-800'
                              : l.aso.resultado === 'inapto'
                                ? 'bg-red-100 text-red-800'
                                : 'bg-amber-100 text-amber-800')
                          }
                        >
                          {ROTULO_RESULTADO[l.aso.resultado] || l.aso.resultado}
                        </span>
                      ) : (
                        <span className="text-[11px] font-semibold text-red-700">
                          Sem ASO registrado
                        </span>
                      )}
                    </td>
                    <td className="text-[11px] text-slate-600">
                      {l.aso
                        ? APTIDOES.map(({ campo, rotulo }) =>
                            l.aptidoes[campo] === false ? `${rotulo}: inapto` : null,
                          )
                            .filter(Boolean)
                            .join(' · ') || 'Todas aptas'
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CartaoEquip>

      <div className="space-y-1 text-[11px] text-slate-500">
        <p>
          Validade = campo “validade” do ASO quando informado; sem ele, calculada pela periodicidade
          padrão do tipo (admissional/periódico: 12 meses) —{' '}
          <strong>periodicidade a validar com o responsável técnico</strong>. Retorno ao trabalho,
          mudança de risco e demissional não têm cálculo automático (validade conforme PCMSO).
        </p>
        <p>
          Lista considera somente colaboradores com situação “Ativo”. Nenhum dado clínico (CID,
          laudo) é exibido nesta tela — apenas aptidão e datas.
        </p>
      </div>
    </div>
  )
}

function Contador({ titulo, valor, cls }: { titulo: string; valor: number | string; cls: string }) {
  return (
    <div className={'rounded-xl border border-slate-200 p-3 shadow-sm ' + cls}>
      <p className="text-[11px] font-semibold uppercase tracking-wide opacity-80">{titulo}</p>
      <p className="text-2xl font-bold leading-tight">{valor}</p>
    </div>
  )
}

// ---------------- montagem das linhas (colaborador + último ASO) ----------------
function montarLinhas(colabs: ColaboradorSst[], asos: Aso[]): LinhaAso[] {
  const ultimoPorColab = new Map<string, Aso>()
  for (const a of asos) {
    const id = typeof a.colaborador === 'object' ? a.colaborador?.id || '' : a.colaborador || ''
    if (!id) continue
    const atual = ultimoPorColab.get(id)
    if (!atual || (a.dataEmissao || '') >= (atual.dataEmissao || '')) ultimoPorColab.set(id, a)
  }

  return colabs
    .filter((c) => c.situacao === 'Ativo')
    .map((c) => {
      const funcao = typeof c.funcao === 'object' ? c.funcao?.nome || '' : c.funcao || ''
      const empresa =
        typeof c.empresa === 'object' ? c.empresa?.nome || '' : (c.empresa as string) || ''
      const empresaTipo =
        typeof c.empresa === 'object' ? (c.empresa as { tipo?: string })?.tipo || '' : ''
      const obraObj = typeof c.obra === 'object' ? c.obra : c.expand?.obra || null
      const aso = ultimoPorColab.get(c.id) || null

      let validade: string | null = null
      let validadeCalculada = false
      if (aso) {
        const expl = aso.validade?.slice(0, 10) || ''
        if (expl) {
          validade = expl
        } else {
          const meses = PERIODICIDADE_MESES[aso.tipo]
          if (meses && aso.dataEmissao) {
            const d = new Date(aso.dataEmissao.slice(0, 10) + 'T00:00:00')
            if (!Number.isNaN(d.getTime())) {
              d.setMonth(d.getMonth() + meses)
              validade = d.toISOString().slice(0, 10)
              validadeCalculada = true
            }
          }
        }
      }
      const dias = validade ? diasRestantes(validade) : null

      return {
        colabId: c.id,
        nome: c.nome,
        funcao,
        empresa,
        empresaTipo,
        obraId: typeof c.obra === 'object' ? c.obra?.id || '' : (c.obra as string) || '',
        obra: obraObj?.nome || '',
        aso,
        validade,
        validadeCalculada,
        dias,
        status: statusDe(dias, !!aso),
        aptidoes: aso ? parseAptidoes(aso) : {},
      }
    })
}
