import { useEffect, useMemo, useState } from 'react'
import { Navbar } from '../components/Navbar'
import { ArteFundoPlanner } from '../components/ArteFundoPlanner'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { usePerfis } from '../hooks/usePerfis'
import { listarObras } from '../services/obras'
import type { Obra } from '../types'
import type {
  Dds,
  Apr,
  Ocorrencia,
  Acidente,
  Epi,
  Rdo,
  RotinaPrazo,
  AtividadeCritica,
} from '../types/rotina'
import {
  listarDds,
  listarAprs,
  listarRdos,
  listarOcorrencias,
  listarAcidentes,
  listarRotinas,
  listarEpis,
} from '../services/rotina'
import {
  motorDePrazos,
  bloqueiosDeFrente,
  alertasEpi,
  ddsDoDia,
  diasSemAcidente,
  visitasDoRdo,
} from '../utils/regrasRotina'
import { buscarConfigRdo, type FrenteComBloqueio } from './gestao/painelObra'
import PainelObra from './gestao/PainelObra'
import AbaRdo from './gestao/AbaRdo'
import AbaOcorrencias from './gestao/AbaOcorrencias'
import AbaIntegracao from './gestao/AbaIntegracao'

const SUB_ABAS = [
  { codigo: 'painel', nome: 'Painel da Obra' },
  { codigo: 'rdo', nome: 'RDO' },
  { codigo: 'ocorrencias', nome: 'Ocorrências' },
  { codigo: 'integracao', nome: 'Integração' },
] as const

type SubAba = (typeof SUB_ABAS)[number]['codigo']

