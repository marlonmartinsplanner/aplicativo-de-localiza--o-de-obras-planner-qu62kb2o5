// Dialog "Nova FVS": cria uma Ficha de Verificação de Serviço em branco.
// A numeração (FVS.00010, FVS.00020…) é atribuída pelo hook de servidor
// (qualidade.pb.js) — a UI nunca gera número, só salva e recarrega a lista.
import { useEffect, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { CartaoEquip, Rotulo, inputCls } from '@/components/equipamentos/uiEquip'
import { MODELOS_SEED, itemVazio } from '@/utils/regrasQualidade'
import { MODELOS_ENGENHARIA } from '@/utils/modelosFvsEngenharia'
import type { Fvs, ItemFvs, ObraResumo } from '@/types/qualidade'

export interface DadosNovaFvs {
  obra: string
  servico: string
  contrato: string
  medicao_num: string
  engenheiro: string
  empreiteiro: string
  frente: string
  trecho: string
  estaca: string
  data_inspecao: string
  verificador: string
  /** Observações de cabeçalho (preenchidas quando um modelo de norma é escolhido). */
  observacoes?: string
}

interface Props {
  aberto: boolean
  onAbrirMudou: (aberto: boolean) => void
  obras: ObraResumo[]
  verificadorPadrao: string
  /** Cria a FVS (serviço existente + numeração do servidor). Devolve a ficha criada ou null em erro. */
  aoCriar: (dados: DadosNovaFvs, itens: ItemFvs[]) => Promise<Fvs | null>
}

const VAZIO: DadosNovaFvs = {
  obra: '',
  servico: '',
  contrato: '',
  medicao_num: '',
  engenheiro: '',
  empreiteiro: '',
  frente: '',
  trecho: '',
  estaca: '',
  data_inspecao: '',
  verificador: '',
}

export default function DialogNovaFvs({
  aberto,
  onAbrirMudou,
  obras,
  verificadorPadrao,
  aoCriar,
}: Props) {
  const [form, setForm] = useState<DadosNovaFvs>(VAZIO)
  const [modelo, setModelo] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')

  // A cada abertura o formulário recomeça em branco.
  useEffect(() => {
    if (aberto) {
      setForm({
        ...VAZIO,
        verificador: verificadorPadrao,
        data_inspecao: new Date().toISOString().slice(0, 10),
      })
      setModelo('')
      setErro('')
    }
  }, [aberto, verificadorPadrao])

  const set = (campo: keyof DadosNovaFvs, valor: string) =>
    setForm((f) => ({ ...f, [campo]: valor }))

  // Escolhendo um modelo: se o serviço ainda está vazio, sugere o nome do modelo (sem a norma).
  const aoEscolherModelo = (nome: string) => {
    setModelo(nome)
    setForm((f) => {
      const norma = MODELOS_ENGENHARIA.find((m) => m.nome === nome)
      if (!norma || f.servico.trim()) return f
      return { ...f, servico: norma.nome.replace(/\s*\(.*\)\s*$/, '') }
    })
  }

  const criar = async () => {
    if (!form.obra || !form.servico.trim()) {
      setErro('Preencha os campos obrigatórios: obra e serviço.')
      return
    }
    setSalvando(true)
    setErro('')
    try {
      const seed = MODELOS_SEED.find((m) => m.nome === modelo)
      const norma = MODELOS_ENGENHARIA.find((m) => m.nome === modelo)
      const itens: ItemFvs[] = (seed?.itens || norma?.itens || []).map((i) => ({
        ...itemVazio(),
        ...i,
      }))
      // Modelo de norma também traz observações de cabeçalho (criarFvs grava o campo).
      const nova = await aoCriar({ ...form, observacoes: norma?.observacoes }, itens)
      if (nova) onAbrirMudou(false)
    } finally {
      setSalvando(false)
    }
  }

  return (
    <Dialog open={aberto} onOpenChange={onAbrirMudou}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Nova FVS</DialogTitle>
          <DialogDescription>
            A ficha nasce em branco, com status “Em preenchimento”, e recebe o número automático
            (FVS.NNNN0) ao salvar. Depois você pode carregar um modelo pronto dentro da ficha.
          </DialogDescription>
        </DialogHeader>

        <CartaoEquip>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Rotulo htmlFor="nfvs-obra">Obra *</Rotulo>
              <select
                id="nfvs-obra"
                className={inputCls}
                value={form.obra}
                onChange={(e) => set('obra', e.target.value)}
              >
                <option value="">—</option>
                {obras.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.nome}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <Rotulo htmlFor="nfvs-servico">Serviço *</Rotulo>
              <input
                id="nfvs-servico"
                className={inputCls}
                value={form.servico}
                onChange={(e) => set('servico', e.target.value)}
                placeholder="Ex.: Meio-fio de concreto"
                autoComplete="off"
              />
            </div>
            <div>
              <Rotulo htmlFor="nfvs-data">Data da inspeção</Rotulo>
              <input
                id="nfvs-data"
                type="date"
                className={inputCls}
                value={form.data_inspecao}
                onChange={(e) => set('data_inspecao', e.target.value)}
              />
            </div>
            <div>
              <Rotulo htmlFor="nfvs-verif">Verificador</Rotulo>
              <input
                id="nfvs-verif"
                className={inputCls}
                value={form.verificador}
                onChange={(e) => set('verificador', e.target.value)}
                autoComplete="name"
              />
            </div>
            <div>
              <Rotulo htmlFor="nfvs-contrato">Contrato</Rotulo>
              <input
                id="nfvs-contrato"
                className={inputCls}
                value={form.contrato}
                onChange={(e) => set('contrato', e.target.value)}
                autoComplete="off"
              />
            </div>
            <div>
              <Rotulo htmlFor="nfvs-medicao">Medição nº</Rotulo>
              <input
                id="nfvs-medicao"
                className={inputCls}
                value={form.medicao_num}
                onChange={(e) => set('medicao_num', e.target.value)}
                autoComplete="off"
              />
            </div>
            <div>
              <Rotulo htmlFor="nfvs-eng">Engenheiro</Rotulo>
              <input
                id="nfvs-eng"
                className={inputCls}
                value={form.engenheiro}
                onChange={(e) => set('engenheiro', e.target.value)}
                autoComplete="off"
              />
            </div>
            <div>
              <Rotulo htmlFor="nfvs-emp">Empreiteiro/executor</Rotulo>
              <input
                id="nfvs-emp"
                className={inputCls}
                value={form.empreiteiro}
                onChange={(e) => set('empreiteiro', e.target.value)}
                autoComplete="off"
              />
            </div>
            <div>
              <Rotulo htmlFor="nfvs-frente">Local — frente</Rotulo>
              <input
                id="nfvs-frente"
                className={inputCls}
                value={form.frente}
                onChange={(e) => set('frente', e.target.value)}
                autoComplete="off"
              />
            </div>
            <div>
              <Rotulo htmlFor="nfvs-trecho">Local — trecho</Rotulo>
              <input
                id="nfvs-trecho"
                className={inputCls}
                value={form.trecho}
                onChange={(e) => set('trecho', e.target.value)}
                autoComplete="off"
              />
            </div>
            <div>
              <Rotulo htmlFor="nfvs-estaca">Local — estaca</Rotulo>
              <input
                id="nfvs-estaca"
                className={inputCls}
                value={form.estaca}
                onChange={(e) => set('estaca', e.target.value)}
                autoComplete="off"
              />
            </div>
            <div className="sm:col-span-2">
              <Rotulo htmlFor="nfvs-modelo">Carregar modelo pronto (opcional)</Rotulo>
              <select
                id="nfvs-modelo"
                className={inputCls}
                value={modelo}
                onChange={(e) => aoEscolherModelo(e.target.value)}
              >
                <option value="">— Em branco, sem itens —</option>
                <optgroup label="Modelos por tipo de serviço (normas técnicas)">
                  {MODELOS_ENGENHARIA.map((m) => (
                    <option key={m.nome} value={m.nome}>
                      {m.nome}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Modelos cadastrados">
                  {MODELOS_SEED.map((m) => (
                    <option key={m.nome} value={m.nome}>
                      {m.nome}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>
          </div>
        </CartaoEquip>

        {erro && (
          <p role="alert" className="text-sm font-semibold text-red-700">
            {erro}
          </p>
        )}

        <DialogFooter className="gap-2">
          <button
            type="button"
            onClick={() => onAbrirMudou(false)}
            disabled={salvando}
            className="min-h-11 rounded-md border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={criar}
            disabled={salvando}
            className="min-h-11 rounded-md px-4 text-sm font-bold text-white disabled:opacity-60"
            style={{ backgroundColor: '#0b3f91' }}
          >
            {salvando ? 'Salvando…' : 'Criar FVS'}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
