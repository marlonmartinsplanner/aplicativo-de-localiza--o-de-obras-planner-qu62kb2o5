/** AbaOcorrencias — Fase 3 SST: registro de quase-acidente, incidente, acidente
 *  (sem/com afastamento) e doença ocupacional. Investigação com os 5 porquês,
 *  plano de ação (responsável/prazo/verificação de eficácia), bloco CAT (S-2210)
 *  com prazo legal D+1 e selo vermelho quando vencida, fluxo de emergência e
 *  fotos anexas (mesmo padrão de compressão das outras abas SST). */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { toast } from '@/hooks/use-toast'
import { listarObras } from '@/services/obras'
import { listarColaboradoresSst } from '@/services/seguranca'
import {
  listarOcorrencias,
  criarOcorrencia,
  atualizarOcorrencia,
  removerOcorrencia,
  dataBR,
  dataHoraBR,
  hojeISO,
} from '@/services/seguranca3'
import { catPrazo, catVencida } from '@/types/seguranca3'
import type { AcaoFase3, Ocorrencia, TipoOcorrencia } from '@/types/seguranca3'
import type { ColaboradorSst } from '@/types/seguranca'
import { useAlcadas } from '@/contexts/AlcadasContext'
import { useAuth } from '@/contexts/AuthContext'
import type { Usuario } from '@/types'
import { podeGravar, ehMaster } from '@/lib/alcadas'
import { urlsFotosOcorrencia, fotosOcorrencia } from '@/services/seguranca3'
import { CartaoEquip, Rotulo, inputCls, Carregando, Vazio } from './uiSst'
import { CabecalhoSst } from './CabecalhoSst'
import { AssinaturaRisco } from '@/components/AssinaturaRisco'
import { ImagemAssinaturaImpressa } from '@/components/ImagemAssinaturaImpressa'

/** Fotos já gravadas (URL do PocketBase) e novas escolhidas no formulário. */
type FotoExistente = { nome: string; url: string }
type FotoNova = { nome: string; preview: string; file: File }

const TIPOS: { valor: TipoOcorrencia; rotulo: string }[] = [
  { valor: 'quase_acidente', rotulo: 'Quase-acidente' },
  { valor: 'incidente', rotulo: 'Incidente' },
  { valor: 'acidente_sem_afastamento', rotulo: 'Acidente sem afastamento' },
  { valor: 'acidente_com_afastamento', rotulo: 'Acidente com afastamento' },
  { valor: 'doenca_ocupacional', rotulo: 'Doença ocupacional' },
]

const rotuloTipo = (t: string) => TIPOS.find((x) => x.valor === t)?.rotulo || t

const CLASSE_TIPO: Record<string, string> = {
  quase_acidente: 'bg-sky-100 text-sky-800 border-sky-300',
  incidente: 'bg-amber-100 text-amber-800 border-amber-300',
  acidente_sem_afastamento: 'bg-orange-100 text-orange-800 border-orange-300',
  acidente_com_afastamento: 'bg-red-100 text-red-800 border-red-300',
  doenca_ocupacional: 'bg-purple-100 text-purple-800 border-purple-300',
}

const ALVO_FOTO_BYTES = 200 * 1024 // ~200 KB por foto (padrão das abas SST)
const MAX_FOTOS = 6

/** Comprime a foto e devolve um File pronto para o campo file do PocketBase. */
function comprimirFoto(file: File): Promise<File> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader()
    fr.onload = () => {
      const img = new Image()
      img.onload = () => {
        let { width, height } = img
        const max = 1280
        if (width > max || height > max) {
          const f = max / Math.max(width, height)
          width = Math.round(width * f)
          height = Math.round(height * f)
        }
        const c = document.createElement('canvas')
        c.width = width
        c.height = height
        c.getContext('2d')?.drawImage(img, 0, 0, width, height)
        let qualidade = 0.7
        let dado = c.toDataURL('image/jpeg', qualidade)
        while (dado.length * 0.75 > ALVO_FOTO_BYTES && qualidade > 0.3) {
          qualidade -= 0.1
          dado = c.toDataURL('image/jpeg', qualidade)
        }
        c.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error('Falha ao comprimir a foto'))
              return
            }
            resolve(new File([blob], `foto_${Date.now()}.jpg`, { type: 'image/jpeg' }))
          },
          'image/jpeg',
          qualidade,
        )
      }
      img.onerror = reject
      img.src = String(fr.result)
    }
    fr.onerror = reject
    fr.readAsDataURL(file)
  })
}

function porquesDe(o: Ocorrencia): string[] {
  if (Array.isArray(o.porques)) return o.porques as string[]
  try {
    return JSON.parse((o.porques as string) || '[]') as string[]
  } catch {
    return []
  }
}

