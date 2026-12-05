// Painel de alertas do módulo de inconsistências (Fase 1, módulo 2.8) — topo da página Terceirizados.
// Exibe severidade (erro/atenção), motivo, obra/empreiteiro/contrato e permite registrar
// o tratamento de cada alerta (resolvido/justificado/ignorado com motivo).
import { useCallback, useEffect, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { useToast } from '@/hooks/use-toast'
import {
  listarEmpreiteiros,
  listarContratos,
  listarFvs,
  listarMedicoesTerc,
  listarItensContrato,
  listarItensMedicaoTerc,
  listarDocumentos,
} from '@/services/terceirizados'
import type { Contrato, DocumentoEmpreiteiro, Empreiteiro } from '@/types/terceirizados'
import { alertasDoSistema, type AlertaInconsistencia } from '@/utils/regrasTerceirizados'

const CHAVE_TRATAMENTOS = 'terceirizados_tratamentos_alertas'

export type TipoTratamento = 'resolvido' | 'justificado' | 'ignorado'

interface Tratamento {
  tipo: TipoTratamento
  motivo: string
  quando: string
}

function chaveDoAlerta(a: AlertaInconsistencia): string {
  return `${a.nivel}|${a.mensagem}`
}

function carregarTratamentos(): Record<string, Tratamento> {
  try {
    return JSON.parse(localStorage.getItem(CHAVE_TRATAMENTOS) || '{}') as Record<string, Tratamento>
  } catch {
    return {}
  }
}

/** Resolve obra/contrato/empreiteiro citados na mensagem do alerta. */
function contextoDoAlerta(
  mensagem: string,
  contratos: Contrato[],
  empreiteiros: Empreiteiro[],
): { contrato?: string; empreiteiro?: string } {
  const c = contratos.find((x) => mensagem.includes(x.numero))
  const e = empreiteiros.find((x) => mensagem.includes(x.nome_razao))
  return { contrato: c?.numero, empreiteiro: e?.nome_razao }
}

const ROTULO_TRATAMENTO: Record<TipoTratamento, string> = {
  resolvido: 'Resolvido',
  justificado: 'Justificado',
  ignorado: 'Ignorado',
}

const CORES_TRATAMENTO: Record<TipoTratamento, string> = {
  resolvido: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  justificado: 'bg-blue-100 text-blue-800 border-blue-300',
  ignorado: 'bg-slate-100 text-slate-600 border-slate-300',
}

export default function PainelAlertas({ chave }: { chave: number }) {
  const { toast } = useToast()
  const [carregando, setCarregando] = useState(true)
  const [alertas, setAlertas] = useState<AlertaInconsistencia[]>([])
  const [tratamentos, setTratamentos] = useState<Record<string, Tratamento>>({})
  const [contexto, setContexto] = useState<{
    contratos: Contrato[]
    empreiteiros: Empreiteiro[]
  }>({ contratos: [], empreiteiros: [] })
  const [alvo, setAlvo] = useState<AlertaInconsistencia | null>(null)
  const [motivo, setMotivo] = useState('')
  const [aberto, setAberto] = useState(false)

  const carregar = useCallback(async () => {
    setCarregando(true)
    try {
      const [empreiteiros, contratos] = await Promise.all([listarEmpreiteiros(), listarContratos()])
      const paresDocs = await Promise.all(
        empreiteiros.map(
          async (e): Promise<[string, DocumentoEmpreiteiro[]]> => [
            e.id,
            await listarDocumentos(e.id),
          ],
        ),
      )
      const documentosPorEmpreiteiro = Object.fromEntries(paresDocs)

      const [fvs, medicoes] = await Promise.all([listarFvs(), listarMedicoesTerc()])
      const itensContrato = (
        await Promise.all(contratos.map((c) => listarItensContrato(c.id)))
      ).flat()
      const itensMedidos = (
        await Promise.all(medicoes.map((m) => listarItensMedicaoTerc(m.id)))
      ).flat()

      const lista = alertasDoSistema({
        empreiteiros,
        documentosPorEmpreiteiro,
        contratos,
        fvs,
        medicoes,
        itensMedidos,
        itensContrato,
      })
      setContexto({ contratos, empreiteiros })
      setAlertas(lista)
    } catch {
      toast({
        title: 'Não foi possível carregar os alertas',
        description: 'Verifique a conexão e recarregue a página.',
        variant: 'destructive',
      })
    } finally {
      setCarregando(false)
    }
  }, [toast])

  useEffect(() => {
    carregar()
  }, [carregar, chave])

  useEffect(() => {
    setTratamentos(carregarTratamentos())
  }, [])

  function registrarTratamento(tipo: TipoTratamento) {
    if (!alvo) return
    if (tipo !== 'resolvido' && motivo.trim() === '') {
      toast({
        title: 'Informe o motivo para justificar ou ignorar o alerta.',
        variant: 'destructive',
      })
      return
    }
    const novo = { ...tratamentos }
    novo[chaveDoAlerta(alvo)] = {
      tipo,
      motivo: motivo.trim(),
      quando: new Date().toISOString(),
    }
    setTratamentos(novo)
    localStorage.setItem(CHAVE_TRATAMENTOS, JSON.stringify(novo))
    setAberto(false)
    setAlvo(null)
    setMotivo('')
  }

  const erros = alertas.filter((a) => a.nivel === 'erro')
  const atencaos = alertas.filter((a) => a.nivel === 'atencao')

  return (
    <section
      aria-labelledby="titulo-alertas-terc"
      className="rounded-lg border border-slate-200 bg-white/95 p-4 shadow-sm"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="titulo-alertas-terc" className="text-base font-semibold text-slate-900">
          Painel de alertas
          <span className="ml-2 text-sm font-normal text-slate-600">
            {alertas.length === 0
              ? '— nenhuma inconsistência encontrada'
              : `— ${erros.length} erro(s) e ${atencaos.length} atenção`}
          </span>
        </h2>
      </div>

      {carregando ? (
        <div className="space-y-2">
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="h-5 w-1/2" />
        </div>
      ) : alertas.length === 0 ? (
        <p className="text-sm text-slate-600">
          Tudo em ordem: sem documentos vencidos, sem acumulado acima do contratado e sem medição
          sem FVS aprovada.
        </p>
      ) : (
        <ul className="space-y-2">
          {alertas.map((a) => {
            const k = chaveDoAlerta(a)
            const tr = tratamentos[k]
            const ctx = contextoDoAlerta(a.mensagem, contexto.contratos, contexto.empreiteiros)
            return (
              <li
                key={k}
                className="flex flex-wrap items-start justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      variant="outline"
                      className={
                        a.nivel === 'erro'
                          ? 'bg-red-100 text-red-800 border-red-300'
                          : 'bg-amber-100 text-amber-900 border-amber-300'
                      }
                    >
                      {a.nivel === 'erro' ? 'Erro' : 'Atenção'}
                    </Badge>
                    {ctx.empreiteiro && (
                      <Badge variant="outline" className="bg-white text-slate-700 border-slate-300">
                        Empreiteiro: {ctx.empreiteiro}
                      </Badge>
                    )}
                    {ctx.contrato && (
                      <Badge variant="outline" className="bg-white text-slate-700 border-slate-300">
                        Contrato: {ctx.contrato}
                      </Badge>
                    )}
                    {tr && (
                      <Badge variant="outline" className={CORES_TRATAMENTO[tr.tipo]}>
                        {ROTULO_TRATAMENTO[tr.tipo]}
                        {tr.motivo ? `: ${tr.motivo}` : ''}
                      </Badge>
                    )}
                  </div>
                  <p
                    className={
                      tr?.tipo === 'ignorado' || tr?.tipo === 'resolvido'
                        ? 'mt-1 text-sm text-slate-500 line-through decoration-slate-400'
                        : 'mt-1 text-sm text-slate-800'
                    }
                  >
                    {a.mensagem}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setAlvo(a)
                    setMotivo(tr?.motivo || '')
                    setAberto(true)
                  }}
                >
                  {tr ? 'Editar tratamento' : 'Registrar tratamento'}
                </Button>
              </li>
            )
          })}
        </ul>
      )}

      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Registrar tratamento do alerta</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-slate-700">{alvo?.mensagem}</p>
            <div>
              <label htmlFor="tratamento-motivo" className="text-sm font-medium text-slate-800">
                Motivo {alvo && '(obrigatório para justificado/ignorado)'}
              </label>
              <textarea
                id="tratamento-motivo"
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2196d3]"
                rows={3}
              />
            </div>
          </div>
          <DialogFooter className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setAberto(false)}>
              Cancelar
            </Button>
            <Button
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
              onClick={() => registrarTratamento('resolvido')}
            >
              Marcar resolvido
            </Button>
            <Button
              className="bg-blue-600 hover:bg-blue-700 text-white"
              onClick={() => registrarTratamento('justificado')}
            >
              Justificar
            </Button>
            <Button
              variant="outline"
              className="border-slate-400"
              onClick={() => registrarTratamento('ignorado')}
            >
              Ignorar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  )
}
