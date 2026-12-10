/** DialogDds — lançamento/edição de DDS com ANEXO (foto/PDF do DDS assinado) no lugar da assinatura. */
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { toast } from '@/hooks/use-toast'
import type { Usuario } from '@/types'
import { useAuth } from '@/contexts/AuthContext'
import { AssinaturaRisco } from '@/components/AssinaturaRisco'
import { criarDdsSst, atualizarDdsSst, hojeISO, urlAnexoDdsSst } from '@/services/seguranca'
import type { DdsSst, PresencaDds, TemaDdsSst } from '@/types/seguranca'
import { Rotulo, inputCls } from './uiSst'

const TAM_MAX_MB = 5
const ACEITOS = 'image/jpeg,image/png,application/pdf'

interface Props {
  open: boolean
  onOpenChange: (v: boolean) => void
  temas: TemaDdsSst[]
  obras: { id: string; nome: string }[]
  /** DDS em edição (null = novo lançamento). */
  editando: DdsSst | null
  /** Quem pode editar o registro (mesmo gate da aba — assinatura a risco). */
  podeAssinar?: boolean
  onSalvo: () => void
}

export function DialogDds({
  open,
  onOpenChange,
  temas,
  obras,
  editando,
  podeAssinar,
  onSalvo,
}: Props) {
  const { usuario } = useAuth() as { usuario?: (Usuario & { papel?: string }) | null }
  const [obraId, setObraId] = useState('')
  const [data, setData] = useState(hojeISO())
  const [hora, setHora] = useState('')
  const [encarregado, setEncarregado] = useState('')
  const [condutor, setCondutor] = useState(usuario?.name || '')
  const [condutorFuncao, setCondutorFuncao] = useState('')
  const [duracaoMin, setDuracaoMin] = useState(15)
  const [temaId, setTemaId] = useState('')
  const [temaCritico, setTemaCritico] = useState(false)
  const [materialUsado, setMaterialUsado] = useState('')
  const [desenvolvimento, setDesenvolvimento] = useState('')
  const [participantes, setParticipantes] = useState(0)
  const [presencas, setPresencas] = useState<PresencaDds[]>([])
  const [anexo, setAnexo] = useState<File | null>(null)
  const [anexoAtual, setAnexoAtual] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (!open) return
    setObraId(
      editando
        ? typeof editando.obra === 'object'
          ? editando.obra?.id || ''
          : editando.obra
        : obras[0]?.id || '',
    )
    setData(editando?.data?.slice(0, 10) || hojeISO())
    setHora(editando?.hora || '')
    setEncarregado(editando?.encarregado || '')
    setCondutor(editando?.condutor || usuario?.name || '')
    setCondutorFuncao(editando?.condutor_funcao || '')
    setDuracaoMin(editando?.duracao_min || 15)
    setTemaId(
      editando ? (typeof editando.tema === 'object' ? editando.tema?.id || '' : editando.tema) : '',
    )
    setTemaCritico(editando?.tema_critico || false)
    setMaterialUsado(editando?.material_usado || '')
    setDesenvolvimento(editando?.desenvolvimento || '')
    setParticipantes(editando?.participantes || 0)
    setPresencas(parsePresencas(editando?.presencas))
    setAnexo(null)
    setAnexoAtual(editando ? (urlAnexoDdsSst(editando) as string | null) : null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editando])

  function parsePresencas(p: DdsSst['presencas']): PresencaDds[] {
    if (Array.isArray(p)) return p
    try {
      return JSON.parse((p as string) || '[]')
    } catch {
      return []
    }
  }

  function escolherAnexo(f: File | null) {
    if (!f) return
    if (!ACEITOS.split(',').includes(f.type)) {
      toast({ title: 'Anexo inválido — use foto JPG/PNG ou PDF', variant: 'destructive' })
      return
    }
    if (f.size > TAM_MAX_MB * 1024 * 1024) {
      toast({ title: `Anexo maior que ${TAM_MAX_MB} MB`, variant: 'destructive' })
      return
    }
    setAnexo(f)
  }

  async function salvar() {
    if (!obraId || !condutor.trim()) {
      toast({ title: 'Informe a obra e o condutor do DDS', variant: 'destructive' })
      return
    }
    if (!editando && !anexo) {
      toast({
        title: 'Anexe a foto ou o PDF do DDS assinado (no lugar da assinatura)',
        variant: 'destructive',
      })
      return
    }
    const temaSel = temas.find((t) => t.id === temaId)
    const dados = {
      obra: obraId,
      data,
      hora: hora || new Date().toTimeString().slice(0, 5),
      encarregado: encarregado.trim(),
      condutor: condutor.trim(),
      condutor_funcao: condutorFuncao.trim(),
      duracao_min: duracaoMin || 15,
      tema: temaId,
      tema_critico: temaCritico || !!temaSel?.critico,
      material_usado: materialUsado.trim(),
      desenvolvimento: desenvolvimento.trim(),
      participantes,
      presencas,
      criado_por: editando?.criado_por || usuario?.name || usuario?.email || '',
    }
    try {
      setSalvando(true)
      if (editando) {
        await atualizarDdsSst(editando.id, dados, anexo)
        toast({ title: 'DDS atualizado' })
      } else {
        await criarDdsSst(dados, anexo)
        toast({ title: 'DDS lançado', description: 'Anexo do DDS assinado gravado.' })
      }
      onOpenChange(false)
      onSalvo()
    } catch (e) {
      toast({
        title: 'Erro ao salvar DDS',
        description: String((e as Error).message || e),
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }

  const nomeAnexoAtual = anexoAtual?.split('/').pop()?.split('?')[0] || ''

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto bg-white">
        <DialogHeader>
          <DialogTitle>
            {editando ? 'Editar DDS' : 'Lançar DDS'} — anexo no lugar da assinatura
          </DialogTitle>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="dds-obra">Obra *</Label>
              <select
                id="dds-obra"
                value={obraId}
                onChange={(e) => setObraId(e.target.value)}
                className={inputCls + ' mt-1'}
              >
                {obras.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.nome}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="dds-data">Data *</Label>
              <Input
                id="dds-data"
                type="date"
                value={data}
                onChange={(e) => setData(e.target.value)}
                className="mt-1"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="dds-hora">Hora</Label>
              <Input
                id="dds-hora"
                type="time"
                value={hora}
                onChange={(e) => setHora(e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="dds-duracao">Duração (min)</Label>
              <Input
                id="dds-duracao"
                type="number"
                min={1}
                value={duracaoMin}
                onChange={(e) => setDuracaoMin(Number(e.target.value))}
                className="mt-1"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="dds-condutor">Condutor *</Label>
              <Input
                id="dds-condutor"
                value={condutor}
                onChange={(e) => setCondutor(e.target.value)}
                autoComplete="name"
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="dds-funcao">Função do condutor</Label>
              <Input
                id="dds-funcao"
                value={condutorFuncao}
                onChange={(e) => setCondutorFuncao(e.target.value)}
                className="mt-1"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="dds-encarregado">Encarregado</Label>
              <Input
                id="dds-encarregado"
                value={encarregado}
                onChange={(e) => setEncarregado(e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="dds-tema">Tema</Label>
              <select
                id="dds-tema"
                value={temaId}
                onChange={(e) => setTemaId(e.target.value)}
                className={inputCls + ' mt-1'}
              >
                <option value="">—</option>
                {temas.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.titulo}
                    {t.critico ? ' (crítico)' : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <Label htmlFor="dds-material">Material usado</Label>
            <Input
              id="dds-material"
              value={materialUsado}
              onChange={(e) => setMaterialUsado(e.target.value)}
              className="mt-1"
            />
          </div>
          <div>
            <Label htmlFor="dds-desenv">Desenvolvimento</Label>
            <Textarea
              id="dds-desenv"
              value={desenvolvimento}
              onChange={(e) => setDesenvolvimento(e.target.value)}
              rows={3}
              className="mt-1"
            />
          </div>
          <div>
            <Rotulo>Presenças</Rotulo>
            <div className="mt-1 max-h-40 space-y-1 overflow-y-auto rounded border border-slate-200 p-2">
              {presencas.length === 0 && (
                <p className="py-2 text-center text-xs text-slate-500">
                  {editando
                    ? 'Presenças do DDS original.'
                    : 'Sem presenças — o DDS assinado em campo vai no anexo.'}
                </p>
              )}
              {presencas.map((p, i) => (
                <p key={i} className="text-sm text-slate-800">
                  {p.nome} {p.empresa ? `· ${p.empresa}` : ''} {p.funcao ? `· ${p.funcao}` : ''}
                </p>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="dds-participantes">Nº de participantes</Label>
              <Input
                id="dds-participantes"
                type="number"
                min={0}
                value={participantes}
                onChange={(e) => setParticipantes(Number(e.target.value))}
                className="mt-1"
              />
            </div>
            <div className="flex items-end">
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={temaCritico}
                  onChange={(e) => setTemaCritico(e.target.checked)}
                  className="h-4 w-4"
                />
                Tema crítico
              </label>
            </div>
          </div>

          {/* ---------- ANEXO (no lugar da assinatura) ---------- */}
          <div className="rounded-lg border border-blue-200 bg-blue-50/60 p-3">
            <Label htmlFor="dds-anexo">
              Anexo do DDS assinado * (foto JPG/PNG ou PDF, até {TAM_MAX_MB} MB)
            </Label>
            <Input
              id="dds-anexo"
              type="file"
              accept={ACEITOS}
              onChange={(e) => escolherAnexo(e.target.files?.[0] || null)}
              className="mt-1"
            />
            {anexo && (
              <p className="mt-1 text-xs text-slate-700">
                Selecionado: <strong>{anexo.name}</strong> ({(anexo.size / 1024).toFixed(0)} kB)
              </p>
            )}
            {!anexo && anexoAtual && (
              <p className="mt-1 text-xs text-slate-600">
                Anexo atual: <strong>{decodeURIComponent(nomeAnexoAtual) || 'arquivo'}</strong>{' '}
                <a
                  href={anexoAtual}
                  target="_blank"
                  rel="noreferrer"
                  className="text-blue-700 underline"
                >
                  abrir
                </a>
              </p>
            )}
            {anexo && anexo.type.startsWith('image/') && (
              <img
                src={URL.createObjectURL(anexo)}
                alt={`Prévia do anexo do DDS ${data}`}
                width={160}
                height={120}
                className="mt-2 max-h-40 w-auto rounded border border-slate-200"
              />
            )}
          </div>

          {/* ---------- assinatura manuscrita ("risco") — grava direto no registro ---------- */}
          {editando && (
            <AssinaturaRisco
              colecao="sst_dds"
              fichaId={editando.id}
              papel="Condutor do DDS"
              assinatura={editando.assinatura_risco || ''}
              podeAssinar={!!podeAssinar}
              avisoSemAlcada="Sem alçada de edição neste DDS: você pode consultar a assinatura, mas não assinar."
              aoAssinar={() => onSalvo()}
            />
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onClick={salvar} disabled={salvando} className="bg-blue-700 hover:bg-blue-800">
            {salvando ? 'Salvando…' : 'Salvar DDS'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
