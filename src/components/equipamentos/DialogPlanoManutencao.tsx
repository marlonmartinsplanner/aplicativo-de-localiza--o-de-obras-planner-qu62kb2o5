// Tela completa de Plano de Manutenção preventivo — grava TODOS os campos de
// equip_planos_manutencao (incl. referencia_manual), eliminando o
// "Erro ao criar Plano" (o form antigo não enviava campos exigidos pelo
// schema, ex.: responsavel).

import { useEffect, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { CartaoEquip, Rotulo, inputCls } from '@/components/equipamentos/uiEquip'
import { criarPlano, atualizarPlano } from '@/services/equipamentos'
import type { Ativo, ItemPlanoManutencao, PlanoManutencao } from '@/types/equipamentos'
import { useAuth } from '@/contexts/AuthContext'
import { useAlcadas } from '@/contexts/AlcadasContext'
import { podeGravar } from '@/lib/alcadas'
import { useToast } from '@/hooks/use-toast'

interface Props {
  aberto: boolean
  onFechar: () => void
  aoGravar: () => void
  plano?: PlanoManutencao | null
  planoPadrao?: PlanoManutencao | null
  ativos: Ativo[]
}

const vazio = {
  nome: '',
  ativo: '',
  categoria: '',
  porTempo: '',
  porHoras: '',
  porKm: '',
  referenciaManual: '',
  custo: '',
  antecedencia: '',
  responsavel: '',
  observacoes: '',
  itensTexto: '',
}

export function DialogPlanoManutencao({
  aberto,
  onFechar,
  aoGravar,
  plano,
  planoPadrao,
  ativos,
}: Props) {
  const { usuario } = useAuth()
  const { toast } = useToast()
  // Mesmo gate dos demais campos do plano: alçada de gravação em Equipamentos.
  const { nivel } = useAlcadas()
  const podeEditar = podeGravar(nivel('Equipamentos'))
  const [f, setF] = useState(vazio)
  const [processando, setProcessando] = useState(false)
  const editando = !!plano

  useEffect(() => {
    if (!aberto) return
    const base = plano || planoPadrao || null
    setF(
      base
        ? {
            nome: base.nome || '',
            ativo: base.ativo || '',
            categoria: base.categoria || '',
            porTempo: base.por_tempo_dias != null ? String(base.por_tempo_dias) : '',
            porHoras: base.por_horas != null ? String(base.por_horas) : '',
            porKm: base.por_km != null ? String(base.por_km) : '',
            referenciaManual: base.referencia_manual || '',
            custo: base.custo != null ? String(base.custo).replace('.', ',') : '',
            antecedencia: base.antecedencia_dias != null ? String(base.antecedencia_dias) : '',
            responsavel: base.responsavel || '',
            observacoes: base.observacoes || '',
            itensTexto: (base.itens_plano || []).map((i) => i.texto).join('\n'),
          }
        : { ...vazio, responsavel: usuario?.name || '' },
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto, plano?.id, planoPadrao?.id])

  const set = (k: keyof typeof vazio) => (e: { target: { value: string } }) =>
    setF((p) => ({ ...p, [k]: e.target.value }))

  function itensParseados(): ItemPlanoManutencao[] {
    return f.itensTexto
      .split('\n')
      .map((t) => t.trim())
      .filter(Boolean)
      .map((texto, i) => ({ ordem: i + 1, texto }))
  }

  async function gravar() {
    if (!f.nome.trim() || !f.ativo) {
      toast({ title: 'Informe o ativo e o nome do plano.', variant: 'destructive' })
      return
    }
    if (!f.porTempo && !f.porHoras && !f.porKm && !f.referenciaManual.trim()) {
      toast({
        title: 'Informe ao menos um critério (dias, horas, km) ou a referência manual.',
        variant: 'destructive',
      })
      return
    }
    // referencia_manual é obrigatório no schema do PocketBase (max 300);
    // quando o campo vem vazio, gravamos o default "N.A" (convenção da
    // equipe) para não estourar 400 de campo required vazio.
    const referencia = f.referenciaManual.trim() || 'N.A'
    setProcessando(true)
    // o plano nasce vinculado à obra atual do ativo — ao transferir o
    // equipamento, o hook de equipamentos move o plano junto (mig 0046: campo obra).
    // A partir de 0047 o hook também carimba a obra no create de plano e OS
    // (cobre qualquer caminho), e criarOS() faz o mesmo na UI das OS.
    const ativoSelecionado = ativos.find((a) => a.id === f.ativo)
    const body = {
      nome: f.nome.trim(),
      ativo: f.ativo,
      obra: ativoSelecionado?.obra || null,
      categoria: f.categoria || null,
      por_tempo_dias: f.porTempo ? Number(f.porTempo) : null,
      por_horas: f.porHoras ? Number(f.porHoras.replace(',', '.')) : null,
      por_km: f.porKm ? Number(f.porKm.replace(',', '.')) : null,
      // custo opcional: vazio = sem custo (null) — nunca zero fabricado
      custo: f.custo.trim() ? Number(f.custo.replace(/\./g, '').replace(',', '.')) : null,
      referencia_manual: referencia.slice(0, 300),
      antecedencia_dias: f.antecedencia ? Number(f.antecedencia) : null,
      ativo_plano: true,
      responsavel: f.responsavel.trim() || usuario?.name || '—',
      observacoes: f.observacoes.trim(),
      itens_plano: itensParseados(),
      criado_por: plano?.criado_por || usuario?.id || '',
      alterado_por: usuario?.name || '—',
    }
    try {
      if (editando && plano) await atualizarPlano(plano.id, body)
      else await criarPlano(body)
      toast({ title: editando ? 'Plano atualizado.' : 'Plano preventivo criado.' })
      aoGravar()
      onFechar()
    } catch (e) {
      toast({
        title: 'Erro ao gravar plano.',
        description: (e as Error).message,
        variant: 'destructive',
      })
    } finally {
      setProcessando(false)
    }
  }

  return (
    <Dialog open={aberto} onOpenChange={(v) => (!v ? onFechar() : null)}>
      <DialogContent className="max-h-[92dvh] w-[calc(100vw-1rem)] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {editando ? 'Editar plano preventivo' : 'Novo plano preventivo'}
          </DialogTitle>
          <DialogDescription>
            Critérios de disparo (dias / horas / km), referência manual do fabricante, itens do
            serviço e responsável — tudo gravado no plano.
          </DialogDescription>
        </DialogHeader>
        <CartaoEquip>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Rotulo htmlFor="pl-ativo">Ativo *</Rotulo>
              <select id="pl-ativo" className={inputCls} value={f.ativo} onChange={set('ativo')}>
                <option value="">Selecione…</option>
                {ativos
                  .filter((a) => !a.deletado && a.status !== 'Baixado')
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.codigo_caf} — {a.descricao}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <Rotulo htmlFor="pl-nome">Nome do plano *</Rotulo>
              <input
                id="pl-nome"
                className={inputCls}
                value={f.nome}
                onChange={set('nome')}
                placeholder="Ex.: Troca de óleo e filtros 250h"
                autoComplete="off"
              />
            </div>
            <div>
              <Rotulo htmlFor="pl-dias">Intervalo por tempo (dias)</Rotulo>
              <input
                id="pl-dias"
                type="number"
                inputMode="numeric"
                min="0"
                className={inputCls}
                value={f.porTempo}
                onChange={set('porTempo')}
                placeholder="Ex.: 180"
              />
            </div>
            <div>
              <Rotulo htmlFor="pl-horas">Intervalo por horas (horímetro)</Rotulo>
              <input
                id="pl-horas"
                type="number"
                inputMode="decimal"
                min="0"
                step="0.1"
                className={inputCls}
                value={f.porHoras}
                onChange={set('porHoras')}
                placeholder="Ex.: 250"
              />
            </div>
            <div>
              <Rotulo htmlFor="pl-km">Intervalo por km (odômetro)</Rotulo>
              <input
                id="pl-km"
                type="number"
                inputMode="numeric"
                min="0"
                className={inputCls}
                value={f.porKm}
                onChange={set('porKm')}
                placeholder="Ex.: 10000"
              />
            </div>
            <div>
              <Rotulo htmlFor="pl-custo">
                Custo (R$) <span className="opacity-60">(opcional)</span>
              </Rotulo>
              <input
                id="pl-custo"
                inputMode="decimal"
                className={inputCls}
                value={f.custo}
                onChange={set('custo')}
                placeholder="0,00"
                disabled={!podeEditar}
                readOnly={!podeEditar}
                title={podeEditar ? undefined : 'Somente leitura — sem alçada de gravação'}
                autoComplete="off"
              />
            </div>
            <div>
              <Rotulo htmlFor="pl-antec">Antecedência de aviso (dias)</Rotulo>
              <input
                id="pl-antec"
                type="number"
                inputMode="numeric"
                min="0"
                className={inputCls}
                value={f.antecedencia}
                onChange={set('antecedencia')}
                placeholder="Ex.: 15"
              />
            </div>
            <div className="sm:col-span-2">
              <Rotulo htmlFor="pl-ref">
                Referência manual do fabricante <span className="opacity-60">(opcional)</span>
              </Rotulo>
              <input
                id="pl-ref"
                className={inputCls}
                value={f.referenciaManual}
                onChange={set('referenciaManual')}
                placeholder="Ex.: Manual CAT 320D — seção Manutenção a cada 250h (pág. 112)"
                autoComplete="off"
              />
              <p className="mt-1 text-xs opacity-60">
                Se ficar em branco, grava “N.A” automaticamente.
              </p>
            </div>
            <div>
              <Rotulo htmlFor="pl-resp">Responsável pela execução</Rotulo>
              <input
                id="pl-resp"
                className={inputCls}
                value={f.responsavel}
                onChange={set('responsavel')}
                autoComplete="off"
              />
            </div>
            <div>
              <Rotulo htmlFor="pl-obs">Observações</Rotulo>
              <input
                id="pl-obs"
                className={inputCls}
                value={f.observacoes}
                onChange={set('observacoes')}
                autoComplete="off"
              />
            </div>
            <div className="sm:col-span-2">
              <Rotulo htmlFor="pl-itens">Itens do serviço (um por linha)</Rotulo>
              <textarea
                id="pl-itens"
                className={inputCls + ' min-h-24'}
                value={f.itensTexto}
                onChange={set('itensTexto')}
                placeholder={'Trocar óleo motor\nTrocar filtro de óleo\nLubrificar pinças'}
              />
            </div>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <Button
              variant="outline"
              className="min-h-11"
              onClick={onFechar}
              disabled={processando}
            >
              Cancelar
            </Button>
            <Button className="min-h-11" disabled={processando} onClick={gravar}>
              {processando ? 'Gravando…' : editando ? 'Salvar alterações' : 'Criar plano'}
            </Button>
          </div>
        </CartaoEquip>
      </DialogContent>
    </Dialog>
  )
}
