// Diálogo do contrato de locação em TELA COMPLETA: locador (texto) e
// equipamento (relação a equip_ativos) gravados no banco.
import { useEffect, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { ALTURA_CAMPO, inputCls, Rotulo } from './uiEquip'
import type { Ativo, ContratoLocacao } from '@/types/equipamentos'

export interface FormContrato {
  numero: string
  locador: string
  ativo: string
  descricao_equipamento: string
  obra: string
  unidade: string
  tarifa: number
  franquia_horas_mes: number
  pro_rata: boolean
  dias_uteis_apenas: boolean
  valor_mobilizacao: number
  valor_desmobilizacao: number
  com_operador: boolean
  com_combustivel: boolean
  seguro: string
  caucao: number
  data_inicio: string
  data_fim: string
  horimetro_inicial: number
}

export const contratoVazio = (): FormContrato => ({
  numero: '',
  locador: '',
  ativo: '',
  descricao_equipamento: '',
  obra: '',
  unidade: 'mês',
  tarifa: 0,
  franquia_horas_mes: 0,
  pro_rata: false,
  dias_uteis_apenas: false,
  valor_mobilizacao: 0,
  valor_desmobilizacao: 0,
  com_operador: false,
  com_combustivel: false,
  seguro: '',
  caucao: 0,
  data_inicio: '',
  data_fim: '',
  horimetro_inicial: 0,
})

// Converter registro salvo em formulário (edição)
export function contratoParaForm(c: ContratoLocacao): FormContrato {
  return {
    numero: c.numero || '',
    locador: c.locador || '',
    ativo: c.ativo || '',
    descricao_equipamento: c.descricao_equipamento || '',
    obra: c.obra || '',
    unidade: c.unidade || 'mês',
    tarifa: Number(c.tarifa) || 0,
    franquia_horas_mes: Number(c.franquia_horas_mes) || 0,
    pro_rata: !!c.pro_rata,
    dias_uteis_apenas: !!c.dias_uteis_apenas,
    valor_mobilizacao: Number(c.valor_mobilizacao) || 0,
    valor_desmobilizacao: Number(c.valor_desmobilizacao) || 0,
    com_operador: !!c.com_operador,
    com_combustivel: !!c.com_combustivel,
    seguro: c.seguro || '',
    caucao: Number(c.caucao) || 0,
    data_inicio: (c.data_inicio || '').slice(0, 10),
    data_fim: (c.data_fim || '').slice(0, 10),
    horimetro_inicial: Number(c.horimetro_inicial) || 0,
  }
}

const UNIDADES = ['hora', 'dia', 'semana', 'mês']

export function DialogContratoLocacao({
  aberto,
  onOpenChange,
  inicial,
  ativos,
  obras,
  aoSalvar,
  salvando,
  erro,
}: {
  aberto: boolean
  onOpenChange: (a: boolean) => void
  inicial: FormContrato
  ativos: Ativo[]
  obras: { id: string; nome: string }[]
  aoSalvar: () => void
  salvando?: boolean
  erro?: string | null
}) {
  const [f, setF] = useState<FormContrato>(inicial)
  useEffect(() => {
    if (aberto) setF(inicial)
  }, [aberto, inicial])

  const set = <K extends keyof FormContrato>(k: K, v: FormContrato[K]) =>
    setF((old) => ({ ...old, [k]: v }))

  return (
    <Dialog open={aberto} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Contrato de locação</DialogTitle>
          <DialogDescription>
            Contrato completo — locador, equipamento e condições comerciais gravados no banco.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <Rotulo htmlFor="lc-numero">Número do contrato</Rotulo>
              <input
                id="lc-numero"
                className={`${inputCls} ${ALTURA_CAMPO}`}
                value={f.numero}
                onChange={(e) => set('numero', e.target.value)}
                placeholder="LOC-2024-001"
              />
            </div>
            <div>
              <Rotulo htmlFor="lc-locador">Locador</Rotulo>
              <input
                id="lc-locador"
                className={`${inputCls} ${ALTURA_CAMPO}`}
                value={f.locador}
                onChange={(e) => set('locador', e.target.value)}
                placeholder="Razão social do locador"
              />
            </div>
            <div>
              <Rotulo htmlFor="lc-ativo">Equipamento (ativo)</Rotulo>
              <select
                id="lc-ativo"
                className={`${inputCls} ${ALTURA_CAMPO}`}
                value={f.ativo}
                onChange={(e) => set('ativo', e.target.value)}
              >
                <option value="">— Não vinculado —</option>
                {ativos.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.codigo ? `${a.codigo} — ` : ''}
                    {a.nome}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Rotulo htmlFor="lc-desc">Descrição do equipamento</Rotulo>
              <input
                id="lc-desc"
                className={`${inputCls} ${ALTURA_CAMPO}`}
                value={f.descricao_equipamento}
                onChange={(e) => set('descricao_equipamento', e.target.value)}
                placeholder="Ex.: Escavadeira hidráulica 20t"
              />
            </div>
            <div>
              <Rotulo htmlFor="lc-obra">Obra (opcional)</Rotulo>
              <select
                id="lc-obra"
                className={`${inputCls} ${ALTURA_CAMPO}`}
                value={f.obra}
                onChange={(e) => set('obra', e.target.value)}
              >
                <option value="">— Nenhuma —</option>
                {obras.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.nome}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <div>
              <Rotulo htmlFor="lc-unidade">Unidade</Rotulo>
              <select
                id="lc-unidade"
                className={`${inputCls} ${ALTURA_CAMPO}`}
                value={f.unidade}
                onChange={(e) => set('unidade', e.target.value)}
              >
                {UNIDADES.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Rotulo htmlFor="lc-tarifa">Tarifa</Rotulo>
              <input
                id="lc-tarifa"
                type="number"
                step="0.01"
                className={`${inputCls} ${ALTURA_CAMPO}`}
                value={f.tarifa || ''}
                onChange={(e) => set('tarifa', Number(e.target.value))}
              />
            </div>
            <div>
              <Rotulo htmlFor="lc-franq">Franquia (h/mês)</Rotulo>
              <input
                id="lc-franq"
                type="number"
                className={`${inputCls} ${ALTURA_CAMPO}`}
                value={f.franquia_horas_mes || ''}
                onChange={(e) => set('franquia_horas_mes', Number(e.target.value))}
              />
            </div>
            <div>
              <Rotulo htmlFor="lc-horinicial">Horímetro inicial</Rotulo>
              <input
                id="lc-horinicial"
                type="number"
                className={`${inputCls} ${ALTURA_CAMPO}`}
                value={f.horimetro_inicial || ''}
                onChange={(e) => set('horimetro_inicial', Number(e.target.value))}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <div>
              <Rotulo htmlFor="lc-inicio">Início</Rotulo>
              <input
                id="lc-inicio"
                type="date"
                className={`${inputCls} ${ALTURA_CAMPO}`}
                value={f.data_inicio}
                onChange={(e) => set('data_inicio', e.target.value)}
              />
            </div>
            <div>
              <Rotulo htmlFor="lc-fim">Fim (opcional)</Rotulo>
              <input
                id="lc-fim"
                type="date"
                className={`${inputCls} ${ALTURA_CAMPO}`}
                value={f.data_fim}
                onChange={(e) => set('data_fim', e.target.value)}
              />
            </div>
            <div>
              <Rotulo htmlFor="lc-mob">Mobilização</Rotulo>
              <input
                id="lc-mob"
                type="number"
                step="0.01"
                className={`${inputCls} ${ALTURA_CAMPO}`}
                value={f.valor_mobilizacao || ''}
                onChange={(e) => set('valor_mobilizacao', Number(e.target.value))}
              />
            </div>
            <div>
              <Rotulo htmlFor="lc-desmob">Desmobilização</Rotulo>
              <input
                id="lc-desmob"
                type="number"
                step="0.01"
                className={`${inputCls} ${ALTURA_CAMPO}`}
                value={f.valor_desmobilizacao || ''}
                onChange={(e) => set('valor_desmobilizacao', Number(e.target.value))}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Rotulo htmlFor="lc-seguro">Seguro</Rotulo>
              <input
                id="lc-seguro"
                className={`${inputCls} ${ALTURA_CAMPO}`}
                value={f.seguro}
                onChange={(e) => set('seguro', e.target.value)}
                placeholder="Ex.: Contratado pelo locador"
              />
            </div>
            <div>
              <Rotulo htmlFor="lc-caucao">Caução</Rotulo>
              <input
                id="lc-caucao"
                type="number"
                step="0.01"
                className={`${inputCls} ${ALTURA_CAMPO}`}
                value={f.caucao || ''}
                onChange={(e) => set('caucao', Number(e.target.value))}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(
              [
                ['pro_rata', 'Pró-rata'],
                ['dias_uteis_apenas', 'Dias úteis'],
                ['com_operador', 'Com operador'],
                ['com_combustivel', 'Com combustível'],
              ] as [keyof FormContrato, string][]
            ).map(([k, rotulo]) => (
              <label
                key={k}
                className="flex min-h-11 items-center gap-2 rounded-md border border-slate-200 px-3 text-sm text-slate-700"
              >
                <Checkbox
                  checked={Boolean(f[k])}
                  onCheckedChange={(v) => set(k, v as never)}
                  aria-label={rotulo}
                />
                {rotulo}
              </label>
            ))}
          </div>

          {erro && (
            <p
              className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800"
              role="alert"
            >
              {erro}
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            onClick={aoSalvar}
            disabled={salvando}
            className="bg-[#2196d3] text-white hover:bg-[#1b83bb]"
          >
            {salvando ? 'Salvando…' : 'Salvar contrato'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
