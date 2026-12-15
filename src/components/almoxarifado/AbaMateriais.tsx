// Aba MATERIAIS — CRUD do catálogo (código, descrição, categoria, unidade, mínimo).
import { useEffect, useState } from 'react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  CATEGORIAS_MATERIAL,
  UNIDADES_MATERIAL,
  type CategoriaMaterial,
  type Material,
  type UnidadeMaterial,
} from '@/types/almoxarifado'
import {
  criarMaterial,
  desativarMaterial,
  listarMateriais,
  atualizarMaterial,
} from '@/services/almoxarifado'
import { useToast } from '@/hooks/use-toast'
import { useAlcadas } from '@/contexts/AlcadasContext'
import { CartaoAlm, Carregando, Rotulo, Vazio, exportarCsvAlm, inputCls, numeroBR } from './uiAlm'
import { DialogImportacaoMateriais } from './DialogImportacaoMateriais'
import { baixarModeloMateriais } from './importacaoMateriais'
import { DialogDetalheMaterial } from './DialogDetalheMaterial'
import type { EntradaMaterial, SaidaMaterial } from '@/types/almoxarifado'
import { listarEntradas, listarSaidas } from '@/services/almoxarifado'

interface FormMaterial {
  codigo: string
  descricao: string
  categoria: CategoriaMaterial
  unidade: UnidadeMaterial
  estoque_minimo: string
  ativo: boolean
}

const FORM_VAZIO: FormMaterial = {
  codigo: '',
  descricao: '',
  categoria: 'Outro',
  unidade: 'un',
  estoque_minimo: '0',
  ativo: true,
}

