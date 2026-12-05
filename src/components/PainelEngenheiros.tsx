import { useMemo } from 'react'
import type { Obra, Engenheiro } from '@/types'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { HardHat, UserX, Users, MapPin } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { corDoEngenheiro, iniciaisDoEngenheiro } from '@/utils/corEngenheiro'

interface Props {
  obras: Obra[]
  engenheiros: Engenheiro[]
}

interface LinhaCarga {
  id: string
  nome: string
  cor: string
  obras: Obra[]
  qtdObras: number
  valor: number
  saldo: number
  pctObras: number
  pctValor: number
  semEngenheiro?: boolean
}

// Saldo a executar: custo × (100 − avanço) / 100 — mesma fórmula do KPI do Painel
const saldoDasObras = (lista: Obra[]) =>
  lista.reduce((acc, o) => acc + (o.custo || 0) * ((100 - (o.avanco || 0)) / 100), 0)

// Cor da linha "Sem engenheiro" (planner-red) — não usa a paleta de engenheiros
const COR_SEM_ENGENHEIRO_LINHA = '#c8102e'

// Cartão horizontal de um engenheiro — lado a lado na faixa, quebrando para
// nova linha quando não couber (flex-wrap). Texto escuro sobre cartão opaco.
function CartaoEngenheiro({ linha, totalObras }: { linha: LinhaCarga; totalObras: number }) {
  const navigate = useNavigate()

  const formatarMoeda = (val: number) =>
    new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
      maximumFractionDigits: 0,
    }).format(val)

  const formatarPct = (pct: number) =>
    `${pct.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`

  return (
    <article
      className={`print:break-inside-avoid relative flex flex-col gap-2.5 flex-1 basis-full sm:basis-[calc(50%-0.75rem)] 2xl:basis-[calc(33.333%-1rem)] min-w-[280px] max-w-full rounded-xl border p-3 pl-4 shadow-sm bg-white ${
        linha.semEngenheiro
          ? 'border-planner-red/40 bg-planner-red/5'
          : 'border-slate-200 bg-slate-50'
      }`}
    >
      {/* Faixa de identidade visual: a cor do engenheiro (escolhida no cadastro) */}
      <span
        aria-hidden="true"
        className="absolute left-0 top-0 bottom-0 w-1.5 rounded-l-xl"
        style={{ backgroundColor: linha.cor }}
      />

      {/* Identificação */}
      <div className="flex items-start gap-2.5 min-w-0">
        {linha.semEngenheiro ? (
          <span
            className="w-8 h-8 rounded-full flex items-center justify-center text-white shrink-0"
            style={{ backgroundColor: COR_SEM_ENGENHEIRO_LINHA }}
            aria-hidden="true"
          >
            <UserX className="w-4 h-4" />
          </span>
        ) : (
          <span
            className="w-8 h-8 rounded-full flex items-center justify-center text-[10px] font-bold text-white shrink-0"
            style={{ backgroundColor: linha.cor }}
            aria-hidden="true"
          >
            {iniciaisDoEngenheiro(linha.nome)}
          </span>
        )}
        <div className="min-w-0">
          <h3
            className={`text-sm font-bold leading-snug break-words ${
              linha.semEngenheiro ? 'text-planner-red' : 'text-slate-900'
            }`}
          >
            {linha.nome}
          </h3>
          <p className="text-[11px] text-slate-500">
            {formatarPct(linha.pctObras)} das obras · {formatarPct(linha.pctValor)} do valor
          </p>
        </div>
      </div>

      {/* Métricas — R$ por extenso, sem truncar */}
      <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-slate-900">
        <div className="min-w-0">
          <dt className="text-[10px] font-medium uppercase tracking-wide text-slate-500">Obras</dt>
          <dd className="text-sm font-bold">{linha.qtdObras}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
            % Valor
          </dt>
          <dd className="text-sm font-bold" style={{ color: linha.cor }}>
            {formatarPct(linha.pctValor)}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
            Valor das Obras
          </dt>
          <dd className="text-sm font-semibold whitespace-nowrap">{formatarMoeda(linha.valor)}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
            Saldo a Executar
          </dt>
          <dd className="text-sm font-semibold text-planner-blue-dark whitespace-nowrap">
            {formatarMoeda(linha.saldo)}
          </dd>
        </div>
      </dl>

      {/* Barra de progresso do percentual de obras */}
      <div className="flex items-center gap-2">
        <div className="h-1.5 flex-1 rounded-full bg-slate-200 overflow-hidden">
          <div
            className="h-full rounded-full transition-all"
            style={{
              width: `${Math.min(100, Math.max(linha.pctObras, linha.qtdObras > 0 ? 2 : 0))}%`,
              backgroundColor: linha.cor,
            }}
          />
        </div>
        <span className="text-[11px] text-slate-500 shrink-0">
          {linha.qtdObras} de {totalObras}
        </span>
      </div>

      {/* Obras sob gestão — clicar leva ao Mapa na localização da obra */}
      {linha.obras.length > 0 && (
        <div className="pt-2 border-t border-slate-200">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1.5">
            Obras sob gestão ({linha.obras.length})
          </p>
          <div className="flex flex-wrap gap-1.5">
            {linha.obras.map((obra) => (
              <button
                key={obra.id}
                type="button"
                title={`Ver "${obra.nome}" no mapa`}
                onClick={() => navigate(`/mapa?obra=${obra.id}`)}
                className="inline-flex items-center gap-1 max-w-full rounded-md border border-slate-300 bg-white px-1.5 py-0.5 text-[11px] font-medium text-slate-700 hover:border-planner-blue hover:text-planner-blue-dark hover:bg-planner-blue/10 transition-colors cursor-pointer"
              >
                <MapPin className="w-3 h-3 shrink-0 text-planner-blue" />
                <span className="font-mono font-bold">{obra.codigo}</span>
                <span className="truncate max-w-[140px]">{obra.nome}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </article>
  )
}

// Faixa horizontal de engenheiros: ocupa toda a largura da página, com os
// cartões distribuídos da esquerda para a direita e quebra de linha/página
// quando não couberem.
export function PainelEngenheiros({ obras, engenheiros }: Props) {
  const totalObras = obras.length
  const custoTotal = obras.reduce((acc, o) => acc + (o.custo || 0), 0)

  const linhas = useMemo<LinhaCarga[]>(() => {
    const porEng = engenheiros
      .map((eng) => {
        const obrasEng = obras.filter((o) => o.engenheiro === eng.id)
        const valor = obrasEng.reduce((acc, o) => acc + (o.custo || 0), 0)
        return {
          id: eng.id,
          nome: eng.nome,
          cor: corDoEngenheiro(eng.id, eng.cor),
          obras: obrasEng,
          qtdObras: obrasEng.length,
          valor,
          saldo: saldoDasObras(obrasEng),
          pctObras: totalObras > 0 ? (obrasEng.length / totalObras) * 100 : 0,
          pctValor: custoTotal > 0 ? (valor / custoTotal) * 100 : 0,
        }
      })
      .sort((a, b) => b.qtdObras - a.qtdObras || b.valor - a.valor)

    const semEng = obras.filter((o) => !o.engenheiro)
    const valorSem = semEng.reduce((acc, o) => acc + (o.custo || 0), 0)

    const linhaSem: LinhaCarga = {
      id: 'sem-engenheiro',
      nome: 'Sem engenheiro',
      cor: COR_SEM_ENGENHEIRO_LINHA,
      obras: semEng,
      qtdObras: semEng.length,
      valor: valorSem,
      saldo: saldoDasObras(semEng),
      pctObras: totalObras > 0 ? (semEng.length / totalObras) * 100 : 0,
      pctValor: custoTotal > 0 ? (valorSem / custoTotal) * 100 : 0,
      semEngenheiro: true,
    }

    // Mostra a linha "Sem engenheiro" só quando existe algo pendente de alocação
    return semEng.length > 0 ? [...porEng, linhaSem] : porEng
  }, [obras, engenheiros, totalObras, custoTotal])

  // R$ por extenso — nunca trunca (regra do projeto para valores do painel de engenheiros)
  const formatarMoeda = (val: number) =>
    new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
      maximumFractionDigits: 0,
    }).format(val)

  return (
    <Card className="border-slate-200 bg-white text-slate-900 overflow-hidden shadow-sm print:break-inside-avoid">
      <CardHeader className="pb-2">
        <CardTitle className="text-base font-semibold flex flex-wrap items-center justify-between gap-2 text-slate-900">
          <span className="flex items-center gap-2 min-w-0">
            <HardHat className="w-5 h-5 text-planner-blue shrink-0" />
            Painel de Engenheiros e Carga de Trabalho
          </span>
          <span className="text-xs font-normal text-slate-500 flex items-center gap-1.5 shrink-0">
            <Users className="w-3.5 h-3.5" />
            {engenheiros.length} engenheiro{engenheiros.length === 1 ? '' : 's'} · {totalObras}{' '}
            obras
          </span>
        </CardTitle>
        <CardDescription className="text-xs text-slate-500">
          Obras atribuídas, valor sob responsabilidade e participação no portfólio — ordenado pela
          maior carga
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-2">
        {engenheiros.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center gap-3">
            <div className="p-3 rounded-full bg-slate-100 text-slate-500">
              <Users className="w-6 h-6" />
            </div>
            <p className="text-sm text-slate-600">
              Nenhum engenheiro cadastrado — cadastre na tela Engenheiros
            </p>
            <Link to="/engenheiros">
              <Button size="sm" variant="outline" className="h-8 text-xs border-planner-blue/50">
                Ir para Engenheiros
              </Button>
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Faixa horizontal: cartões lado a lado, quebrando para nova linha quando não couberem */}
            <div className="flex flex-wrap gap-3">
              {linhas.map((l) => (
                <CartaoEngenheiro key={l.id} linha={l} totalObras={totalObras} />
              ))}
            </div>

            {/* Rodapé de conferência */}
            <p className="text-[11px] text-slate-500 pt-1 border-t border-slate-200">
              Percentuais calculados sobre o total de {totalObras} obras e{' '}
              {formatarMoeda(custoTotal)} em orçamento do portfólio.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
