import { useCallback, useEffect, useMemo, useState } from 'react'
import { Navbar } from '@/components/Navbar'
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
import type { Obra } from '@/types'
import { listarObras } from '@/services/obras'
import { listarMedicoes, criarMedicao, type PaginaMedicoes } from '@/services/medicoes'
import { Ruler, Plus, History } from 'lucide-react'

const formatarMoeda = (val: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0)

const formatarDataHora = (iso?: string) => {
  if (!iso) return '—'
  const d = new Date(iso)
  return `${d.toLocaleDateString('pt-BR')} às ${d.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  })}`
}

export default function Medicao() {
  const { usuario } = useAuth()
  const { toast } = useToast()

  const [obras, setObras] = useState<Obra[]>([])
  const [carregandoObras, setCarregandoObras] = useState(true)
  const [obraId, setObraId] = useState('')
  const [valor, setValor] = useState('')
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
    const valorNumerico = Number(valor)
    if (!obraId) {
      toast({
        variant: 'destructive',
        title: 'Escolha a obra',
        description: 'Selecione a obra que recebeu a medição antes de registrar.',
      })
      return
    }
    if (!valor || Number.isNaN(valorNumerico) || valorNumerico <= 0) {
      toast({
        variant: 'destructive',
        title: 'Valor inválido',
        description: 'Informe o valor da medição em reais (maior que zero).',
      })
      return
    }

    setSalvando(true)
    try {
      await criarMedicao({
        obra: obraId,
        valor: valorNumerico,
        data: dataMedicao ? new Date(`${dataMedicao}T12:00:00`).toISOString() : undefined,
        obs: obs.trim() || undefined,
        registrado_por: usuario?.id,
        registrado_por_nome: usuario?.name || usuario?.email || '',
      })
      toast({
        title: 'Medição registrada',
        description: `${formatarMoeda(valorNumerico)} para a obra ${
          obraSelecionada?.codigo ? obraSelecionada.codigo + ' — ' : ''
        }${obraSelecionada?.nome || ''}.`,
      })
      setValor('')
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
    <div className="min-h-dvh bg-slate-50 dark:bg-slate-950">
      <Navbar />
      <main className="max-w-7xl mx-auto px-4 py-6 space-y-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Ruler className="w-5 h-5 text-planner-blue" />
            Medição de Obra
          </h1>
          <p className="text-sm text-muted-foreground">
            Registre o valor medido (R$) de cada obra — o histórico fica guardado e serve de base
            para o avanço financeiro.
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
                  <Label htmlFor="medicao-valor" className="text-xs font-semibold">
                    Valor medido (R$)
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
                disabled={salvando || carregandoObras}
                className="w-full bg-planner-blue hover:bg-planner-blue-dark text-white"
              >
                {salvando ? 'Registrando...' : 'Registrar medição'}
              </Button>

              {obraSelecionada && (
                <p className="text-[11px] text-muted-foreground">
                  Custo total do contrato de{' '}
                  <strong>{obraSelecionada.codigo || obraSelecionada.nome}</strong>:{' '}
                  {formatarMoeda(obraSelecionada.custo || 0)} — use esse valor como referência do
                  100%.
                </p>
              )}
            </CardContent>
          </Card>

          {/* Histórico */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <History className="w-4 h-4 text-planner-blue" />
                Histórico de medições
              </CardTitle>
              <CardDescription className="text-xs">
                Todas as medições registradas, mais recente primeiro.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-2">
              {carregandoMedicoes ? (
                <div className="space-y-2">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Skeleton key={i} className="h-12 w-full" />
                  ))}
                </div>
              ) : medicoes.itens.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  Nenhuma medição registrada ainda.
                </p>
              ) : (
                <div className="space-y-2">
                  {medicoes.itens.map((m) => {
                    const obra = m.expand?.obra || obras.find((o) => o.id === m.obra)
                    return (
                      <div
                        key={m.id}
                        className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 px-3 py-2.5"
                      >
                        <span className="text-sm font-bold text-planner-blue-dark dark:text-planner-blue-light">
                          {formatarMoeda(m.valor)}
                        </span>
                        <span className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
                          {obra?.codigo ? `${obra.codigo} — ` : ''}
                          {obra?.nome || 'Obra removida'}
                        </span>
                        {m.obs && (
                          <span className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-full">
                            “{m.obs}”
                          </span>
                        )}
                        <span className="ml-auto text-[11px] text-slate-400 shrink-0">
                          {m.data
                            ? `Medição de ${new Date(m.data).toLocaleDateString('pt-BR')} · `
                            : ''}
                          registrada {formatarDataHora(m.created)}
                          {m.registrado_por_nome ? ` · por ${m.registrado_por_nome}` : ''}
                        </span>
                      </div>
                    )
                  })}

                  {temMais && (
                    <div className="flex justify-center pt-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={carregarMais}
                        disabled={carregandoMais}
                      >
                        {carregandoMais ? 'Carregando...' : 'Carregar mais'}
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  )
}