export default function AbaMateriais() {
  const { toast } = useToast()
  const { pode } = useAlcadas()
  const podeCriar = pode('Almoxarifado', 'criar')
  const podeEditar = pode('Almoxarifado', 'editar')
  const podeExcluir = pode('Almoxarifado', 'excluir')
  const semPermissaoMsg =
    'Sem permissão para esta ação no Almoxarifado — peça ao MASTER para liberar na aba Usuários.'
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [itens, setItens] = useState<Material[]>([])
  const [form, setForm] = useState<FormMaterial>(FORM_VAZIO)
  const [editandoId, setEditandoId] = useState<string | null>(null)
  const [busca, setBusca] = useState('')
  const [importar, setImportar] = useState(false)
  const [detalhe, setDetalhe] = useState<Material | null>(null)
  const [entradas, setEntradas] = useState<EntradaMaterial[]>([])
  const [saidas, setSaidas] = useState<SaidaMaterial[]>([])

  // carrega movimentos do material quando a janela de detalhe abre
  useEffect(() => {
    if (!detalhe) return
    let vivo = true
    Promise.all([listarEntradas(), listarSaidas()])
      .then(([ent, sai]) => {
        if (!vivo) return
        setEntradas(ent.filter((e) => e.material === detalhe.id))
        setSaidas(sai.filter((s) => s.material === detalhe.id))
      })
      .catch(() => {})
    return () => {
      vivo = false
    }
  }, [detalhe])

  async function recarregar() {
    setCarregando(true)
    try {
      setItens(await listarMateriais())
    } catch (e) {
      toast({
        title: 'Erro ao carregar materiais.',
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

  function iniciarEdicao(m: Material) {
    setEditandoId(m.id)
    setForm({
      codigo: m.codigo,
      descricao: m.descricao,
      categoria: m.categoria,
      unidade: m.unidade,
      estoque_minimo: String(m.estoque_minimo),
      ativo: m.ativo,
    })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function cancelar() {
    setEditandoId(null)
    setForm(FORM_VAZIO)
  }

  async function salvar() {
    if (!form.codigo.trim() || !form.descricao.trim()) {
      toast({ title: 'Informe código e descrição do material.', variant: 'destructive' })
      return
    }
    const minimo = Number(form.estoque_minimo.replace(',', '.')) || 0
    if (minimo < 0) {
      toast({ title: 'Estoque mínimo não pode ser negativo.', variant: 'destructive' })
      return
    }
    setSalvando(true)
    try {
      const dados = {
        codigo: form.codigo.trim(),
        descricao: form.descricao.trim(),
        categoria: form.categoria,
        unidade: form.unidade,
        estoque_minimo: minimo,
        ativo: form.ativo,
      }
      if (editandoId) {
        await atualizarMaterial(editandoId, dados)
        toast({ title: 'Material atualizado.' })
      } else {
        await criarMaterial(dados)
        toast({ title: 'Material cadastrado.' })
      }
      cancelar()
      await recarregar()
    } catch (e) {
      toast({
        title: 'Erro ao salvar material.',
        description: (e as Error).message,
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }

  async function desativar(m: Material) {
    try {
      await desativarMaterial(m.id)
      toast({ title: 'Material desativado (exclusão lógica).', description: m.descricao })
      await recarregar()
    } catch (e) {
      toast({
        title: 'Erro ao desativar.',
        description: (e as Error).message,
        variant: 'destructive',
      })
    }
  }

  const filtrados = itens.filter((m) => {
    const t = busca.trim().toLowerCase()
    if (!t) return true
    return m.descricao.toLowerCase().includes(t) || m.codigo.toLowerCase().includes(t)
  })

  return (
    <div className="space-y-3">
      <CartaoAlm>
        <h3 className="mb-3 text-base font-semibold text-slate-900">
          {editandoId ? 'Editar material' : 'Novo material'}
        </h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <Rotulo htmlFor="mat-cod">Código *</Rotulo>
            <Input
              id="mat-cod"
              className={inputCls}
              value={form.codigo}
              onChange={(e) => setForm({ ...form, codigo: e.target.value })}
              placeholder="Ex.: MAT-001"
              autoComplete="off"
            />
          </div>
          <div className="sm:col-span-2">
            <Rotulo htmlFor="mat-desc">Descrição *</Rotulo>
            <Input
              id="mat-desc"
              className={inputCls}
              value={form.descricao}
              onChange={(e) => setForm({ ...form, descricao: e.target.value })}
              placeholder="Ex.: Cimento CP-II 50 kg — saco"
              autoComplete="off"
            />
          </div>
          <div>
            <Rotulo htmlFor="mat-cat">Categoria</Rotulo>
            <Select
              value={form.categoria}
              onValueChange={(v) => setForm({ ...form, categoria: v as CategoriaMaterial })}
            >
              <SelectTrigger id="mat-cat" className="h-11 w-full bg-white">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CATEGORIAS_MATERIAL.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Rotulo htmlFor="mat-un">Unidade</Rotulo>
            <Select
              value={form.unidade}
              onValueChange={(v) => setForm({ ...form, unidade: v as UnidadeMaterial })}
            >
              <SelectTrigger id="mat-un" className="h-11 w-full bg-white">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {UNIDADES_MATERIAL.map((u) => (
                  <SelectItem key={u} value={u}>
                    {u}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Rotulo htmlFor="mat-min">Estoque mínimo</Rotulo>
            <Input
              id="mat-min"
              className={inputCls}
              inputMode="decimal"
              value={form.estoque_minimo}
              onChange={(e) => setForm({ ...form, estoque_minimo: e.target.value })}
            />
          </div>
          <label className="flex items-center gap-2 self-end pb-1 text-sm text-slate-700">
            <Checkbox
              checked={form.ativo}
              onCheckedChange={(v) => setForm({ ...form, ativo: Boolean(v) })}
              aria-label="Material ativo"
            />
            Material ativo
          </label>
        </div>
        <div className="mt-3 flex gap-2">
          <Button
            type="button"
            className="h-11 min-w-[44px]"
            onClick={() => void salvar()}
            disabled={salvando || (editandoId ? !podeEditar : !podeCriar)}
            title={!podeCriar || !podeEditar ? semPermissaoMsg : undefined}
          >
            {salvando ? 'Salvando…' : editandoId ? 'Salvar alterações' : 'Cadastrar material'}
          </Button>
          {editandoId && (
            <Button
              type="button"
              variant="outline"
              className="h-11 min-w-[44px]"
              onClick={cancelar}
            >
              Cancelar
            </Button>
          )}
        </div>
      </CartaoAlm>

      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="min-w-[180px] flex-1">
          <Rotulo htmlFor="mat-busca">Buscar</Rotulo>
          <Input
            id="mat-busca"
            className={inputCls}
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Código ou descrição…"
          />
        </div>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-11 min-w-[44px]"
            onClick={() => setImportar(true)}
          >
            Importar planilha
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-11 min-w-[44px]"
            onClick={baixarModeloMateriais}
          >
            Modelo de planilha
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-11 min-w-[44px]"
            onClick={() =>
              exportarCsvAlm(
                'materiais_almoxarifado.csv',
                [
                  'Código',
                  'Descrição',
                  'Categoria',
                  'Unidade',
                  'Estoque mínimo',
                  'Estoque atual',
                  'Ativo',
                ],
                filtrados.map((m) => [
                  m.codigo,
                  m.descricao,
                  m.categoria,
                  m.unidade,
                  numeroBR(m.estoque_minimo),
                  numeroBR(m.estoque_atual),
                  m.ativo ? 'Sim' : 'Não',
                ]),
              )
            }
          >
            Exportar Excel
          </Button>
        </div>
      </div>

      {carregando ? (
        <Carregando rotulo="Carregando materiais…" />
      ) : filtrados.length === 0 ? (
        <Vazio>Nenhum material cadastrado ainda.</Vazio>
      ) : (
        <div className="space-y-2">
          {filtrados.map((m) => (
            <CartaoAlm key={m.id} className={m.ativo ? '' : 'opacity-60'}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  className="min-w-0 flex-1 cursor-pointer text-left"
                  onClick={() => setDetalhe(m)}
                  aria-label={`Abrir detalhes de ${m.descricao}`}
                >
                  <p className="text-xs font-semibold text-slate-500">{m.codigo}</p>
                  <p className="truncate font-semibold text-slate-900 underline-offset-2 hover:underline">
                    {m.descricao}
                  </p>
                  <p className="text-xs text-slate-500">
                    {m.categoria} · {m.unidade} · mínimo {numeroBR(m.estoque_minimo)} · atual{' '}
                    <strong>{numeroBR(m.estoque_atual)}</strong>
                    {!m.ativo && ' · INATIVO'}
                  </p>
                </button>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="h-11 min-w-[44px]"
                    onClick={() => setDetalhe(m)}
                  >
                    Detalhes
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-11 min-w-[44px]"
                    onClick={() => iniciarEdicao(m)}
                    disabled={!podeEditar}
                    title={!podeEditar ? semPermissaoMsg : undefined}
                  >
                    Editar
                  </Button>
                  {m.ativo && (
                    <Button
                      type="button"
                      variant="destructive"
                      className="h-11 min-w-[44px]"
                      onClick={() => void desativar(m)}
                      disabled={!podeExcluir}
                      title={!podeExcluir ? semPermissaoMsg : undefined}
                    >
                      Desativar
                    </Button>
                  )}
                </div>
              </div>
            </CartaoAlm>
          ))}
        </div>
      )}

      <DialogImportacaoMateriais
        open={importar}
        onOpenChange={setImportar}
        onImportados={() => void recarregar()}
      />
      <DialogDetalheMaterial
        material={detalhe}
        onClose={() => setDetalhe(null)}
        entradas={entradas}
        saidas={saidas}
        onEditar={(m) => {
          setDetalhe(null)
          iniciarEdicao(m)
        }}
      />
    </div>
  )
}
