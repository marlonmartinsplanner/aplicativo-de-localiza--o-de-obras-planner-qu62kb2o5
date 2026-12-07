/** AbaCipa — Fase 3 SST: dimensionamento da CIPA por obra e ano, com as datas
 *  do processo eleitoral (eleição, posse, treinamento), membros efetivos/
 *  suplentes/designados e calendário de reuniões mensais. Alerta quando o
 *  efetivo registrado passa do total da tabela usada no dimensionamento. */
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
import { listarCipa, criarCipa, atualizarCipa, removerCipa, dataBR } from '@/services/seguranca3'
import type { CipaMandato } from '@/types/seguranca3'
import { CartaoEquip, Rotulo, inputCls, Carregando, Vazio } from './uiSst'

type Membro = { nome: string; tipo: 'efetivo' | 'suplente' | 'designado' }
type Reuniao = { data: string; pauta: string; ata?: string }

const ROTULO_MEMBRO: Record<Membro['tipo'], string> = {
  efetivo: 'Efetivo',
  suplente: 'Suplente',
  designado: 'Designado (CIPA.designado)',
}

function membrosDe(m: CipaMandato): Membro[] {
  return Array.isArray(m.membros) ? m.membros : []
}
function reunioesDe(m: CipaMandato): Reuniao[] {
  return Array.isArray(m.reunioes) ? m.reunioes : []
}

