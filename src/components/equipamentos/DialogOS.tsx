// Tela completa da OS (preventiva/corretiva) — problema, diagnóstico, execução,
// fotos (anexar/remover/visualizar, gravadas em equip_os.fotos), histórico/
// recorrência do ativo e seção de ORÇAMENTO (aprovável só por Diretoria ou
// master). Grava em equip_os via services/equipamentos.

import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import {
  CartaoEquip,
  Rotulo,
  inputCls,
  dataHoraBR,
  moedaBR,
} from '@/components/equipamentos/uiEquip'
import { atualizarOS, listarComentariosOS } from '@/services/equipamentos'
import { salvarNovaOSCorretiva } from '@/components/equipamentos/salvarNovaOSCorretiva'
import { fotosOS, comprimirFotoOS, MAX_FOTOS_OS } from '@/components/equipamentos/fotosOS'
import { GaleriaFotosOS } from '@/components/equipamentos/GaleriaFotosOS'
import type { Ativo, OrdemServico } from '@/types/equipamentos'
import { ehMaster, podeGravar } from '@/lib/alcadas'
import { useAuth } from '@/contexts/AuthContext'
import { useAlcadas } from '@/contexts/AlcadasContext'
import { usePerfis } from '@/hooks/usePerfis'
import { useToast } from '@/hooks/use-toast'
import { AssinaturaRisco } from '@/components/AssinaturaRisco'
import { FolhaOSEquip } from '@/components/equipamentos/FolhaOSEquip'
import { SecaoComentariosOS } from '@/components/equipamentos/SecaoComentariosOS'
import type { ComentarioOS } from '@/services/equipamentos'

interface Props {
  os: OrdemServico
  ativo?: Ativo
  historico: OrdemServico[]
  aberto: boolean
  onFechar: () => void
  aoGravar: () => void
}

const STATUS_ORC = ['Pendente', 'Aprovado', 'Reprovado'] as const

