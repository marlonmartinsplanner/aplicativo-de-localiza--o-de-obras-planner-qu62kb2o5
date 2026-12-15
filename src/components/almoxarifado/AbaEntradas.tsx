// Aba ENTRADAS — recebimento com inspeção de material (aprovar/reprovar).
// Aprovado soma estoque (no servidor); Reprovado NÃO soma e exige ocorrência.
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
import {
  MOTIVOS_REPROVACAO,
  type EntradaMaterial,
  type Material,
  type MotivoReprovacao,
  type StatusInspecao,
} from '@/types/almoxarifado'
import {
  criarEntrada,
  definirInspecao,
  hojeISO,
  listarEntradas,
  listarMateriais,
  urlArquivoDe,
} from '@/services/almoxarifado'
import { listarObras } from '@/services/obras'
import type { Obra } from '@/types'
import { useAuth } from '@/contexts/AuthContext'
import { useAlcadas } from '@/contexts/AlcadasContext'
import { useToast } from '@/hooks/use-toast'
import {
  BadgeInspecao,
  CartaoAlm,
  Carregando,
  Rotulo,
  Vazio,
  dataBR,
  exportarCsvAlm,
  inputCls,
  numeroBR,
} from './uiAlm'

const FOTO_ALVO_BYTES = 200 * 1024 // ~200KB por foto

/** Comprime uma imagem para JPEG ~200KB via canvas (mantém orientação do EXIF no decode). */
async function comprimirFoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  const qualidade = [0.7, 0.5, 0.35, 0.2]
  for (const q of qualidade) {
    for (const escala of [1, 0.75, 0.55, 0.4]) {
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(bitmap.width * escala)
      canvas.height = Math.round(bitmap.height * escala)
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Não foi possível processar a imagem.')
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', q))
      if (blob && blob.size <= FOTO_ALVO_BYTES) return blob
    }
  }
  // último recurso: menor qualidade/escala
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * 0.3)
  canvas.height = Math.round(bitmap.height * 0.3)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Não foi possível processar a imagem.')
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', 0.15))
  if (!blob) throw new Error('Não foi possível comprimir a foto.')
  return blob
}

interface FormEntrada {
  material: string
  obra: string
  quantidade: string
  fornecedor: string
  nota_fiscal: string
  data: string
  observacao: string
  fotos: File[]
}

const FORM_VAZIO: FormEntrada = {
  material: '',
  obra: '',
  quantidade: '',
  fornecedor: '',
  nota_fiscal: '',
  data: hojeISO(),
  observacao: '',
  fotos: [],
}

