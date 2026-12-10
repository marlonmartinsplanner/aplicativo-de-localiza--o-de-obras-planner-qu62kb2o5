import { useEffect, useMemo, useState } from 'react'
import { toast } from '@/hooks/use-toast'
import { useAuth } from '@/contexts/AuthContext'
import { CartaoEquip, Rotulo, inputCls, Vazio, dataBR } from '@/components/equipamentos/uiEquip'
import { FaixaQual, CarimboFvs, AZUL_QUAL, VERMELHO_NC } from '@/components/qualidade/uiQual'
import { podeGravar, ehMaster } from '@/lib/alcadas'
import { useAlcadas } from '@/contexts/AlcadasContext'
import { AssinaturaRisco } from '@/components/AssinaturaRisco'
import { ImagemAssinaturaImpressa } from '@/components/ImagemAssinaturaImpressa'
import { Plus } from 'lucide-react'
import DialogNovaFvs, { type DadosNovaFvs } from './DialogNovaFvs'
import { CabecalhoImpressao } from '@/components/CabecalhoImpressao'
import { urlArquivoDe } from '@/services/qualidade'
import {
  listarFvs,
  listarObrasQual,
  listarModelos,
  criarFvs,
  atualizarFvs,
  concluirFvs,
  criarReinspecao,
} from '@/services/qualidade'
import {
  statusFvs,
  itensCriticosNaoConformes,
  podeConcluirFvs,
  itemVazio,
  MODELOS_SEED,
} from '@/utils/regrasQualidade'
import type { Fvs, ItemFvs, ModeloServico, ObraResumo } from '@/types/qualidade'
import pb from '@/lib/pocketbase/client'
import type { RecordModel } from 'pocketbase'

function compressaFoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      const maxLado = 1280
      const escala = Math.min(1, maxLado / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = Math.round(img.width * escala)
      c.height = Math.round(img.height * escala)
      c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(url)
      let qualidade = 0.7
      let dado = c.toDataURL('image/jpeg', qualidade)
      // comprime até ~200 KB
      while (dado.length > 200 * 1024 * 1.37 && qualidade > 0.3) {
        qualidade -= 0.1
        dado = c.toDataURL('image/jpeg', qualidade)
      }
      resolve(dado)
    }
    img.onerror = reject
    img.src = url
  })
}

function BotaoRes({
  v,
  atual,
  aoTrocar,
}: {
  v: 'S' | 'N' | 'NA'
  atual: string
  aoTrocar: (r: 'S' | 'N' | 'NA') => void
}) {
  const ativo = atual === v
  const cor = v === 'S' ? '#15803d' : v === 'N' ? VERMELHO_NC : '#475569'
  return (
    <button
      type="button"
      aria-pressed={ativo}
      aria-label={v === 'S' ? 'Conforme' : v === 'N' ? 'Não conforme' : 'Não se aplica'}
      onClick={() => aoTrocar(v)}
      className="min-h-11 flex-1 rounded-md border-2 px-2 text-xs font-bold uppercase transition-colors sm:text-sm"
      style={{
        backgroundColor: ativo ? cor : '#fff',
        color: ativo ? '#fff' : cor,
        borderColor: cor,
      }}
    >
      {v === 'S' ? 'C' : v === 'N' ? 'NC' : 'NA'}
    </button>
  )
}

