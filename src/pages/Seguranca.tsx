/** Módulo Segurança do Trabalho (SST) — 16 sub-abas (Fases 1 a 3). */
import { useState } from 'react'
import { ArteFundoPlanner } from '@/components/ArteFundoPlanner'
import { Navbar } from '@/components/Navbar'
import { AZUL_SST } from '@/components/seguranca/uiSst'
import AbaColaboradores from '@/components/seguranca/AbaColaboradores'
import AbaEfetivo from '@/components/seguranca/AbaEfetivo'
import ListaPresencasEfetivo from '@/components/seguranca/ListaPresencasEfetivo'
import RelatorioMensalEfetivo from '@/components/seguranca/RelatorioMensalEfetivo'
import AbaEpi from '@/components/seguranca/AbaEpi'
import AbaDds from '@/components/seguranca/AbaDds'
import AbaApr from '@/components/seguranca/AbaApr'
import AbaOs from '@/components/seguranca/AbaOs'
import AbaPt from '@/components/seguranca/AbaPt'
import AbaInspecoes from '@/components/seguranca/AbaInspecoes'
import AbaTreinamentos from '@/components/seguranca/AbaTreinamentos'
import AbaSaude from '@/components/seguranca/AbaSaude'
import AbaAcompanhamentoAso from '@/components/seguranca/AbaAcompanhamentoAso'
import AbaOcorrencias from '@/components/seguranca/AbaOcorrencias'
import AbaCipa from '@/components/seguranca/AbaCipa'
import AbaDocumentos from '@/components/seguranca/AbaDocumentos'
import AbaPainelSst from '@/components/seguranca/AbaPainelSst'
import AbaIndicadores from '@/components/seguranca/AbaIndicadores'
import AbaDashboard from '@/components/seguranca/AbaDashboard'
import AbaParametrosNormativos from '@/components/seguranca/AbaParametrosNormativos'

const ABAS = [
  { id: 'colaboradores', rotulo: 'Colaboradores', componente: AbaColaboradores },
  { id: 'efetivo', rotulo: 'Efetivo', componente: AbaEfetivo },
  { id: 'presencas', rotulo: 'Presenças', componente: ListaPresencasEfetivo },
  { id: 'rel-efetivo', rotulo: 'Relatório mensal', componente: RelatorioMensalEfetivo },
  { id: 'epi', rotulo: 'EPI', componente: AbaEpi },
  { id: 'dds', rotulo: 'DDS', componente: AbaDds },
  { id: 'apr', rotulo: 'APR', componente: AbaApr },
  { id: 'os', rotulo: 'OS', componente: AbaOs },
  { id: 'pt', rotulo: 'PT', componente: AbaPt },
  { id: 'inspecoes', rotulo: 'Inspeções', componente: AbaInspecoes },
  { id: 'treinamentos', rotulo: 'Treinamentos', componente: AbaTreinamentos },
  { id: 'saude', rotulo: 'Saúde', componente: AbaSaude },
  { id: 'asos', rotulo: 'ASOs', componente: AbaAcompanhamentoAso },
  { id: 'ocorrencias', rotulo: 'Ocorrências', componente: AbaOcorrencias },
  { id: 'cipa', rotulo: 'CIPA', componente: AbaCipa },
  { id: 'documentos', rotulo: 'Documentos', componente: AbaDocumentos },
  { id: 'painel', rotulo: 'Painel', componente: AbaPainelSst },
  { id: 'indicadores', rotulo: 'Indicadores', componente: AbaIndicadores },
  { id: 'dashboard', rotulo: 'Dashboard', componente: AbaDashboard },
  { id: 'parametros', rotulo: 'Parâmetros', componente: AbaParametrosNormativos },
] as const

type IdAba = (typeof ABAS)[number]['id']

export default function Seguranca() {
  const [aba, setAba] = useState<IdAba>('colaboradores')
  const Ativa = ABAS.find((a) => a.id === aba)?.componente || AbaColaboradores

  return (
    <div className="relative min-h-dvh">
      <ArteFundoPlanner />
      <Navbar />
      <main className="relative mx-auto w-full max-w-7xl px-4 pb-10 pt-6 space-y-3">
        <h1 className="text-2xl font-bold text-slate-900">Segurança do Trabalho</h1>
        <div
          className="flex flex-wrap gap-1.5"
          role="tablist"
          aria-label="Seções da Segurança do Trabalho"
        >
          {ABAS.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => setAba(a.id)}
              className={
                'rounded-full px-3 py-1 text-sm font-medium transition-colors ' +
                (aba === a.id ? 'text-white shadow' : 'bg-white/80 text-slate-700 hover:bg-white')
              }
              style={aba === a.id ? { backgroundColor: AZUL_SST } : undefined}
              aria-current={aba === a.id ? 'page' : undefined}
            >
              {a.rotulo}
            </button>
          ))}
        </div>
        <Ativa />
      </main>
    </div>
  )
}
