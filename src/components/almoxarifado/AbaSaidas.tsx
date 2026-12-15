// Aba SAÍDAS — consumo por obra, com bloqueio de estoque insuficiente.
// O servidor recusa (400) saída maior que o estoque; a tela valida antes.
import { useEffect, useState } from 'react'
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
import type { Material, SaidaMaterial } from '@/types/almoxarifado'
import type { Obra } from '@/types'
import { criarSaida, hojeISO, listarMateriais, listarSaidas } from '@/services/almoxarifado'
import { listarObras } from '@/services/obras'
import { useAuth } from '@/contexts/AuthContext'
import { useAlcadas } from '@/contexts/AlcadasContext'
import { useToast } from '@/hooks/use-toast'
import {
  CartaoAlm,
  Carregando,
  Rotulo,
  Vazio,
  dataBR,
  exportarCsvAlm,
  inputCls,
  numeroBR,
} from './uiAlm'

interface FormSaida {
  material: string
  obra: string
  quantidade: string
  entregue_para: string
  data: string
  observacao: string
}

const FORM_VAZIO: FormSaida = {
  material: '',
  obra: '',
  quantidade: '',
  entregue_para: '',
  data: hojeISO(),
  observacao: '',
}

export default function AbaSaidas() {
  const { usuario } = useAuth()
  const { toast } = useToast()
  const { pode } = useAlcadas()
  const podeCriar = pode('Almoxarifado', 'criar')
  const semPermissaoMsg =
    'Sem permissão para criar no Almoxarifado — peça ao MASTER para liberar na aba Usuários.'
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [saidas, setSaidas] = useState<SaidaMaterial[]>([])
  const [materiais, setMateriais] = useState<Material[]>([])
  const [obras, setObras] = useState<Obra[]>([])
  const [form, setForm] = useState<FormSaida>(FORM_VAZIO)
  const [formAberto, setFormAberto] = useState(false)

  async function recarregar() {
    setCarregando(true)
    try {
      const [sts, mats, obrs] = await Promise.all([
        listarSaidas(),
        listarMateriais(),
        listarObras(),
      ])
      setSaidas(sts)
      setMateriais(mats)
      setObras(obrs)
    } catch (e) {
      toast({
        title: 'Erro ao carregar saídas.',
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

  const materialSel = materiais.find((m) => m.id === form.material)
  const qtdNum = Number(form.quantidade.replace(',', '.'))
  const estoqueInsuficiente = Boolean(
    materialSel && form.quantidade && !isNaN(qtdNum) && qtdNum > materialSel.estoque_atual,
  )

  async function salvar() {
    if (!form.material) {
      toast({ title: 'Selecione o material.', variant: 'destructive' })
      return
    }
    if (!form.obra) {
      toast({ title: 'Selecione a obra.', variant: 'destructive' })
      return
    }
    if (!qtdNum || qtdNum <= 0) {
      toast({ title: 'Informe a quantidade.', variant: 'destructive' })
      return
    }
    if (materialSel && qtdNum > materialSel.estoque_atual) {
      toast({
        title: 'Estoque insuficiente',
        description: `${materialSel.descricao} tem ${numeroBR(materialSel.estoque_atual)} ${materialSel.unidade} em estoque (pedido ${numeroBR(qtdNum)}).`,
        variant: 'destructive',
      })
      return
    }
    setSalvando(true)
    try {
      await criarSaida({
        material: form.material,
        obra: form.obra,
        quantidade: qtdNum,
        data: form.data,
        entregue_para: form.entregue_para.trim(),
        observacao: form.observacao.trim(),
        criado_por: usuario?.name || usuario?.email || '',
      })
      toast({ title: 'Saída registrada — estoque atualizado.' })
      setForm(FORM_VAZIO)
      setFormAberto(false)
      await recarregar()
    } catch (e) {
      // erro 400 do servidor (corrida: outra saída derrubou o estoque)
      toast({
        title: 'Saída recusada pelo servidor.',
        description: (e as Error).message,
        variant: 'destructive',
      })
      await recarregar()
    } finally {
      setSalvando(false)
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-700">
          Saídas consomem o estoque na hora. A saída não pode ser editada — para corrigir, registre
          uma entrada de estorno.
        </p>
        <Button
          type="button"
          className="h-11 min-w-[44px]"
          onClick={() => setFormAberto((v) => !v)}
          disabled={!podeCriar}
          title={!podeCriar ? semPermissaoMsg : undefined}
        >
          {formAberto ? 'Fechar formulário' : 'Registrar saída'}
        </Button>
      </div>

      {formAberto && (
        <CartaoAlm>
          <h3 className="mb-3 text-base font-semibold text-slate-900">Nova saída de material</h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <Rotulo htmlFor="sai-mat">Material *</Rotulo>
              <Select
                value={form.material}
                onValueChange={(v) => setForm({ ...form, material: v })}
              >
                <SelectTrigger id="sai-mat" className="h-11 w-full bg-white">
                  <SelectValue placeholder="Selecione…" />
                </SelectTrigger>
                <SelectContent>
                  {materiais.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.codigo} — {m.descricao} (estoque {numeroBR(m.estoque_atual)} {m.unidade})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Rotulo htmlFor="sai-obra">Obra *</Rotulo>
              <Select value={form.obra} onValueChange={(v) => setForm({ ...form, obra: v })}>
                <SelectTrigger id="sai-obra" className="h-11 w-full bg-white">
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
              <Rotulo htmlFor="sai-qtd">Quantidade *</Rotulo>
              <Input
                id="sai-qtd"
                className={inputCls}
                inputMode="decimal"
                value={form.quantidade}
                onChange={(e) => setForm({ ...form, quantidade: e.target.value })}
                placeholder="Ex.: 10"
              />
              {materialSel && (
                <p className="mt-1 text-xs text-slate-500">
                  Disponível: {numeroBR(materialSel.estoque_atual)} {materialSel.unidade}
                </p>
              )}
            </div>
            <div>
              <Rotulo htmlFor="sai-para">Entregue para</Rotulo>
              <Input
                id="sai-para"
                className={inputCls}
                value={form.entregue_para}
                onChange={(e) => setForm({ ...form, entregue_para: e.target.value })}
                autoComplete="off"
              />
            </div>
            <div>
              <Rotulo htmlFor="sai-data">Data</Rotulo>
              <Input
                id="sai-data"
                type="date"
                className={inputCls}
                value={form.data}
                onChange={(e) => setForm({ ...form, data: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <Rotulo htmlFor="sai-obs">Observação</Rotulo>
              <Textarea
                id="sai-obs"
                className={inputCls}
                rows={2}
                value={form.observacao}
                onChange={(e) => setForm({ ...form, observacao: e.target.value })}
              />
            </div>
          </div>
          {estoqueInsuficiente && (
            <p className="mt-2 text-sm font-semibold" style={{ color: '#d3242c' }} role="alert">
              Estoque insuficiente: {materialSel?.descricao} tem{' '}
              {numeroBR(materialSel?.estoque_atual ?? 0)} {materialSel?.unidade} — a saída de{' '}
              {numeroBR(qtdNum)} será recusada.
            </p>
          )}
          <div className="mt-3 flex gap-2">
            <Button
              type="button"
              className="h-11 min-w-[44px]"
              onClick={() => void salvar()}
              disabled={salvando}
            >
              {salvando ? 'Salvando…' : 'Registrar saída'}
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

      <div className="flex justify-end">
        <Button
          type="button"
          variant="outline"
          className="h-11 min-w-[44px]"
          onClick={() =>
            exportarCsvAlm(
              'saidas_almoxarifado.csv',
              ['Data', 'Material', 'Obra', 'Quantidade', 'Entregue para', 'Observação'],
              saidas.map((s) => {
                const mat = materiais.find((m) => m.id === s.material)
                const obra = obras.find((o) => o.id === s.obra)
                return [
                  dataBR(s.data),
                  mat ? mat.codigo + ' — ' + mat.descricao : s.material,
                  obra?.nome || '',
                  numeroBR(s.quantidade),
                  s.entregue_para,
                  s.observacao,
                ]
              }),
            )
          }
        >
          Exportar Excel
        </Button>
      </div>

      {carregando ? (
        <Carregando rotulo="Carregando saídas…" />
      ) : saidas.length === 0 ? (
        <Vazio>Nenhuma saída registrada ainda.</Vazio>
      ) : (
        <div className="space-y-2">
          {saidas.map((s) => {
            const mat = materiais.find((m) => m.id === s.material)
            const obra = obras.find((o) => o.id === s.obra)
            return (
              <CartaoAlm key={s.id}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-slate-500">
                      {dataBR(s.data)} · Obra: {obra?.nome || '—'}
                    </p>
                    <p className="font-semibold text-slate-900">
                      {mat ? mat.codigo + ' — ' + mat.descricao : 'Material removido'} ·{' '}
                      <span style={{ color: '#d3242c' }}>−{numeroBR(s.quantidade)}</span>{' '}
                      {mat?.unidade || ''}
                    </p>
                    {s.entregue_para && (
                      <p className="text-xs text-slate-500">Entregue para: {s.entregue_para}</p>
                    )}
                    {s.observacao && <p className="text-xs text-slate-500">{s.observacao}</p>}
                  </div>
                </div>
              </CartaoAlm>
            )
          })}
        </div>
      )}
    </div>
  )
}