export default function AbaEntradas() {
  const { usuario } = useAuth()
  const { toast } = useToast()
  const { pode } = useAlcadas()
  const podeCriar = pode('Almoxarifado', 'criar')
  const podeEditar = pode('Almoxarifado', 'editar')
  const semPermissaoMsg =
    'Sem permissão para esta ação no Almoxarifado — peça ao MASTER para liberar na aba Usuários.'
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [entradas, setEntradas] = useState<
    (EntradaMaterial & { expand?: { material?: Material } })[]
  >([])
  const [materiais, setMateriais] = useState<Material[]>([])
  const [obras, setObras] = useState<Obra[]>([])
  const [form, setForm] = useState<FormEntrada>(FORM_VAZIO)
  const [formAberto, setFormAberto] = useState(false)
  const [filtroStatus, setFiltroStatus] = useState<'todos' | StatusInspecao>('todos')

  async function recarregar() {
    setCarregando(true)
    try {
      const [ents, mats, obrs] = await Promise.all([
        listarEntradas(),
        listarMateriais(),
        listarObras(),
      ])
      setEntradas(ents)
      setMateriais(mats)
      setObras(obrs)
    } catch (e) {
      toast({
        title: 'Erro ao carregar entradas.',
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

  async function salvar() {
    const material = materiais.find((m) => m.id === form.material)
    if (!material) {
      toast({ title: 'Selecione o material recebido.', variant: 'destructive' })
      return
    }
    if (!form.obra) {
      toast({ title: 'Selecione a obra de destino.', variant: 'destructive' })
      return
    }
    const qtd = Number(form.quantidade.replace(',', '.'))
    if (!qtd || qtd <= 0) {
      toast({ title: 'Informe a quantidade recebida.', variant: 'destructive' })
      return
    }
    setSalvando(true)
    try {
      const fd = new FormData()
      fd.append('material', form.material)
      fd.append('obra', form.obra)
      fd.append('quantidade', String(qtd))
      fd.append('fornecedor', form.fornecedor.trim())
      fd.append('nota_fiscal', form.nota_fiscal.trim())
      fd.append('data', form.data)
      fd.append('status_inspecao', 'Pendente')
      fd.append('observacao', form.observacao.trim())
      fd.append('criado_por', usuario?.name || usuario?.email || '')
      for (const f of form.fotos) {
        const blob = await comprimirFoto(f)
        fd.append(
          'fotos',
          new File([blob], f.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' }),
        )
      }
      await criarEntrada(fd as unknown as Parameters<typeof criarEntrada>[0])
      toast({
        title: 'Recebimento registrado.',
        description: 'A entrada está Pendente — aprove para somar ao estoque.',
      })
      setForm(FORM_VAZIO)
      setFormAberto(false)
      await recarregar()
    } catch (e) {
      toast({
        title: 'Erro ao registrar entrada.',
        description: (e as Error).message,
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }

  async function inspecionar(entrada: EntradaMaterial, status: 'Aprovado' | 'Reprovado') {
    if (status === 'Reprovado') {
      const motivo = window.prompt('Motivo da reprovação (' + MOTIVOS_REPROVACAO.join(' / ') + '):')
      if (!motivo || !motivo.trim()) {
        toast({ title: 'Reprovado exige o motivo da ocorrência.', variant: 'destructive' })
        return
      }
      try {
        await definirInspecao(entrada.id, 'Reprovado', 'Outro', motivo.trim())
        toast({ title: 'Entrada reprovada — NÃO soma estoque.', variant: 'destructive' })
        await recarregar()
      } catch (e) {
        toast({
          title: 'Erro ao reprovar.',
          description: (e as Error).message,
          variant: 'destructive',
        })
      }
      return
    }
    try {
      await definirInspecao(entrada.id, 'Aprovado', '', '')
      toast({ title: 'Entrada aprovada — estoque atualizado.' })
      await recarregar()
    } catch (e) {
      toast({
        title: 'Erro ao aprovar.',
        description: (e as Error).message,
        variant: 'destructive',
      })
    }
  }

  const filtradas = entradas.filter(
    (en) => filtroStatus === 'todos' || en.status_inspecao === filtroStatus,
  )

  const pendentes = entradas.filter((en) => en.status_inspecao === 'Pendente').length

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-700">
          {pendentes > 0 ? (
            <strong style={{ color: '#b45309' }}>
              {pendentes} recebimento(s) aguardando inspeção.
            </strong>
          ) : (
            'Nenhum recebimento aguardando inspeção.'
          )}
        </p>
        <Button
          type="button"
          className="h-11 min-w-[44px]"
          onClick={() => setFormAberto((v) => !v)}
          disabled={!podeCriar}
          title={!podeCriar ? semPermissaoMsg : undefined}
        >
          {formAberto ? 'Fechar formulário' : 'Registrar recebimento'}
        </Button>
      </div>

      {formAberto && (
        <CartaoAlm>
          <h3 className="mb-3 text-base font-semibold text-slate-900">
            Novo recebimento de material
          </h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <Rotulo htmlFor="ent-mat">Material *</Rotulo>
              <Select
                value={form.material}
                onValueChange={(v) => setForm({ ...form, material: v })}
              >
                <SelectTrigger id="ent-mat" className="h-11 w-full bg-white">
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
              <Rotulo htmlFor="ent-obra">Obra *</Rotulo>
              <Select value={form.obra} onValueChange={(v) => setForm({ ...form, obra: v })}>
                <SelectTrigger id="ent-obra" className="h-11 w-full bg-white">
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
              <Rotulo htmlFor="ent-qtd">Quantidade *</Rotulo>
              <Input
                id="ent-qtd"
                className={inputCls}
                inputMode="decimal"
                value={form.quantidade}
                onChange={(e) => setForm({ ...form, quantidade: e.target.value })}
                placeholder="Ex.: 50"
              />
            </div>
            <div>
              <Rotulo htmlFor="ent-forn">Fornecedor</Rotulo>
              <Input
                id="ent-forn"
                className={inputCls}
                value={form.fornecedor}
                onChange={(e) => setForm({ ...form, fornecedor: e.target.value })}
                autoComplete="off"
              />
            </div>
            <div>
              <Rotulo htmlFor="ent-nf">Nota fiscal</Rotulo>
              <Input
                id="ent-nf"
                className={inputCls}
                inputMode="numeric"
                value={form.nota_fiscal}
                onChange={(e) => setForm({ ...form, nota_fiscal: e.target.value })}
                autoComplete="off"
              />
            </div>
            <div>
              <Rotulo htmlFor="ent-data">Data do recebimento</Rotulo>
              <Input
                id="ent-data"
                type="date"
                className={inputCls}
                value={form.data}
                onChange={(e) => setForm({ ...form, data: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <Rotulo htmlFor="ent-obs">Observação</Rotulo>
              <Textarea
                id="ent-obs"
                className={inputCls}
                rows={2}
                value={form.observacao}
                onChange={(e) => setForm({ ...form, observacao: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <Rotulo htmlFor="ent-fotos">Fotos (opcional — comprimidas para ~200KB)</Rotulo>
              <Input
                id="ent-fotos"
                type="file"
                accept="image/*"
                multiple
                className={inputCls}
                onChange={(e) => setForm({ ...form, fotos: Array.from(e.target.files || []) })}
              />
            </div>
          </div>
          <div className="mt-3 flex gap-2">
            <Button
              type="button"
              className="h-11 min-w-[44px]"
              onClick={() => void salvar()}
              disabled={salvando}
            >
              {salvando ? 'Salvando…' : 'Registrar (fica Pendente)'}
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

      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-[170px]">
          <Rotulo htmlFor="ent-status">Situação da inspeção</Rotulo>
          <Select
            value={filtroStatus}
            onValueChange={(v) => setFiltroStatus(v as typeof filtroStatus)}
          >
            <SelectTrigger id="ent-status" className="h-11 w-full bg-white">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todas</SelectItem>
              <SelectItem value="Pendente">Pendentes</SelectItem>
              <SelectItem value="Aprovado">Aprovadas</SelectItem>
              <SelectItem value="Reprovado">Reprovadas</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <Button
          type="button"
          variant="outline"
          className="h-11 min-w-[44px]"
          onClick={() =>
            exportarCsvAlm(
              'entradas_almoxarifado.csv',
              [
                'Data',
                'Material',
                'Obra',
                'Quantidade',
                'Fornecedor',
                'NF',
                'Inspeção',
                'Observação',
              ],
              filtradas.map((en) => {
                const mat = materiais.find((m) => m.id === en.material)
                const obra = obras.find((o) => o.id === en.obra)
                return [
                  dataBR(en.data),
                  mat ? mat.codigo + ' — ' + mat.descricao : en.material,
                  obra?.nome || '',
                  numeroBR(en.quantidade),
                  en.fornecedor,
                  en.nota_fiscal,
                  en.status_inspecao,
                  en.ocorrencia || en.observacao || '',
                ]
              }),
            )
          }
        >
          Exportar Excel
        </Button>
      </div>

      {carregando ? (
        <Carregando rotulo="Carregando entradas…" />
      ) : filtradas.length === 0 ? (
        <Vazio>Nenhuma entrada registrada ainda.</Vazio>
      ) : (
        <div className="space-y-2">
          {filtradas.map((en) => {
            const mat = materiais.find((m) => m.id === en.material)
            const obra = obras.find((o) => o.id === en.obra)
            return (
              <CartaoAlm key={en.id}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-slate-500">
                      {dataBR(en.data)} · NF {en.nota_fiscal || '—'} ·{' '}
                      {en.fornecedor || 'fornecedor não informado'}
                    </p>
                    <p className="font-semibold text-slate-900">
                      {mat ? mat.codigo + ' — ' + mat.descricao : 'Material removido'} ·{' '}
                      {numeroBR(en.quantidade)} {mat?.unidade || ''}
                    </p>
                    <p className="text-xs text-slate-500">Obra: {obra?.nome || '—'}</p>
                    {en.status_inspecao === 'Reprovado' && en.ocorrencia && (
                      <p className="mt-1 text-xs font-semibold" style={{ color: '#d3242c' }}>
                        Ocorrência: {en.ocorrencia}
                      </p>
                    )}
                    {en.fotos && en.fotos.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {en.fotos.map((f) => (
                          <img
                            key={f}
                            src={urlArquivoDe(en.id, f)}
                            alt={'Foto do recebimento ' + (en.nota_fiscal || '')}
                            width={72}
                            height={72}
                            loading="lazy"
                            className="h-18 w-18 rounded border border-slate-200 object-cover"
                            style={{ width: 72, height: 72 }}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <BadgeInspecao status={en.status_inspecao} />
                    {en.status_inspecao === 'Pendente' && (
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          className="h-11 min-w-[44px] bg-emerald-700 hover:bg-emerald-800"
                          onClick={() => void inspecionar(en, 'Aprovado')}
                          disabled={!podeEditar}
                          title={!podeEditar ? semPermissaoMsg : undefined}
                        >
                          Aprovar
                        </Button>
                        <Button
                          type="button"
                          variant="destructive"
                          className="h-11 min-w-[44px]"
                          onClick={() => void inspecionar(en, 'Reprovado')}
                          disabled={!podeEditar}
                          title={!podeEditar ? semPermissaoMsg : undefined}
                        >
                          Reprovar
                        </Button>
                      </div>
                    )}
                    {en.inspecionado_por && (
                      <p className="text-[11px] text-slate-400">Inspeção: {en.inspecionado_por}</p>
                    )}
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
