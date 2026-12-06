// Aba RTNC — Relatório Técnico de Não Conformidade: filtros, dados editáveis,
// relatório impresso (sem arte de fundo) e registro de emissão em qual_rtnc_emissoes.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from '@/hooks/use-toast'
import {
  CartaoEquip,
  Rotulo,
  inputCls,
  Vazio,
  dataBR,
  dataHoraBR,
} from '@/components/equipamentos/uiEquip'
import {
  AZUL_QUAL,
  VERMELHO_NC,
  VERDE_LIB,
  AMBAR_PEND,
  FaixaQual,
  BadgeCriticidade,
  SeloReincidente,
  Carregando,
} from '@/components/qualidade/uiQual'
import { CabecalhoImpressao } from '@/components/CabecalhoImpressao'
import {
  listarRnc,
  registrarEmissao,
  listarEmissoes,
  gutDe,
  urlArquivoDe,
  dataBR as dataBRQ,
  dataHoraBR as dataHoraBRQ,
} from '@/services/qualidade'
import { listarObrasQual } from '@/services/qualidade'
import type { EmissaoRtnc, Rnc, RtncDados } from '@/types/qualidade'

function hojeISO() {
  return new Date().toISOString().slice(0, 10)
}

function NivelInspecao({ valor, aoTrocar }: { valor: string; aoTrocar: (v: string) => void }) {
  return (
    <div>
      <Rotulo htmlFor="rtnc-nivel">Nível de inspeção</Rotulo>
      <select
        id="rtnc-nivel"
        className={inputCls}
        value={valor}
        onChange={(e) => aoTrocar(e.target.value)}
      >
        <option>Nível I — visual</option>
        <option>Nível II — simples conferência</option>
        <option>Nível III — medição instrumental</option>
        <option>Nível IV — ensaio/laudo</option>
      </select>
    </div>
  )
}