export default function AbaCipa() {
  const [mandatos, setMandatos] = useState<CipaMandato[]>([])
  const [obras, setObras] = useState<{ id: string; nome: string }[]>([])
  const [carregando, setCarregando] = useState(true)
  const [obraFiltro, setObraFiltro] = useState('')

  const [dlg, setDlg] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [fObra, setFObra] = useState('')
  const [fAno, setFAno] = useState(new Date().getFullYear())
  const [fTotalTabela, setFTotalTabela] = useState(0)
  const [fEfetivos, setFEfetivos] = useState(0)
  const [fSuplentes, setFSuplentes] = useState(0)
  const [fEleicao, setFEleicao] = useState('')
  const [fPosse, setFPosse] = useState('')
  const [fTrein, setFTrein] = useState('')
  const [fMembros, setFMembros] = useState<Membro[]>([])
  const [fReunioes, setFReunioes] = useState<Reuniao[]>([])

  useEffect(() => {
    void (async () => {
      setCarregando(true)
      try {
        const [gs, ob] = await Promise.all([listarCipa(), listarObras()])
        setMandatos(gs)
        setObras(ob.map((o) => ({ id: o.id, nome: o.nome })))
      } catch (e) {
        toast({
          title: 'Erro ao carregar CIPA',
          description: String((e as Error).message || e),
          variant: 'destructive',
        })
      } finally {
        setCarregando(false)
      }
    })()
  }, [])

  const visiveis = useMemo(
    () => (obraFiltro ? mandatos.filter((m) => String(m.obra) === obraFiltro) : mandatos),
    [mandatos, obraFiltro],
  )

  function abrirNova() {
    setEditId(null)
    setFObra(obras[0]?.id || '')
    setFAno(new Date().getFullYear())
    setFTotalTabela(0)
    setFEfetivos(0)
    setFSuplentes(0)
    setFEleicao('')
    setFPosse('')
    setFTrein('')
    setFMembros([])
    setFReunioes([])
    setDlg(true)
  }

  function abrirEdicao(m: CipaMandato) {
    setEditId(m.id)
    setFObra(typeof m.obra === 'object' ? m.obra?.id || '' : m.obra || '')
    setFAno(m.ano)
    setFTotalTabela(m.totalTabela || 0)
    setFEfetivos(m.efetivos || 0)
    setFSuplentes(m.suplentes || 0)
    setFEleicao(m.eleicaoData?.slice(0, 10) || '')
    setFPosse(m.posseData?.slice(0, 10) || '')
    setFTrein(m.treinamentoData?.slice(0, 10) || '')
    setFMembros(membrosDe(m))
    setFReunioes(reunioesDe(m))
    setDlg(true)
  }

  async function salvar() {
    if (!fObra || !fAno) {
      toast({ title: 'Informe a obra e o ano', variant: 'destructive' })
      return
    }
    if (fEfetivos + fSuplentes !== fMembros.length && fMembros.length > 0) {
      toast({
        title: 'Membros não batem com o dimensionamento',
        description: `${fEfetivos} efetivos + ${fSuplentes} suplentes = ${
          fEfetivos + fSuplentes
        }, mas há ${fMembros.length} membros na lista. Verifique.`,
        variant: 'destructive',
      })
      return
    }
    const dados: Record<string, unknown> = {
      obra: fObra,
      ano: fAno,
      totalTabela: fTotalTabela,
      efetivos: fEfetivos,
      suplentes: fSuplentes,
      eleicaoData: fEleicao || null,
      posseData: fPosse || null,
      treinamentoData: fTrein || null,
      membros: JSON.stringify(fMembros),
      reunioes: JSON.stringify(fReunioes),
    }
    try {
      if (editId) await atualizarCipa(editId, dados)
      else await criarCipa(dados)
      toast({ title: editId ? 'Mandato atualizado' : 'Mandato registrado' })
      setDlg(false)
      setMandatos(await listarCipa())
    } catch (e) {
      toast({
        title: 'Erro ao salvar (verifique se já não existe CIPA para essa obra e ano)',
        description: String((e as Error).message || e),
        variant: 'destructive',
      })
    }
  }

  async function remover(id: string) {
    try {
      await removerCipa(id)
      toast({ title: 'Mandato removido' })
      setMandatos(await listarCipa())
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
        <Button onClick={abrirNova}>Novo mandato</Button>
      </div>

      <CartaoEquip titulo={`Mandatos CIPA (${visiveis.length})`}>
        {visiveis.length === 0 ? (
          <Vazio>
            Nenhum mandato registrado. Obras sem CIPA dimensionada devem ter o documento “CIPA ou
            designado” registrado na aba Documentos.
          </Vazio>
        ) : (
          <div className="space-y-3">
            {visiveis.map((m) => {
              const estourou = (m.efetivos || 0) > (m.totalTabela || 0)
              const mesAtual = new Date().getMonth() + 1
              const reunioesFeitas = reunioesDe(m).filter((r) => r.data).length
              return (
                <div key={m.id} className="rounded-lg border border-slate-200 p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-800">
                      {typeof m.obra === 'object' ? m.obra?.nome || '—' : '—'} · {m.ano}
                    </span>
                    <span className="text-xs text-slate-600">
                      {m.efetivos || 0} efetivos + {m.suplentes || 0} suplentes (tabela:{' '}
                      {m.totalTabela || '—'})
                    </span>
                    {estourou && (
                      <span className="rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                        ⚠ Efetivo acima do dimensionado — recalcular a tabela
                      </span>
                    )}
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
                    <div>
                      <span className="block font-semibold text-slate-500">Eleição</span>
                      {dataBR(m.eleicaoData)}
                    </div>
                    <div>
                      <span className="block font-semibold text-slate-500">Posse</span>
                      {dataBR(m.posseData)}
                    </div>
                    <div>
                      <span className="block font-semibold text-slate-500">
                        Treinamento da CIPA
                      </span>
                      {dataBR(m.treinamentoData)}
                    </div>
                  </div>
                  {membrosDe(m).length > 0 && (
                    <details className="mt-2" open>
                      <summary className="cursor-pointer text-xs font-semibold text-slate-700">
                        Membros ({membrosDe(m).length})
                      </summary>
                      <ul className="mt-1 grid gap-1 sm:grid-cols-2">
                        {membrosDe(m).map((mb, i) => (
                          <li key={i} className="text-xs text-slate-600">
                            <span
                              className={
                                'mr-1 rounded px-1 text-[10px] font-bold ' +
                                (mb.tipo === 'efetivo'
                                  ? 'bg-green-100 text-green-800'
                                  : mb.tipo === 'suplente'
                                    ? 'bg-sky-100 text-sky-800'
                                    : 'bg-slate-100 text-slate-700')
                              }
                            >
                              {ROTULO_MEMBRO[mb.tipo] || mb.tipo}
                            </span>
                            {mb.nome}
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                  <details className="mt-1">
                    <summary className="cursor-pointer text-xs font-semibold text-slate-700">
                      Reuniões mensais ({reunioesFeitas} registradas · {mesAtual}/
                      {new Date().getFullYear()})
                    </summary>
                    <ul className="mt-1 space-y-0.5 text-xs text-slate-600">
                      {reunioesDe(m).length === 0 && <li>Nenhuma reunião registrada.</li>}
                      {reunioesDe(m).map((r, i) => (
                        <li key={i}>
                          <strong>{dataBR(r.data)}</strong> — {r.pauta}
                        </li>
                      ))}
                    </ul>
                  </details>
                  <div className="mt-2 flex justify-end gap-1">
                    <Button size="sm" variant="ghost" onClick={() => abrirEdicao(m)}>
                      Editar
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-red-600"
                      onClick={() => void remover(m.id)}
                    >
                      Excluir
                    </Button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </CartaoEquip>

      <Dialog open={dlg} onOpenChange={setDlg}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{editId ? 'Editar mandato' : 'Novo mandato CIPA'}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Rotulo htmlFor="cip-obra">Obra</Rotulo>
                <select
                  id="cip-obra"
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
                <Rotulo htmlFor="cip-ano">Ano</Rotulo>
                <Input
                  id="cip-ano"
                  type="number"
                  className={inputCls}
                  value={fAno}
                  onChange={(e) => setFAno(Number(e.target.value))}
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <Rotulo htmlFor="cip-tab">Total tabela (dimensionamento)</Rotulo>
                <Input
                  id="cip-tab"
                  type="number"
                  className={inputCls}
                  value={fTotalTabela}
                  onChange={(e) => setFTotalTabela(Number(e.target.value))}
                />
              </div>
              <div>
                <Rotulo htmlFor="cip-ef">Efetivos eleitos</Rotulo>
                <Input
                  id="cip-ef"
                  type="number"
                  className={inputCls}
                  value={fEfetivos}
                  onChange={(e) => setFEfetivos(Number(e.target.value))}
                />
              </div>
              <div>
                <Rotulo htmlFor="cip-sup">Suplentes eleitos</Rotulo>
                <Input
                  id="cip-sup"
                  type="number"
                  className={inputCls}
                  value={fSuplentes}
                  onChange={(e) => setFSuplentes(Number(e.target.value))}
                />
              </div>
            </div>
            {fEfetivos > fTotalTabela && fTotalTabela > 0 && (
              <p className="rounded-md border border-amber-300 bg-amber-50 p-2 text-xs text-amber-800">
                ⚠ O efetivo ({fEfetivos}) passou do total da tabela ({fTotalTabela}) — esse é o pico
                que muda o dimensionamento. Recalcule antes da eleição.
              </p>
            )}
            <div className="grid grid-cols-3 gap-3">
              <div>
                <Rotulo htmlFor="cip-eleicao">Data da eleição</Rotulo>
                <Input
                  id="cip-eleicao"
                  type="date"
                  className={inputCls}
                  value={fEleicao}
                  onChange={(e) => setFEleicao(e.target.value)}
                />
              </div>
              <div>
                <Rotulo htmlFor="cip-posse">Data da posse</Rotulo>
                <Input
                  id="cip-posse"
                  type="date"
                  className={inputCls}
                  value={fPosse}
                  onChange={(e) => setFPosse(e.target.value)}
                />
              </div>
              <div>
                <Rotulo htmlFor="cip-trein">Treinamento (NR-05)</Rotulo>
                <Input
                  id="cip-trein"
                  type="date"
                  className={inputCls}
                  value={fTrein}
                  onChange={(e) => setFTrein(e.target.value)}
                />
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 p-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-slate-800">Membros</p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setFMembros((p) => [...p, { nome: '', tipo: 'efetivo' }])}
                >
                  + Membro
                </Button>
              </div>
              <div className="mt-2 space-y-1.5">
                {fMembros.length === 0 && (
                  <p className="text-xs text-slate-500">Nenhum membro na lista.</p>
                )}
                {fMembros.map((mb, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <Input
                      aria-label={`Membro ${i + 1}: nome`}
                      placeholder="Nome do membro"
                      className={inputCls}
                      value={mb.nome}
                      onChange={(e) =>
                        setFMembros((p) =>
                          p.map((x, j) => (j === i ? { ...x, nome: e.target.value } : x)),
                        )
                      }
                    />
                    <select
                      aria-label={`Membro ${i + 1}: tipo`}
                      className={inputCls + ' w-36'}
                      value={mb.tipo}
                      onChange={(e) =>
                        setFMembros((p) =>
                          p.map((x, j) =>
                            j === i ? { ...x, tipo: e.target.value as Membro['tipo'] } : x,
                          ),
                        )
                      }
                    >
                      <option value="efetivo">Efetivo</option>
                      <option value="suplente">Suplente</option>
                      <option value="designado">Designado</option>
                    </select>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-red-600"
                      aria-label={`Remover membro ${i + 1}`}
                      onClick={() => setFMembros((p) => p.filter((_, j) => j !== i))}
                    >
                      ×
                    </Button>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 p-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-slate-800">Reuniões mensais</p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setFReunioes((p) => [...p, { data: '', pauta: '' }])}
                >
                  + Reunião
                </Button>
              </div>
              <div className="mt-2 space-y-1.5">
                {fReunioes.length === 0 && (
                  <p className="text-xs text-slate-500">
                    Nenhuma reunião. A CIPA deve se reunir todo mês, ordinariamente.
                  </p>
                )}
                {fReunioes.map((r, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <Input
                      aria-label={`Reunião ${i + 1}: data`}
                      type="date"
                      className={inputCls + ' w-40'}
                      value={r.data}
                      onChange={(e) =>
                        setFReunioes((p) =>
                          p.map((x, j) => (j === i ? { ...x, data: e.target.value } : x)),
                        )
                      }
                    />
                    <Textarea
                      aria-label={`Reunião ${i + 1}: pauta`}
                      placeholder="Pauta da reunião"
                      rows={1}
                      className={inputCls}
                      value={r.pauta}
                      onChange={(e) =>
                        setFReunioes((p) =>
                          p.map((x, j) => (j === i ? { ...x, pauta: e.target.value } : x)),
                        )
                      }
                    />
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-red-600"
                      aria-label={`Remover reunião ${i + 1}`}
                      onClick={() => setFReunioes((p) => p.filter((_, j) => j !== i))}
                    >
                      ×
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDlg(false)}>
              Cancelar
            </Button>
            <Button onClick={salvar}>Salvar mandato</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
