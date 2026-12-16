// Sub-aba Manutenção — planos preventivos (tempo/horas/km), ordens de serviço
// preventivas/corretivas. Preventiva vencida bloqueia o ativo e gera OS.
// Novo plano e execução/conclusão de OS usam os diálogos completos
// (DialogPlanoManutencao e DialogOS). A lista de OS tem seleção múltipla por
// checkbox para exportar várias OS em um único PDF (folhas print-only).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Download, FileDown, FileText, X } from 'lucide-react'
import pb from '@/lib/pocketbase/client'
import { Button } from '@/components/ui/button'
import {
  CartaoEquip,
  Rotulo,
  inputCls,
  Carregando,
  Vazio,
  dataHoraBR,
  numeroBR,
} from '@/components/equipamentos/uiEquip'
import {
  listarPlanos,
  listarOS,
  criarOS,
  listarAtivos,
  atualizarAtivo,
  registrarEvento,
  listarUsuarios,
} from '@/services/equipamentos'
import { preventivaVencida } from '@/utils/regrasEquipamentos'
import type { Ativo, OrdemServico, PlanoManutencao } from '@/types/equipamentos'
import { DialogPlanoManutencao } from '@/components/equipamentos/DialogPlanoManutencao'
import { ChipObraEquip } from '@/components/equipamentos/ChipObraEquip'
import { DialogOS } from '@/components/equipamentos/DialogOS'
import { GraficoOSPorObra } from '@/components/equipamentos/GraficoOSPorObra'
import { FolhaOSEquip } from '@/components/equipamentos/FolhaOSEquip'
import { listarObras } from '@/services/obras'
import type { Obra } from '@/types'
import { useAuth } from '@/contexts/AuthContext'
import { useAlcadas } from '@/contexts/AlcadasContext'
import { podeGravar } from '@/lib/alcadas'
import { useToast } from '@/hooks/use-toast'
import { exportarManutencaoXlsx } from '@/components/equipamentos/exportarManutencaoXlsx'
import type { LinhaPlanoRel, LinhaOsRel } from '@/components/equipamentos/exportarManutencaoXlsx'
import {
  FolhaRelatorioManutencao,
  imprimirFolhaManutencao,
} from '@/components/equipamentos/FolhaRelatorioManutencao'
import { AssinaturaRascunho } from '@/components/AssinaturaRascunho'

/** Valor do select que significa "OS/plano sem obra" (ativo no Almoxarifado central). */
const SEM_OBRA = '__sem_obra__'

/** Status reais de OS (mesmos valores do tipo OrdemServico, usados na tela). */
const STATUS_OS = ['Aberta', 'Em execução', 'Concluída', 'Cancelada'] as const

/** Responsável da OS = usuário que a criou (campo real `criado_por` da
 * coleção equip_os — a UI não tem campo "responsável" próprio; é o mesmo
 * usuário dono da alçada de edição/assinatura da OS). */
type ResponsavelOS = { id: string; nome: string }

/** true quando a data (ISO) do registro cai no período De–Até (data de
 * criação, campo `created` do PocketBase). Datas vazias = sem filtro. */
function dentroDoPeriodo(iso: string | undefined, de: string, ate: string): boolean {
  if (!iso) return !de && !ate
  const dia = iso.slice(0, 10) // 'YYYY-MM-DD' — comparação lexicográfica segura
  if (de && dia < de) return false
  if (ate && dia > ate) return false
  return true
}