export default function AbaFvs() {
  const { usuario } = useAuth() as { usuario?: { name?: string; email?: string } | null }
  const [fichas, setFichas] = useState<Fvs[]>([])
  const [obras, setObras] = useState<ObraResumo[]>([])
  const [modelos, setModelos] = useState<ModeloServico[]>([])
  const [selecionada, setSelecionada] = useState<Fvs | null>(null)
  const [busca, setBusca] = useState('')
  const [filtroStatus, setFiltroStatus] = useState('')
  const [carregando, setCarregando] = useState(true)
  const [novaAberta, setNovaAberta] = useState(false)
  const { nivel } = useAlcadas()
  // Alçada: criar FVS exige gravação no módulo Qualidade (EDITAR/MODIFICAR) —
  // masters Marlon/Carla sempre (padrão do app). Assinar segue o mesmo gate da
  // edição de registro: criador, master, ou com alçada de gravação no módulo.
  const podeCriar = podeGravar(nivel('Qualidade'))
  const podeEditarRegistro = (criadoPor?: string) => {
    if (!usuario || !podeCriar) return false
    if (ehMaster(usuario.email)) return true
    const eu = usuario.name || ''
    return !!criadoPor && (criadoPor === eu || criadoPor === usuario.email)
  }

  const recarregar = async (): Promise<Fvs[]> => {
    const fs = await listarFvs()
    setFichas(fs)
    return fs
  }

  useEffect(() => {
    Promise.all([listarFvs(), listarObrasQual(), listarModelos()])
      .then(([fs, os, ms]) => {
        setFichas(fs)
        setObras(
          os.map((o) => ({ id: o.id, codigo: o.codigo, nome: o.nome, municipio: o.municipio })),
        )
        setModelos(
          ms.length > 0
            ? ms
            : MODELOS_SEED.map((m, i) => ({
                id: 'seed-' + i,
                nome: m.nome,
                itens: [] as ItemFvs[],
                ativo: true,
                created: '',
                updated: '',
              })),
        )
        setSelecionada(fs[0] || null)
      })
      .finally(() => setCarregando(false))
  }, [])

  const lista = useMemo(() => {
    const t = busca.toLowerCase()
    return fichas.filter((f) => {
      const obraNome = (f as any).obra_expanded?.nome?.toLowerCase() || ''
      const casa = (
        (f.numero_fvs || '') +
        ' ' +
        f.servico +
        ' ' +
        f.empreiteiro +
        ' ' +
        f.frente +
        ' ' +
        f.trecho +
        ' ' +
        f.estaca +
        ' ' +
        obraNome
      ).toLowerCase()
      if (t && !casa.includes(t)) return false
      if (filtroStatus && f.status !== filtroStatus) return false
      return true
    })
  }, [fichas, busca, filtroStatus])

  // Nova FVS: cria a ficha (a numeração FVS.NNNN0 vem do hook de servidor;
  // a UI só salva e recarrega a lista mostrando o número atribuído).
  const criarNovaFvs = async (dados: DadosNovaFvs, itens: ItemFvs[]): Promise<Fvs | null> => {
    try {
      const nova = await criarFvs(dados, itens)
      await recarregar()
      setSelecionada(nova)
      toast({
        title: 'FVS criada',
        description: `Número atribuído: ${nova.numero_fvs || '—'} (em preenchimento).`,
      })
      return nova
    } catch (err) {
      toast({
        title: 'Erro ao criar FVS',
        description: String((err as Error).message),
        variant: 'destructive',
      })
      return null
    }
  }

  const aoEscolherServico = async (nome: string) => {
    if (!nome) return
    const seed = MODELOS_SEED.find((m) => m.nome === nome)
    const modelo = modelos.find((m) => m.nome === nome)
    const itens: ItemFvs[] = (seed?.itens || modelo?.itens || []).map((i) => ({
      ...itemVazio(),
      ...i,
    }))
    if (itens.length === 0) {
      toast({
        title: 'Modelo sem itens',
        description: 'Este modelo não tem itens cadastrados.',
        variant: 'destructive',
      })
      return
    }
    if (!selecionada?.obra || (!selecionada?.servico && !nome)) {
      toast({
        title: 'Preencha obra e serviço antes de carregar o modelo.',
        variant: 'destructive',
      })
      return
    }
    try {
      const nova = await criarFvs({ ...selecionada, servico: nome, itens }, itens)
      await recarregar()
      setSelecionada(nova)
      toast({
        title: 'FVS criada',
        description: `Modelo "${nome}" carregado com ${itens.length} itens.`,
      })
    } catch (err) {
      toast({
        title: 'Erro ao criar FVS',
        description: String((err as Error).message),
        variant: 'destructive',
      })
    }
  }

  const salvarCabecalho = async (campo: string, valor: string) => {
    if (!selecionada) return
    const nova = { ...selecionada, [campo]: valor }
    setSelecionada(nova)
    try {
      await atualizarFvs(selecionada.id, { [campo]: valor })
    } catch (err) {
      toast({
        title: 'Erro ao salvar',
        description: String((err as Error).message),
        variant: 'destructive',
      })
    }
  }

  const responder = (idx: number, resultado: 'S' | 'N' | 'NA') => {
    if (!selecionada) return
    const itens = selecionada.itens.map((i, k) => (k === idx ? { ...i, resultado } : i))
    setSelecionada({ ...selecionada, itens, status: statusFvs(itens) })
  }

  const salvarItens = async () => {
    if (!selecionada) return
    try {
      const status = statusFvs(selecionada.itens)
      const atualizada = (await atualizarFvs(selecionada.id, {
        itens: selecionada.itens,
        status,
      })) as unknown as Fvs
      setSelecionada(atualizada)
      await recarregar()
      toast({ title: 'Itens salvos', description: 'Status: ' + status })
    } catch (err) {
      toast({
        title: 'Erro ao salvar itens',
        description: String((err as Error).message),
        variant: 'destructive',
      })
    }
  }

  const concluir = async () => {
    if (!selecionada) return
    if (!podeConcluirFvs(selecionada.itens)) {
      toast({ title: 'Responda todos os itens antes de concluir.', variant: 'destructive' })
      return
    }
    try {
      const atualizada = (await concluirFvs(selecionada.id)) as unknown as Fvs
      setSelecionada(atualizada)
      await recarregar()
      const criticos = itensCriticosNaoConformes(selecionada.itens)
      toast({
        title: atualizada.status === 'Bloqueada' ? 'FVS BLOQUEADA' : 'FVS LIBERADA',
        description:
          atualizada.status === 'Bloqueada'
            ? criticos.length > 0
              ? `${criticos.length} RNC(s) críticas geradas automaticamente. Liberação somente por reinspeção.`
              : 'Liberação somente por reinspeção.'
            : '100% dos itens aplicáveis conformes.',
        variant: atualizada.status === 'Bloqueada' ? 'destructive' : 'default',
      })
    } catch (err) {
      toast({
        title: 'Erro ao concluir',
        description: String((err as Error).message),
        variant: 'destructive',
      })
    }
  }

  const reinspecao = async () => {
    if (!selecionada) return
    try {
      const nova = await criarReinspecao(selecionada)
      await recarregar()
      setSelecionada(nova)
      toast({
        title: 'Reinspeção criada',
        description: 'Itens copiados com resultados zerados, ligada à FVS original.',
      })
    } catch (err) {
      toast({
        title: 'Erro ao criar reinspeção',
        description: String((err as Error).message),
        variant: 'destructive',
      })
    }
  }

  const adicionarFoto = async (file: File, legenda: string) => {
    if (!selecionada) return
    if (file.size > 2 * 1024 * 1024) {
      toast({ title: 'Foto maior que 2 MB', variant: 'destructive' })
      return
    }
    const dados = await compressaFoto(file)
    const blob = await (await fetch(dados)).blob()
    const form = new FormData()
    form.append('fotos+', blob, file.name.replace(/\.[^.]+$/, '.jpg'))
    const atualizada = (await pb
      .collection('qual_fvs')
      .update(selecionada.id, form)) as unknown as Fvs
    setSelecionada(atualizada)
    await recarregar()
    toast({ title: 'Foto anexada', description: legenda || 'Sem legenda.' })
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(280px,340px)_1fr] print:block">
      {/* lista à esquerda */}
      <div className="space-y-3 print:hidden">
        {/* Nova FVS: botão evidente no topo da lista, com trava de alçada */}
        <button
          type="button"
          onClick={() => setNovaAberta(true)}
          disabled={!podeCriar || carregando}
          aria-label="Nova FVS"
          title={
            podeCriar
              ? 'Criar uma nova FVS em branco'
              : 'Sem alçada de gravação no módulo Qualidade'
          }
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-md px-4 text-sm font-bold uppercase tracking-wide text-white shadow-sm transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          style={{ backgroundColor: podeCriar ? AZUL_QUAL : '#94a3b8' }}
        >
          <Plus size={18} aria-hidden="true" />
          Nova FVS
        </button>
        {!podeCriar && (
          <p role="note" className="text-xs text-amber-700">
            Sem alçada de gravação em Qualidade: você pode consultar as fichas, mas não criar.
          </p>
        )}
        <CartaoEquip>
          <Rotulo htmlFor="fvs-busca">Buscar (nº, obra, serviço, local ou empreiteiro)</Rotulo>
          <input
            id="fvs-busca"
            className={inputCls}
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Ex.: FVS.00010, meio-fio, Frente A…"
          />
          <div className="mt-2">
            <Rotulo htmlFor="fvs-status">Filtrar por status</Rotulo>
            <select
              id="fvs-status"
              className={inputCls}
              value={filtroStatus}
              onChange={(e) => setFiltroStatus(e.target.value)}
            >
              <option value="">Todos</option>
              <option>Liberada</option>
              <option>Bloqueada</option>
              <option>Em preenchimento</option>
            </select>
          </div>
        </CartaoEquip>
        <CartaoEquip className="p-0 print:hidden">
          <FaixaQual>
            <h3 className="text-sm font-bold uppercase tracking-wide">Fichas ({lista.length})</h3>
          </FaixaQual>
          {lista.length === 0 ? (
            <Vazio>Nenhuma ficha encontrada.</Vazio>
          ) : (
            <ul className="divide-y divide-slate-100">
              {lista.map((f) => (
                <li key={f.id}>
                  <button
                    type="button"
                    onClick={() => setSelecionada(f)}
                    className={
                      'w-full px-3 py-2.5 text-left hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-500 ' +
                      (selecionada?.id === f.id ? 'bg-slate-100' : '')
                    }
                  >
                    <p className="text-sm font-semibold text-slate-800">
                      {f.numero_fvs ? (
                        <span className="mr-1 font-mono text-xs" style={{ color: AZUL_QUAL }}>
                          {f.numero_fvs}
                        </span>
                      ) : null}
                      {f.servico}
                    </p>
                    <p className="text-xs text-slate-500">
                      {(f as any).obra_expanded?.nome || '—'} · {dataBR(f.data_inspecao)} ·{' '}
                      {f.empreiteiro || '—'}
                    </p>
                    <CarimboFvs status={f.status} className="mt-1 scale-90 origin-left" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </CartaoEquip>

        <DialogNovaFvs
          aberto={novaAberta}
          onAbrirMudou={setNovaAberta}
          obras={obras}
          verificadorPadrao={usuario?.name || ''}
          aoCriar={criarNovaFvs}
        />
      </div>

      {/* ficha à direita */}
      <div className="space-y-3 print:hidden">
        {!selecionada ? (
          <CartaoEquip>
            <Vazio>
              Selecione uma ficha à esquerda, crie uma Nova FVS ou carregue um modelo pronto na
              ficha aberta.
            </Vazio>
          </CartaoEquip>
        ) : (
          <>
            <CartaoEquip className="p-0">
              <FaixaQual>
                <h3 className="text-sm font-bold uppercase tracking-wide">
                  Ficha de Verificação de Serviço
                  {selecionada.numero_fvs ? (
                    <span className="ml-2 font-mono text-sm font-normal tracking-normal">
                      {selecionada.numero_fvs}
                    </span>
                  ) : null}
                </h3>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    aria-label="Imprimir ficha FVS"
                    className="min-h-9 rounded-md bg-white/15 px-3 text-xs font-bold uppercase tracking-wide text-white hover:bg-white/25"
                  >
                    🖨 Imprimir
                  </button>
                  <CarimboFvs status={selecionada.status} />
                </div>
              </FaixaQual>
              <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2">
                <div>
                  <Rotulo htmlFor="fvs-obra">Obra *</Rotulo>
                  <select
                    id="fvs-obra"
                    className={inputCls}
                    value={selecionada.obra}
                    disabled={selecionada.concluida}
                    onChange={(e) => salvarCabecalho('obra', e.target.value)}
                  >
                    <option value="">—</option>
                    {obras.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.nome}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <Rotulo htmlFor="fvs-contrato">Contrato</Rotulo>
                  <input
                    id="fvs-contrato"
                    className={inputCls}
                    value={selecionada.contrato}
                    disabled={selecionada.concluida}
                    onChange={(e) => salvarCabecalho('contrato', e.target.value)}
                  />
                </div>
                <div>
                  <Rotulo htmlFor="fvs-medicao">Medição nº</Rotulo>
                  <input
                    id="fvs-medicao"
                    className={inputCls}
                    value={selecionada.medicao_num}
                    disabled={selecionada.concluida}
                    onChange={(e) => salvarCabecalho('medicao_num', e.target.value)}
                  />
                </div>
                <div>
                  <Rotulo htmlFor="fvs-eng">Engenheiro</Rotulo>
                  <input
                    id="fvs-eng"
                    className={inputCls}
                    value={selecionada.engenheiro}
                    disabled={selecionada.concluida}
                    onChange={(e) => salvarCabecalho('engenheiro', e.target.value)}
                  />
                </div>
                <div>
                  <Rotulo htmlFor="fvs-emp">Empreiteiro/executor</Rotulo>
                  <input
                    id="fvs-emp"
                    className={inputCls}
                    value={selecionada.empreiteiro}
                    disabled={selecionada.concluida}
                    onChange={(e) => salvarCabecalho('empreiteiro', e.target.value)}
                  />
                </div>
                <div>
                  <Rotulo htmlFor="fvs-servico">Serviço *</Rotulo>
                  <input
                    id="fvs-servico"
                    className={inputCls}
                    value={selecionada.servico}
                    disabled={selecionada.concluida}
                    onChange={(e) => salvarCabecalho('servico', e.target.value)}
                  />
                </div>
                <div>
                  <Rotulo htmlFor="fvs-frente">Local — frente</Rotulo>
                  <input
                    id="fvs-frente"
                    className={inputCls}
                    value={selecionada.frente}
                    disabled={selecionada.concluida}
                    onChange={(e) => salvarCabecalho('frente', e.target.value)}
                  />
                </div>
                <div>
                  <Rotulo htmlFor="fvs-trecho">Local — trecho</Rotulo>
                  <input
                    id="fvs-trecho"
                    className={inputCls}
                    value={selecionada.trecho}
                    disabled={selecionada.concluida}
                    onChange={(e) => salvarCabecalho('trecho', e.target.value)}
                  />
                </div>
                <div>
                  <Rotulo htmlFor="fvs-estaca">Local — estaca</Rotulo>
                  <input
                    id="fvs-estaca"
                    className={inputCls}
                    value={selecionada.estaca}
                    disabled={selecionada.concluida}
                    onChange={(e) => salvarCabecalho('estaca', e.target.value)}
                  />
                </div>
                <div>
                  <Rotulo htmlFor="fvs-data">Data da inspeção</Rotulo>
                  <input
                    id="fvs-data"
                    type="date"
                    className={inputCls}
                    value={(selecionada.data_inspecao || '').slice(0, 10)}
                    disabled={selecionada.concluida}
                    onChange={(e) => salvarCabecalho('data_inspecao', e.target.value)}
                  />
                </div>
                <div>
                  <Rotulo htmlFor="fvs-verif">Verificador</Rotulo>
                  <input
                    id="fvs-verif"
                    className={inputCls}
                    value={selecionada.verificador || usuario?.name || ''}
                    disabled={selecionada.concluida}
                    onChange={(e) => salvarCabecalho('verificador', e.target.value)}
                  />
                </div>
                {!selecionada.concluida && (
                  <div className="sm:col-span-2">
                    <Rotulo htmlFor="fvs-modelo">
                      Carregar modelo pronto (ao escolher o serviço)
                    </Rotulo>
                    <select
                      id="fvs-modelo"
                      className={inputCls}
                      value=""
                      onChange={(e) => aoEscolherServico(e.target.value)}
                    >
                      <option value="">— Escolha o serviço para carregar os itens —</option>
                      {MODELOS_SEED.map((m) => (
                        <option key={m.nome} value={m.nome}>
                          {m.nome}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </CartaoEquip>

            <CartaoEquip className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr
                    className="border-b text-left text-xs uppercase text-slate-500"
                    style={{ borderColor: AZUL_QUAL }}
                  >
                    <th className="py-2 pr-2">Código</th>
                    <th className="py-2 pr-2">Requisito / padrão / tolerância</th>
                    <th className="py-2 pr-2">Aferição</th>
                    <th className="py-2 pr-2">Crit.</th>
                    <th className="py-2 pr-2">Resultado</th>
                    <th className="py-2 pr-2">Valor medido / obs.</th>
                  </tr>
                </thead>
                <tbody>
                  {selecionada.itens.map((item, idx) => (
                    <tr key={idx} className="border-b border-slate-100 align-top">
                      <td className="py-2 pr-2 font-mono text-xs">{item.codigo}</td>
                      <td className="py-2 pr-2">
                        <p className="font-medium text-slate-800">{item.descricao}</p>
                        <p className="text-xs text-slate-500">
                          Padrão: {item.valor_padrao} · Tol.: {item.tolerancia}
                        </p>
                      </td>
                      <td className="py-2 pr-2 text-xs text-slate-600">{item.afericao}</td>
                      <td className="py-2 pr-2 text-center">
                        {item.critico ? (
                          <span className="font-bold" style={{ color: VERMELHO_NC }}>
                            SIM
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-2 pr-2">
                        <div className="flex w-32 gap-1">
                          <BotaoRes
                            v="S"
                            atual={item.resultado}
                            aoTrocar={(r) => responder(idx, r)}
                          />
                          <BotaoRes
                            v="N"
                            atual={item.resultado}
                            aoTrocar={(r) => responder(idx, r)}
                          />
                          <BotaoRes
                            v="NA"
                            atual={item.resultado}
                            aoTrocar={(r) => responder(idx, r)}
                          />
                        </div>
                      </td>
                      <td className="py-2 pr-2">
                        <input
                          className={inputCls + ' min-w-[140px]'}
                          value={item.valor_medido}
                          disabled={selecionada.concluida}
                          aria-label={'Valor medido do item ' + item.codigo}
                          onChange={(e) => {
                            const itens = selecionada.itens.map((i, k) =>
                              k === idx ? { ...i, valor_medido: e.target.value } : i,
                            )
                            setSelecionada({ ...selecionada, itens })
                          }}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!selecionada.concluida && (
                <div className="flex flex-wrap gap-2 pt-3">
                  <button
                    type="button"
                    onClick={salvarItens}
                    className="min-h-11 rounded-md px-4 text-sm font-semibold text-white"
                    style={{ backgroundColor: AZUL_QUAL }}
                  >
                    Salvar itens
                  </button>
                  <button
                    type="button"
                    onClick={concluir}
                    className="min-h-11 rounded-md bg-emerald-700 px-4 text-sm font-semibold text-white"
                  >
                    Concluir inspeção
                  </button>
                </div>
              )}
              {selecionada.concluida && selecionada.status === 'Bloqueada' && (
                <div className="pt-3">
                  <button
                    type="button"
                    onClick={reinspecao}
                    className="min-h-11 rounded-md px-4 text-sm font-bold text-white"
                    style={{ backgroundColor: VERMELHO_NC }}
                  >
                    Criar reinspeção
                  </button>
                  <p className="mt-1 text-xs text-slate-500">
                    Copia os itens, zera os resultados e liga esta ficha à original.
                  </p>
                </div>
              )}
            </CartaoEquip>

            <CartaoEquip>
              <Rotulo htmlFor="fvs-obs">Observações / ações</Rotulo>
              <textarea
                id="fvs-obs"
                className={inputCls}
                rows={3}
                value={selecionada.observacoes}
                disabled={selecionada.concluida}
                onChange={(e) => salvarCabecalho('observacoes', e.target.value)}
              />
              <FotosDaFvs
                ficha={selecionada}
                aoAnexar={adicionarFoto}
                aoAtualizar={setSelecionada}
                aoRecarregar={recarregar}
              />
            </CartaoEquip>

            <AssinaturaRisco
              colecao="qual_fvs"
              fichaId={selecionada.id}
              papel="Verificador / Responsável pela inspeção"
              assinatura={selecionada.assinatura_risco || ''}
              podeAssinar={!selecionada.concluida && podeEditarRegistro(selecionada.criado_por)}
              avisoSemAlcada="Sem alçada de edição nesta FVS: você pode consultar a assinatura, mas não assinar."
              aoAssinar={(dataUrl) => {
                setSelecionada({ ...selecionada, assinatura_risco: dataUrl })
                void recarregar()
              }}
            />

            <CartaoEquip>
              <h4 className="text-sm font-bold text-slate-700">RNCs abertas por esta ficha</h4>
              {selecionada.rncs && selecionada.rncs.length > 0 ? (
                <ul className="list-inside list-disc text-sm text-slate-700">
                  {selecionada.rncs.map((id) => (
                    <li key={id}>
                      <code className="text-xs">{id}</code>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-500">Nenhuma RNC gerada por esta ficha.</p>
              )}
            </CartaoEquip>

            {/* -------------------------------------------------- impresso (só na impressão) */}
            <div
              id="relatorio-fvs"
              className="hidden print:block print-paginated bg-white text-black"
            >
              <CabecalhoImpressao
                titulo="Folha de Verificação de Serviço — FVS"
                subtitulo={selecionada.numero_fvs || undefined}
              />
              <section className="mt-4 space-y-3">
                <h2 className="text-base font-bold" style={{ color: AZUL_QUAL }}>
                  1. Identificação
                </h2>
                <table className="w-full border-collapse text-sm">
                  <tbody>
                    {(
                      [
                        ['Nº da FVS', selecionada.numero_fvs || '—'],
                        [
                          'Obra',
                          (selecionada as unknown as { obra_expanded?: { nome?: string } })
                            .obra_expanded?.nome || '—',
                        ],
                        ['Contrato', selecionada.contrato || '—'],
                        ['Medição nº', selecionada.medicao_num || '—'],
                        ['Engenheiro', selecionada.engenheiro || '—'],
                        ['Empreiteiro/executor', selecionada.empreiteiro || '—'],
                        ['Serviço', selecionada.servico || '—'],
                        [
                          'Local',
                          [selecionada.frente, selecionada.trecho, selecionada.estaca]
                            .filter(Boolean)
                            .join(' · ') || '—',
                        ],
                        ['Data da inspeção', dataBR(selecionada.data_inspecao)],
                        ['Verificador', selecionada.verificador || '—'],
                        ['Status', selecionada.status],
                        ['Preenchida por', selecionada.criado_por || '—'],
                      ] as const
                    ).map(([r, v]) => (
                      <tr key={r} className="border border-slate-300">
                        <th className="w-56 border border-slate-300 bg-slate-100 px-2 py-1 text-left">
                          {r}
                        </th>
                        <td className="border border-slate-300 px-2 py-1">{v}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <h2 className="text-base font-bold" style={{ color: AZUL_QUAL }}>
                  2. Itens verificados
                </h2>
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100">
                      <th className="border border-slate-300 px-1 py-1">Código</th>
                      <th className="border border-slate-300 px-1 py-1">Requisito</th>
                      <th className="border border-slate-300 px-1 py-1">Aferição</th>
                      <th className="border border-slate-300 px-1 py-1">Crít.</th>
                      <th className="border border-slate-300 px-1 py-1">Resultado</th>
                      <th className="border border-slate-300 px-1 py-1">Valor medido / obs.</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selecionada.itens.map((it, i) => (
                      <tr key={i}>
                        <td className="border border-slate-300 px-1 py-1 font-mono">{it.codigo}</td>
                        <td className="border border-slate-300 px-1 py-1">
                          {it.descricao}
                          <br />
                          <span className="text-[10px] text-slate-600">
                            Padrão: {it.valor_padrao} · Tol.: {it.tolerancia}
                          </span>
                        </td>
                        <td className="border border-slate-300 px-1 py-1">{it.afericao}</td>
                        <td className="border border-slate-300 px-1 py-1 text-center font-bold">
                          {it.critico ? 'SIM' : '—'}
                        </td>
                        <td className="border border-slate-300 px-1 py-1">
                          {it.resultado === 'S'
                            ? 'CONFORME'
                            : it.resultado === 'N'
                              ? 'NÃO CONFORME'
                              : it.resultado === 'NA'
                                ? 'N/A'
                                : '—'}
                        </td>
                        <td className="border border-slate-300 px-1 py-1">
                          {it.valor_medido || it.observacao || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {(selecionada.observacoes || selecionada.acoes) && (
                  <>
                    <h2 className="text-base font-bold" style={{ color: AZUL_QUAL }}>
                      3. Observações / ações
                    </h2>
                    <p className="whitespace-pre-wrap text-sm">
                      {[selecionada.observacoes, selecionada.acoes].filter(Boolean).join('\n')}
                    </p>
                  </>
                )}

                {(selecionada.fotos || []).length > 0 && (
                  <>
                    <h2 className="text-base font-bold" style={{ color: AZUL_QUAL }}>
                      4. Relatório fotográfico
                    </h2>
                    <div className="grid grid-cols-2 gap-2">
                      {(selecionada.fotos || []).map((f, i) => (
                        <figure key={i} className="border border-slate-300 p-1">
                          <img
                            src={urlArquivoDe(
                              { collectionId: selecionada.collectionId, id: selecionada.id },
                              f,
                            )}
                            alt={'Foto ' + (i + 1) + ' da FVS ' + (selecionada.numero_fvs || '')}
                            className="h-40 w-full object-cover"
                          />
                          <figcaption className="text-[11px]">Foto {i + 1}</figcaption>
                        </figure>
                      ))}
                    </div>
                  </>
                )}

                <ImagemAssinaturaImpressa
                  registro={selecionada}
                  rotulo="Assinatura do verificador (risco)"
                  legenda={selecionada.verificador || undefined}
                />

                <p className="mt-6 text-[11px] text-slate-600">
                  Emitida em {dataBR(new Date().toISOString())} · Verificador:{' '}
                  {selecionada.verificador || '—'}
                </p>
              </section>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

// ------------------------------------------------------------- fotos
function FotosDaFvs({
  ficha,
  aoAnexar,
  aoAtualizar,
  aoRecarregar,
}: {
  ficha: Fvs
  aoAnexar: (file: File, legenda: string) => Promise<void>
  aoAtualizar: (f: Fvs) => void
  aoRecarregar: () => Promise<Fvs[]>
}) {
  const [legenda, setLegenda] = useState('')
  const urls = useMemo(() => {
    return (ficha.fotos || []).map((nome) =>
      pb.files.getURL(
        { id: ficha.id, collectionId: ficha.collectionId || 'qual_fvs' } as RecordModel,
        nome,
      ),
    )
  }, [ficha])

  return (
    <div className="pt-3">
      <Rotulo htmlFor="fvs-foto">Fotos (comprimidas a ~200 KB)</Rotulo>
      <div className="flex flex-wrap items-center gap-2">
        <input
          id="fvs-foto"
          type="file"
          accept="image/*"
          className="min-h-11 text-sm"
          onChange={async (e) => {
            const f = e.target.files?.[0]
            if (f) await aoAnexar(f, legenda)
            e.target.value = ''
          }}
        />
        <input
          className={inputCls + ' max-w-56'}
          placeholder="Legenda da foto"
          value={legenda}
          onChange={(e) => setLegenda(e.target.value)}
          aria-label="Legenda da foto"
        />
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {urls.map((u, i) => (
          <figure key={i} className="rounded border border-slate-200 p-1">
            <img
              src={u}
              alt={'Foto ' + (i + 1) + ' da FVS'}
              width={320}
              height={240}
              className="h-24 w-full rounded object-cover"
            />
            <figcaption className="text-[11px] text-slate-500">Foto {i + 1}</figcaption>
          </figure>
        ))}
      </div>
    </div>
  )
}