const ROTULOS_PORQUE = ['1º porquê', '2º porquê', '3º porquê', '4º porquê', '5º porquê']

/** Tipos de ocorrência em que "dias perdidos" é relevante (acidentes e doença ocupacional). */
const TEM_DIAS_PERDIDOS: TipoOcorrencia[] = [
  'acidente_sem_afastamento',
  'acidente_com_afastamento',
  'doenca_ocupacional',
]

export default function AbaOcorrencias() {
  // usuario.papel (Segurança/RH) não existe no tipo Usuario do app — cast no
  // padrão de AbaDds/AbaSaude até o tipo expor o papel.
  const { usuario } = useAuth() as { usuario?: (Usuario & { papel?: string }) | null }
  const { nivel } = useAlcadas()
  const [ocorrencias, setOcorrencias] = useState<Ocorrencia[]>([])
  const [colabs, setColabs] = useState<ColaboradorSst[]>([])
  const [obras, setObras] = useState<{ id: string; nome: string }[]>([])
  const [carregando, setCarregando] = useState(true)
  const [obraFiltro, setObraFiltro] = useState('')

  // ---- formulário
  const [dlg, setDlg] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [fObra, setFObra] = useState('')
  const [fTipo, setFTipo] = useState<TipoOcorrencia>('quase_acidente')
  const [fDataHora, setFDataHora] = useState('')
  const [fLocal, setFLocal] = useState('')
  const [fEnvolvidos, setFEnvolvidos] = useState<string[]>([])
  const [fTestemunhas, setFTestemunhas] = useState('')
  const [fDescricao, setFDescricao] = useState('')
  const [fParteCorpo, setFParteCorpo] = useState('')
  const [fAgente, setFAgente] = useState('')
  const [fDiasPerdidos, setFDiasPerdidos] = useState('')
  const [fPorques, setFPorques] = useState<string[]>(['', '', '', '', ''])
  const [fAcoes, setFAcoes] = useState<AcaoFase3[]>([])
  const [fCat, setFCat] = useState('')
  const [fCatData, setFCatData] = useState('')
  // fotos já gravadas no registro (edição) e novas escolhidas — arquivos reais,
  // o campo `fotos` do PocketBase é FILE e rejeita data-URLs em texto.
  const [fFotosSalvas, setFFotosSalvas] = useState<FotoExistente[]>([])
  const [fFotosNovas, setFFotosNovas] = useState<FotoNova[]>([])
  const fotoInput = useRef<HTMLInputElement>(null)
  // Ocorrência aberta no formulário (para assinatura e alçada do registro)
  const ocEditada = editId ? ocorrencias.find((o) => o.id === editId) || null : null
  // Ocorrência alvo da folha de impressão (padrão idBoletimAtivo de AbaMedicao)
  const [idOcImpressa, setIdOcImpressa] = useState<string | null>(null)
  const ocImpressa = ocorrencias.find((o) => o.id === idOcImpressa) || null

  // Alçada: gravar exige EDITAR/MODIFICAR na aba Segurança; alterar/excluir um
  // registro só pelo criador, superior do setor (papel Segurança/RH) ou master.
  const podeSalvarAba = podeGravar(nivel('Segurança'))
  const podeEditarRegistro = (criadoPor?: string) => {
    if (!usuario || !podeSalvarAba) return false
    if (ehMaster(usuario.email)) return true
    if (usuario.papel === 'Segurança' || usuario.papel === 'RH') return true
    const eu = usuario.name || ''
    return !!criadoPor && (criadoPor === eu || criadoPor === usuario.email)
  }

  useEffect(() => {
    void (async () => {
      setCarregando(true)
      try {
        const [ocs, cs, ob] = await Promise.all([
          listarOcorrencias(),
          listarColaboradoresSst(),
          listarObras(),
        ])
        setOcorrencias(ocs)
        setColabs(cs)
        setObras(ob.map((o) => ({ id: o.id, nome: o.nome })))
      } catch (e) {
        toast({
          title: 'Erro ao carregar ocorrências',
          description: String((e as Error).message || e),
          variant: 'destructive',
        })
      } finally {
        setCarregando(false)
      }
    })()
  }, [])

  const visiveis = useMemo(
    () => (obraFiltro ? ocorrencias.filter((o) => String(o.obra) === obraFiltro) : ocorrencias),
    [ocorrencias, obraFiltro],
  )

  function abrirNova() {
    setEditId(null)
    setFObra(obras[0]?.id || '')
    setFTipo('quase_acidente')
    setFDataHora('')
    setFLocal('')
    setFEnvolvidos([])
    setFTestemunhas('')
    setFDescricao('')
    setFParteCorpo('')
    setFAgente('')
    setFDiasPerdidos('')
    setFPorques(['', '', '', '', ''])
    setFAcoes([])
    setFCat('')
    setFCatData('')
    setFFotosSalvas([])
    setFFotosNovas([])
    setDlg(true)
  }

  function abrirEdicao(o: Ocorrencia) {
    setEditId(o.id)
    setFObra(typeof o.obra === 'object' ? o.obra?.id || '' : o.obra || '')
    setFTipo(o.tipo)
    setFDataHora(o.dataHora?.slice(0, 16) || '')
    setFLocal(o.local || '')
    setFEnvolvidos(
      (o.envolvidos || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    )
    setFTestemunhas(o.testemunhas || '')
    setFDescricao(o.descricao || '')
    setFParteCorpo(o.parteCorpo || '')
    setFAgente(o.agenteCausador || '')
    setFDiasPerdidos(o.diasPerdidos == null ? '' : String(o.diasPerdidos))
    const ps = porquesDe(o)
    setFPorques([0, 1, 2, 3, 4].map((i) => ps[i] || ''))
    setFAcoes(
      Array.isArray(o.acoes)
        ? (o.acoes as AcaoFase3[])
        : (() => {
            try {
              return JSON.parse((o.acoes as string) || '[]') as AcaoFase3[]
            } catch {
              return []
            }
          })(),
    )
    setFCat(o.cat || '')
    setFCatData(o.catData?.slice(0, 10) || '')
    setFFotosSalvas(fotosOcorrencia(o))
    setFFotosNovas([])
    setDlg(true)
  }

  async function salvar() {
    if (!fObra || !fDataHora || !fDescricao.trim()) {
      toast({ title: 'Informe obra, data/hora e descrição', variant: 'destructive' })
      return
    }
    const diasPerdidos = fDiasPerdidos.trim() === '' ? null : Number(fDiasPerdidos)
    if (diasPerdidos !== null && (!Number.isFinite(diasPerdidos) || diasPerdidos < 0)) {
      toast({
        title: 'Dias perdidos deve ser um número igual ou maior que zero',
        variant: 'destructive',
      })
      return
    }
    const prazo = catPrazo(fDataHora)
    const dados: Record<string, unknown> = {
      obra: fObra,
      tipo: fTipo,
      dataHora: new Date(fDataHora).toISOString(),
      local: fLocal.trim(),
      envolvidos: fEnvolvidos.join(', '),
      testemunhas: fTestemunhas.trim(),
      descricao: fDescricao.trim(),
      parteCorpo: fParteCorpo.trim(),
      agenteCausador: fAgente.trim(),
      diasPerdidos,
      porques: JSON.stringify(fPorques.map((p) => p.trim()).filter(Boolean)),
      acoes: JSON.stringify(fAcoes),
      cat: fCat.trim(),
      catData: fCatData,
      catPrazo: prazo,
      fotos: fFotosSalvas.map((f) => f.nome), // mantém as que ficam (update parcial)
    }
    if (fFotosNovas.length === 0) delete dados.fotos // não tocar no campo file
    try {
      if (editId)
        await atualizarOcorrencia(
          editId,
          dados,
          fFotosNovas.map((f) => f.file),
        )
      else
        await criarOcorrencia(
          dados,
          fFotosNovas.map((f) => f.file),
        )
      toast({ title: editId ? 'Ocorrência atualizada' : 'Ocorrência registrada' })
      setDlg(false)
      setOcorrencias(await listarOcorrencias())
    } catch (e) {
      toast({
        title: 'Erro ao salvar ocorrência',
        description: String((e as Error).message || e),
        variant: 'destructive',
      })
    }
  }

  async function remover(id: string) {
    try {
      await removerOcorrencia(id)
      toast({ title: 'Ocorrência removida' })
      setOcorrencias(await listarOcorrencias())
    } catch (e) {
      toast({
        title: 'Erro ao remover',
        description: String((e as Error).message || e),
        variant: 'destructive',
      })
    }
  }

  async function anexarFotos(files: FileList | null) {
    if (!files?.length) return
    const espaco = MAX_FOTOS - fFotosSalvas.length - fFotosNovas.length
    if (espaco <= 0) {
      toast({ title: `Limite de ${MAX_FOTOS} fotos atingido`, variant: 'destructive' })
      return
    }
    try {
      const novas = await Promise.all(Array.from(files).slice(0, espaco).map(comprimirFoto))
      setFFotosNovas((p) =>
        [
          ...p,
          ...novas.map((f) => ({ nome: f.name, preview: URL.createObjectURL(f), file: f })),
        ].slice(0, MAX_FOTOS - fFotosSalvas.length),
      )
    } catch {
      toast({ title: 'Não foi possível anexar a foto', variant: 'destructive' })
    }
    if (fotoInput.current) fotoInput.current.value = ''
  }

  function removerFotoSalva(i: number) {
    setFFotosSalvas((p) => p.filter((_, j) => j !== i))
  }

  function removerFotoNova(i: number) {
    setFFotosNovas((p) => {
      URL.revokeObjectURL(p[i].preview)
      return p.filter((_, j) => j !== i)
    })
  }

  function addAcao() {
    setFAcoes((p) => [
      ...p,
      { oQue: '', responsavel: '', prazo: '', concluida: false, eficaciaVerificada: false },
    ])
  }

  const nomeEnvolvido = (id: string) => colabs.find((c) => c.id === id)?.nome || id

  if (carregando) return <Carregando />

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <select
          aria-label="Filtrar por obra"
          value={obraFiltro}
          onChange={(e) => setObraFiltro(e.target.value)}
          className={inputCls + ' max-w-xs'}
        >
          <option value="">Todas as obras</option>
          {obras.map((o) => (
            <option key={o.id} value={o.id}>
              {o.nome}
            </option>
          ))}
        </select>
        <Button onClick={abrirNova}>Registrar ocorrência</Button>
      </div>

      {/* Fluxo de emergência — referência */}
      <CartaoEquip className="border-red-200 bg-red-50/80">
        <h3 className="text-sm font-bold text-red-800">Fluxo de emergência</h3>
        <p className="mt-1 text-xs text-red-700">
          Acidente com vítima: prestar primeiros socorros, acionar <strong>SAMU 192</strong> /
          <strong> Bombeiros 193</strong>, isolar a área e preservar a cena. Toda acidente com
          afastamento exige CAT — até <strong>o próximo dia útil (D+1)</strong>, sob multa.
        </p>
      </CartaoEquip>

      {/* Lista */}
      <CartaoEquip titulo={`Ocorrências (${visiveis.length})`}>
        {visiveis.length === 0 ? (
          <Vazio>Nenhuma ocorrência registrada. Registro de quase-acidente também conta!</Vazio>
        ) : (
          <div className="space-y-3">
            {visiveis.map((o) => {
              const vencida = catVencida(o.catPrazo || '', o.cat || '')
              const acoes = (Array.isArray(o.acoes) ? o.acoes : []) as AcaoFase3[]
              return (
                <div key={o.id} className="rounded-lg border border-slate-200 p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={
                        'rounded-full border px-2 py-0.5 text-[11px] font-semibold ' +
                        (CLASSE_TIPO[o.tipo] || 'bg-slate-100 text-slate-700 border-slate-300')
                      }
                    >
                      {rotuloTipo(o.tipo)}
                    </span>
                    <span className="text-sm font-medium text-slate-800">
                      {dataHoraBR(o.dataHora)}
                    </span>
                    <span className="text-xs text-slate-500">
                      {typeof o.obra === 'object' ? o.obra?.nome || '—' : ''}
                      {o.local ? ` · ${o.local}` : ''}
                    </span>
                    {/* Selo CAT: vermelho quando o prazo legal (D+1) vence sem a CAT enviada */}
                    {vencida && (
                      <span className="ml-auto inline-flex items-center gap-1 rounded-full border border-red-300 bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-800">
                        ⚠ CAT vencida — prazo era {dataBR(o.catPrazo)}
                      </span>
                    )}
                    {!!o.cat && !vencida && (
                      <span className="ml-auto inline-flex rounded-full border border-green-300 bg-green-100 px-2 py-0.5 text-[11px] font-semibold text-green-800">
                        CAT enviada {o.catData ? `em ${dataBR(o.catData)}` : ''}
                      </span>
                    )}
                    {!o.cat && o.catPrazo && !vencida && (
                      <span className="ml-auto inline-flex rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                        CAT até {dataBR(o.catPrazo)}
                      </span>
                    )}
                  </div>
                  <p className="mt-2 whitespace-pre-line text-sm text-slate-700">{o.descricao}</p>
                  {(o.parteCorpo || o.agenteCausador) && (
                    <p className="mt-1 text-xs text-slate-500">
                      {o.parteCorpo ? `Parte do corpo: ${o.parteCorpo}` : ''}
                      {o.parteCorpo && o.agenteCausador ? ' · ' : ''}
                      {o.agenteCausador ? `Agente causador: ${o.agenteCausador}` : ''}
                    </p>
                  )}
                  {o.diasPerdidos != null && o.diasPerdidos !== 0 && (
                    <p className="text-xs font-semibold text-red-700">
                      Dias perdidos: {o.diasPerdidos}
                    </p>
                  )}
                  {o.envolvidos && (
                    <p className="mt-1 text-xs text-slate-600">
                      <span className="font-semibold">Envolvidos:</span>{' '}
                      {o.envolvidos
                        .split(',')
                        .map((id) => id.trim())
                        .filter(Boolean)
                        .map((id) => colabs.find((c) => c.id === id)?.nome || id)
                        .join(', ')}
                    </p>
                  )}
                  {o.testemunhas && (
                    <p className="text-xs text-slate-600">
                      <span className="font-semibold">Testemunhas:</span> {o.testemunhas}
                    </p>
                  )}
                  {porquesDe(o).length > 0 && (
                    <details className="mt-2">
                      <summary className="cursor-pointer text-xs font-semibold text-slate-700">
                        Investigação — 5 porquês ({porquesDe(o).length})
                      </summary>
                      <ol className="ml-4 mt-1 list-decimal space-y-0.5 text-xs text-slate-600">
                        {porquesDe(o).map((p, i) => (
                          <li key={i}>{p}</li>
                        ))}
                      </ol>
                    </details>
                  )}
                  {acoes.length > 0 && (
                    <details className="mt-1">
                      <summary className="cursor-pointer text-xs font-semibold text-slate-700">
                        Plano de ação ({acoes.filter((a) => a.concluida).length}/{acoes.length}{' '}
                        concluídas)
                      </summary>
                      <ul className="mt-1 space-y-1 text-xs text-slate-600">
                        {acoes.map((a, i) => (
                          <li key={i} className="flex flex-wrap items-center gap-2">
                            <span
                              className={
                                'rounded px-1.5 text-[10px] font-bold ' +
                                (a.concluida
                                  ? a.eficaciaVerificada
                                    ? 'bg-green-100 text-green-800'
                                    : 'bg-sky-100 text-sky-800'
                                  : 'bg-amber-100 text-amber-800')
                              }
                            >
                              {a.concluida
                                ? a.eficaciaVerificada
                                  ? 'OK + eficaz'
                                  : 'OK, verificar eficácia'
                                : 'Em aberto'}
                            </span>
                            <span className="font-medium">{a.oQue}</span>
                            <span>
                              — {a.responsavel || 'sem responsável'} · prazo {dataBR(a.prazo)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                  {urlsFotosOcorrencia(o).length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {urlsFotosOcorrencia(o).map((u, i) => (
                        <a key={i} href={u} target="_blank" rel="noreferrer">
                          <img
                            src={u}
                            alt={`Foto ${i + 1} da ocorrência`}
                            width={72}
                            height={72}
                            className="h-18 w-18 rounded border border-slate-200 object-cover"
                          />
                        </a>
                      ))}
                    </div>
                  )}
                  <div className="mt-2 flex justify-end gap-1">
                    {podeEditarRegistro(o.criado_por) && (
                      <Button size="sm" variant="ghost" onClick={() => abrirEdicao(o)}>
                        Editar
                      </Button>
                    )}
                    {podeEditarRegistro(o.criado_por) && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-red-600"
                        onClick={() => void remover(o.id)}
                      >
                        Excluir
                      </Button>
                    )}
                    {!podeEditarRegistro(o.criado_por) && (
                      <span className="text-[11px] text-slate-400">
                        Alteração só pelo criador, Segurança/RH ou master
                      </span>
                    )}
                    <div className="print:hidden">
                      <Button size="sm" variant="outline" onClick={() => setIdOcImpressa(o.id)}>
                        Imprimir
                      </Button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </CartaoEquip>

      {/* dialog */}
      <Dialog open={dlg} onOpenChange={setDlg}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editId ? 'Editar ocorrência' : 'Nova ocorrência'}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Rotulo htmlFor="oc-obra">Obra</Rotulo>
                <select
                  id="oc-obra"
                  aria-label="Obra"
                  className={inputCls}
                  value={fObra}
                  onChange={(e) => setFObra(e.target.value)}
                >
                  <option value="">Selecione…</option>
                  {obras.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.nome}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Rotulo htmlFor="oc-tipo">Tipo</Rotulo>
                <select
                  id="oc-tipo"
                  aria-label="Tipo de ocorrência"
                  className={inputCls}
                  value={fTipo}
                  onChange={(e) => setFTipo(e.target.value as TipoOcorrencia)}
                >
                  {TIPOS.map((t) => (
                    <option key={t.valor} value={t.valor}>
                      {t.rotulo}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Rotulo htmlFor="oc-data">Data e hora</Rotulo>
                <Input
                  id="oc-data"
                  type="datetime-local"
                  className={inputCls}
                  value={fDataHora}
                  onChange={(e) => setFDataHora(e.target.value)}
                />
                {fDataHora && (
                  <p className="mt-1 text-[11px] text-slate-500">
                    Prazo legal da CAT (S-2210): até {dataBR(catPrazo(fDataHora))}
                  </p>
                )}
              </div>
              <div>
                <Rotulo htmlFor="oc-local">Local / frente</Rotulo>
                <Input
                  id="oc-local"
                  className={inputCls}
                  value={fLocal}
                  onChange={(e) => setFLocal(e.target.value)}
                />
              </div>
            </div>
            <div>
              <Rotulo>Envolvidos (do cadastro de colaboradores)</Rotulo>
              <div className="max-h-28 space-y-1 overflow-y-auto rounded-md border border-slate-200 p-2">
                {colabs
                  .filter((c) => c.situacao === 'Ativo')
                  .map((c) => (
                    <div key={c.id} className="flex items-center gap-2">
                      <Checkbox
                        id={`oc-env-${c.id}`}
                        checked={fEnvolvidos.includes(c.id)}
                        onCheckedChange={(v) =>
                          setFEnvolvidos((p) => (v ? [...p, c.id] : p.filter((x) => x !== c.id)))
                        }
                      />
                      <label
                        htmlFor={`oc-env-${c.id}`}
                        className="cursor-pointer text-xs text-slate-700"
                      >
                        {c.nome}
                      </label>
                    </div>
                  ))}
                {colabs.filter((c) => c.situacao === 'Ativo').length === 0 && (
                  <p className="text-xs text-slate-500">Nenhum colaborador ativo no cadastro.</p>
                )}
              </div>
            </div>
            <div>
              <Rotulo htmlFor="oc-test">Testemunhas</Rotulo>
              <Input
                id="oc-test"
                className={inputCls}
                value={fTestemunhas}
                onChange={(e) => setFTestemunhas(e.target.value)}
              />
            </div>
            <div>
              <Rotulo htmlFor="oc-desc">Descrição do fato</Rotulo>
              <Textarea
                id="oc-desc"
                className={inputCls}
                rows={3}
                value={fDescricao}
                onChange={(e) => setFDescricao(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Rotulo htmlFor="oc-parte">Parte do corpo atingida</Rotulo>
                <Input
                  id="oc-parte"
                  className={inputCls}
                  value={fParteCorpo}
                  onChange={(e) => setFParteCorpo(e.target.value)}
                />
              </div>
              <div>
                <Rotulo htmlFor="oc-agente">Agente causador</Rotulo>
                <Input
                  id="oc-agente"
                  className={inputCls}
                  value={fAgente}
                  onChange={(e) => setFAgente(e.target.value)}
                />
              </div>
            </div>
            {TEM_DIAS_PERDIDOS.includes(fTipo) && (
              <div>
                <Rotulo htmlFor="oc-dias">Dias perdidos (afastamento)</Rotulo>
                <Input
                  id="oc-dias"
                  type="number"
                  min={0}
                  step={1}
                  inputMode="numeric"
                  className={inputCls}
                  value={fDiasPerdidos}
                  onChange={(e) => setFDiasPerdidos(e.target.value)}
                  placeholder="Ex.: 15"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Opcional — alimenta a Taxa de Gravidade dos Indicadores (fonte: ocorrências).
                  Deixe vazio se ainda não houver dias perdidos apurados.
                </p>
              </div>
            )}

            {/* 5 porquês */}
            <div className="rounded-lg border border-slate-200 p-3">
              <p className="text-sm font-semibold text-slate-800">
                Investigação — análise dos 5 porquês
              </p>
              <div className="mt-2 space-y-2">
                {ROTULOS_PORQUE.map((rot, i) => (
                  <div key={i}>
                    <Rotulo htmlFor={`oc-pq-${i}`} className="text-xs">
                      {rot}
                    </Rotulo>
                    <Input
                      id={`oc-pq-${i}`}
                      className={inputCls}
                      value={fPorques[i] || ''}
                      onChange={(e) =>
                        setFPorques((p) => p.map((v, j) => (j === i ? e.target.value : v)))
                      }
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Plano de ação */}
            <div className="rounded-lg border border-slate-200 p-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-slate-800">Plano de ação</p>
                <Button size="sm" variant="outline" onClick={addAcao}>
                  + Ação
                </Button>
              </div>
              {fAcoes.length === 0 ? (
                <p className="mt-1 text-xs text-slate-500">
                  Nenhuma ação. Cadastre as ações com responsável, prazo e verificação de eficácia.
                </p>
              ) : (
                <div className="mt-2 space-y-2">
                  {fAcoes.map((a, i) => (
                    <div key={i} className="rounded-md border border-slate-100 bg-slate-50 p-2">
                      <Input
                        aria-label={`Ação ${i + 1}: o que será feito`}
                        placeholder="O que será feito"
                        className={inputCls}
                        value={a.oQue}
                        onChange={(e) =>
                          setFAcoes((p) =>
                            p.map((x, j) => (j === i ? { ...x, oQue: e.target.value } : x)),
                          )
                        }
                      />
                      <div className="mt-1.5 grid grid-cols-2 gap-2">
                        <Input
                          aria-label={`Ação ${i + 1}: responsável`}
                          placeholder="Responsável"
                          className={inputCls}
                          value={a.responsavel}
                          onChange={(e) =>
                            setFAcoes((p) =>
                              p.map((x, j) =>
                                j === i ? { ...x, responsavel: e.target.value } : x,
                              ),
                            )
                          }
                        />
                        <Input
                          aria-label={`Ação ${i + 1}: prazo`}
                          type="date"
                          className={inputCls}
                          value={a.prazo}
                          onChange={(e) =>
                            setFAcoes((p) =>
                              p.map((x, j) => (j === i ? { ...x, prazo: e.target.value } : x)),
                            )
                          }
                        />
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-4">
                        <div className="flex items-center gap-1.5">
                          <Checkbox
                            id={`oc-ac-ok-${i}`}
                            checked={a.concluida}
                            onCheckedChange={(v) =>
                              setFAcoes((p) =>
                                p.map((x, j) => (j === i ? { ...x, concluida: v === true } : x)),
                              )
                            }
                          />
                          <label htmlFor={`oc-ac-ok-${i}`} className="text-xs text-slate-700">
                            Concluída
                          </label>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Checkbox
                            id={`oc-ac-ef-${i}`}
                            checked={a.eficaciaVerificada}
                            onCheckedChange={(v) =>
                              setFAcoes((p) =>
                                p.map((x, j) =>
                                  j === i ? { ...x, eficaciaVerificada: v === true } : x,
                                ),
                              )
                            }
                          />
                          <label htmlFor={`oc-ac-ef-${i}`} className="text-xs text-slate-700">
                            Eficácia verificada
                          </label>
                        </div>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="ml-auto text-red-600"
                          onClick={() => setFAcoes((p) => p.filter((_, j) => j !== i))}
                        >
                          Remover
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* CAT */}
            <div className="rounded-lg border border-slate-200 p-3">
              <p className="text-sm font-semibold text-slate-800">
                CAT — Comunicação de Acidente de Trabalho (S-2210)
              </p>
              <div className="mt-2 grid grid-cols-2 gap-3">
                <div>
                  <Rotulo htmlFor="oc-cat">Nº / protocolo da CAT</Rotulo>
                  <Input
                    id="oc-cat"
                    className={inputCls}
                    value={fCat}
                    onChange={(e) => setFCat(e.target.value)}
                  />
                </div>
                <div>
                  <Rotulo htmlFor="oc-catdata">Data de envio</Rotulo>
                  <Input
                    id="oc-catdata"
                    type="date"
                    className={inputCls}
                    value={fCatData}
                    onChange={(e) => setFCatData(e.target.value)}
                  />
                </div>
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                Prazo legal: até {dataBR(catPrazo(fDataHora || hojeISO()))} (dia seguinte ao
                acidente). Sem número de CAT após essa data, o selo vermelho aparece na lista.
              </p>
            </div>

            {/* Fotos */}
            <div>
              <Rotulo htmlFor="oc-fotos">Fotos (até {MAX_FOTOS}, comprimidas)</Rotulo>
              <Input
                ref={fotoInput}
                id="oc-fotos"
                type="file"
                accept="image/*"
                multiple
                className={inputCls}
                onChange={(e) => void anexarFotos(e.target.files)}
              />
              {fFotosSalvas.length > 0 && (
                <p className="mt-1 text-[11px] text-slate-500">Fotos já salvas:</p>
              )}
              {fFotosSalvas.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {fFotosSalvas.map((f, i) => (
                    <div key={i} className="relative">
                      <img
                        src={f.url}
                        alt={`Foto salva ${i + 1}`}
                        width={72}
                        height={72}
                        className="h-18 w-18 rounded border border-slate-200 object-cover"
                      />
                      <button
                        type="button"
                        aria-label={`Remover foto salva ${i + 1}`}
                        onClick={() => removerFotoSalva(i)}
                        className="absolute -right-1.5 -top-1.5 h-5 w-5 rounded-full bg-red-600 text-[10px] font-bold text-white"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
              {fFotosNovas.length > 0 && (
                <p className="mt-2 text-[11px] text-slate-500">Novas fotos (ainda não salvas):</p>
              )}
              {fFotosNovas.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {fFotosNovas.map((f, i) => (
                    <div key={i} className="relative">
                      <img
                        src={f.preview}
                        alt={`Nova foto ${i + 1}`}
                        width={72}
                        height={72}
                        className="h-18 w-18 rounded border border-green-300 object-cover"
                      />
                      <button
                        type="button"
                        aria-label={`Remover nova foto ${i + 1}`}
                        onClick={() => removerFotoNova(i)}
                        className="absolute -right-1.5 -top-1.5 h-5 w-5 rounded-full bg-red-600 text-[10px] font-bold text-white"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Assinatura a risco — gravação é update de campo único
                (salvarAssinatura, só assinatura_risco), não passa pelo FormData
                das fotos. Fluxo de fotos permanece intocado. */}
            {ocEditada && (
              <AssinaturaRisco
                colecao="sst_fase3_ocorrencias"
                fichaId={ocEditada.id}
                papel="Responsável pela investigação"
                assinatura={ocEditada.assinatura_risco || ''}
                podeAssinar={podeEditarRegistro(ocEditada.criado_por)}
                avisoSemAlcada="Sem alçada de edição nesta ocorrência: você pode consultar a assinatura, mas não assinar."
                aoAssinar={(dataUrl) => {
                  // A gravação em si é update de campo único (salvarAssinatura);
                  // aqui só atualiza o estado local (lista otimista + folha).
                  setOcorrencias((xs) =>
                    xs.map((x) =>
                      x.id === ocEditada.id ? { ...x, assinatura_risco: dataUrl } : x,
                    ),
                  )
                }}
              />
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDlg(false)}>
              Cancelar
            </Button>
            <Button onClick={salvar}>Salvar ocorrência</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Folha de impressão da ocorrência — fora do diálogo (padrão folha-apr)
          para não sofrer corte de overflow/max-width do modal. Assinatura a risco
          sai impressa quando gravada; todos podem ver/imprimir. */}
      {ocImpressa && (
        <div
          id="impressao-oc-sst"
          className="hidden print:block"
          role="figure"
          aria-label="Impressão da ocorrência"
        >
          <CabecalhoSst
            codigo="FOR-SST-07"
            revisao="rev.00"
            titulo="Registro de Ocorrência — Investigação (5 porquês)"
            subtitulo="Quase-acidente, incidente, acidente (com/sem afastamento) e doença ocupacional"
          />
          <div className="mt-3 space-y-1 text-[13px] text-slate-900">
            <p className="font-semibold">
              {rotuloTipo(ocImpressa.tipo)}
              {ocImpressa.local ? ` · ${ocImpressa.local}` : ''}
            </p>
            <p>
              {typeof ocImpressa.obra === 'object' ? ocImpressa.obra?.nome || '—' : '—'} ·{' '}
              {dataHoraBR(ocImpressa.dataHora)}
            </p>
            <p className="whitespace-pre-line">Descrição do fato: {ocImpressa.descricao || '—'}</p>
            {(ocImpressa.parteCorpo || ocImpressa.agenteCausador) && (
              <p>
                Parte do corpo: {ocImpressa.parteCorpo || '—'} · Agente causador:{' '}
                {ocImpressa.agenteCausador || '—'}
              </p>
            )}
            {ocImpressa.diasPerdidos != null && <p>Dias perdidos: {ocImpressa.diasPerdidos}</p>}
            {ocImpressa.envolvidos && (
              <p>
                Envolvidos:{' '}
                {ocImpressa.envolvidos
                  .split(',')
                  .map((id) => id.trim())
                  .filter(Boolean)
                  .map((id) => colabs.find((c) => c.id === id)?.nome || id)
                  .join(', ')}
              </p>
            )}
            {ocImpressa.testemunhas && <p>Testemunhas: {ocImpressa.testemunhas}</p>}
            {porquesDe(ocImpressa).length > 0 && (
              <div>
                <p className="font-semibold">Investigação — 5 porquês</p>
                <ol className="ml-4 list-decimal">
                  {porquesDe(ocImpressa).map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ol>
              </div>
            )}
            {urlsFotosOcorrencia(ocImpressa).length > 0 && (
              <div>
                <p className="font-semibold">Fotos</p>
                <div className="mt-1 flex flex-wrap gap-2">
                  {urlsFotosOcorrencia(ocImpressa).map((u, i) => (
                    <img
                      key={i}
                      src={u}
                      alt={`Foto ${i + 1} da ocorrência`}
                      width={90}
                      height={90}
                      className="h-[22mm] w-[22mm] rounded border border-slate-300 object-cover"
                    />
                  ))}
                </div>
              </div>
            )}
            <ImagemAssinaturaImpressa
              registro={ocImpressa}
              rotulo="Assinatura do responsável pela investigação (risco)"
            />
          </div>
        </div>
      )}

      <style>{`
        @media print {
          body * { visibility: hidden; }
          #impressao-oc-sst, #impressao-oc-sst * { visibility: visible; }
          #impressao-oc-sst {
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
    </div>
  )
}