export function AbaManutencao({ idAbrir = '' }: { idAbrir?: string }) {
  const { usuario } = useAuth()
  const { toast } = useToast()
  const { nivel } = useAlcadas()
  // assinatura a risco no ato da impressão — EFÊMERA, nada vai ao banco
  const podeAssinarImpressao = podeGravar(nivel('Equipamentos'))
  const [assinaturaRascunho, setAssinaturaRascunho] = useState('')
  const [planos, setPlanos] = useState<PlanoManutencao[]>([])
  const [os, setOs] = useState<OrdemServico[]>([])
  const [ativos, setAtivos] = useState<Ativo[]>([])
  const [carregando, setCarregando] = useState(true)
  const [processando, setProcessando] = useState(false)
  const [dialogPlano, setDialogPlano] = useState(false)
  const [osSelecionada, setOsSelecionada] = useState<OrdemServico | null>(null)
  // ids das OS marcadas na lista, para a exportação em lote (um PDF com uma
  // folha por OS, na ordem da lista)
  const [selecionadas, setSelecionadas] = useState<string[]>([])
  // folhas print-only da exportação múltipla montadas só durante o print
  const [imprimindoMulti, setImprimindoMulti] = useState(false)
  const [filtroParado, setFiltroParado] = useState(false)
  const [statusFiltro, setStatusFiltro] = useState('')
  const [obras, setObras] = useState<Obra[]>([])
  const [busca, setBusca] = useState('')
  const [obraFiltro, setObraFiltro] = useState('')
  // filtro por responsável da OS (usuário criador, equip_os.criado_por);
  // '' = todos. A lista de opções é deduzida das OS carregadas.
  const [responsavelFiltro, setResponsavelFiltro] = useState('')
  const [responsaveis, setResponsaveis] = useState<ResponsavelOS[]>([])
  // período do GRÁFICO (data de criação da OS/plano) — não afeta as listas
  const [periodoDe, setPeriodoDe] = useState('')
  const [periodoAte, setPeriodoAte] = useState('')

  // form nova OS corretiva
  const [osAtivo, setOsAtivo] = useState('')
  const [osProblema, setOsProblema] = useState('')
  const [osParado, setOsParado] = useState(false)

  const recarregar = useCallback(async () => {
    setCarregando(true)
    try {
      const [p, o, a] = await Promise.all([listarPlanos(), listarOS(), listarAtivos()])
      setPlanos(p)
      setOs(o)
      setAtivos(a)
      listarObras()
        .then(setObras)
        .catch(() => setObras([]))
      // nomes dos responsáveis (criadores de OS): try/catch à parte —
      // sem a lista de nomes o filtro continua funcionando por id.
      listarUsuarios()
        .then((lista) => setResponsaveis(lista.map((u) => ({ id: u.id, nome: u.nome }))))
        .catch(() => setResponsaveis([]))
    } catch (e) {
      toast({
        title: 'Erro ao carregar manutenção.',
        description: (e as Error).message,
        variant: 'destructive',
      })
    } finally {
      setCarregando(false)
    }
  }, [toast])

  useEffect(() => {
    recarregar()
  }, [recarregar])

  // Notificação do sino: abre o diálogo da OS apontada por ?os=<id> assim que
  // a lista carrega (o sino navega para /equipamentos?os=...&aba=manutencao).
  // UMA vez por id (ref): recarregar a lista depois de gravar não reabre o
  // diálogo fechado pelo usuário.
  const jaAberta = useRef('')
  useEffect(() => {
    if (!idAbrir || carregando || jaAberta.current === idAbrir) return
    const achada = os.find((o) => o.id === idAbrir)
    if (achada) {
      jaAberta.current = idAbrir
      setOsSelecionada(achada)
    }
  }, [idAbrir, carregando, os])

  /** Nome do responsável (criador) de uma OS: da lista de usuários quando o
   * id está lá; fallback para o próprio id (mesma folga da regra de alçada). */
  const nomeResponsavel = useCallback(
    (id: string | '') => responsaveis.find((r) => r.id === id)?.nome || id || '—',
    [responsaveis],
  )

  function diasDesde(iso: string | null | undefined): number | null {
    if (!iso) return null
    const d = new Date(iso + (iso.length === 10 ? 'T12:00:00' : ''))
    if (isNaN(d.getTime())) return null
    return Math.floor((Date.now() - d.getTime()) / 86400000)
  }

  /** Filtro por obra: '' = todas; SEM_OBRA = sem obra (Almoxarifado central). */
  const casaObra = useCallback(
    (obra: string | '' | undefined) => {
      if (obraFiltro === SEM_OBRA) return !obra
      if (!obraFiltro) return true
      return obra === obraFiltro
    },
    [obraFiltro],
  )

  const estadoPlanos = useMemo(
    () =>
      planos.map((p) => {
        const ativo = p.ativo ? ativos.find((a) => a.id === p.ativo) : undefined
        // última OS preventiva CONCLUÍDA deste plano/ativo
        const ultima = os
          .filter((o) => o.tipo === 'Preventiva' && o.status === 'Concluída' && o.ativo === p.ativo)
          .sort((x, y) => (x.concluida_em < y.concluida_em ? 1 : -1))[0]
        const vencida = preventivaVencida({
          por_tempo_dias: p.por_tempo_dias,
          por_horas: p.por_horas,
          por_km: p.por_km,
          diasDesdeUltima: ultima?.concluida_em
            ? diasDesde(ultima.concluida_em.slice(0, 10))
            : null,
          horasDesdeUltima: ultima && ativo ? ativo.horimetro - (ultima.horas ?? 0) : null,
          kmDesdeUltima: null,
        })
        return { plano: p, ativo, vencida, ultima }
      }),
    [planos, os, ativos],
  )

  const q = busca.trim().toLowerCase()

  /** Seleção múltipla: limpa quando os filtros mudam (obra/busca/status/
   * responsável/parado). */
  useEffect(() => {
    setSelecionadas([])
  }, [busca, obraFiltro, statusFiltro, filtroParado, responsavelFiltro])

  /** Responsáveis que de fato têm OS na base carregada (deduzida, ordenada por
   * nome). Fonte: campo real `criado_por` de equip_os. */
  const opcoesResponsavel = useMemo(() => {
    const ids = new Set(os.map((o) => o.criado_por).filter(Boolean))
    return responsaveis
      .filter((r) => ids.has(r.id))
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  }, [os, responsaveis])

  /** Planos após o filtro de obra + busca por texto. */
  const planosFiltrados = useMemo(
    () =>
      estadoPlanos.filter(({ plano, ativo }) => {
        if (!casaObra(plano.obra)) return false
        if (!q) return true
        const partes = [
          plano.nome,
          ativo?.codigo_caf,
          ativo?.descricao,
          plano.obra_expanded?.nome,
          plano.referencia_manual,
        ]
        return partes.some((p) => (p || '').toLowerCase().includes(q))
      }),
    [estadoPlanos, casaObra, q],
  )

  async function gerarOSPreventiva(info: {
    plano: PlanoManutencao
    ativo?: Ativo
    vencida: boolean
  }) {
    if (!info.vencida || !info.ativo) return
    setProcessando(true)
    try {
      await criarOS({
        ativo: info.ativo.id,
        tipo: 'Preventiva',
        problema: `Preventiva vencida — ${info.plano.nome}`,
        executor: '',
        plano: info.plano.id,
        criado_por: usuario?.id || '',
      })
      await atualizarAtivo(info.ativo.id, {
        status: 'Bloqueado',
        bloqueado: true,
        motivo_bloqueio: 'Manutenção preventiva vencida (tempo/horas)',
      })
      await registrarEvento({
        ativo: info.ativo.id,
        tipo: 'Bloqueio',
        de: info.ativo.status,
        para: 'Bloqueado',
        detalhe: `Preventiva vencida (${info.plano.nome}) — OS preventiva gerada`,
        usuario: usuario?.name || '—',
      })
      toast({ title: 'OS preventiva gerada e ativo bloqueado.', variant: 'destructive' })
      recarregar()
    } catch (e) {
      toast({
        title: 'Erro ao gerar OS.',
        description: (e as Error).message,
        variant: 'destructive',
      })
    } finally {
      setProcessando(false)
    }
  }

  /** Botão "Abrir OS": não grava nada; abre o diálogo completo da OS já com
   * o ativo, o problema e o checkbox "parado" do cartão. A OS só é criada
   * ao salvar dentro do DialogOS. */
  function abrirDialogoOSCorretiva() {
    if (!osAtivo) {
      toast({ title: 'Selecione o ativo para abrir a OS.', variant: 'destructive' })
      return
    }
    // OS ainda sem id = modo criação do DialogOS
    setOsSelecionada({
      ativo: osAtivo,
      tipo: 'Corretiva',
      problema: osProblema,
      ativo_parado: osParado,
      criado_por: usuario?.id || '',
    } as unknown as OrdemServico)
  }

  /** Após a OS ser criada dentro do diálogo, limpa o cartão e recarrega. */
  function aposGravarOSCorretiva() {
    setOsAtivo('')
    setOsProblema('')
    setOsParado(false)
    recarregar()
  }

  if (carregando) return <Carregando />

  // Lista-base de OS: sem status escolhido = só as em aberto (comportamento de
  // sempre); com status escolhido = todas as OS daquele status (inclui
  // concluídas/canceladas, que hoje não aparecem na lista).
  const osBase = statusFiltro
    ? os.filter((o) => o.status === statusFiltro)
    : os.filter((o) => o.status === 'Aberta' || o.status === 'Em execução')

  const osAbertas = osBase
    .filter((o) => (filtroParado ? o.ativo_parado || !!o.parado_de : true))
    // responsável da OS = usuário criador (equip_os.criado_por); '' = todos
    .filter((o) => !responsavelFiltro || o.criado_por === responsavelFiltro)
    .filter((o) => {
      if (!casaObra(o.obra)) return false
      if (!q) return true
      const ativo = ativos.find((a) => a.id === o.ativo)
      const partes = [
        o.numero,
        o.tipo,
        o.problema,
        ativo?.codigo_caf,
        ativo?.descricao,
        o.obra_expanded?.nome,
      ]
      return partes.some((p) => (p || '').toLowerCase().includes(q))
    })

  /** Listas com obra + busca, recortadas TAMBÉM pelo período do gráfico
   * (data de criação do registro). Só alimentam o gráfico — as listas de
   * planos/OS abaixo continuam com os dados completos, sem o período.
   * (Const simples: ficam após o early-return de carregamento.) */
  const planosPeriodo = planosFiltrados.filter(({ plano }) =>
    dentroDoPeriodo(plano.created, periodoDe, periodoAte),
  )
  const osPeriodo = osAbertas.filter((o) => dentroDoPeriodo(o.created, periodoDe, periodoAte))
  const periodoAtivo = !!(periodoDe || periodoAte)

  /** Linhas do RELATÓRIO (.xlsx e PDF) — planos/OS com o ESTADO FILTRADO atual
   *  (obra, busca, status, responsável, "somente ativo parado"), MESMAS linhas
   *  que alimentam o Excel. O período do gráfico continua não afetando as
   *  listas nem as exportações (mesma decisão da v0.0.170). */
  const linhasPlanosRel: LinhaPlanoRel[] = planosFiltrados.map(
    ({ plano, ativo, vencida, ultima }) => ({
      plano,
      ativo,
      vencida,
      ultimaConcluidaEm: ultima?.concluida_em || null,
    }),
  )
  const linhasOsRel: LinhaOsRel[] = osAbertas.map((o) => ({
    os: o,
    ativo: ativos.find((a) => a.id === o.ativo),
    responsavel: nomeResponsavel(o.criado_por),
  }))
  /** Filtros ativos em texto (topo da folha PDF e do Excel). */
  const filtrosTxt = [
    obraFiltro
      ? `obra: ${obraFiltro === SEM_OBRA ? 'Sem obra / Almoxarifado central' : obras.find((o) => o.id === obraFiltro)?.nome || obraFiltro}`
      : '',
    busca.trim() ? `busca: "${busca.trim()}"` : '',
    statusFiltro ? `status da OS: ${statusFiltro}` : '',
    responsavelFiltro
      ? `responsável: ${responsaveis.find((r) => r.id === responsavelFiltro)?.nome || responsavelFiltro}`
      : '',
    filtroParado ? 'somente ativo parado' : '',
  ]
    .filter(Boolean)
    .join(' · ')

  /** Exporta o relatório em PDF pela janela de impressão do navegador
   *  (folha print-only #impressao-rel-manutencao; mesmo padrão do Resumo de
   *  custos). Sem dados após os filtros: nem abre. */
  const exportarPdfManutencao = () => {
    if (linhasPlanosRel.length === 0 && linhasOsRel.length === 0) return
    toast({
      title: 'Escolha "Salvar como PDF"',
      description:
        'No diálogo de impressão do navegador, selecione "Salvar como PDF" como destino para gerar o arquivo.',
    })
    imprimirFolhaManutencao()
  }

  // A seleção vive dentro do resultado dos filtros: quando obra/busca/status/
  // parado mudam, a lista muda e a seleção é limpa (requisito do usuário).
  const idsVisiveis = new Set(osAbertas.map((o) => o.id))
  const idsSelecionadas = selecionadas.filter((id) => idsVisiveis.has(id))
  const selecionadasOrdenadas = osAbertas.filter((o) => idsSelecionadas.includes(o.id))
  const todasMarcadas = osAbertas.length > 0 && idsSelecionadas.length === osAbertas.length

  /** Exporta as OS selecionadas em UM documento: uma folha por OS (folhas
   *  FolhaOSEquip, mesmo padrão da impressão individual do diálogo), com
   *  quebra de página entre elas. As folhas print-only só entram na árvore no
   *  clique (e saem depois, para o print CSS do diálogo individual continuar
   *  valendo quando ele estiver aberto); espera um frame para as fotos
   *  terminarem de renderizar antes de chamar window.print(). Sem dependência
   *  nova: o PDF vem do "Salvar como PDF" do navegador. Leitura — qualquer um
   *  que vê a lista exporta (mesmo critério da impressão individual). */
  async function exportarSelecionadas() {
    if (idsSelecionadas.length === 0) {
      toast({ title: 'Selecione as OS para exportar.', variant: 'destructive' })
      return
    }
    setImprimindoMulti(true)
    toast({
      title: 'Escolha "Salvar como PDF"',
      description: `Um documento com ${idsSelecionadas.length} folha(s), uma por OS. No diálogo de impressão do navegador, selecione "Salvar como PDF" como destino para gerar o arquivo.`,
    })
    // deixa o React montar as folhas antes de abrir o diálogo de impressão
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    window.print()
    setImprimindoMulti(false)
    // seleção limpa após exportar (requisito do usuário)
    setSelecionadas([])
  }

  return (
    <div className="space-y-6">
      {/* Filtros: busca por texto + obra (aplicam a planos e OS) */}
      <CartaoEquip>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label htmlFor="manut-busca" className="mb-1 block text-sm font-medium text-slate-700">
              Buscar
            </label>
            <input
              id="manut-busca"
              className={inputCls}
              placeholder="Nº, ativo, problema, plano…"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="manut-obra" className="mb-1 block text-sm font-medium text-slate-700">
              Obra
            </label>
            <select
              id="manut-obra"
              className={inputCls}
              value={obraFiltro}
              onChange={(e) => setObraFiltro(e.target.value)}
            >
              <option value="">Todas as obras</option>
              {obras.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.codigo ? `${o.codigo} — ${o.nome}` : o.nome}
                </option>
              ))}
              <option value={SEM_OBRA}>Sem obra / Almoxarifado central</option>
            </select>
          </div>
          <div>
            <label htmlFor="manut-status" className="mb-1 block text-sm font-medium text-slate-700">
              Status da OS
            </label>
            <select
              id="manut-status"
              className={inputCls}
              value={statusFiltro}
              onChange={(e) => setStatusFiltro(e.target.value)}
            >
              <option value="">Todos os status</option>
              {STATUS_OS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor="manut-responsavel"
              className="mb-1 block text-sm font-medium text-slate-700"
            >
              Responsável
            </label>
            <select
              id="manut-responsavel"
              className={inputCls}
              value={responsavelFiltro}
              onChange={(e) => setResponsavelFiltro(e.target.value)}
            >
              <option value="">Todos os responsáveis</option>
              {opcoesResponsavel.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.nome || r.id}
                </option>
              ))}
            </select>
          </div>
          {/* Período do gráfico: data de criação da OS/plano (não afeta as listas) */}
          <div className="mt-1 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
            <div>
              <label
                htmlFor="manut-periodo-de"
                className="mb-1 block text-sm font-medium text-slate-700"
              >
                Período do gráfico — De
              </label>
              <input
                id="manut-periodo-de"
                type="date"
                className={inputCls}
                value={periodoDe}
                onChange={(e) => setPeriodoDe(e.target.value)}
              />
            </div>
            <div>
              <label
                htmlFor="manut-periodo-ate"
                className="mb-1 block text-sm font-medium text-slate-700"
              >
                Até
              </label>
              <input
                id="manut-periodo-ate"
                type="date"
                className={inputCls}
                value={periodoAte}
                onChange={(e) => setPeriodoAte(e.target.value)}
              />
            </div>
            {periodoAtivo && (
              <Button
                variant="outline"
                className="min-h-11"
                onClick={() => {
                  setPeriodoDe('')
                  setPeriodoAte('')
                }}
              >
                <X className="h-4 w-4" aria-hidden="true" />
                Limpar período
              </Button>
            )}
          </div>
        </div>
      </CartaoEquip>

      {/* Gráfico: OS em aberto e planos por obra (obra + busca + período do gráfico) */}
      <GraficoOSPorObra
        osAbertas={osPeriodo}
        planosFiltrados={planosPeriodo}
        periodo={{ de: periodoDe, ate: periodoAte }}
      />

      {/* Exportação do relatório (.xlsx e PDF) com o estado filtrado atual */}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button
          variant="outline"
          className="min-h-11"
          disabled={linhasPlanosRel.length === 0 && linhasOsRel.length === 0}
          title={
            linhasPlanosRel.length === 0 && linhasOsRel.length === 0
              ? 'Nada para exportar'
              : undefined
          }
          onClick={() => {
            if (linhasPlanosRel.length === 0 && linhasOsRel.length === 0) {
              toast({
                title: 'Nada para exportar.',
                description: 'Nenhum plano ou OS com os filtros atuais.',
                variant: 'destructive',
              })
              return
            }
            exportarManutencaoXlsx(linhasPlanosRel, linhasOsRel)
            toast({ title: 'Relatório de manutenção exportado.' })
          }}
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          Exportar Excel (.xlsx)
        </Button>
        <Button
          variant="outline"
          className="min-h-11"
          disabled={linhasPlanosRel.length === 0 && linhasOsRel.length === 0}
          title={
            linhasPlanosRel.length === 0 && linhasOsRel.length === 0
              ? 'Nada para exportar'
              : undefined
          }
          onClick={exportarPdfManutencao}
        >
          <FileDown className="h-4 w-4" aria-hidden="true" />
          Exportar PDF
        </Button>
      </div>
      {linhasPlanosRel.length === 0 && linhasOsRel.length === 0 && (
        <p className="text-xs text-slate-500" role="status">
          Nada para exportar com os filtros atuais.
        </p>
      )}

      {/* Ordens de serviço */}
      <section>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-slate-800">
            {statusFiltro
              ? `Ordens de serviço — ${statusFiltro} (${osAbertas.length})`
              : `Ordens de serviço abertas (${osAbertas.length})`}
          </h2>
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
              <input
                type="checkbox"
                checked={filtroParado}
                onChange={(e) => setFiltroParado(e.target.checked)}
                className="h-4 w-4"
              />
              Somente ativo parado
            </label>
            {/* Seleção múltipla + exportação das selecionadas em um único PDF */}
            <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
              <input
                type="checkbox"
                aria-label="Selecionar todas as OS listadas"
                checked={todasMarcadas}
                onChange={(e) =>
                  setSelecionadas(e.target.checked ? osAbertas.map((o) => o.id) : [])
                }
                className="h-4 w-4"
              />
              Selecionar todas
            </label>
            <Button
              size="sm"
              variant="outline"
              className="min-h-11"
              disabled={idsSelecionadas.length === 0}
              onClick={exportarSelecionadas}
              aria-label={
                idsSelecionadas.length > 0
                  ? `Exportar PDF de ${idsSelecionadas.length} OS selecionadas`
                  : 'Selecione as OS para exportar'
              }
            >
              <FileText className="h-4 w-4" aria-hidden="true" />
              {idsSelecionadas.length > 0
                ? `Exportar PDF (${idsSelecionadas.length})`
                : 'Exportar PDF'}
            </Button>
          </div>
        </div>
        {osAbertas.length === 0 ? (
          <Vazio>
            {responsavelFiltro && !os.some((o) => o.criado_por === responsavelFiltro)
              ? 'Nenhuma OS deste responsável.'
              : (
                    statusFiltro
                      ? os.some((o) => o.status === statusFiltro)
                      : os.some((o) => o.status === 'Aberta' || o.status === 'Em execução')
                  )
                ? 'Nenhuma OS com os filtros atuais.'
                : statusFiltro
                  ? `Nenhuma OS ${statusFiltro.toLowerCase()}.`
                  : 'Nenhuma OS aberta.'}
          </Vazio>
        ) : (
          <ul className="space-y-1.5">
            {osAbertas.map((o) => {
              const ativo = ativos.find((a) => a.id === o.ativo)
              const marcada = idsSelecionadas.includes(o.id)
              return (
                <li
                  key={o.id}
                  className={`rounded-lg border px-3 py-2 text-sm ${
                    marcada ? 'border-sky-300 bg-sky-50/70' : 'border-slate-200 bg-white/95'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="checkbox"
                      aria-label={`Selecionar OS ${o.numero} para exportar em PDF`}
                      checked={marcada}
                      onChange={(e) =>
                        setSelecionadas((p) =>
                          e.target.checked ? [...p, o.id] : p.filter((id) => id !== o.id),
                        )
                      }
                      className="h-4 w-4"
                    />
                    <span className="font-mono font-semibold text-slate-800">{o.numero}</span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                        o.tipo === 'Preventiva'
                          ? 'bg-sky-100 text-sky-800'
                          : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {o.tipo}
                    </span>
                    <span className="text-slate-700">
                      {ativo ? `${ativo.codigo_caf} — ${ativo.descricao}` : o.ativo}
                    </span>
                  </div>
                  <p className="text-slate-600">{o.problema}</p>
                  <p className="text-[11px] text-slate-500">
                    aberta em {dataHoraBR(o.aberta_em)}
                    {o.parado_de || o.ativo_parado ? ' · ativo PARADO' : ''}
                  </p>
                  {/* obra da OS (acompanha o ativo) — chip discreto */}
                  <div className="mt-1">
                    <ChipObraEquip idObra={o.obra} nomeObra={o.obra_expanded?.nome} />
                  </div>
                  <div className="mt-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      className="min-h-11"
                      disabled={processando}
                      onClick={() => setOsSelecionada(o)}
                    >
                      Abrir OS / Concluir
                    </Button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {/* Abrir OS corretiva */}
      <CartaoEquip>
        <h3 className="mb-3 font-semibold text-slate-800">Abrir OS corretiva</h3>
        <div className="grid gap-3 md:grid-cols-2">
          <div>
            <Rotulo htmlFor="os-ativo">Ativo</Rotulo>
            <select
              id="os-ativo"
              className={inputCls}
              value={osAtivo}
              onChange={(e) => setOsAtivo(e.target.value)}
            >
              <option value="">Selecione…</option>
              {ativos
                .filter((a) => a.classe !== 'A')
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.codigo_caf} — {a.descricao}
                  </option>
                ))}
            </select>
          </div>
          <div>
            <Rotulo htmlFor="os-problema">Problema relatado</Rotulo>
            <textarea
              id="os-problema"
              className={inputCls}
              rows={2}
              value={osProblema}
              onChange={(e) => setOsProblema(e.target.value)}
            />
          </div>
        </div>
        <label className="mt-2 flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={osParado}
            onChange={(e) => setOsParado(e.target.checked)}
            className="h-4 w-4"
          />
          Ativo parado (bloqueia o ativo até a conclusão)
        </label>
        <div className="mt-3 flex justify-end">
          <Button className="min-h-11" disabled={processando} onClick={abrirDialogoOSCorretiva}>
            Abrir OS
          </Button>
        </div>
      </CartaoEquip>

      {/* Planos preventivos */}
      <section>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-slate-800">
            Planos preventivos ({planosFiltrados.length})
          </h2>
          <Button className="min-h-11" onClick={() => setDialogPlano(true)}>
            Novo plano
          </Button>
        </div>
        {planos.length === 0 ? (
          <Vazio>Nenhum plano cadastrado.</Vazio>
        ) : planosFiltrados.length === 0 ? (
          <Vazio>Nenhum plano encontrado com os filtros atuais.</Vazio>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {planosFiltrados.map(({ plano, ativo, vencida, ultima }) => (
              <CartaoEquip key={plano.id} className={vencida ? 'border-red-300 bg-red-50/60' : ''}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-semibold text-slate-900">{plano.nome}</h3>
                  {vencida ? (
                    <span className="rounded-full border border-red-300 bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-800">
                      VENCIDA
                    </span>
                  ) : (
                    <span className="rounded-full border border-emerald-300 bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                      Em dia
                    </span>
                  )}
                </div>
                <p className="mt-1 text-sm text-slate-600">
                  {ativo ? `${ativo.codigo_caf} — ${ativo.descricao}` : 'Sem ativo vinculado'}
                  {ativo ? ` · horímetro ${numeroBR(ativo.horimetro)} h` : ''}
                </p>
                <p className="text-xs text-slate-500">
                  {[
                    plano.por_tempo_dias && `a cada ${plano.por_tempo_dias} dias`,
                    plano.por_horas && `a cada ${plano.por_horas} h`,
                    plano.por_km && `a cada ${plano.por_km} km`,
                  ]
                    .filter(Boolean)
                    .join(' · ') || 'Sem critério'}
                  {ultima?.concluida_em
                    ? ` · última: ${dataHoraBR(ultima.concluida_em)}`
                    : ' · nunca realizada'}
                </p>
                {/* obra do plano (acompanha o ativo) — chip discreto */}
                <div className="mt-1.5">
                  <ChipObraEquip idObra={plano.obra} nomeObra={plano.obra_expanded?.nome} />
                </div>
                {vencida && (
                  <div className="mt-2">
                    <Button
                      size="sm"
                      className="min-h-11"
                      variant="destructive"
                      disabled={processando || !ativo}
                      onClick={() => gerarOSPreventiva({ plano, ativo, vencida })}
                    >
                      Gerar OS preventiva e bloquear
                    </Button>
                  </div>
                )}
              </CartaoEquip>
            ))}
          </div>
        )}
      </section>

      {/* Assinatura a risco no ato da impressão (EFÊMERA — nada vai ao banco). */}
      {(linhasPlanosRel.length > 0 || linhasOsRel.length > 0) && (
        <section aria-label="Assinatura do relatório de manutenção" className="print:hidden">
          <AssinaturaRascunho
            papel="Responsável pelo relatório de manutenção"
            podeAssinar={podeAssinarImpressao}
            avisoSemAlcada="Sem alçada de gravação em Equipamentos: você pode imprimir o relatório, mas a área de assinatura sai em branco."
            aoDesenhar={setAssinaturaRascunho}
          />
        </section>
      )}

      {/* Diálogo completo do plano de manutenção */}
      <DialogPlanoManutencao
        aberto={dialogPlano}
        onFechar={() => setDialogPlano(false)}
        aoGravar={recarregar}
        ativos={ativos}
      />

      {/* Diálogo completo da OS (execução, fotos, histórico, orçamento) */}
      {osSelecionada && (
        <DialogOS
          os={osSelecionada}
          ativo={ativos.find((a) => a.id === osSelecionada.ativo)}
          historico={os.filter((x) => x.ativo === osSelecionada.ativo)}
          aberto={!!osSelecionada}
          onFechar={() => setOsSelecionada(null)}
          aoGravar={osSelecionada.id ? recarregar : aposGravarOSCorretiva}
        />
      )}

      {/* Folhas de impressão da EXPORTAÇÃO MÚLTIPA — fora do modal, print-only.
          Uma folha por OS selecionada, na ordem da lista, cada uma idêntica à
          folha individual (FolhaOSEquip). A seleção é limpa ao exportar. */}
      {imprimindoMulti && selecionadasOrdenadas.length > 0 && (
        <div
          id="impressao-os-equip-multi"
          className="hidden print:block"
          role="figure"
          aria-label={`Impressão de ${selecionadasOrdenadas.length} OS de equipamento`}
        >
          {selecionadasOrdenadas.map((o, i) => (
            <div key={o.id} className="folha-os-multi">
              <FolhaOSEquip
                os={o}
                ativo={ativos.find((a) => a.id === o.ativo)}
                assinatura={o.assinatura_risco || ''}
              />
              {i < selecionadasOrdenadas.length - 1 && <div className="quebra-pagina" />}
            </div>
          ))}
        </div>
      )}

      {/* Folha de impressão do RELATÓRIO — print-only, mesmo estado filtrado do
          Excel; só sai no papel quando o Exportar PDF isola o body. */}
      <FolhaRelatorioManutencao
        planos={linhasPlanosRel}
        os={linhasOsRel}
        filtros={filtrosTxt}
        assinatura={assinaturaRascunho}
        emitidoEm={dataHoraBR(new Date().toISOString())}
      />

      <style>{`
        @media print {
          body * { visibility: hidden; }
          #impressao-os-equip-multi, #impressao-os-equip-multi * { visibility: visible; }
          #impressao-os-equip-multi {
            position: absolute;
            inset: 0 auto auto 0;
            width: 100%;
            margin: 0;
            padding: 8mm;
            background: #fff !important;
            color: #0f172a !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          #impressao-os-equip-multi .quebra-pagina { page-break-after: always; }
          body { background: #fff !important; }
        }
      `}</style>
    </div>
  )
}
