// Aba ESTOQUE — saldos atuais, selo vermelho abaixo do mínimo, filtros e CSV.
import { useEffect, useState } from 'react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  CATEGORIAS_MATERIAL,
  type CategoriaMaterial,
  type LinhaEstoque,
} from '@/types/almoxarifado'
import { listarEstoque } from '@/services/almoxarifado'
import { useToast } from '@/hooks/use-toast'
import {
  CartaoAlm,
  ChipCategoria,
  SeloAbaixoMinimo,
  Carregando,
  Vazio,
  Rotulo,
  inputCls,
  numeroBR,
  exportarCsvAlm,
} from './uiAlm'

export default function AbaEstoque() {
  const { toast } = useToast()
  const [carregando, setCarregando] = useState(true)
  const [linhas, setLinhas] = useState<LinhaEstoque[]>([])
  const [busca, setBusca] = useState('')
  const [categoria, setCategoria] = useState<'todas' | CategoriaMaterial>('todas')
  const [somentesAbaixo, setSomentesAbaixo] = useState(false)

  async function recarregar() {
    setCarregando(true)
    try {
      setLinhas(await listarEstoque())
    } catch (e) {
      toast({
        title: 'Erro ao carregar estoque.',
        description: (e as Error).message,
        variant: 'destructive',
      })
    } finally {
      setCarregando(false)
    }
  }

  useEffect(() => {
    void recarregar()
  }, [])

  if (carregando) return <Carregando rotulo="Carregando estoque…" />

  const filtradas = linhas.filter((l) => {
    if (categoria !== 'todas' && l.categoria !== categoria) return false
    if (somentesAbaixo && !l.abaixoDoMinimo) return false
    const t = busca.trim().toLowerCase()
    if (!t) return true
    return l.descricao.toLowerCase().includes(t) || l.codigo.toLowerCase().includes(t)
  })

  const abaixo = linhas.filter((l) => l.abaixoDoMinimo)

  function exportarExcel() {
    exportarCsvAlm(
      'estoque_almoxarifado.csv',
      [
        'Código',
        'Descrição',
        'Categoria',
        'Unidade',
        'Estoque atual',
        'Estoque mínimo',
        'Situação',
      ],
      filtradas.map((l) => [
        l.codigo,
        l.descricao,
        l.categoria,
        l.unidade,
        numeroBR(l.estoque_atual),
        numeroBR(l.estoque_minimo),
        l.abaixoDoMinimo ? 'ABAIXO DO MÍNIMO' : 'OK',
      ]),
    )
  }

  return (
    <div className="space-y-3">
      {/* Premissas da fase (bloco discreto obrigatório) */}
      <CartaoAlm className="border-l-4 border-l-amber-500">
        <p className="text-xs text-slate-600">
          <strong>Premissas desta fase:</strong> custo médio e valor de estoque ficam para fase
          futura (sem inventário periódico). Reprovação de recebimento <strong>não</strong> gera RNC
          automática no módulo Qualidade nesta fase — a ocorrência fica registrada na própria
          entrada. O selo vermelho indica material com estoque abaixo do mínimo cadastrado.
        </p>
      </CartaoAlm>

      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-[180px] flex-1">
          <Rotulo htmlFor="est-busca">Buscar material</Rotulo>
          <Input
            id="est-busca"
            className={inputCls}
            placeholder="Código ou descrição…"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
        </div>
        <div className="min-w-[150px]">
          <Rotulo htmlFor="est-cat">Categoria</Rotulo>
          <Select value={categoria} onValueChange={(v) => setCategoria(v as typeof categoria)}>
            <SelectTrigger id="est-cat" className="h-11 w-full bg-white">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todas">Todas as categorias</SelectItem>
              {CATEGORIAS_MATERIAL.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button
          type="button"
          variant={somentesAbaixo ? 'destructive' : 'outline'}
          className="h-11 min-w-[44px]"
          onClick={() => setSomentesAbaixo((v) => !v)}
          aria-pressed={somentesAbaixo}
        >
          {somentesAbaixo ? 'Somente abaixo do mínimo (ligado)' : 'Somente abaixo do mínimo'}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-11 min-w-[44px]"
          onClick={exportarExcel}
        >
          Exportar Excel
        </Button>
      </div>

      {abaixo.length > 0 && (
        <p className="text-sm font-semibold" style={{ color: '#d3242c' }}>
          {abaixo.length} material(is) abaixo do mínimo — verifique reposição.
        </p>
      )}

      {/* Cartões (sem rolagem horizontal em 360px) */}
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {filtradas.map((l) => (
          <CartaoAlm key={l.id} className={l.abaixoDoMinimo ? 'border-l-4 border-l-red-600' : ''}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-500">{l.codigo}</p>
                <p className="truncate text-base font-semibold text-slate-900" title={l.descricao}>
                  {l.descricao}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {l.categoria} · unidade {l.unidade}
                </p>
              </div>
              {l.abaixoDoMinimo && <SeloAbaixoMinimo />}
            </div>
            <div className="mt-2 flex items-end justify-between">
              <div>
                <p className="text-xs text-slate-500">Estoque atual</p>
                <p className="text-2xl font-bold text-slate-900">
                  {numeroBR(l.estoque_atual)}{' '}
                  <span className="text-sm font-normal text-slate-500">{l.unidade}</span>
                </p>
              </div>
              <p className="text-xs text-slate-500">
                Mínimo: <strong>{numeroBR(l.estoque_minimo)}</strong>
              </p>
            </div>
            <div className="mt-1">
              <ChipCategoria c={l.categoria} />
            </div>
          </CartaoAlm>
        ))}
      </div>

      {filtradas.length === 0 && <Vazio>Nenhum material encontrado com os filtros atuais.</Vazio>}

      {/* Tabela em telas maiores */}
      <div className="hidden lg:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-slate-100 text-left text-xs uppercase text-slate-600">
              <th className="px-2 py-2">Código</th>
              <th className="px-2 py-2">Descrição</th>
              <th className="px-2 py-2">Categoria</th>
              <th className="px-2 py-2">Unidade</th>
              <th className="px-2 py-2 text-right">Atual</th>
              <th className="px-2 py-2 text-right">Mínimo</th>
              <th className="px-2 py-2">Situação</th>
            </tr>
          </thead>
          <tbody>
            {filtradas.map((l) => (
              <tr key={l.id} className="border-b border-slate-200 bg-white/95">
                <td className="px-2 py-2 font-mono text-xs">{l.codigo}</td>
                <td className="px-2 py-2">{l.descricao}</td>
                <td className="px-2 py-2">{l.categoria}</td>
                <td className="px-2 py-2">{l.unidade}</td>
                <td className="px-2 py-2 text-right font-semibold">{numeroBR(l.estoque_atual)}</td>
                <td className="px-2 py-2 text-right">{numeroBR(l.estoque_minimo)}</td>
                <td className="px-2 py-2">
                  {l.abaixoDoMinimo ? (
                    <SeloAbaixoMinimo />
                  ) : (
                    <span className="text-xs text-slate-500">OK</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
