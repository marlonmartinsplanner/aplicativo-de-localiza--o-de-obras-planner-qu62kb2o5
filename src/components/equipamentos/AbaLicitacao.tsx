// Sub-aba Licitação (Fase 2) — relação de equipamentos disponíveis para instruir a
// habilitação técnica em licitações (Lei 14.133/2021, art. 67, III), com filtro por
// tipo/classe/disponibilidade e exportação CSV.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from '@/hooks/use-toast'
import { Button } from '@/components/ui/button'
import {
  CartaoEquip,
  Rotulo,
  Carregando,
  Vazio,
  BadgeStatusEquip,
  dataBR,
  baixarCsv,
} from './uiEquip'
import { listarAtivos, listarDocumentosAtivos, hojeISO } from '@/services/equipamentos'
import { relacaoLicitacao, csvLicitacao } from '@/utils/regrasGestaoKpi'
import type { LinhaLicitacao } from '@/utils/regrasGestaoKpi'
import type { Ativo } from '@/types/equipamentos'

const CLASSES = ['B', 'C', 'D'] as const
const TIPOS = ['Próprio', 'Locado'] as const

export function AbaLicitacao() {
  const [carregando, setCarregando] = useState(true)
  const [ativos, setAtivos] = useState<Ativo[]>([])
  const [documentos, setDocumentos] = useState<import('@/types/equipamentos').DocumentoAtivo[]>([])
  const [classeFiltro, setClasseFiltro] = useState('')
  const [tipoFiltro, setTipoFiltro] = useState('')
  const [disponivelHoje, setDisponivelHoje] = useState(true)

  const recarregar = useCallback(async () => {
    setCarregando(true)
    try {
      const [a, d] = await Promise.all([listarAtivos(), listarDocumentosAtivos()])
      setAtivos(a)
      setDocumentos(d)
    } catch (e) {
      toast({
        title: 'Erro ao carregar ativos.',
        description: (e as Error).message,
        variant: 'destructive',
      })
    } finally {
      setCarregando(false)
    }
  }, [])

  useEffect(() => {
    recarregar()
  }, [recarregar])

  const linhas: LinhaLicitacao[] = useMemo(
    () =>
      relacaoLicitacao(ativos, documentos, {
        classe: classeFiltro || undefined,
        tipo: tipoFiltro || undefined,
        disponivelNaData: disponivelHoje,
      }),
    [ativos, documentos, classeFiltro, tipoFiltro, disponivelHoje],
  )

  const exportarCsv = useCallback(() => {
    if (linhas.length === 0) return
    baixarCsv(`relacao-licitacao-${hojeISO()}.csv`, csvLicitacao(linhas))
  }, [linhas])

  if (carregando) return <Carregando />

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Relação de equipamentos para instruir a habilitação técnica em licitações — Lei 14.133/2021,
        art. 67, III (disponibilidade de adequados meios de execução). Inclui documentos do ativo
        (CRLV, ART etc.) com validade quando houver.
      </p>

      <CartaoEquip>
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <Rotulo htmlFor="lic-classe">Classe</Rotulo>
            <select
              id="lic-classe"
              className="h-10 w-36 rounded-md border border-slate-300 bg-white px-3 text-sm"
              value={classeFiltro}
              onChange={(e) => setClasseFiltro(e.target.value)}
            >
              <option value="">Todas</option>
              {CLASSES.map((c) => (
                <option key={c} value={c}>
                  Classe {c}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Rotulo htmlFor="lic-tipo">Tipo</Rotulo>
            <select
              id="lic-tipo"
              className="h-10 w-40 rounded-md border border-slate-300 bg-white px-3 text-sm"
              value={tipoFiltro}
              onChange={(e) => setTipoFiltro(e.target.value)}
            >
              <option value="">Todos</option>
              {TIPOS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end pb-1">
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={disponivelHoje}
                onChange={(e) => setDisponivelHoje(e.target.checked)}
              />
              Somente disponíveis na data ({dataBR(hojeISO())})
            </label>
          </div>
          <Button
            variant="outline"
            className="min-h-11"
            onClick={exportarCsv}
            disabled={!linhas.length}
          >
            Exportar CSV
          </Button>
        </div>
      </CartaoEquip>

      {linhas.length === 0 ? (
        <Vazio>
          Nenhum equipamento no filtro atual — ajuste classe/tipo ou inclua equipamentos
          indisponíveis.
        </Vazio>
      ) : (
        <>
          <p className="text-sm text-slate-700">
            {linhas.length} {linhas.length === 1 ? 'equipamento' : 'equipamentos'} na relação.
          </p>
          <div className="grid gap-3 md:grid-cols-2">
            {linhas.map((l) => (
              <CartaoEquip key={l.ativoId}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs text-slate-500">{l.codigo}</span>
                  <BadgeStatusEquip status={l.estado} />
                </div>
                <p className="mt-1 font-medium text-slate-900">{l.descricao}</p>
                <p className="text-sm text-slate-600">
                  {l.classe ? `Classe ${l.classe}` : ''}
                  {l.categoria ? ` · ${l.categoria}` : ''}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {[
                    l.marca,
                    l.modelo,
                    l.ano ? `ano ${l.ano}` : '',
                    l.placa ? `placa ${l.placa}` : '',
                  ]
                    .filter(Boolean)
                    .join(' · ') || '—'}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Documentos: {l.documentos.length ? l.documentos.join(' · ') : 'nenhum anexado'}
                </p>
              </CartaoEquip>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