export default function GestaoObra() {
  const { perfil, papel } = usePerfis()
  const [obras, setObras] = useState<Obra[]>([])
  const [obraId, setObraId] = useState('')
  const [subAba, setSubAba] = useState<SubAba>('painel')
  const [carregando, setCarregando] = useState(true)
  const [versao, setVersao] = useState(0) // incremento força recarga dos dados da obra

  // dados da obra em foco
  const [rotinas, setRotinas] = useState<RotinaPrazo[]>([])
  const [rdos, setRdos] = useState<Rdo[]>([])
  const [dds, setDds] = useState<Dds[]>([])
  const [aprs, setAprs] = useState<Apr[]>([])
  const [ocorrencias, setOcorrencias] = useState<Ocorrencia[]>([])
  const [acidentes, setAcidentes] = useState<Acidente[]>([])
  const [epis, setEpis] = useState<Epi[]>([])
  const [frentes, setFrentes] = useState<FrenteComBloqueio[]>([])

  useEffect(() => {
    listarObras().then((o) => {
      setObras(o)
      setObraId((atual) => atual || o[0]?.id || '')
    })
  }, [])

  useEffect(() => {
    if (!obraId) return
    let vivo = true
    setCarregando(true)
    Promise.all([
      listarRotinas(),
      listarRdos(obraId),
      listarDds(obraId),
      listarAprs(obraId),
      listarOcorrencias(obraId),
      listarAcidentes(obraId),
      listarEpis(obraId),
      buscarConfigRdo(obraId),
    ])
      .then(([r, rd, dd, ap, oc, ac, ep, cfg]) => {
        if (!vivo) return
        setRotinas(r)
        setRdos(rd)
        setDds(dd)
        setAprs(ap)
        setOcorrencias(oc)
        setAcidentes(ac)
        setEpis(ep)
        const frentesCfg = (cfg?.frentes || []).map((f) => ({
          nome: f.nome,
          atividade_critica: (f.atividade_critica || '') as AtividadeCritica | '',
        }))
        const alertas = alertasEpi(ep)
        const bloqueios = bloqueiosDeFrente(frentesCfg, ap, dd, alertas)
        setFrentes(
          frentesCfg.map((f, i) => {
            const b = bloqueios[i]
            return {
              nome: f.nome,
              atividade_critica: (f.atividade_critica || '') as AtividadeCritica | '',
              bloqueio: b
                ? {
                    tipo: b.semApr
                      ? ('sem_apr' as const)
                      : b.semDds
                        ? ('sem_dds' as const)
                        : b.semEpiAdequado
                          ? ('epi_inadequado' as const)
                          : null,
                    mensagem: b.motivo,
                  }
                : null,
            }
          }),
        )
      })
      .catch((e) => console.error('[GestaoObra] falha ao carregar obra', e))
      .finally(() => {
        if (vivo) setCarregando(false)
      })
    return () => {
      vivo = false
    }
  }, [obraId, versao])

  const obra = obras.find((o) => o.id === obraId)

  const contexto = useMemo(
    () => ({
      rdoHoje: rdos.find((r) => r.data.slice(0, 10) === new Date().toISOString().slice(0, 10)),
      rdoOntem: rdos[0],
      ddsHoje: ddsDoDia(dds),
      aprsDaObra: aprs,
      atividadesCriticasDoDia: frentes
        .map((f) => f.atividade_critica)
        .filter(Boolean) as AtividadeCritica[],
      ocorrenciasAbertas: ocorrencias.filter((o) => o.status !== 'Encerrada'),
      hoje: new Date(),
    }),
    [rdos, dds, aprs, frentes, ocorrencias],
  )

  const avaliacoes = useMemo(() => motorDePrazos(rotinas, contexto), [rotinas, contexto])
  const atrasadas = avaliacoes.filter((a) => a.emAtraso)

  const dsa = diasSemAcidente(acidentes)
  const ocorrenciasAbertas = ocorrencias.filter((o) => o.status !== 'Encerrada')
  const rncsAbertas = 0 // RNCs (não conformidades) — módulo de fase futura
  const ultimaVisita = visitasDoRdo(rdos[0])

  function recarregar() {
    setVersao((v) => v + 1)
  }

  if (carregando && !obra) {
    return (
      <div className="min-h-dvh text-slate-100">
        <ArteFundoPlanner />
        <Navbar />
        <div className="relative mx-auto max-w-7xl px-4 py-10">Carregando…</div>
      </div>
    )
  }

  return (
    <div className="min-h-dvh text-slate-100">
      <ArteFundoPlanner />
      <Navbar />
      <div className="relative mx-auto max-w-7xl px-4 pb-16 pt-6">
        <header className="mb-6">
          <h1 className="text-2xl font-bold text-white sm:text-3xl">Gestão de Obra</h1>
          <p className="mt-1 text-sm text-slate-300">
            FASE 1 — Rotina de Campo · Diretrizes 2026 ·{' '}
            {perfil ? 'Perfil: ' + perfil.papel : 'sem perfil atribuído'}
          </p>
        </header>

        {/* Seletor de obra */}
        <Card className="mb-6 border-slate-700 bg-slate-900/80">
          <CardContent className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center">
            <div className="text-sm font-medium text-slate-300 sm:w-40" id="lbl-obra">
              Obra em foco
            </div>
            <Select value={obraId} onValueChange={setObraId}>
              <SelectTrigger aria-labelledby="lbl-obra" className="w-full sm:w-80">
                <SelectValue placeholder="Selecione a obra" />
              </SelectTrigger>
              <SelectContent>
                {obras.map((o) => (
                  <SelectItem key={o.id} value={o.id}>
                    {o.codigo} — {o.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {atrasadas.length > 0 && (
              <Badge variant="destructive" className="sm:ml-auto">
                {atrasadas.length} rotina(s) em atraso
              </Badge>
            )}
          </CardContent>
        </Card>

        <Tabs value={subAba} onValueChange={(v) => setSubAba(v as SubAba)}>
          <TabsList className="mb-4 flex flex-wrap gap-1 bg-slate-900/80">
            {SUB_ABAS.map((s) => (
              <TabsTrigger
                key={s.codigo}
                value={s.codigo}
                className="data-[state=active]:bg-sky-900/50"
              >
                {s.nome}
              </TabsTrigger>
            ))}
          </TabsList>

          <TabsContent value="painel">
            <PainelObra
              obra={obra}
              papel={papel}
              avaliacoes={avaliacoes}
              ddsHoje={contexto.ddsHoje}
              aprs={aprs}
              diasSemAcidente={dsa}
              rncsAbertas={rncsAbertas}
              ocorrenciasAbertas={ocorrenciasAbertas}
              frentes={frentes}
              ultimaVisita={ultimaVisita[0] ?? null}
            />
          </TabsContent>
          <TabsContent value="rdo">
            <AbaRdo obraId={obraId} rdos={rdos} frentes={frentes} dds={dds} aoSalvar={recarregar} />
          </TabsContent>
          <TabsContent value="ocorrencias">
            <AbaOcorrencias obraId={obraId} ocorrencias={ocorrencias} aoSalvar={recarregar} />
          </TabsContent>
          <TabsContent value="integracao">
            <AbaIntegracao />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}
