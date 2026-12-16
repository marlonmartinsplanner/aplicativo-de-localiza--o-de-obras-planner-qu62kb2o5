// Aba "Gestão de Ferramentas e Equipamentos" — EAM/CMMS Fase 1 (MVP de campo).
// Sub-abas: Ativos, Cautelas, Inspeções, Manutenção, Locação, Parte diária, Medição.
// Querystring: ?aba=manutencao&os=<id> — abre a aba Manutenção já com o
// diálogo da OS aberto (caminho do sino de notificações de comentário).
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ArteFundoPlanner } from '@/components/ArteFundoPlanner'
import { Navbar } from '@/components/Navbar'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { AbaAtivos } from '@/components/equipamentos/AbaAtivos'
import { AbaCautelas } from '@/components/equipamentos/AbaCautelas'
import { AbaInspecoes } from '@/components/equipamentos/AbaInspecoes'
import { AbaManutencao } from '@/components/equipamentos/AbaManutencao'
import { AbaLocacao } from '@/components/equipamentos/AbaLocacao'
import { AbaRelatoriosLocacao } from '@/components/equipamentos/AbaRelatoriosLocacao'
import { AbaPartes } from '@/components/equipamentos/AbaPartes'
import { AbaMedicao } from '@/components/equipamentos/AbaMedicao'
import AbaParametros from '@/components/equipamentos/AbaParametros'
import { AbaCustos } from '@/components/equipamentos/AbaCustos'
import { AbaResumoCustos } from '@/components/equipamentos/AbaResumoCustos'
import { AbaPainelEquip } from '@/components/equipamentos/AbaPainelEquip'
import { AbaLicitacao } from '@/components/equipamentos/AbaLicitacao'
import { AbaTransferencias } from '@/components/equipamentos/AbaTransferencias'

const SUB_ABAS = [
  { id: 'ativos', rotulo: 'Ativos' },
  { id: 'cautelas', rotulo: 'Cautelas' },
  { id: 'inspecoes', rotulo: 'Inspeções' },
  { id: 'manutencao', rotulo: 'Manutenção' },
  { id: 'locacao', rotulo: 'Locação' },
  { id: 'relatorios', rotulo: 'Relatórios' },
  { id: 'partes', rotulo: 'Parte diária' },
  { id: 'medicao', rotulo: 'Medição' },
  { id: 'parametros', rotulo: 'Parâmetros' },
  { id: 'custos', rotulo: 'Custos' },
  { id: 'resumo-custos', rotulo: 'Resumo de custos' },
  { id: 'painel', rotulo: 'Painel' },
  { id: 'licitacao', rotulo: 'Licitação' },
  { id: 'transferencias', rotulo: 'Transferências' },
] as const

type SubAba = (typeof SUB_ABAS)[number]['id']

export default function Equipamentos() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [subAba, setSubAba] = useState<SubAba>(() => {
    const aba = searchParams.get('aba')
    return (SUB_ABAS.some((s) => s.id === aba) ? aba : 'ativos') as SubAba
  })
  /** id da OS a abrir direto no diálogo (vindo do sino de notificações). */
  const osAbrir = searchParams.get('os') || ''

  useEffect(() => {
    setSearchParams({}, { replace: true })
    // roda uma vez por montagem — consome ?aba/?os e limpa a URL
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="relative min-h-dvh">
      <ArteFundoPlanner />
      <Navbar />
      <main className="relative mx-auto w-full max-w-7xl px-4 pb-10 pt-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-bold text-slate-900">Ferramentas e Equipamentos</h1>
          <p className="text-sm text-slate-600">
            EAM/CMMS de campo — ativos, cautelas, inspeções, manutenção, locação e boletins
          </p>
        </div>

        <Tabs value={subAba} onValueChange={(v) => setSubAba(v as SubAba)} className="space-y-4">
          <TabsList className="flex w-full flex-wrap gap-1 bg-white/90">
            {SUB_ABAS.map((s) => (
              <TabsTrigger
                key={s.id}
                value={s.id}
                className="data-[state=active]:bg-[#2196d3] data-[state=active]:text-white"
              >
                {s.rotulo}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        {subAba === 'ativos' && <AbaAtivos />}
        {subAba === 'cautelas' && <AbaCautelas />}
        {subAba === 'inspecoes' && <AbaInspecoes />}
        {subAba === 'manutencao' && <AbaManutencao idAbrir={osAbrir} />}
        {subAba === 'locacao' && <AbaLocacao />}
        {subAba === 'relatorios' && <AbaRelatoriosLocacao />}
        {subAba === 'partes' && <AbaPartes />}
        {subAba === 'medicao' && <AbaMedicao />}
        {subAba === 'custos' && <AbaCustos />}
        {subAba === 'resumo-custos' && <AbaResumoCustos />}
        {subAba === 'parametros' && <AbaParametros />}
        {subAba === 'painel' && <AbaPainelEquip />}
        {subAba === 'licitacao' && <AbaLicitacao />}
        {subAba === 'transferencias' && <AbaTransferencias />}
      </main>
    </div>
  )
}
