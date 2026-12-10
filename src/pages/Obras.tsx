import { useState, useEffect, useMemo } from 'react'
import { Navbar } from '@/components/Navbar'
import { listarObras, sugerirProximoCodigo } from '@/services/obras'
import { listarEngenheiros } from '@/services/engenheiros'
import type { Obra, Engenheiro, Regiao, SituacaoObra } from '@/types'
import { REGIOES_CONFIG, SITUACOES_CONFIG } from '@/types'
import { ModalEdicaoObra } from '@/components/ModalEdicaoObra'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Building2,
  Search,
  RotateCcw,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Pencil,
  HardHat,
  MapPin,
  PlusCircle,
} from 'lucide-react'
import { ModalNovaObra } from '@/components/ModalNovaObra'
import { ArteFundoPlanner } from '@/components/ArteFundoPlanner'
import { useToast } from '@/hooks/use-toast'
import { useNavigate } from 'react-router-dom'
import { useAlcadas } from '@/contexts/AlcadasContext'
import { corAvanco } from '@/utils/corAvanco'

type CampoOrdenacao =
  | 'codigo'
  | 'nome'
  | 'municipio'
  | 'regiao'
  | 'situacao'
  | 'avanco'
  | 'custo'
  | 'engenheiro'
type DirecaoOrdenacao = 'asc' | 'desc'

