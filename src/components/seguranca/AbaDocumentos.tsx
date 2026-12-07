/** AbaDocumentos — Fase 3 SST: checklist dos 13 documentos legais por obra
 *  (PGR, PCMSO, CNO, eSocial/S-2210 derivados…), com upload de arquivo,
 *  vencimento colorido (vermelho vencido, amarelo ≤ 30 dias), observações e
 *  % de conformidade da obra ("Obra pronta para fiscalização") no topo. */
import { useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { toast } from '@/hooks/use-toast'
import { listarObras } from '@/services/obras'
import {
  listarDocs,
  criarDoc,
  atualizarDoc,
  removerDoc,
  urlArquivoDoc,
  hojeISO,
  dataBR,
  diasRestantes,
} from '@/services/seguranca3'
import { DOCS_LEGALAIS } from '@/types/seguranca3'
import type { ItemDocLegal } from '@/types/seguranca3'
import { CartaoEquip, Rotulo, inputCls, Carregando, Vazio } from './uiSst'

interface LinhaDoc {
  documento: string
  item?: ItemDocLegal
  status: 'ok' | 'vence_breve' | 'vencido' | 'pendente'
}

const CLS_STATUS: Record<LinhaDoc['status'], string> = {
  ok: 'bg-green-100 text-green-800 border-green-300',
  vence_breve: 'bg-amber-100 text-amber-800 border-amber-300',
  vencido: 'bg-red-100 text-red-800 border-red-300',
  pendente: 'bg-slate-100 text-slate-600 border-slate-300',
}

const ROTULO_STATUS: Record<LinhaDoc['status'], string> = {
  ok: 'Em dia',
  vence_breve: 'Vence em breve',
  vencido: 'VENCIDO',
  pendente: 'Não apresentado',
}

export default function AbaDocumentos() {
  const [obras, setObras] = useState<{ id: string; nome: string }[]>([])
  const [obraSel, setObraSel] = useState('')
  const [docs, setDocs] = useState<ItemDocLegal[]>([])
  const [carregando, setCarregando] = useState(true)

  const [dlg, setDlg] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [fDoc, setFDoc] = useState('')
  const [fVenc, setFVenc] = useState('')
  const [fObs, setFObs] = useState('')
  const [fArquivo, setFArquivo] = useState<File | null>(null)
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    void (async () => {
      setCarregando(true)
      try {
        const [ob, ds] = await Promise.all([listarObras(), listarDocs()])
        setObras(ob.map((o) => ({ id: o.id, nome: o.nome })))
        setDocs(ds)
        if (!obraSel && ob.length) setObraSel(ob[0].id)
      } catch (e) {
        toast({
          title: 'Erro ao carregar documentos',
          description: String((e as Error).message || e),
          variant: 'destructive',
        })
      } finally {
        setCarregando(false)
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const linhas: LinhaDoc[] = useMemo(() => {
    const daObra = docs.filter((d) => String(d.obra) === obraSel)
    return DOCS_LEGALAIS.map((info) => {
      const item = daObra.find((d) => d.documento === info.nome)
      let status: LinhaDoc['status'] = 'pendente'
      if (item) {
        const dias = diasRestantes(item.vencimento)
        if (Number.isFinite(dias)) {
          if (dias < 0) status = 'vencido'
          else if (dias <= 30) status = 'vence_breve'
          else status = 'ok'
        } else status = 'ok' // registrado sem vencimento — tratado como em dia
      }
      return { documento: info.nome, item, status }
    })
  }, [docs, obraSel])

  const conformidade = useMemo(() => {
    const apresentados = linhas.filter((l) => l.item)
    const emDia = apresentados.filter((l) => l.status === 'ok' || l.status === 'vence_breve')
    const pct =
      apresentados.length === 0 ? 0 : Math.round((emDia.length / apresentados.length) * 100)
    const obraNome = obras.find((o) => o.id === obraSel)?.nome || 'obra'
    return { pct, apresentados: apresentados.length, total: DOCS_LEGALAIS.length, obraNome }
  }, [linhas, obraSel, obras])

  function abrirCadastro(nomeDoc?: string, item?: ItemDocLegal) {
    setEditId(item?.id || null)
    setFDoc(nomeDoc || DOCS_LEGALAIS[0].nome)
    setFVenc(item?.vencimento?.slice(0, 10) || '')
    setFObs(item?.obs || '')
    setFArquivo(null)
    setDlg(true)
  }

  async function salvar() {
    if (!obraSel || !fDoc) {
      toast({ title: 'Selecione a obra e o documento', variant: 'destructive' })
      return
    }
    setSalvando(true)
    try {
      const fd = new FormData()
      fd.append('obra', obraSel)
      fd.append('documento', fDoc)
      fd.append('vencimento', fVenc)
      fd.append('obs', fObs.trim())
      if (fArquivo) fd.append('arquivo', fArquivo)
      if (editId) await atualizarDoc(editId, fd as unknown as Record<string, unknown>)
      else await criarDoc(fd as unknown as Record<string, unknown>)
      toast({ title: editId ? 'Documento atualizado' : 'Documento registrado' })
      setDlg(false)
      setDocs(await listarDocs())
    } catch (e) {
      toast({
        title: 'Erro ao salvar documento',
        description: String((e as Error).message || e),
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }

  async function remover(id: string) {
    try {
      await removerDoc(id)
      toast({ title: 'Registro removido' })
      setDocs(await listarDocs())
    } catch (e) {
      toast({
        title: 'Erro ao remover',
        description: String((e as Error).message || e),
        variant: 'destructive',
      })
    }
  }

  if (carregando) return <Carregando />

  return (
    <div className="space-y-4">
      <CartaoEquip titulo="Obra">
        <Rotulo htmlFor="doc-obra">Selecione a obra</Rotulo>
        <select
          id="doc-obra"
          aria-label="Obra"
          className={inputCls}
          value={obraSel}
          onChange={(e) => setObraSel(e.target.value)}
        >
          {obras.map((o) => (
            <option key={o.id} value={o.id}>
              {o.nome}
            </option>
          ))}
        </select>
      </CartaoEquip>

      {obraSel && (
        <CartaoEquip
          className={
            conformidade.pct >= 100
              ? 'border-green-300 bg-green-50/70'
              : conformidade.pct >= 70
                ? 'border-amber-300 bg-amber-50/70'
                : 'border-red-300 bg-red-50/70'
          }
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-800">
                {conformidade.obraNome} — pronta para fiscalização?
              </h3>
              <p className="text-xs text-slate-600">
                {conformidade.apresentados} de {conformidade.total} documentos legais apresentados
              </p>
            </div>
            <div className="text-right">
              <p
                className={
                  'text-3xl font-bold ' +
                  (conformidade.pct >= 100
                    ? 'text-green-700'
                    : conformidade.pct >= 70
                      ? 'text-amber-700'
                      : 'text-red-700')
                }
              >
                {conformidade.pct}%
              </p>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Conformidade documental
              </p>
            </div>
          </div>
          <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
            <div
              className={
                'h-2.5 rounded-full transition-all ' +
                (conformidade.pct >= 100
                  ? 'bg-green-600'
                  : conformidade.pct >= 70
                    ? 'bg-amber-500'
                    : 'bg-red-600')
              }
              style={{ width: `${conformidade.pct}%` }}
            />
          </div>
        </CartaoEquip>
      )}

      <CartaoEquip
        titulo={`Checklist dos documentos legais (${obras.length ? '' : 'carregue obras'})`}
      >
        {!obraSel ? (
          <Vazio>Selecione uma obra para ver o checklist.</Vazio>
        ) : (
          <div className="space-y-2">
            {linhas.map((l) => (
              <div
                key={l.documento}
                className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 p-2.5"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-800">{l.documento}</p>
                  <p className="text-xs text-slate-500">
                    {l.item
                      ? `Vencimento: ${dataBR(l.item.vencimento)}`
                      : 'Documento não apresentado'}
                    {l.item?.arquivo ? ' · arquivo anexado' : ''}
                    {l.item?.obs ? ` · ${l.item.obs}` : ''}
                  </p>
                </div>
                <span
                  className={
                    'rounded-full border px-2 py-0.5 text-[11px] font-semibold ' +
                    CLS_STATUS[l.status]
                  }
                >
                  {ROTULO_STATUS[l.status]}
                  {l.status === 'vence_breve' &&
                    l.item &&
                    ` (${diasRestantes(l.item.vencimento)}d)`}
                </span>
                {l.item?.arquivo && urlArquivoDoc(l.item) && (
                  <a
                    href={urlArquivoDoc(l.item) as string}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs font-semibold text-blue-700 underline"
                  >
                    Baixar
                  </a>
                )}
                <div className="flex gap-1">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => abrirCadastro(l.documento, l.item)}
                  >
                    {l.item ? 'Editar' : 'Registrar'}
                  </Button>
                  {l.item && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-red-600"
                      onClick={() => void remover(l.item!.id)}
                    >
                      Excluir
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </CartaoEquip>

      <div className="flex justify-end">
        <Button onClick={() => abrirCadastro()} disabled={!obraSel}>
          + Registrar documento
        </Button>
      </div>

      <Dialog open={dlg} onOpenChange={setDlg}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editId ? 'Editar documento' : 'Registrar documento'}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            <div>
              <Rotulo htmlFor="dd-doc">Documento</Rotulo>
              <select
                id="dd-doc"
                aria-label="Documento legal"
                className={inputCls}
                value={fDoc}
                onChange={(e) => setFDoc(e.target.value)}
              >
                {DOCS_LEGALAIS.map((d) => (
                  <option key={d.nome} value={d.nome}>
                    {d.nome}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Rotulo htmlFor="dd-venc">Vencimento</Rotulo>
              <Input
                id="dd-venc"
                type="date"
                className={inputCls}
                value={fVenc}
                onChange={(e) => setFVenc(e.target.value)}
              />
              {fVenc && (
                <p className="mt-1 text-[11px] text-slate-500">
                  {diasRestantes(fVenc) < 0
                    ? 'Vencido — regularize antes da fiscalização.'
                    : `Vence em ${diasRestantes(fVenc)} dias (hoje: ${dataBR(hojeISO())})`}
                </p>
              )}
            </div>
            <div>
              <Rotulo htmlFor="dd-obs">Observações</Rotulo>
              <Textarea
                id="dd-obs"
                rows={2}
                className={inputCls}
                value={fObs}
                onChange={(e) => setFObs(e.target.value)}
              />
            </div>
            <div>
              <Rotulo htmlFor="dd-arq">Arquivo (PDF ou imagem)</Rotulo>
              <Input
                id="dd-arq"
                type="file"
                accept="application/pdf,image/*"
                className={inputCls}
                onChange={(e) => setFArquivo(e.target.files?.[0] || null)}
              />
              {editId && (
                <p className="mt-1 text-[11px] text-slate-500">
                  Deixe vazio para manter o arquivo atual.
                </p>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDlg(false)}>
              Cancelar
            </Button>
            <Button onClick={salvar} disabled={salvando}>
              {salvando ? 'Salvando…' : 'Salvar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
