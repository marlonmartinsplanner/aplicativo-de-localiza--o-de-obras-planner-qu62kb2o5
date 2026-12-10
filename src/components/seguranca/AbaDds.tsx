/** AbaDds — Diálogo Diário de Segurança: anexo (foto/PDF do DDS assinado) no lugar da assinatura. */
import { useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toast } from '@/hooks/use-toast'
import { useAuth } from '@/contexts/AuthContext'
import type { Usuario } from '@/types'
import { useAlcadas } from '@/contexts/AlcadasContext'
import { podeGravar, ehMaster } from '@/lib/alcadas'
import { listarObras } from '@/services/obras'
import {
  listarDdsSst,
  listarTemas,
  cancelarDdsSst,
  urlAnexoDdsSst,
  dataBR,
} from '@/services/seguranca'
import type { DdsSst, TemaDdsSst } from '@/types/seguranca'
import { CartaoEquip, Rotulo, Carregando } from './uiSst'
import { DialogDds } from './DialogDds'
import { FichaDds } from './FichaDds'

export default function AbaDds() {
  const { usuario } = useAuth() as { usuario?: (Usuario & { papel?: string }) | null }
  const { nivel } = useAlcadas()
  const nivelAba = nivel('Segurança')
  // Alçada: gravar exige EDITAR/MODIFICAR na aba; alterar um registro existente
  // só pelo criador, superior do setor (papel Segurança/RH) ou master (e-mail).
  const podeSalvarAba = podeGravar(nivelAba)
  const podeEditarRegistro = (criadoPor?: string) => {
    if (!usuario || !podeSalvarAba) return false
    if (ehMaster(usuario.email)) return true
    if (usuario.papel === 'Segurança' || usuario.papel === 'RH') return true
    const eu = usuario.name || ''
    return !!criadoPor && (criadoPor === eu || criadoPor === usuario.email)
  }

  const [registros, setRegistros] = useState<DdsSst[]>([])
  const [temas, setTemas] = useState<TemaDdsSst[]>([])
  const [obras, setObras] = useState<{ id: string; nome: string }[]>([])
  const [carregando, setCarregando] = useState(true)
  const [busca, setBusca] = useState('')
  const [dialogAberto, setDialogAberto] = useState(false)
  const [editando, setEditando] = useState<DdsSst | null>(null)
  const [ficha, setFicha] = useState<DdsSst | null>(null)

  async function carregar() {
    setCarregando(true)
    try {
      const [regs, tms, obs] = await Promise.all([listarDdsSst(), listarTemas(), listarObras()])
      setRegistros(regs)
      setTemas(tms)
      setObras(obs.map((o) => ({ id: o.id, nome: o.nome })))
    } catch (e) {
      toast({
        title: 'Erro ao carregar',
        description: String((e as Error).message || e),
        variant: 'destructive',
      })
    } finally {
      setCarregando(false)
    }
  }

  useEffect(() => {
    void carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase()
    if (!q) return registros
    return registros.filter((r) => {
      const tema = typeof r.tema === 'object' ? r.tema?.titulo || '' : ''
      const obra = typeof r.obra === 'object' ? r.obra?.nome || '' : ''
      return (
        r.condutor?.toLowerCase().includes(q) ||
        r.encarregado?.toLowerCase().includes(q) ||
        tema.toLowerCase().includes(q) ||
        obra.toLowerCase().includes(q) ||
        r.data?.includes(q)
      )
    })
  }, [registros, busca])

  async function cancelar(r: DdsSst) {
    const just = window.prompt('Justificativa do cancelamento (obrigatória):')
    if (!just || !just.trim()) {
      toast({ title: 'Cancelar DDS exige justificativa', variant: 'destructive' })
      return
    }
    try {
      await cancelarDdsSst(r.id, just.trim())
      toast({ title: 'DDS cancelado' })
      await carregar()
    } catch (e) {
      toast({
        title: 'Erro ao cancelar DDS',
        description: String((e as Error).message || e),
        variant: 'destructive',
      })
    }
  }

  if (carregando) return <Carregando />

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-2">
        <div>
          <Label htmlFor="dds-busca" className="sr-only">
            Buscar DDS
          </Label>
          <Input
            id="dds-busca"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por obra, condutor, tema ou data…"
            className="w-64 bg-white"
          />
        </div>
        <Button
          onClick={() => {
            setEditando(null)
            setDialogAberto(true)
          }}
          disabled={!podeSalvarAba}
          className="bg-blue-700 hover:bg-blue-800"
        >
          + Lançar DDS
        </Button>
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {filtrados.map((r) => {
          const urlAnexo = urlAnexoDdsSst(r)
          const ehImagem = /\.(jpe?g|png)$/i.test(r.anexo || '')
          return (
            <CartaoEquip
              key={r.id}
              titulo={`${dataBR(r.data)}${r.hora ? ' ' + r.hora : ''} — ${r.condutor || 'sem condutor'}`}
              acao={
                <div className="flex gap-1">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setFicha(r)}
                    className="border-blue-700 text-blue-700"
                  >
                    Ficha
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setEditando(r)
                      setDialogAberto(true)
                    }}
                    disabled={!podeEditarRegistro(r.criado_por)}
                    className="border-blue-700 text-blue-700"
                  >
                    Editar
                  </Button>
                </div>
              }
            >
              <Rotulo>Obra</Rotulo>
              <p className="text-sm text-slate-800">
                {(typeof r.obra === 'object' ? r.obra?.nome : '') || '—'}
              </p>
              <Rotulo className="mt-1">Tema</Rotulo>
              <p className="text-sm text-slate-800">
                {(typeof r.tema === 'object' ? r.tema?.titulo : '') || '—'}
                {r.tema_critico ? ' — crítico' : ''}
              </p>
              <p className="mt-1 text-xs text-slate-600">
                {r.participantes || 0} participantes · {r.duracao_min || 0} min
              </p>
              {r.cancelado ? (
                <p className="mt-1 text-xs font-semibold text-red-700">CANCELADO</p>
              ) : (
                <p className="mt-1 text-xs text-slate-600">
                  {r.assinada ? 'Assinado (anexo)' : 'Pendente de anexo'}
                </p>
              )}
              {urlAnexo &&
                (ehImagem ? (
                  <button
                    type="button"
                    onClick={() => setFicha(r)}
                    className="mt-2 block"
                    aria-label={`Abrir anexo do DDS de ${dataBR(r.data)}`}
                  >
                    <img
                      src={urlAnexo}
                      alt={`Anexo do DDS de ${dataBR(r.data)}`}
                      width={160}
                      height={120}
                      loading="lazy"
                      className="max-h-24 w-auto rounded border border-slate-200"
                    />
                  </button>
                ) : (
                  <a
                    href={urlAnexo}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 inline-block text-xs text-blue-700 underline"
                  >
                    📄 Abrir anexo (PDF)
                  </a>
                ))}
            </CartaoEquip>
          )
        })}
        {filtrados.length === 0 && (
          <p className="col-span-full rounded-lg border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
            Nenhum DDS encontrado.
          </p>
        )}
      </div>

      <DialogDds
        open={dialogAberto}
        onOpenChange={setDialogAberto}
        temas={temas}
        obras={obras}
        editando={editando}
        podeAssinar={editando ? podeEditarRegistro(editando.criado_por) : false}
        onSalvo={carregar}
      />
      <FichaDds dds={ficha} open={!!ficha} onOpenChange={(v) => !v && setFicha(null)} />
    </div>
  )
}
