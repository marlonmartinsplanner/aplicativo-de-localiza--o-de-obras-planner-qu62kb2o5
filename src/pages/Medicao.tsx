import { useCallback, useEffect, useMemo, useState } from 'react'
import { Navbar } from '@/components/Navbar'
import { HistoricoMedicoes } from '@/components/HistoricoMedicoes'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { useToast } from '@/hooks/use-toast'
import { useAuth } from '@/contexts/AuthContext'
import { useAlcadas } from '@/contexts/AlcadasContext'
import type { Obra } from '@/types'
import { listarObras } from '@/services/obras'
import { listarMedicoes, criarMedicao, type PaginaMedicoes } from '@/services/medicoes'
import { Ruler, Plus, Percent } from 'lucide-react'
import { ArteFundoPlanner } from '@/components/ArteFundoPlanner'

const formatarMoeda = (val: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0)

/** Modo de preenchimento do Valor Realizado: direto em reais ou via percentual do custo da obra */
type ModoValor = 'reais' | 'percentual'

export default function Medicao() {
  const { usuario } = useAuth()
  const { toast } = useToast()
  const { pode } = useAlcadas()
  const podeCriar = pode('Medição', 'criar')

  const [obras, setObras] = useState<Obra[]>([])
  const [carregandoObras, setCarregandoObras] = useState(true)
  const [obraId, setObraId] = useState('')
  const [modo, setModo] = useState<ModoValor>('reais')
  const [valorPrevisto, setValorPrevisto] = useState('')
  const [valor, setValor] = useState('')
  const [percentual, setPercentual] = useState('')
  const [dataMedicao, setDataMedicao] = useState('')
  const [obs, setObs] = useState('')
  const [salvando, setSalvando] = useState(false)

  const [medicoes, setMedicoes] = useState<PaginaMedicoes>({
    itens: [],
    pagina: 1,
    totalPaginas: 0,
  })
  const [carregandoMedicoes, setCarregandoMedicoes] = useState(true)
  const [carregandoMais, setCarregandoMais] = useState(false)

  const obraSelecionada = useMemo(() => obras.find((o) => o.id === obraId), [obras, obraId])

  const custoObra = obraSelecionada?.custo || 0

  /** Valor realizado calculado a partir do percentual informado sobre o custo da obra.
   *  Ex.: custo R$ 1.000.000 e 25% → R$ 250.000. */
  const valorCalculadoPercentual = useMemo(() => {
    if (modo !== 'percentual') return null
    const pct = Number(percentual)
    if (!percentual || Number.isNaN(pct) || custoObra <= 0) return null
    return (custoObra * pct) / 100
  }, [modo, percentual, custoObra])

  const carregarObras = useCallback(async () => {
    setCarregandoObras(true)
    try {
      setObras(await listarObras())
    } catch (err) {
      console.error('Erro ao carregar obras:', err)
      toast({
        variant: 'destructive',
        title: 'Erro ao carregar obras',
        description: 'Não foi possível listar as obras. Tente novamente.',
      })
    } finally {
      setCarregandoObras(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const carregarMedicoes = useCallback(async () => {
    setCarregandoMedicoes(true)
    setMedicoes(await listarMedicoes(1))
    setCarregandoMedicoes(false)
  }, [])

  useEffect(() => {
    carregarObras()
    carregarMedicoes()
  }, [carregarObras, carregarMedicoes])

  const handleRegistrar = async () => {
    if (!obraId) {
      toast({
        variant: 'destructive',
        title: 'Escolha a obra',
        description: 'Selecione a obra que recebeu a medição antes de registrar.',
      })
      return
    }

    // Percentual → calcula o valor realizado a partir do custo da obra
    let valorNumerico: number
    let percentualGravado: number | undefined

    if (modo === 'percentual') {
      const pct = Number(percentual)
      if (!percentual || Number.isNaN(pct) || pct <= 0) {
        toast({
          variant: 'destructive',
          title: 'Percentual inválido',
          description: 'Informe o percentual medido (maior que 0).',
        })
        return
      }
      if (!custoObra || custoObra <= 0) {
        toast({
          variant: 'destructive',
          title: 'Obra sem custo informado',
          description:
            'A obra selecionada não tem custo cadastrado. Informe o custo no cadastro da obra ou lance o Valor Realizado direto em reais.',
        })
        return
      }
      valorNumerico = (custoObra * pct) / 100
      percentualGravado = pct
    } else {
      valorNumerico = Number(valor)
      if (!valor || Number.isNaN(valorNumerico) || valorNumerico <= 0) {
        toast({
          variant: 'destructive',
          title: 'Valor inválido',
          description: 'Informe o Valor Realizado da medição em reais (maior que zero).',
        })
        return
      }
    }

    const valorPrevistoNumerico =
      valorPrevisto !== '' && !Number.isNaN(Number(valorPrevisto))
        ? Number(valorPrevisto)
        : undefined

    setSalvando(true)
    try {
      await criarMedicao({
        obra: obraId,
        valor: valorNumerico,
        valor_previsto: valorPrevistoNumerico,
        percentual: percentualGravado,
        data: dataMedicao ? new Date(`${dataMedicao}T12:00:00`).toISOString() : undefined,
        obs: obs.trim() || undefined,
        registrado_por: usuario?.id,
        registrado_por_nome: usuario?.name || usuario?.email || '',
      })
      toast({
        title: 'Medição registrada',
        description: `${formatarMoeda(valorNumerico)}${
          percentualGravado ? ` (${percentualGravado}% do custo)` : ''
        } para a obra ${obraSelecionada?.codigo ? obraSelecionada.codigo + ' — ' : ''}${
          obraSelecionada?.nome || ''
        }.`,
      })
      setValorPrevisto('')
      setValor('')
      setPercentual('')
      setDataMedicao('')
      setObs('')
      setMedicoes(await listarMedicoes(1))
    } catch (err) {
      console.error('Erro ao registrar medição:', err)
      toast({
        variant: 'destructive',
        title: 'Erro ao registrar',
        description: 'Não foi possível salvar a medição. Tente novamente.',
      })
    } finally {
      setSalvando(false)
    }
  }

  const carregarMais = async () => {
    if (carregandoMais) return
    setCarregandoMais(true)
    const proxima = await listarMedicoes(medicoes.pagina + 1)
    setMedicoes((atual) => ({
      itens: [...atual.itens, ...proxima.itens],
      pagina: proxima.pagina,
      totalPaginas: proxima.totalPaginas,
    }))
    setCarregandoMais(false)
  }

  const temMais = medicoes.pagina < medicoes.totalPaginas

  return (
    <div className="relative min-h-dvh bg-slate-50 dark:bg-slate-950">
      <ArteFundoPlanner />
      <div className="relative">
        <Navbar />
        <main className="max-w-7xl mx-auto px-4 py-6 space-y-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Ruler className="w-5 h-5 text-planner-blue" />
              Medição de Obra
            </h1>
            <p className="text-sm text-muted-foreground">
              Registre o Valor Previsto e o Valor Realizado (R$) de cada obra — o histórico fica
              guardado e serve de base para o avanço financeiro.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] gap-4 items-start">
            {/* Formulário de registro */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Plus className="w-4 h-4 text-planner-blue" />
                  Nova medição
                </CardTitle>
                <CardDescription className="text-xs">
                  A medição é registrada com a data informada e o usuário logado como responsável.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 pt-2">
                <div className="space-y-1.5">
                  <Label htmlFor="medicao-obra" className="text-xs font-semibold">
                    Obra
                  </Label>
                  {carregandoObras ? (
                    <Skeleton className="h-9 w-full" />
                  ) : (
                    <Select value={obraId} onValueChange={setObraId}>
                      <SelectTrigger id="medicao-obra">
                        <SelectValue placeholder="Selecione a obra" />
                      </SelectTrigger>
                      <SelectContent>
                        {obras.map((o) => (
                          <SelectItem key={o.id} value={o.id}>
                            {o.codigo ? `${o.codigo} — ` : ''}
                            {o.nome}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="medicao-valor-previsto" className="text-xs font-semibold">
                      Valor Previsto (R$)
                    </Label>
                    <Input
                      id="medicao-valor-previsto"
                      type="number"
                      min="0"
                      step="0.01"
                      inputMode="decimal"
                      value={valorPrevisto}
                      onChange={(e) => setValorPrevisto(e.target.value)}
                      placeholder="Ex: 200000"
                    />
                    {valorPrevisto !== '' && !Number.isNaN(Number(valorPrevisto)) && (
                      <span className="text-[11px] text-muted-foreground">
                        Formatado: {formatarMoeda(Number(valorPrevisto))}
                      </span>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="medicao-data" className="text-xs font-semibold">
                      Data da medição
                    </Label>
                    <Input
                      id="medicao-data"
                      type="date"
                      value={dataMedicao}
                      onChange={(e) => setDataMedicao(e.target.value)}
                    />
                  </div>
                </div>

                {/* Alternador: Valor Realizado direto em reais ou calculado pelo percentual do custo */}
                <div className="space-y-2">
                  <div
                    role="group"
                    aria-label="Modo de preenchimento do Valor Realizado"
                    className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 p-0.5"
                  >
                    <button
                      type="button"
                      onClick={() => setModo('reais')}
                      aria-pressed={modo === 'reais'}
                      className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-planner-blue ${
                        modo === 'reais'
                          ? 'bg-white dark:bg-slate-800 text-planner-blue-dark dark:text-planner-blue-light shadow-sm'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                      }`}
                    >
                      Valor (R$)
                    </button>
                    <button
                      type="button"
                      onClick={() => setModo('percentual')}
                      aria-pressed={modo === 'percentual'}
                      className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors inline-flex items-center gap-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-planner-blue ${
                        modo === 'percentual'
                          ? 'bg-white dark:bg-slate-800 text-planner-blue-dark dark:text-planner-blue-light shadow-sm'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                      }`}
                    >
                      <Percent className="w-3.5 h-3.5" />
                      Percentual
                    </button>
                  </div>

                  {modo === 'reais' ? (
                    <div className="space-y-1.5">
                      <Label htmlFor="medicao-valor" className="text-xs font-semibold">
                        Valor Realizado (R$)
                      </Label>
                      <Input
                        id="medicao-valor"
                        type="number"
                        min="0"
                        step="0.01"
                        inputMode="decimal"
                        value={valor}
                        onChange={(e) => setValor(e.target.value)}
                        placeholder="Ex: 150000"
                      />
                      {valor !== '' && !Number.isNaN(Number(valor)) && (
                        <span className="text-[11px] text-muted-foreground">
                          Formatado: {formatarMoeda(Number(valor))}
                        </span>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <Label htmlFor="medicao-percentual" className="text-xs font-semibold">
                        Percentual realizado (% do custo da obra)
                      </Label>
                      <Input
                        id="medicao-percentual"
                        type="number"
                        min="0"
                        step="0.01"
                        inputMode="decimal"
                        value={percentual}
                        onChange={(e) => setPercentual(e.target.value)}
                        placeholder="Ex: 25"
                      />
                      {valorCalculadoPercentual !== null ? (
                        <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                          = {formatarMoeda(valorCalculadoPercentual)} ({percentual}% de{' '}
                          {formatarMoeda(custoObra)})
                        </span>
                      ) : custoObra <= 0 ? (
                        <span className="text-[11px] text-amber-700 dark:text-amber-400">
                          Esta obra não tem custo cadastrado — informe o custo no cadastro da obra
                          ou lance o valor direto em reais.
                        </span>
                      ) : null}
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="medicao-obs" className="text-xs font-semibold">
                    Observação (opcional)
                  </Label>
                  <Textarea
                    id="medicao-obs"
                    value={obs}
                    onChange={(e) => setObs(e.target.value)}
                    placeholder="Ex: medição parcial do bloco A"
                    className="min-h-[64px]"
                  />
                </div>

                <Button
                  onClick={handleRegistrar}
                  disabled={salvando || carregandoObras || !podeCriar}
                  title={
                    !podeCriar
                      ? 'Sem permissão de criação — peça ao MASTER para liberar na aba Usuários.'
                      : undefined
                  }
                  className="w-full bg-planner-blue hover:bg-planner-blue-dark text-white"
                >
                  {salvando ? 'Registrando...' : 'Registrar medição'}
                </Button>

                {obraSelecionada && (
                  <p className="text-[11px] text-muted-foreground">
                    Custo total do contrato de{' '}
                    <strong>{obraSelecionada.codigo || obraSelecionada.nome}</strong>:{' '}
                    {formatarMoeda(custoObra)} — use esse valor como referência do 100%.
                  </p>
                )}
              </CardContent>
            </Card>

            <HistoricoMedicoes
              medicoes={medicoes}
              obras={obras}
              carregando={carregandoMedicoes}
              carregandoMais={carregandoMais}
              temMais={temMais}
              onCarregarMais={carregarMais}
            />
          </div>
        </main>
      </div>
    </div>
  )
}