export default function Obras() {
  const { toast } = useToast()
  const navigate = useNavigate()
  const { pode } = useAlcadas()
  const podeCriar = pode('Obras', 'criar')
  const podeEditar = pode('Obras', 'editar')
  const msgSemPermissao = 'Sem permissão — peça ao MASTER para liberar na aba Usuários.'

  // Navega para o Mapa com o pin desta obra em foco (centralizado e destacado)
  const verObraNoMapa = (obraId: string) => {
    navigate(`/mapa?obra=${obraId}`)
  }

  const [obras, setObras] = useState<Obra[]>([])
  const [engenheiros, setEngenheiros] = useState<Engenheiro[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erroCarregamento, setErroCarregamento] = useState(false)

  // Filtros
  const [busca, setBusca] = useState('')
  const [filtroRegiao, setFiltroRegiao] = useState<string>('todas')
  const [filtroSituacao, setFiltroSituacao] = useState<string>('todas')
  const [filtroEngenheiro, setFiltroEngenheiro] = useState<string>('todos')

  // Ordenação
  const [campoOrdenacao, setCampoOrdenacao] = useState<CampoOrdenacao>('codigo')
  const [direcaoOrdenacao, setDirecaoOrdenacao] = useState<DirecaoOrdenacao>('asc')

  // Edição
  const [obraParaEditar, setObraParaEditar] = useState<Obra | null>(null)
  const [modalEdicaoAberto, setModalEdicaoAberto] = useState(false)

  // Criação de nova obra
  const [modalNovaAberto, setModalNovaAberto] = useState(false)

  const carregar = async () => {
    try {
      setCarregando(true)
      setErroCarregamento(false)
      const [listaObras, listaEng] = await Promise.all([listarObras(), listarEngenheiros()])
      setObras(listaObras)
      setEngenheiros(listaEng)
    } catch (e) {
      console.error('Erro ao carregar obras:', e)
      setObras([])
      setEngenheiros([])
      setErroCarregamento(true)
      toast({
        variant: 'destructive',
        title: 'Erro ao carregar',
        description: 'Não foi possível carregar as obras do banco.',
      })
    } finally {
      setCarregando(false)
    }
  }

  useEffect(() => {
    carregar()
  }, [])

  const alternarOrdenacao = (campo: CampoOrdenacao) => {
    if (campoOrdenacao === campo) {
      setDirecaoOrdenacao(direcaoOrdenacao === 'asc' ? 'desc' : 'asc')
    } else {
      setCampoOrdenacao(campo)
      setDirecaoOrdenacao('asc')
    }
  }

  const obrasProcessadas = useMemo(() => {
    return obras
      .filter((o) => {
        const matchBusca =
          busca === '' ||
          o.nome.toLowerCase().includes(busca.toLowerCase()) ||
          o.codigo.toLowerCase().includes(busca.toLowerCase()) ||
          o.municipio.toLowerCase().includes(busca.toLowerCase())

        const matchRegiao = filtroRegiao === 'todas' || o.regiao === filtroRegiao
        const matchSituacao = filtroSituacao === 'todas' || o.situacao === filtroSituacao

        let matchEngenheiro = true
        if (filtroEngenheiro === 'com') matchEngenheiro = Boolean(o.engenheiro)
        else if (filtroEngenheiro === 'sem') matchEngenheiro = !o.engenheiro
        else if (filtroEngenheiro !== 'todos') matchEngenheiro = o.engenheiro === filtroEngenheiro

        return matchBusca && matchRegiao && matchSituacao && matchEngenheiro
      })
      .sort((a, b) => {
        let valA: any = a[campoOrdenacao as keyof Obra]
        let valB: any = b[campoOrdenacao as keyof Obra]

        if (campoOrdenacao === 'engenheiro') {
          const engA = engenheiros.find((e) => e.id === a.engenheiro)?.nome || ''
          const engB = engenheiros.find((e) => e.id === b.engenheiro)?.nome || ''
          valA = engA
          valB = engB
        }

        if (typeof valA === 'string') {
          return direcaoOrdenacao === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA)
        }

        return direcaoOrdenacao === 'asc' ? (valA || 0) - (valB || 0) : (valB || 0) - (valA || 0)
      })
  }, [
    obras,
    engenheiros,
    busca,
    filtroRegiao,
    filtroSituacao,
    filtroEngenheiro,
    campoOrdenacao,
    direcaoOrdenacao,
  ])

  const limparFiltros = () => {
    setBusca('')
    setFiltroRegiao('todas')
    setFiltroSituacao('todas')
    setFiltroEngenheiro('todos')
  }

  const totalObras = obras.length
  const totalAtribuidas = obras.filter((o) => Boolean(o.engenheiro)).length

  return (
    <div className="relative min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col">
      <ArteFundoPlanner />
      <div className="relative flex flex-col flex-1">
        <Navbar totalObras={totalObras} atribuidasCount={totalAtribuidas} />

        <main className="flex-1 max-w-7xl mx-auto w-full p-4 md:p-6 space-y-5">
          {/* Cabeçalho */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
                <Building2 className="w-6 h-6 text-planner-blue" />
                Tabela de Obras ({totalObras})
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                Listagem cadastral completa com busca, ordenação de colunas e edição direta no banco
              </p>
            </div>

            <div className="flex items-center gap-2">
              <Button
                onClick={() => setModalNovaAberto(true)}
                disabled={!podeCriar}
                title={!podeCriar ? msgSemPermissao : undefined}
                className="bg-planner-blue hover:bg-planner-blue-dark text-white gap-2 text-xs font-semibold shadow-xs"
              >
                <PlusCircle className="w-4 h-4" />
                Adicionar Obra
              </Button>
            </div>
          </div>

          {/* Barra de Filtros e Busca */}
          <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[280px]">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  placeholder="Buscar por código, nome da obra ou cidade..."
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  className="pl-9 h-9 text-xs"
                />
              </div>

              <Select value={filtroRegiao} onValueChange={setFiltroRegiao}>
                <SelectTrigger className="h-9 text-xs w-[140px]">
                  <SelectValue placeholder="Região" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todas">Todas Regiões</SelectItem>
                  {(['Norte', 'Sul', 'Leste', 'Oeste'] as Regiao[]).map((r) => (
                    <SelectItem key={r} value={r}>
                      {r} - {REGIOES_CONFIG[r].nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={filtroSituacao} onValueChange={setFiltroSituacao}>
                <SelectTrigger className="h-9 text-xs w-[150px]">
                  <SelectValue placeholder="Situação" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todas">Todas Situações</SelectItem>
                  <SelectItem value="Em andamento">Em andamento</SelectItem>
                  <SelectItem value="Paralisada">Paralisada</SelectItem>
                  <SelectItem value="Planejada">Planejada</SelectItem>
                  <SelectItem value="Concluída">Concluída</SelectItem>
                </SelectContent>
              </Select>

              <Select value={filtroEngenheiro} onValueChange={setFiltroEngenheiro}>
                <SelectTrigger className="h-9 text-xs w-[170px]">
                  <SelectValue placeholder="Engenheiro" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos Engenheiros</SelectItem>
                  <SelectItem value="com">Somente Atribuídas</SelectItem>
                  <SelectItem value="sem">Sem Engenheiro</SelectItem>
                  {engenheiros.map((eng) => (
                    <SelectItem key={eng.id} value={eng.id}>
                      {eng.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {(busca ||
                filtroRegiao !== 'todas' ||
                filtroSituacao !== 'todas' ||
                filtroEngenheiro !== 'todos') && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={limparFiltros}
                  className="h-9 text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 gap-1 px-2.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Limpar
                </Button>
              )}
            </div>

            <div className="text-xs text-slate-500 font-medium">
              Exibindo <strong>{obrasProcessadas.length}</strong> de {obras.length} obras
            </div>
          </div>

          {/* Aviso de falha no carregamento */}
          {erroCarregamento && (
            <Alert variant="destructive" role="alert">
              <AlertTitle>Não foi possível carregar as obras</AlertTitle>
              <AlertDescription className="space-y-3">
                <p>
                  Ocorreu uma falha ao buscar os dados do banco. A lista exibida pode estar
                  incompleta ou vazia.
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={carregar}
                  disabled={carregando}
                  className="h-8 text-xs gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Tentar novamente
                </Button>
              </AlertDescription>
            </Alert>
          )}

          {/* Tabela de Obras */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-slate-50 dark:bg-slate-800/60">
                  <TableRow>
                    <TableHead
                      className="w-[100px] cursor-pointer"
                      onClick={() => alternarOrdenacao('codigo')}
                    >
                      <div className="flex items-center gap-1">
                        Código
                        {campoOrdenacao === 'codigo' ? (
                          direcaoOrdenacao === 'asc' ? (
                            <ArrowUp className="w-3 h-3 text-planner-blue" />
                          ) : (
                            <ArrowDown className="w-3 h-3 text-planner-blue" />
                          )
                        ) : (
                          <ArrowUpDown className="w-3 h-3 text-slate-400" />
                        )}
                      </div>
                    </TableHead>

                    <TableHead className="cursor-pointer" onClick={() => alternarOrdenacao('nome')}>
                      <div className="flex items-center gap-1">
                        Nome da Obra
                        {campoOrdenacao === 'nome' ? (
                          direcaoOrdenacao === 'asc' ? (
                            <ArrowUp className="w-3 h-3 text-planner-blue" />
                          ) : (
                            <ArrowDown className="w-3 h-3 text-planner-blue" />
                          )
                        ) : (
                          <ArrowUpDown className="w-3 h-3 text-slate-400" />
                        )}
                      </div>
                    </TableHead>

                    <TableHead
                      className="cursor-pointer"
                      onClick={() => alternarOrdenacao('municipio')}
                    >
                      <div className="flex items-center gap-1">
                        Município
                        {campoOrdenacao === 'municipio' ? (
                          direcaoOrdenacao === 'asc' ? (
                            <ArrowUp className="w-3 h-3 text-planner-blue" />
                          ) : (
                            <ArrowDown className="w-3 h-3 text-planner-blue" />
                          )
                        ) : (
                          <ArrowUpDown className="w-3 h-3 text-slate-400" />
                        )}
                      </div>
                    </TableHead>

                    <TableHead
                      className="w-[80px] cursor-pointer text-center"
                      onClick={() => alternarOrdenacao('regiao')}
                    >
                      <div className="flex items-center justify-center gap-1">
                        Região
                        {campoOrdenacao === 'regiao' ? (
                          direcaoOrdenacao === 'asc' ? (
                            <ArrowUp className="w-3 h-3 text-planner-blue" />
                          ) : (
                            <ArrowDown className="w-3 h-3 text-planner-blue" />
                          )
                        ) : (
                          <ArrowUpDown className="w-3 h-3 text-slate-400" />
                        )}
                      </div>
                    </TableHead>

                    <TableHead
                      className="cursor-pointer"
                      onClick={() => alternarOrdenacao('situacao')}
                    >
                      <div className="flex items-center gap-1">
                        Situação
                        {campoOrdenacao === 'situacao' ? (
                          direcaoOrdenacao === 'asc' ? (
                            <ArrowUp className="w-3 h-3 text-planner-blue" />
                          ) : (
                            <ArrowDown className="w-3 h-3 text-planner-blue" />
                          )
                        ) : (
                          <ArrowUpDown className="w-3 h-3 text-slate-400" />
                        )}
                      </div>
                    </TableHead>

                    <TableHead
                      className="cursor-pointer"
                      onClick={() => alternarOrdenacao('avanco')}
                    >
                      <div className="flex items-center gap-1">
                        Avanço
                        {campoOrdenacao === 'avanco' ? (
                          direcaoOrdenacao === 'asc' ? (
                            <ArrowUp className="w-3 h-3 text-planner-blue" />
                          ) : (
                            <ArrowDown className="w-3 h-3 text-planner-blue" />
                          )
                        ) : (
                          <ArrowUpDown className="w-3 h-3 text-slate-400" />
                        )}
                      </div>
                    </TableHead>

                    <TableHead
                      className="cursor-pointer text-right"
                      onClick={() => alternarOrdenacao('custo')}
                    >
                      <div className="flex items-center justify-end gap-1">
                        Custo Orçado
                        {campoOrdenacao === 'custo' ? (
                          direcaoOrdenacao === 'asc' ? (
                            <ArrowUp className="w-3 h-3 text-planner-blue" />
                          ) : (
                            <ArrowDown className="w-3 h-3 text-planner-blue" />
                          )
                        ) : (
                          <ArrowUpDown className="w-3 h-3 text-slate-400" />
                        )}
                      </div>
                    </TableHead>

                    <TableHead
                      className="cursor-pointer text-right"
                      onClick={() => alternarOrdenacao('custo')}
                    >
                      {' '}
                      <div className="flex items-center gap-1">
                        Engenheiro Responsável
                        {campoOrdenacao === 'engenheiro' ? (
                          direcaoOrdenacao === 'asc' ? (
                            <ArrowUp className="w-3 h-3 text-planner-blue" />
                          ) : (
                            <ArrowDown className="w-3 h-3 text-planner-blue" />
                          )
                        ) : (
                          <ArrowUpDown className="w-3 h-3 text-slate-400" />
                        )}
                      </div>
                    </TableHead>

                    <TableHead className="text-right w-[80px]">Ações</TableHead>
                  </TableRow>
                </TableHeader>

                <TableBody>
                  {obrasProcessadas.map((obra) => {
                    const regConf = REGIOES_CONFIG[obra.regiao]
                    const sitConf = SITUACOES_CONFIG[obra.situacao]
                    const engResponsavel = engenheiros.find((e) => e.id === obra.engenheiro)

                    return (
                      <TableRow
                        key={obra.id}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 cursor-pointer"
                        onClick={() => verObraNoMapa(obra.id)}
                      >
                        <TableCell className="font-mono font-semibold text-xs text-slate-600 dark:text-slate-400">
                          <div className="flex items-center gap-1.5">
                            {obra.codigo}
                            {obra.terceirizado && (
                              <span
                                className="inline-flex items-center gap-0.5 rounded px-1 py-px text-[9px] font-bold uppercase tracking-wide bg-planner-red/10 text-planner-red border border-planner-red/30"
                                title="Obra terceirizada"
                              >
                                Terceirizado
                              </span>
                            )}
                          </div>
                        </TableCell>

                        <TableCell className="font-medium text-xs text-slate-900 dark:text-white max-w-[260px]">
                          <div className="truncate font-semibold">{obra.nome}</div>
                          <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                            <MapPin className="w-3 h-3" />
                            Lat: {obra.latitude.toFixed(4)}, Lon: {obra.longitude.toFixed(4)}
                          </div>
                        </TableCell>

                        <TableCell className="text-xs text-slate-600 dark:text-slate-300">
                          {obra.municipio}
                        </TableCell>

                        <TableCell className="text-center">
                          <Badge
                            variant="outline"
                            className="text-[10px] font-bold"
                            style={{
                              borderColor: regConf?.hex,
                              color: regConf?.hex,
                            }}
                          >
                            {obra.regiao}
                          </Badge>
                        </TableCell>

                        <TableCell>
                          <Badge
                            variant="secondary"
                            className={`text-[10px] font-medium border ${sitConf?.bgBadge || ''}`}
                          >
                            {obra.situacao}
                          </Badge>
                        </TableCell>

                        <TableCell>
                          <div className="w-24 space-y-1">
                            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                              <span>{obra.avanco}%</span>
                            </div>
                            <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${obra.avanco}%`,
                                  backgroundColor: corAvanco(obra.avanco || 0),
                                }}
                              />
                            </div>
                          </div>
                        </TableCell>

                        <TableCell className="text-right text-xs font-semibold text-slate-800 dark:text-slate-200">
                          {new Intl.NumberFormat('pt-BR', {
                            style: 'currency',
                            currency: 'BRL',
                            maximumFractionDigits: 0,
                          }).format(obra.custo)}
                        </TableCell>

                        <TableCell className="text-xs">
                          {engResponsavel ? (
                            <div className="flex flex-col">
                              <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                                <HardHat className="w-3.5 h-3.5 text-planner-blue shrink-0" />
                                {engResponsavel.nome}
                              </span>
                              {obra.atribuido_em && (
                                <span className="text-[10px] text-slate-400">
                                  {new Date(obra.atribuido_em).toLocaleDateString('pt-BR')} por{' '}
                                  {obra.atribuido_por_nome || 'Marlon'}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-amber-600 dark:text-amber-400 text-xs italic">
                              Não atribuído
                            </span>
                          )}
                        </TableCell>

                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-slate-500 hover:text-planner-blue hover:bg-planner-blue/10 dark:hover:bg-planner-blue/20"
                              onClick={(e) => {
                                e.stopPropagation()
                                verObraNoMapa(obra.id)
                              }}
                              title="Ver obra no mapa"
                            >
                              <MapPin className="w-4 h-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-slate-500 hover:text-planner-blue hover:bg-planner-blue/10 dark:hover:bg-planner-blue/20"
                              disabled={!podeEditar}
                              onClick={(e) => {
                                e.stopPropagation()
                                setObraParaEditar(obra)
                                setModalEdicaoAberto(true)
                              }}
                              title={
                                !podeEditar ? msgSemPermissao : 'Editar obra e atribuir engenheiro'
                              }
                            >
                              <Pencil className="w-4 h-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })}

                  {obrasProcessadas.length === 0 && !erroCarregamento && (
                    <TableRow>
                      <TableCell colSpan={9} className="text-center py-12 text-slate-500">
                        {obras.length === 0
                          ? 'Nenhuma obra cadastrada.'
                          : 'Nenhuma obra corresponde aos filtros atuais.'}
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        </main>

        {/* Modal: Adicionar Obra */}
        <ModalNovaObra
          aberto={modalNovaAberto}
          codigoSugerido={sugerirProximoCodigo(obras)}
          codigosExistentes={obras.map((o) => o.codigo)}
          aoFechar={() => setModalNovaAberto(false)}
          aoSalvar={(novaObra) => {
            setObras((prev) => [...prev, novaObra].sort((a, b) => a.codigo.localeCompare(b.codigo)))
          }}
        />

        {/* Modal de Edição */}
        <ModalEdicaoObra
          obra={obraParaEditar}
          aberto={modalEdicaoAberto}
          engenheiros={engenheiros}
          aoFechar={() => {
            setModalEdicaoAberto(false)
            setObraParaEditar(null)
          }}
          aoSalvar={(obraAtualizada) => {
            setObras((prev) => prev.map((o) => (o.id === obraAtualizada.id ? obraAtualizada : o)))
          }}
        />
      </div>
    </div>
  )
}
