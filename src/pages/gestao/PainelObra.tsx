import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { moeda } from '../../utils/terceirizados'
import type { AvaliacaoRotina } from '../../types/rotina'
import type { Obra } from '../../types'
import type { FrenteComBloqueio } from './painelObra'
import type { Apr, Ocorrencia, Dds } from '../../types/rotina'
import { dataBR } from '../../utils/terceirizados'

type Props = {
  obra?: Obra
  papel: string
  avaliacoes: AvaliacaoRotina[]
  ddsHoje: Dds | undefined
  aprs: Apr[]
  diasSemAcidente: number
  rncsAbertas: number
  ocorrenciasAbertas: Ocorrencia[]
  frentes: FrenteComBloqueio[]
  ultimaVisita: {
    data: string
    presentes: string
    orientacoes: string
    prazos: string
    encaminhada_diretoria?: boolean
  } | null
}

export default function PainelObra({
  obra,
  papel,
  avaliacoes,
  ddsHoje,
  aprs,
  diasSemAcidente,
  rncsAbertas,
  ocorrenciasAbertas,
  frentes,
  ultimaVisita,
}: Props) {
  const atrasadas = avaliacoes.filter((a) => a.emAtraso)
  const semApr = frentes.filter((f) => f.bloqueio?.tipo === 'sem_apr')
  const semDds = frentes.filter((f) => f.bloqueio?.tipo === 'sem_dds')
  const totalFrentes = frentes.length

  return (
    <div className="space-y-4">
      {/* Identificação */}
      <Card className="border-slate-700 bg-slate-900/80">
        <CardHeader className="pb-2">
          <CardTitle className="text-white">
            {obra ? obra.codigo + ' — ' + obra.nome : 'Selecione uma obra'}
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <p>
            <span className="text-slate-400">Município:</span>{' '}
            <span className="text-slate-100">{obra?.municipio || '—'}</span>
          </p>
          <p>
            <span className="text-slate-400">Região:</span>{' '}
            <span className="text-slate-100">{obra?.regiao || '—'}</span>
          </p>
          <p>
            <span className="text-slate-400">Situação:</span>{' '}
            <span className="text-slate-100">{obra?.situacao || '—'}</span>
          </p>
          <p>
            <span className="text-slate-400">Engenheiro:</span>{' '}
            <span className="text-slate-100">{obra?.expand?.engenheiro?.nome || '—'}</span>
          </p>
          <p>
            <span className="text-slate-400">% físico (avanço):</span>{' '}
            <span className="text-slate-100">{obra?.avanco != null ? obra.avanco + '%' : '—'}</span>
          </p>
          <p>
            <span className="text-slate-400">Valor do contrato:</span>{' '}
            <span className="text-slate-100">{obra?.custo ? moeda(obra.custo) : '—'}</span>
          </p>
          <p>
            <span className="text-slate-400">Seu papel:</span>{' '}
            <span className="text-slate-100">{papel}</span>
          </p>
        </CardContent>
      </Card>

      {/* KPIs */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi titulo="Dias sem acidente" valor={String(diasSemAcidente)} destaque="emerald" />
        <Kpi
          titulo="RNCs abertas"
          valor={String(rncsAbertas)}
          nota="placeholder — fase futura"
          destaque="slate"
        />
        <Kpi
          titulo="Ocorrências abertas"
          valor={String(ocorrenciasAbertas.length)}
          destaque={ocorrenciasAbertas.length ? 'amber' : 'slate'}
        />
        <Kpi
          titulo="Status SST"
          valor={atrasadas.length === 0 ? 'Regular' : 'Atenção'}
          nota={atrasadas.length ? atrasadas.length + ' rotina(s) em atraso' : 'sem pendências'}
          destaque={atrasadas.length ? 'amber' : 'emerald'}
        />
      </div>

      {/* Rotinas em atraso — motor de prazos */}
      <Card
        className={
          atrasadas.length ? 'border-red-800 bg-red-950/30' : 'border-slate-700 bg-slate-900/80'
        }
      >
        <CardHeader className="pb-2">
          <CardTitle className="text-white">
            Rotinas em atraso ({atrasadas.length}) — motor de prazos
          </CardTitle>
          <p className="text-sm text-slate-400">
            Prazos configuráveis em rotinas_prazo (não fixos no código).
          </p>
        </CardHeader>
        <CardContent className="space-y-2">
          {atrasadas.length === 0 && (
            <p className="text-sm text-emerald-300">Nenhuma rotina em atraso.</p>
          )}
          {atrasadas.map((a, i) => (
            <div key={i} className="rounded-md bg-slate-900/70 px-3 py-2 text-sm">
              <span className="font-medium text-white">{a.nome}</span>
              <span className="text-red-300"> · {a.detalhe}</span>
              <div className="mt-1 text-slate-300">
                <span className="text-slate-400">Responsável:</span> {a.responsavel}
                {' · '}
                <span className="text-slate-400">Ação exigida:</span> {a.acaoExigida}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* DDS / APR / Frentes */}
      <div className="grid gap-3 lg:grid-cols-2">
        <Card className="border-slate-700 bg-slate-900/80">
          <CardHeader className="pb-2">
            <CardTitle className="text-white">DDS do dia</CardTitle>
          </CardHeader>
          <CardContent className="text-sm">
            {ddsHoje ? (
              <div className="space-y-1">
                <Badge className="bg-emerald-900/50 text-emerald-200 border-emerald-700">
                  DDS registrado hoje
                </Badge>
                <p className="text-slate-300">
                  Tema: {ddsHoje.tema_expanded?.tema || ddsHoje.tema} · Conduzido por{' '}
                  {ddsHoje.condutor}
                </p>
              </div>
            ) : (
              <div className="space-y-1">
                <Badge className="bg-amber-900/50 text-amber-200 border-amber-700">
                  Sem DDS hoje
                </Badge>
                <p className="text-slate-300">
                  Frente com status "sem DDS" — registre na aba Segurança antes do início das
                  atividades.
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-slate-700 bg-slate-900/80">
          <CardHeader className="pb-2">
            <CardTitle className="text-white">APRs da obra</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-slate-300">
            {aprs.length === 0 && <p>Nenhuma APR registrada.</p>}
            {aprs.slice(0, 4).map((a) => (
              <p key={a.id}>
                {a.atividade_critica} —{' '}
                <Badge
                  variant="outline"
                  className={
                    'ml-1 ' +
                    (a.status === 'Aprovada'
                      ? 'border-emerald-700 text-emerald-300'
                      : 'border-amber-700 text-amber-300')
                  }
                >
                  {a.status}
                </Badge>
              </p>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Frentes e bloqueios */}
      <Card className="border-slate-700 bg-slate-900/80">
        <CardHeader className="pb-2">
          <CardTitle className="text-white">Frentes e liberação ({totalFrentes})</CardTitle>
          <p className="text-sm text-slate-400">
            Sem APR aprovada ou sem DDS → frente bloqueada (regra-mestra).
          </p>
        </CardHeader>
        <CardContent className="space-y-2">
          {frentes.length === 0 && (
            <p className="text-sm text-slate-400">
              Nenhuma frente configurada para esta obra (config_rdo).
            </p>
          )}
          {frentes.map((f, i) => (
            <div key={i} className="rounded-md bg-slate-800/60 px-3 py-2 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-white">{f.nome}</span>
                {f.atividade_critica && (
                  <Badge variant="outline" className="border-slate-600 text-slate-300">
                    Crítica: {f.atividade_critica}
                  </Badge>
                )}
                {f.bloqueio ? (
                  <Badge className="bg-red-900/50 text-red-200 border-red-700">
                    🔒 {f.bloqueio.mensagem}
                  </Badge>
                ) : (
                  <Badge className="bg-emerald-900/50 text-emerald-200 border-emerald-700">
                    Liberada
                  </Badge>
                )}
              </div>
            </div>
          ))}
          {semApr.length > 0 && (
            <p className="pt-1 text-xs text-amber-300">
              {semApr.length} frente(s) bloqueada(s) por APR — registre e aprove a APR na aba
              Segurança.
            </p>
          )}
          {semDds.length > 0 && (
            <p className="text-xs text-amber-300">
              {semDds.length} frente(s) com status "sem DDS".
            </p>
          )}
        </CardContent>
      </Card>

      {/* Última visita da fiscalização */}
      {ultimaVisita && (
        <Card className="border-sky-800 bg-sky-950/30">
          <CardHeader className="pb-2">
            <CardTitle className="text-white">Última visita da fiscalização</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-slate-300">
            <p>
              {dataBR(ultimaVisita.data)} — {ultimaVisita.presentes}
            </p>
            {ultimaVisita.orientacoes && (
              <p className="text-slate-400">Orientações: {ultimaVisita.orientacoes}</p>
            )}
            {ultimaVisita.prazos && <p className="text-amber-300">Prazos: {ultimaVisita.prazos}</p>}
            {ultimaVisita.encaminhada_diretoria && (
              <p className="text-red-300">➜ Encaminhada à Diretoria</p>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}

function Kpi({
  titulo,
  valor,
  nota,
  destaque,
}: {
  titulo: string
  valor: string
  nota?: string
  destaque: 'emerald' | 'amber' | 'red' | 'slate'
}) {
  const cor =
    destaque === 'emerald'
      ? 'text-emerald-300'
      : destaque === 'amber'
        ? 'text-amber-300'
        : destaque === 'red'
          ? 'text-red-300'
          : 'text-slate-200'
  return (
    <Card className="border-slate-700 bg-slate-900/80">
      <CardContent className="py-4">
        <p className="text-xs uppercase tracking-wide text-slate-400">{titulo}</p>
        <p className={'mt-1 text-2xl font-bold ' + cor}>{valor}</p>
        {nota && <p className="text-xs text-slate-400">{nota}</p>}
      </CardContent>
    </Card>
  )
}