export default function AbaRtnc() {
  const [rncs, setRncs] = useState<Rnc[]>([])
  const [emissoes, setEmissoes] = useState<EmissaoRtnc[]>([])
  const [obras, setObras] = useState<{ id: string; nome: string }[]>([])
  const [obraFiltro, setObraFiltro] = useState('')
  const [de, setDe] = useState('')
  const [ate, setAte] = useState('')
  const [marcadas, setMarcadas] = useState<string[]>([])
  const [dados, setDados] = useState<RtncDados>({
    diligencia_inicio: hojeISO(),
    diligencia_fim: hojeISO(),
    objeto_inspecao: '',
    localizacao: '',
    descricao_tecnica: '',
    nivel_inspecao: 'Nível III — medição instrumental',
    info_solicitadas: '',
    info_obtidas: '',
    assinatura_rt: '',
  })
  const [carregando, setCarregando] = useState(true)
  const [registrando, setRegistrando] = useState(false)

  const recarregar = useCallback(async () => {
    const [rs, es] = await Promise.all([listarRnc(), listarEmissoes()])
    setRncs(rs)
    setEmissoes(es)
  }, [])

  useEffect(() => {
    Promise.all([listarRnc(), listarEmissoes(), listarObrasQual()])
      .then(([rs, es, os]) => {
        setRncs(rs)
        setEmissoes(es)
        setObras(os.map((o) => ({ id: o.id, nome: o.nome })))
      })
      .finally(() => setCarregando(false))
  }, [])

  const lista = useMemo(() => {
    return rncs.filter((r) => {
      const obraCasa = !obraFiltro || r.obra === obraFiltro
      const dataRef = r.created || ''
      const dataCasa = (!de || dataRef.slice(0, 10) >= de) && (!ate || dataRef.slice(0, 10) <= ate)
      return obraCasa && dataCasa
    })
  }, [rncs, obraFiltro, de, ate])

  const selecionadas = useMemo(
    () => lista.filter((r) => marcadas.includes(r.id)).sort((a, b) => gutDe(b) - gutDe(a)),
    [lista, marcadas],
  )

  const alternar = (id: string) =>
    setMarcadas((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id]))

  const registrar = async () => {
    if (selecionadas.length === 0) {
      toast({ title: 'Marque ao menos uma RNC para o relatório.', variant: 'destructive' })
      return
    }
    setRegistrando(true)
    try {
      await registrarEmissao(
        obraFiltro,
        selecionadas.map((r) => r.id),
        dados,
      )
      await recarregar()
      toast({
        title: 'Emissão registrada',
        description:
          dataHoraBR(new Date().toISOString()) + ' · ' + selecionadas.length + ' RNC(s).',
      })
    } catch (err) {
      toast({
        title: 'Erro ao registrar emissão',
        description: String((err as Error).message),
        variant: 'destructive',
      })
    } finally {
      setRegistrando(false)
    }
  }

  const imprimir = () => {
    if (selecionadas.length === 0) {
      toast({ title: 'Marque ao menos uma RNC para o relatório.', variant: 'destructive' })
      return
    }
    window.print()
  }

  if (carregando) return <Carregando />

  return (
    <div className="space-y-4">
      {/* ------------------------------------------------------ filtros e dados */}
      <CartaoEquip className="p-0">
        <FaixaQual>
          <h3 className="text-sm font-bold uppercase tracking-wide">
            Filtros e dados da diligência
          </h3>
        </FaixaQual>
        <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-3">
          <div>
            <Rotulo htmlFor="rtnc-obra">Obra</Rotulo>
            <select
              id="rtnc-obra"
              className={inputCls}
              value={obraFiltro}
              onChange={(e) => {
                setObraFiltro(e.target.value)
                setMarcadas([])
              }}
            >
              <option value="">Todas</option>
              {obras.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.nome}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Rotulo htmlFor="rtnc-de">Período — de</Rotulo>
            <input
              id="rtnc-de"
              type="date"
              className={inputCls}
              value={de}
              onChange={(e) => setDe(e.target.value)}
            />
          </div>
          <div>
            <Rotulo htmlFor="rtnc-ate">até</Rotulo>
            <input
              id="rtnc-ate"
              type="date"
              className={inputCls}
              value={ate}
              onChange={(e) => setAte(e.target.value)}
            />
          </div>
          <div>
            <Rotulo htmlFor="rtnc-dini">Diligência — início</Rotulo>
            <input
              id="rtnc-dini"
              type="date"
              className={inputCls}
              value={dados.diligencia_inicio || ''}
              onChange={(e) => setDados((d) => ({ ...d, diligencia_inicio: e.target.value }))}
            />
          </div>
          <div>
            <Rotulo htmlFor="rtnc-dfim">Diligência — fim</Rotulo>
            <input
              id="rtnc-dfim"
              type="date"
              className={inputCls}
              value={dados.diligencia_fim || ''}
              onChange={(e) => setDados((d) => ({ ...d, diligencia_fim: e.target.value }))}
            />
          </div>
          <NivelInspecao
            valor={dados.nivel_inspecao || ''}
            aoTrocar={(v) => setDados((d) => ({ ...d, nivel_inspecao: v }))}
          />
          <div className="sm:col-span-3">
            <Rotulo htmlFor="rtnc-obj">Objeto da inspeção</Rotulo>
            <input
              id="rtnc-obj"
              className={inputCls}
              value={dados.objeto_inspecao || ''}
              onChange={(e) => setDados((d) => ({ ...d, objeto_inspecao: e.target.value }))}
            />
          </div>
          <div className="sm:col-span-3">
            <Rotulo htmlFor="rtnc-loc">Localização</Rotulo>
            <input
              id="rtnc-loc"
              className={inputCls}
              value={dados.localizacao || ''}
              onChange={(e) => setDados((d) => ({ ...d, localizacao: e.target.value }))}
            />
          </div>
          <div className="sm:col-span-3">
            <Rotulo htmlFor="rtnc-desc">Descrição técnica</Rotulo>
            <textarea
              id="rtnc-desc"
              rows={3}
              className={inputCls}
              value={dados.descricao_tecnica || ''}
              onChange={(e) => setDados((d) => ({ ...d, descricao_tecnica: e.target.value }))}
            />
          </div>
          <div>
            <Rotulo htmlFor="rtnc-sol">Informações solicitadas</Rotulo>
            <textarea
              id="rtnc-sol"
              rows={2}
              className={inputCls}
              value={dados.info_solicitadas || ''}
              onChange={(e) => setDados((d) => ({ ...d, info_solicitadas: e.target.value }))}
            />
          </div>
          <div>
            <Rotulo htmlFor="rtnc-obt">Informações obtidas</Rotulo>
            <textarea
              id="rtnc-obt"
              rows={2}
              className={inputCls}
              value={dados.info_obtidas || ''}
              onChange={(e) => setDados((d) => ({ ...d, info_obtidas: e.target.value }))}
            />
          </div>
          <div>
            <Rotulo htmlFor="rtnc-rt">RT — assinatura (nome)</Rotulo>
            <input
              id="rtnc-rt"
              className={inputCls}
              value={dados.assinatura_rt || ''}
              onChange={(e) => setDados((d) => ({ ...d, assinatura_rt: e.target.value }))}
            />
          </div>
        </div>
      </CartaoEquip>

      {/* ------------------------------------------------------ seleção de RNCs */}
      <CartaoEquip className="p-0">
        <FaixaQual>
          <h3 className="text-sm font-bold uppercase tracking-wide">
            RNCs do período ({lista.length})
          </h3>
          <span className="text-xs text-white/80">
            {marcadas.length} marcada(s) para o relatório
          </span>
        </FaixaQual>
        {lista.length === 0 ? (
          <Vazio>Nenhuma RNC no filtro atual.</Vazio>
        ) : (
          <ul className="divide-y divide-slate-100">
            {lista.map((r) => (
              <li key={r.id}>
                <label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 hover:bg-slate-50">
                  <input
                    type="checkbox"
                    className="h-5 w-5"
                    checked={marcadas.includes(r.id)}
                    onChange={() => alternar(r.id)}
                    aria-label={'Marcar ' + r.numero + ' para o relatório'}
                  />
                  <span className="flex-1 text-sm">
                    <span className="font-bold" style={{ color: AZUL_QUAL }}>
                      {r.numero}
                    </span>{' '}
                    {r.reincidente && <SeloReincidente />} <BadgeCriticidade c={r.criticidade} />{' '}
                    <span
                      className="rounded px-1.5 py-0.5 text-[11px] font-semibold text-white"
                      style={{
                        backgroundColor:
                          r.status === 'Encerrada'
                            ? '#475569'
                            : r.status === 'Aberta'
                              ? VERMELHO_NC
                              : AMBAR_PEND,
                      }}
                    >
                      {r.status}
                    </span>
                    <span className="block text-xs text-slate-500">
                      GUT {gutDe(r)} · prazo {dataBRQ(r.prazo)} · {r.expand?.obra?.nome || '—'}
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap gap-2 border-t border-slate-100 p-3">
          <button
            type="button"
            onClick={imprimir}
            className="min-h-11 rounded-md px-4 text-sm font-bold text-white"
            style={{ backgroundColor: AZUL_QUAL }}
          >
            🖨 Baixar PDF (impressão)
          </button>
          <button
            type="button"
            disabled={registrando}
            onClick={registrar}
            className="min-h-11 rounded-md px-4 text-sm font-bold text-white disabled:opacity-50"
            style={{ backgroundColor: VERDE_LIB }}
          >
            {registrando ? 'Registrando…' : 'Registrar emissão'}
          </button>
        </div>
      </CartaoEquip>

      {/* ------------------------------------------------------ emissões anteriores */}
      <CartaoEquip className="p-0">
        <FaixaQual>
          <h3 className="text-sm font-bold uppercase tracking-wide">
            Emissões registradas ({emissoes.length})
          </h3>
        </FaixaQual>
        {emissoes.length === 0 ? (
          <Vazio>Nenhuma emissão registrada ainda.</Vazio>
        ) : (
          <ul className="divide-y divide-slate-100 text-sm">
            {emissoes.map((e) => (
              <li key={e.id} className="px-3 py-2">
                <span className="font-semibold" style={{ color: AZUL_QUAL }}>
                  {dataHoraBRQ(e.data_emissao)}
                </span>{' '}
                — {e.rncs?.length || 0} RNC(s) · por {e.emitido_por || '—'} · obra {e.obra || '—'}
              </li>
            ))}
          </ul>
        )}
      </CartaoEquip>

      {/* ------------------------------------------------------ relatório impresso */}
      <div id="relatorio-rtnc" className="hidden print:block print-paginated bg-white text-black">
        <CabecalhoImpressao titulo="Relatório Técnico de Não Conformidade — RTNC" />
        <section className="mt-4 space-y-4">
          <h2 className="text-base font-bold" style={{ color: AZUL_QUAL }}>
            1. Identificação
          </h2>
          <table className="w-full border-collapse text-sm">
            <tbody>
              {(
                [
                  ['Obra', obras.find((o) => o.id === obraFiltro)?.nome || 'Todas as obras'],
                  [
                    'Período da diligência',
                    dataBRQ(dados.diligencia_inicio) + ' a ' + dataBRQ(dados.diligencia_fim),
                  ],
                  ['Objeto da inspeção', dados.objeto_inspecao || '—'],
                  ['Localização', dados.localizacao || '—'],
                  ['Nível de inspeção', dados.nivel_inspecao || '—'],
                ] as const
              ).map(([r, v]) => (
                <tr key={r} className="border border-slate-300">
                  <th className="border border-slate-300 bg-slate-100 px-2 py-1 text-left w-56">
                    {r}
                  </th>
                  <td className="border border-slate-300 px-2 py-1">{v}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <h2 className="text-base font-bold" style={{ color: AZUL_QUAL }}>
            2. Descrição técnica
          </h2>
          <p className="whitespace-pre-wrap text-sm">{dados.descricao_tecnica || '—'}</p>

          <h2 className="text-base font-bold" style={{ color: AZUL_QUAL }}>
            3. Lista de verificação das RNCs
          </h2>
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100">
                <th className="border border-slate-300 px-1 py-1">RNC</th>
                <th className="border border-slate-300 px-1 py-1">Obra</th>
                <th className="border border-slate-300 px-1 py-1">Serviço</th>
                <th className="border border-slate-300 px-1 py-1">Criticidade</th>
                <th className="border border-slate-300 px-1 py-1">GUT</th>
                <th className="border border-slate-300 px-1 py-1">Prazo</th>
                <th className="border border-slate-300 px-1 py-1">Status</th>
              </tr>
            </thead>
            <tbody>
              {selecionadas.map((r) => (
                <tr key={r.id}>
                  <td className="border border-slate-300 px-1 py-1 font-bold">{r.numero}</td>
                  <td className="border border-slate-300 px-1 py-1">
                    {r.expand?.obra?.nome || '—'}
                  </td>
                  <td className="border border-slate-300 px-1 py-1">{r.servico || '—'}</td>
                  <td className="border border-slate-300 px-1 py-1">{r.criticidade}</td>
                  <td className="border border-slate-300 px-1 py-1">{gutDe(r)}</td>
                  <td className="border border-slate-300 px-1 py-1">{dataBRQ(r.prazo)}</td>
                  <td className="border border-slate-300 px-1 py-1">{r.status}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <h2 className="text-base font-bold" style={{ color: AZUL_QUAL }}>
            4. Relatório fotográfico
          </h2>
          {selecionadas.every((r) => (r.fotos || []).length === 0) ? (
            <p className="text-sm">Sem fotos anexadas às RNCs selecionadas.</p>
          ) : (
            selecionadas.map((r) =>
              (r.fotos || []).length === 0 ? null : (
                <div key={r.id} className="mb-4">
                  <p className="text-sm font-bold">{r.numero}</p>
                  <div className="grid grid-cols-2 gap-2">
                    {(r.fotos || []).map((f, i) => (
                      <figure key={i} className="border border-slate-300 p-1">
                        <img
                          src={urlArquivoDe({ collectionId: r.collectionId, id: r.id }, f)}
                          alt={'Foto ' + (i + 1) + ' — ' + r.numero}
                          className="h-40 w-full object-cover"
                        />
                        <figcaption className="text-[11px]">
                          Foto {i + 1} — {r.numero}
                        </figcaption>
                      </figure>
                    ))}
                  </div>
                </div>
              ),
            )
          )}

          <h2 className="text-base font-bold" style={{ color: AZUL_QUAL }}>
            5. Prioridade (ordenada por GUT)
          </h2>
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100">
                <th className="border border-slate-300 px-1 py-1">#</th>
                <th className="border border-slate-300 px-1 py-1">RNC</th>
                <th className="border border-slate-300 px-1 py-1">G</th>
                <th className="border border-slate-300 px-1 py-1">U</th>
                <th className="border border-slate-300 px-1 py-1">T</th>
                <th className="border border-slate-300 px-1 py-1">G×U×T</th>
                <th className="border border-slate-300 px-1 py-1">Criticidade</th>
              </tr>
            </thead>
            <tbody>
              {selecionadas.map((r, i) => (
                <tr key={r.id}>
                  <td className="border border-slate-300 px-1 py-1">{i + 1}</td>
                  <td className="border border-slate-300 px-1 py-1 font-bold">{r.numero}</td>
                  <td className="border border-slate-300 px-1 py-1">{r.gut_g}</td>
                  <td className="border border-slate-300 px-1 py-1">{r.gut_u}</td>
                  <td className="border border-slate-300 px-1 py-1">{r.gut_t}</td>
                  <td className="border border-slate-300 px-1 py-1 font-bold">{gutDe(r)}</td>
                  <td className="border border-slate-300 px-1 py-1">{r.criticidade}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <h2 className="text-base font-bold" style={{ color: AZUL_QUAL }}>
            6. Informações
          </h2>
          <p className="text-sm">
            <strong>Solicitadas:</strong> {dados.info_solicitadas || '—'}
          </p>
          <p className="text-sm">
            <strong>Obtidas:</strong> {dados.info_obtidas || '—'}
          </p>

          <div className="mt-10 border-t border-slate-400 pt-2 text-center text-sm">
            {dados.assinatura_rt || '________________________________________'}
            <br />
            <span className="text-xs">Responsável Técnico — RT</span>
          </div>
          <p className="mt-4 text-[10px] text-slate-500">
            Emitido em {dataHoraBR(new Date().toISOString())} · Planner Engenharia
          </p>
        </section>
      </div>

      {/* histórico de emissões recentes (fora da impressão) */}
      <p className="hidden print:block text-[10px]">
        {emissoes.length > 0 && 'Última emissão: ' + dataHoraBRQ(emissoes[0].data_emissao)}
      </p>
    </div>
  )
}