export function DialogOS({ os, ativo, historico, aberto, onFechar, aoGravar }: Props) {
  const { usuario } = useAuth()
  // Papel real do usuário logado vem do perfil (usePerfis), não do auth.
  const { papel } = usePerfis()
  const { nivel } = useAlcadas()
  const { toast } = useToast()
  const [problema, setProblema] = useState('')
  const [causa, setCausa] = useState('')
  const [solucao, setSolucao] = useState('')
  const [executor, setExecutor] = useState('')
  const [pecas, setPecas] = useState('')
  const [horas, setHoras] = useState('')
  const [custo, setCusto] = useState('')
  const [orcValor, setOrcValor] = useState('')
  const [orcDescricao, setOrcDescricao] = useState('')
  const [orcStatus, setOrcStatus] = useState<(typeof STATUS_ORC)[number]>('Pendente')
  // fotos já gravadas (nomes que ficam) e novas escolhidas — arquivos reais,
  // o campo `fotos` do PocketBase é FILE e rejeita data-URLs em texto.
  const [fotosSalvas, setFotosSalvas] = useState<{ nome: string; url: string }[]>([])
  const [fotosNovas, setFotosNovas] = useState<{ file: File; preview: string }[]>([])
  const fotoInput = useRef<HTMLInputElement>(null)
  const [processando, setProcessando] = useState(false)
  // Modo criação: OS ainda sem id (aberta pelo cartão "Abrir OS corretiva").
  const novo = !os.id
  const [paradoNovo, setParadoNovo] = useState(!!os.ativo_parado)

  // Aprovação de orçamento: só Diretoria ou usuário master (Marlon/Carla).
  const podeAprovar = useMemo(
    () => papel === 'Diretoria' || ehMaster(usuario?.email),
    [papel, usuario],
  )

  // EDITAR a OS (salvar, fotos, assinatura): qualquer usuário com alçada de
  // gravação na aba Equipamentos (EDITAR/MODIFICAR) — não só o criador, o
  // superior do setor ou master (v0.0.175; servidor espelha no hook
  // equip_os_permissoes.pb.js). O gate usa o MESMO podeGravar/nivel() da aba.
  const podeEditarOS = useMemo(() => podeGravar(nivel('Equipamentos')), [nivel])
  // Sem alçada de gravação em Equipamentos: diálogo vira somente leitura.
  const soLeitura = !novo && !podeEditarOS
  // Assinatura a risco: mesma alçada de edição da OS.
  const podeAssinar = podeEditarOS
  // Anexar/remover fotos: mesmo gate de edição da OS (salvar).
  const podeGerirFotos = novo || podeEditarOS
  const [assinatura, setAssinatura] = useState(os.assinatura_risco || '')
  // Comentários da OS (histórico imutável) — carregados ao abrir, passados à
  // seção interativa e à folha de impressão.
  const [comentarios, setComentarios] = useState<ComentarioOS[]>([])
  const [comentariosCarregados, setComentariosCarregados] = useState(false)

  useEffect(() => {
    if (!aberto) return
    setProblema(os.problema || '')
    setCausa(os.causa || '')
    setSolucao(os.solucao || '')
    setExecutor(os.executor || '')
    setPecas(os.pecas || '')
    setHoras(os.horas != null ? String(os.horas) : '')
    setCusto(os.custo != null ? String(os.custo) : '')
    setOrcValor(os.orcamento_valor != null ? String(os.orcamento_valor) : '')
    setOrcDescricao(os.orcamento_descricao || '')
    setOrcStatus((os.orcamento_status || 'Pendente') as (typeof STATUS_ORC)[number])
    setFotosSalvas(fotosOS(os))
    setFotosNovas([])
    setParadoNovo(!!os.ativo_parado)
    setAssinatura(os.assinatura_risco || '')
  }, [aberto, os])

  useEffect(() => {
    // comentários: só para OS já gravada; recarrega a cada abertura
    if (!aberto || novo) return
    let vivo = true
    setComentariosCarregados(false)
    listarComentariosOS(os.id)
      .then((cs) => {
        if (vivo) {
          setComentarios(cs)
          setComentariosCarregados(true)
        }
      })
      .catch(() => {
        if (vivo) setComentariosCarregados(true)
      })
    return () => {
      vivo = false
    }
  }, [aberto, novo, os.id])

  useEffect(() => {
    // revoga previews de fotos novas ao fechar o diálogo
    if (aberto) return
    fotosNovas.forEach((f) => URL.revokeObjectURL(f.preview))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto])

  const anteriores = useMemo(
    () => historico.filter((h) => h.id !== os.id).slice(0, 10),
    [historico, os.id],
  )
  const recorrencia = anteriores.length

  async function anexarFotos(files: FileList | null) {
    if (!files?.length) return
    const espaco = MAX_FOTOS_OS - fotosSalvas.length - fotosNovas.length
    if (espaco <= 0) {
      toast({ title: `Limite de ${MAX_FOTOS_OS} fotos por OS atingido`, variant: 'destructive' })
      return
    }
    try {
      const novas = await Promise.all(Array.from(files).slice(0, espaco).map(comprimirFotoOS))
      setFotosNovas((p) =>
        [...p, ...novas.map((f) => ({ file: f, preview: URL.createObjectURL(f) }))].slice(
          0,
          MAX_FOTOS_OS - fotosSalvas.length,
        ),
      )
    } catch {
      toast({ title: 'Não foi possível anexar a foto', variant: 'destructive' })
    }
    if (fotoInput.current) fotoInput.current.value = ''
  }

  function removerFotoSalva(i: number) {
    setFotosSalvas((p) => p.filter((_, j) => j !== i))
  }

  function removerFotoNova(i: number) {
    setFotosNovas((p) => {
      URL.revokeObjectURL(p[i].preview)
      return p.filter((_, j) => j !== i)
    })
  }

  async function gravar(concluir: boolean) {
    if (soLeitura) return // defesa extra: botões já ficam escondidos
    setProcessando(true)
    const body: Record<string, unknown> = {
      problema: problema.trim(),
      causa: causa.trim(),
      solucao: solucao.trim(),
      executor: executor.trim(),
      pecas: pecas.trim(),
      horas: horas ? Number(horas.replace(',', '.')) : null,
      custo: custo ? Number(custo.replace(',', '.')) : null,
      orcamento_valor: orcValor ? Number(orcValor.replace(',', '.')) : null,
      orcamento_descricao: orcDescricao.trim(),
      // select do PocketBase rejeita valor vazio: quando não há orçamento
      // preenchido, gravamos "Pendente" (default da coleção) em vez de ''.
      orcamento_status: orcValor || orcDescricao ? orcStatus : 'Pendente',
      orcamento_aprovado_por:
        orcStatus === 'Aprovado' || orcStatus === 'Reprovado'
          ? `${usuario?.name || '—'} (Diretoria)`
          : '',
    }
    if (concluir) {
      body.status = 'Concluída'
      body.concluida_em = new Date().toISOString()
    }
    try {
      if (novo) {
        // criação: a OS só existe depois de salvar aqui dentro
        await salvarNovaOSCorretiva({
          dados: {
            ...body,
            ativo: os.ativo,
            tipo: 'Corretiva',
            criado_por: os.criado_por || usuario?.id || '',
          },
          parado: paradoNovo,
          fotos: fotosNovas.map((f) => f.file),
          usuarioNome: usuario?.name || '—',
        })
        toast({ title: 'OS corretiva aberta.' })
        aoGravar()
        onFechar()
        return
      }
      // update parcial de fotos: envia os NOMES das fotos que ficam + os novos
      // Files (padrão AbaOcorrencias/seguranca3). Sem mudança de fotos, não
      // toca no campo file.
      if (fotosNovas.length > 0 || fotosSalvas.length !== fotosOS(os).length) {
        const fd = new FormData()
        Object.entries(body).forEach(([k, v]) => {
          if (v !== null) fd.append(k, String(v ?? ''))
        })
        fotosSalvas.forEach((f) => fd.append('fotos', f.nome))
        fotosNovas.forEach((f) => fd.append('fotos', f.file))
        await atualizarOS(os.id, fd)
      } else {
        await atualizarOS(os.id, body)
      }
      toast({ title: concluir ? `OS ${os.numero} concluída.` : 'OS atualizada.' })
      aoGravar()
      onFechar()
    } catch (e) {
      toast({
        title: 'Erro ao gravar OS.',
        description: (e as Error).message,
        variant: 'destructive',
      })
    } finally {
      setProcessando(false)
    }
  }

  /** Exporta a OS em PDF reusando a MESMA folha de impressão do diálogo
   *  (#impressao-os-equip, padrão do comparativo de metas v0.0.144): avisa
   *  para escolher "Salvar como PDF" e abre o diálogo de impressão do
   *  navegador. Leitura — sem gate de edição; o CSS @media print do DialogOS
   *  já isola só a folha. Não disponível em modo criação (a OS ainda não
   *  existe, não há o que exportar). */
  const exportarPdf = () => {
    toast({
      title: 'Escolha "Salvar como PDF"',
      description:
        'No diálogo de impressão do navegador, selecione "Salvar como PDF" como destino para gerar o arquivo.',
    })
    window.print()
  }

  return (
    <>
      <Dialog open={aberto} onOpenChange={(v) => (!v ? onFechar() : null)}>
        <DialogContent className="max-h-[92dvh] w-[calc(100vw-1rem)] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {novo ? (
                <span className="text-base font-medium">Nova OS corretiva</span>
              ) : (
                <>
                  <span className="font-mono">{os.numero}</span>
                  <span className="text-base font-medium">{os.tipo}</span>
                  <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[11px] font-semibold">
                    {os.status}
                  </span>
                </>
              )}
              {os.ativo_parado && (
                <span className="rounded-full border border-red-300 bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-800">
                  ATIVO PARADO
                </span>
              )}
            </DialogTitle>
            <DialogDescription>
              {ativo ? `${ativo.codigo_caf} — ${ativo.descricao}` : 'Ativo não vinculado'}
              {recorrencia > 0 && ` · ${recorrencia} OS anteriores deste ativo (recorrência)`}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <CartaoEquip>
              <h3 className="mb-2 font-semibold text-slate-800">Execução</h3>
              {novo && (
                <div className="mb-3 space-y-2">
                  <p className="text-sm text-slate-700">
                    <span className="font-medium">Ativo: </span>
                    {ativo ? `${ativo.codigo_caf} — ${ativo.descricao}` : 'Ativo não selecionado'}
                  </p>
                  <label className="flex items-center gap-2 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={paradoNovo}
                      onChange={(e) => setParadoNovo(e.target.checked)}
                      className="h-4 w-4"
                    />
                    Ativo parado (bloqueia o ativo até a conclusão)
                  </label>
                </div>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Rotulo htmlFor="osx-problema">Descrição do problema *</Rotulo>
                  <textarea
                    id="osx-problema"
                    className={inputCls + ' min-h-20'}
                    value={problema}
                    onChange={(e) => setProblema(e.target.value)}
                    disabled={soLeitura}
                  />
                </div>
                <div>
                  <Rotulo htmlFor="osx-causa">Causa diagnosticada</Rotulo>
                  <input
                    id="osx-causa"
                    className={inputCls}
                    value={causa}
                    onChange={(e) => setCausa(e.target.value)}
                    autoComplete="off"
                    disabled={soLeitura}
                  />
                </div>
                <div>
                  <Rotulo htmlFor="osx-exec">Executor</Rotulo>
                  <input
                    id="osx-exec"
                    className={inputCls}
                    value={executor}
                    onChange={(e) => setExecutor(e.target.value)}
                    autoComplete="off"
                    disabled={soLeitura}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Rotulo htmlFor="osx-solucao">Solução aplicada</Rotulo>
                  <textarea
                    id="osx-solucao"
                    className={inputCls + ' min-h-16'}
                    value={solucao}
                    onChange={(e) => setSolucao(e.target.value)}
                    disabled={soLeitura}
                  />
                </div>
                <div>
                  <Rotulo htmlFor="osx-pecas">Peças aplicadas</Rotulo>
                  <input
                    id="osx-pecas"
                    className={inputCls}
                    value={pecas}
                    onChange={(e) => setPecas(e.target.value)}
                    autoComplete="off"
                    disabled={soLeitura}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Rotulo htmlFor="osx-horas">Horas</Rotulo>
                    <input
                      id="osx-horas"
                      inputMode="decimal"
                      className={inputCls}
                      value={horas}
                      onChange={(e) => setHoras(e.target.value)}
                      placeholder="0,0"
                      disabled={soLeitura}
                    />
                  </div>
                  <div>
                    <Rotulo htmlFor="osx-custo">Custo (R$)</Rotulo>
                    <input
                      id="osx-custo"
                      inputMode="decimal"
                      className={inputCls}
                      value={custo}
                      onChange={(e) => setCusto(e.target.value)}
                      placeholder="0,00"
                      disabled={soLeitura}
                    />
                  </div>
                </div>

                {/* Fotos do problema/serviço — gravam em equip_os.fotos (FILE
                    múltiplo, até 6). Alçada: mesma de editar a OS. */}
                {podeGerirFotos ? (
                  <div className="sm:col-span-2">
                    <Rotulo htmlFor="osx-fotos">
                      Fotos do problema/serviço (até {MAX_FOTOS_OS}, comprimidas)
                    </Rotulo>
                    <input
                      ref={fotoInput}
                      id="osx-fotos"
                      type="file"
                      accept="image/*"
                      multiple
                      className="block w-full text-sm text-slate-700"
                      onChange={(e) => void anexarFotos(e.target.files)}
                    />
                    {fotosSalvas.length > 0 && (
                      <div className="mt-2">
                        <p className="mb-1 text-[11px] text-slate-500">Fotos já salvas:</p>
                        <GaleriaFotosOS
                          fotos={fotosSalvas.map((f, i) => ({
                            url: f.url,
                            alt: `Foto ${i + 1} da OS ${os.numero}`,
                          }))}
                          aoRemover={removerFotoSalva}
                          rótuloRemover="Remover foto salva"
                        />
                      </div>
                    )}
                    {fotosNovas.length > 0 && (
                      <div className="mt-2">
                        <p className="mb-1 text-[11px] text-slate-500">
                          Novas fotos (ainda não salvas):
                        </p>
                        <GaleriaFotosOS
                          fotos={fotosNovas.map((f, i) => ({
                            url: f.preview,
                            alt: `Nova foto ${i + 1} da OS`,
                          }))}
                          aoRemover={removerFotoNova}
                          rótuloRemover="Remover nova foto"
                          novas
                        />
                      </div>
                    )}
                  </div>
                ) : (
                  fotosSalvas.length > 0 && (
                    <div className="sm:col-span-2">
                      <p className="mb-1 text-[11px] text-slate-500">
                        Fotos da OS (somente leitura):
                      </p>
                      <GaleriaFotosOS
                        fotos={fotosSalvas.map((f, i) => ({
                          url: f.url,
                          alt: `Foto ${i + 1} da OS ${os.numero}`,
                        }))}
                      />
                    </div>
                  )
                )}
              </div>
            </CartaoEquip>

            <CartaoEquip className="border-sky-300">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-slate-800">Orçamento</h3>
                {os.orcamento_status === 'Aprovado' && (
                  <span className="rounded-full border border-emerald-300 bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                    Aprovado por {os.orcamento_aprovado_por || '—'}
                  </span>
                )}
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <Rotulo htmlFor="osx-orc-valor">Valor (R$)</Rotulo>
                  <input
                    id="osx-orc-valor"
                    inputMode="decimal"
                    className={inputCls}
                    value={orcValor}
                    onChange={(e) => setOrcValor(e.target.value)}
                    placeholder="0,00"
                    disabled={soLeitura}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Rotulo htmlFor="osx-orc-desc">Descrição do orçamento</Rotulo>
                  <input
                    id="osx-orc-desc"
                    className={inputCls}
                    value={orcDescricao}
                    onChange={(e) => setOrcDescricao(e.target.value)}
                    autoComplete="off"
                    disabled={soLeitura}
                  />
                </div>
                <div className="sm:col-span-3">
                  <Rotulo htmlFor="osx-orc-status">Status do orçamento</Rotulo>
                  <select
                    id="osx-orc-status"
                    className={inputCls}
                    value={orcStatus}
                    disabled={soLeitura || (!podeAprovar && orcStatus !== 'Pendente')}
                    onChange={(e) => setOrcStatus(e.target.value as (typeof STATUS_ORC)[number])}
                  >
                    {STATUS_ORC.map((s) => (
                      <option
                        key={s}
                        value={s}
                        disabled={soLeitura || (s !== 'Pendente' && !podeAprovar)}
                      >
                        {s}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Aprovação/reprovação restrita à Diretoria (ou master).
                  </p>
                </div>
              </div>
            </CartaoEquip>

            {!novo && (
              <CartaoEquip className="border-sky-200">
                <h3 className="mb-2 font-semibold text-slate-800">Comentários</h3>
                <SecaoComentariosOS
                  osId={os.id}
                  numero={os.numero}
                  podeComentar={podeEditarOS}
                  comentarios={comentariosCarregados ? comentarios : undefined}
                  aoComentar={(c) => setComentarios((p) => [...p, c])}
                />
              </CartaoEquip>
            )}

            {!novo && (
              <CartaoEquip>
                <AssinaturaRisco
                  colecao="equip_os"
                  fichaId={os.id}
                  papel="Responsável pela OS"
                  assinatura={assinatura}
                  podeAssinar={podeAssinar}
                  avisoSemAlcada="Sem alçada de edição nesta OS: você pode consultar a assinatura, mas não assinar."
                  aoAssinar={setAssinatura}
                />
              </CartaoEquip>
            )}

            <div>
              <h3 className="mb-2 font-semibold text-slate-800">
                Histórico do ativo ({anteriores.length})
              </h3>
              {anteriores.length === 0 ? (
                <p className="text-sm text-slate-500">Primeira OS deste ativo — sem recorrência.</p>
              ) : (
                <ul className="space-y-1.5">
                  {anteriores.map((h) => (
                    <li
                      key={h.id}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-semibold text-slate-800">{h.numero}</span>
                        <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[11px] font-semibold">
                          {h.tipo}
                        </span>
                        <span className="text-slate-700">{h.problema}</span>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        aberta em {dataHoraBR(h.aberta_em)} · status {h.status}
                        {h.custo != null ? ` · custo ${moedaBR(h.custo)}` : ''}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flex justify-end gap-2">
              {!novo && (
                <Button
                  variant="outline"
                  className="min-h-11 mr-auto"
                  onClick={exportarPdf}
                  aria-label={`Exportar OS ${os.numero} em PDF`}
                >
                  Exportar PDF
                </Button>
              )}
              <Button
                variant="outline"
                className="min-h-11"
                onClick={onFechar}
                disabled={processando}
              >
                Cancelar
              </Button>
              {novo ? (
                <Button
                  className="min-h-11"
                  disabled={processando || !problema.trim()}
                  onClick={() => gravar(false)}
                >
                  Abrir OS
                </Button>
              ) : soLeitura ? (
                <p className="mr-auto self-center text-xs text-slate-500">
                  Somente leitura — sem alçada de edição em Equipamentos.
                </p>
              ) : (
                <>
                  <Button
                    variant="secondary"
                    className="min-h-11"
                    disabled={processando}
                    onClick={() => gravar(false)}
                  >
                    Salvar
                  </Button>
                  {os.status !== 'Concluída' && (
                    <Button
                      className="min-h-11"
                      disabled={processando || !solucao.trim()}
                      onClick={() => gravar(true)}
                    >
                      Concluir OS
                    </Button>
                  )}
                </>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Folha de impressão da OS — fora do diálogo (padrão folha-apr) para não
          sofrer corte de overflow/max-width do modal. Conteúdo extraído para
          FolhaOSEquip (compartilhado com a exportação múltipla da lista).
          Fotos anexas e assinatura a risco saem impressas; todos podem ver. */}
      <div
        id="impressao-os-equip"
        className="hidden print:block"
        role="figure"
        aria-label="Impressão da OS de equipamento"
      >
        <FolhaOSEquip os={os} ativo={ativo} assinatura={assinatura} comentarios={comentarios} />
      </div>

      <style>{`
        @media print {
          body * { visibility: hidden; }
          #impressao-os-equip, #impressao-os-equip * { visibility: visible; }
          #impressao-os-equip {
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
          body { background: #fff !important; }
        }
      `}</style>
    </>
  )
}
