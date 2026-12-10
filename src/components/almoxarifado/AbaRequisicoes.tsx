// Aba REQUISIÇÕES — pedido com múltiplos itens; atender total/parcial (gera saídas) ou recusar.
import { useEffect, useMemo, useState } from 'react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { ItemRequisicao, Material, Requisicao, StatusRequisicao } from '@/types/almoxarifado'
import {
  atenderRequisicao,
  criarRequisicao,
  hojeISO,
  listarMateriais,
  listarRequisicoes,
  recusarRequisicao,
} from '@/services/almoxarifado'
import { listarObras } from '@/services/obras'
import type { Obra } from '@/types'
import { useAuth } from '@/contexts/AuthContext'
import { useAlcadas } from '@/contexts/AlcadasContext'
import { useToast } from '@/hooks/use-toast'
import {
  BadgeRequisicao,
  CartaoAlm,
  Carregando,
  Rotulo,
  Vazio,
  dataBR,
  inputCls,
  numeroBR,
} from './uiAlm'

const FORM_VAZIO = { obra: '', solicitante: '', data: hojeISO(), observacao: '' }

export default function AbaRequisicoes() {
  const { usuario } = useAuth()
  const { toast } = useToast()
  const { pode } = useAlcadas()
  const podeCriar = pode('Almoxarifado', 'criar')
  const podeEditar = pode('Almoxarifado', 'editar')
  const semPermissaoMsg =
    'Sem permissão para esta ação no Almoxarifado — peça ao MASTER para liberar na aba Usuários.'
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [requisicoes, setRequisicoes] = useState<Requisicao[]>([])
  const [materiais, setMateriais] = useState<Material[]>([])
  const [obras, setObras] = useState<Obra[]>([])
  const [form, setForm] = useState(FORM_VAZIO)
  const [itens, setItens] = useState<ItemRequisicao[]>([])
  const [itemMaterial, setItemMaterial] = useState('')
  const [itemQtd, setItemQtd] = useState('')
  const [formAberto, setFormAberto] = useState(false)

  async function recarregar() {
    setCarregando(true)
    try {
      const [reqs, mats, obrs] = await Promise.all([
        listarRequisicoes(),
        listarMateriais(),
        listarObras(),
      ])
      setRequisicoes(reqs)
      setMateriais(mats)
      setObras(obrs)
    } catch (e) {
      toast({
        title: 'Erro ao carregar requisições.',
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

  function addItem() {
    const qtd = Number(itemQtd.replace(',', '.'))
    if (!itemMaterial || !qtd || qtd <= 0) {
      toast({ title: 'Escolha o material e a quantidade do item.', variant: 'destructive' })
      return
    }
    const jaTem = itens.find((i) => i.material === itemMaterial)
    if (jaTem) {
      toast({
        title: 'Este material já está na lista — ajuste a quantidade lá.',
        variant: 'destructive',
      })
      return
    }
    setItens([...itens, { material: itemMaterial, quantidade: qtd, quantidade_atendida: 0 }])
    setItemMaterial('')
    setItemQtd('')
  }

  async function salvar() {
    if (!form.obra) {
      toast({ title: 'Selecione a obra.', variant: 'destructive' })
      return
    }
    if (!form.solicitante.trim()) {
      toast({ title: 'Informe o solicitante.', variant: 'destructive' })
      return
    }
    if (itens.length === 0) {
      toast({ title: 'Adicione pelo menos um item à requisição.', variant: 'destructive' })
      return
    }
    setSalvando(true)
    try {
      await criarRequisicao({
        ...form,
        solicitante: form.solicitante.trim(),
        itens,
        status: 'Pendente',
      })
      toast({ title: 'Requisição registrada como Pendente.' })
      setForm(FORM_VAZIO)
      setItens([])
      setFormAberto(false)
      await recarregar()
    } catch (e) {
      toast({
        title: 'Erro ao registrar requisição.',
        description: (e as Error).message,
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }

  /** Atende os itens: usa a quantidade pedida (total) ou o valor editado (parcial). */
  async function atender(req: Requisicao, total: boolean) {
    const pedidos = (req.itens || []).filter((i) => i.quantidade_atendida < i.quantidade)
    if (pedidos.length === 0) {
      toast({ title: 'Todos os itens já foram atendidos.', variant: 'destructive' })
      return
    }
    setSalvando(true)
    try {
      const atendidas = pedidos.map((i) => ({
        material: i.material,
        quantidade: total
          ? i.quantidade - i.quantidade_atendida
          : (qtdAtendidaEdit.get(i.material) ?? i.quantidade - i.quantidade_atendida),
        quantidade_atendida: total
          ? i.quantidade
          : i.quantidade_atendida +
            (qtdAtendidaEdit.get(i.material) ?? i.quantidade - i.quantidade_atendida),
      }))
      const r = await atenderRequisicao(req.id, atendidas, total ? 'Atendida' : 'Parcial')
      toast({
        title: 'Requisição atendida — saídas geradas.',
        description: 'Itens sem estoque suficiente são recusados individualmente pelo servidor.',
      })
      setQtdAtendidaEdit(new Map())
      await recarregar()
    } catch (e) {
      toast({
        title: 'Erro ao atender requisição.',
        description: (e as Error).message,
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }

  async function recusar(req: Requisicao) {
    const motivo = window.prompt('Motivo da recusa (fica na requisição):')
    if (!motivo || !motivo.trim()) {
      toast({ title: 'A recusa exige o motivo.', variant: 'destructive' })
      return
    }
    try {
      await recusarRequisicao(req.id)
      toast({ title: 'Requisição recusada.', variant: 'destructive' })
      await recarregar()
    } catch (e) {
      toast({
        title: 'Erro ao recusar requisição.',
        description: (e as Error).message,
        variant: 'destructive',
      })
    }
  }

  const [qtdAtendidaEdit, setQtdAtendidaEdit] = useState<Map<string, number>>(new Map())

  const materialNome = useMemo(() => {
    const m = new Map<string, Material>()
    for (const mat of materiais) m.set(mat.id, mat)
    return m
  }, [materiais])

  const pendentes = requisicoes.filter((r) => r.status === 'Pendente' || r.status === 'Parcial')

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-700">
          {pendentes.length > 0 ? (
            <strong style={{ color: '#b45309' }}>
              {pendentes.length} requisição(ões) em aberto.
            </strong>
          ) : (
            'Nenhuma requisição em aberto.'
          )}
        </p>
        <Button
          type="button"
          className="h-11 min-w-[44px]"
          onClick={() => setFormAberto((v) => !v)}
          disabled={!podeCriar}
          title={!podeCriar ? semPermissaoMsg : undefined}
        >
          {formAberto ? 'Fechar formulário' : 'Nova requisição'}
        </Button>
      </div>

      {formAberto && (
        <CartaoAlm>
          <h3 className="mb-3 text-base font-semibold text-slate-900">
            Nova requisição de material
          </h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <Rotulo htmlFor="req-obra">Obra *</Rotulo>
              <Select value={form.obra} onValueChange={(v) => setForm({ ...form, obra: v })}>
                <SelectTrigger id="req-obra" className="h-11 w-full bg-white">
                  <SelectValue placeholder="Selecione…" />
                </SelectTrigger>
                <SelectContent>
                  {obras.map((o) => (
                    <SelectItem key={o.id} value={o.id}>
                      {o.codigo ? o.codigo + ' — ' : ''}
                      {o.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Rotulo htmlFor="req-sol">Solicitante *</Rotulo>
              <Input
                id="req-sol"
                className={inputCls}
                value={form.solicitante}
                onChange={(e) => setForm({ ...form, solicitante: e.target.value })}
                autoComplete="name"
              />
            </div>
            <div>
              <Rotulo htmlFor="req-data">Data</Rotulo>
              <Input
                id="req-data"
                type="date"
                className={inputCls}
                value={form.data}
                onChange={(e) => setForm({ ...form, data: e.target.value })}
              />
            </div>
            <div>
              <Rotulo htmlFor="req-item-mat">Item — material</Rotulo>
              <Select value={itemMaterial} onValueChange={setItemMaterial}>
                <SelectTrigger id="req-item-mat" className="h-11 w-full bg-white">
                  <SelectValue placeholder="Selecione…" />
                </SelectTrigger>
                <SelectContent>
                  {materiais.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.codigo} — {m.descricao}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Rotulo htmlFor="req-item-qtd">Item — quantidade</Rotulo>
              <Input
                id="req-item-qtd"
                className={inputCls}
                inputMode="decimal"
                value={itemQtd}
                onChange={(e) => setItemQtd(e.target.value)}
                placeholder="Ex.: 10"
              />
            </div>
            <div className="flex items-end">
              <Button
                type="button"
                variant="outline"
                className="h-11 min-w-[44px]"
                onClick={addItem}
              >
                Adicionar item
              </Button>
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <Rotulo htmlFor="req-obs">Observação</Rotulo>
              <Textarea
                id="req-obs"
                className={inputCls}
                rows={2}
                value={form.observacao}
                onChange={(e) => setForm({ ...form, observacao: e.target.value })}
              />
            </div>
          </div>
          {itens.length > 0 && (
            <ul className="mt-3 space-y-1">
              {itens.map((i, idx) => {
                const mat = materialNome.get(i.material)
                return (
                  <li
                    key={i.material}
                    className="flex items-center justify-between gap-2 rounded border border-slate-200 bg-white px-3 py-2 text-sm"
                  >
                    <span className="min-w-0 flex-1 truncate text-slate-800">
                      {mat ? mat.codigo + ' — ' + mat.descricao : i.material} ·{' '}
                      {numeroBR(i.quantidade)} {mat?.unidade || ''}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={'Remover item ' + (idx + 1)}
                      className="h-9 min-w-[44px] text-slate-500 hover:text-slate-800"
                      onClick={() => setItens(itens.filter((_, j) => j !== idx))}
                    >
                      Remover
                    </Button>
                  </li>
                )
              })}
            </ul>
          )}
          <div className="mt-3 flex gap-2">
            <Button
              type="button"
              className="h-11 min-w-[44px]"
              onClick={() => void salvar()}
              disabled={salvando}
            >
              {salvando ? 'Salvando…' : 'Registrar requisição'}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="h-11 min-w-[44px]"
              onClick={() => setFormAberto(false)}
            >
              Cancelar
            </Button>
          </div>
        </CartaoAlm>
      )}

      {carregando ? (
        <Carregando rotulo="Carregando requisições…" />
      ) : requisicoes.length === 0 ? (
        <Vazio>Nenhuma requisição registrada ainda.</Vazio>
      ) : (
        <div className="space-y-2">
          {requisicoes.map((req) => {
            const obra = obras.find((o) => o.id === req.obra)
            return (
              <CartaoAlm key={req.id}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-slate-500">
                      {dataBR(req.data)} · solicitante: {req.solicitante} · obra:{' '}
                      {obra?.nome || '—'}
                    </p>
                    <ul className="mt-1 space-y-1">
                      {(req.itens || []).map((i) => {
                        const mat = materialNome.get(i.material)
                        const falta = i.quantidade_atendida < i.quantidade
                        return (
                          <li key={i.material} className="text-sm text-slate-800">
                            • {mat ? mat.codigo + ' — ' + mat.descricao : i.material}:{' '}
                            {numeroBR(i.quantidade_atendida)}/{numeroBR(i.quantidade)}{' '}
                            {mat?.unidade || ''}
                            {falta && <span style={{ color: '#b45309' }}> (pendente)</span>}
                            {req.status === 'Pendente' && falta && (
                              <input
                                type="number"
                                inputMode="decimal"
                                min={0}
                                step="any"
                                aria-label={'Quantidade a atender de ' + (mat?.descricao || 'item')}
                                className="ml-2 h-9 w-24 rounded border border-slate-300 bg-white px-2 text-sm text-slate-900"
                                value={String(
                                  qtdAtendidaEdit.get(i.material) ??
                                    i.quantidade - i.quantidade_atendida,
                                )}
                                onChange={(e) =>
                                  setQtdAtendidaEdit(
                                    new Map(qtdAtendidaEdit).set(
                                      i.material,
                                      Number(e.target.value),
                                    ),
                                  )
                                }
                              />
                            )}
                          </li>
                        )
                      })}
                    </ul>
                    {req.observacao && (
                      <p className="mt-1 text-xs text-slate-500">Obs.: {req.observacao}</p>
                    )}
                    {req.status === 'Recusada' && (
                      <p className="mt-1 text-xs font-semibold" style={{ color: '#d3242c' }}>
                        Requisição recusada pelo almoxarifado.
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <BadgeRequisicao status={req.status as StatusRequisicao} />
                    {(req.status === 'Pendente' || req.status === 'Parcial') && (
                      <div className="flex flex-wrap justify-end gap-2">
                        <Button
                          type="button"
                          className="h-11 min-w-[44px] bg-emerald-700 hover:bg-emerald-800"
                          disabled={salvando || !podeEditar}
                          title={!podeEditar ? semPermissaoMsg : undefined}
                          onClick={() => void atender(req, true)}
                        >
                          Atender total
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          className="h-11 min-w-[44px]"
                          disabled={salvando || !podeEditar}
                          title={!podeEditar ? semPermissaoMsg : undefined}
                          onClick={() => void atender(req, false)}
                        >
                          Atender parcial
                        </Button>
                        <Button
                          type="button"
                          variant="destructive"
                          className="h-11 min-w-[44px]"
                          disabled={!podeEditar}
                          title={!podeEditar ? semPermissaoMsg : undefined}
                          onClick={() => void recusar(req)}
                        >
                          Recusar
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              </CartaoAlm>
            )
          })}
        </div>
      )}
      <p className="text-xs text-slate-500">
        Registrado por {usuario?.name || 'usuário'} · atender uma requisição gera as saídas
        correspondentes no estoque.
      </p>
    </div>
  )
}
