import type { AcaoPlano, Criticidade, Fvs, ItemFvs, ResultadoItem, Rnc } from '@/types/qualidade'
import { PRAZO_POR_CRITICIDADE } from '@/types/qualidade'

// ------------------------------------------------------ status da FVS
/** Status calculado da FVS, pela regra da Engenharia:
 *  - qualquer item 'N'  → Bloqueada
 *  - todos respondidos  → Liberada (100% aplicáveis conformes)
 *  - caso contrário     → Em preenchimento */
export function statusFvs(itens: ItemFvs[]): 'Em preenchimento' | 'Bloqueada' | 'Liberada' {
  if (itens.some((i) => i.resultado === 'N')) return 'Bloqueada'
  if (itens.length > 0 && itens.every((i) => i.resultado === 'S' || i.resultado === 'NA'))
    return 'Liberada'
  return 'Em preenchimento'
}

export function itensCriticosNaoConformes(itens: ItemFvs[]): ItemFvs[] {
  return itens.filter((i) => i.resultado === 'N' && i.critico)
}

/** A FVS pode ser concluída (salva como inspeção final)? */
export function podeConcluirFvs(itens: ItemFvs[]): boolean {
  return itens.length > 0 && itens.every((i) => i.resultado !== '')
}

// ------------------------------------------------------ RNC
export const CRITICIDADES: Criticidade[] = ['Crítico', 'Médio', 'Mínimo']
export const SISTEMAS = [
  'Passeio-acabamento',
  'Passeio-corte de junta',
  'Meio-fio',
  'Pavimentação',
  'Drenagem',
  'Estrutura',
  'Alvenaria',
  'Revestimento',
  'Instalações',
  'Canteiro/organização',
  'Segurança',
  'Outro',
] as const
export const ORIGENS_RNC = [
  'Inspeção interna (FVS)',
  'Recebimento de material',
  'Auditoria interna',
  'Auditoria externa',
  'Fiscalização do contratante',
  'Cliente',
  'Fornecedor',
] as const
export const TIPOS_ACAO = ['Corretiva', 'Preventiva', 'Oportunidade de melhoria'] as const
export const ORIGENS_FALHA = [
  'Planejamento',
  'Execução',
  'Material',
  'Operacional',
  'Gerencial',
] as const
export const ANOMALIAS = ['Endógena', 'Exógena', 'Natural', 'Funcional'] as const
export const METODOS_EFICACIA = [
  'Documental',
  'Visual',
  'Entrevista',
  'Reinspeção',
  'Outro',
] as const
export const M_SEIS = [
  'Método',
  'Material',
  'Mão de obra',
  'Máquina',
  'Medição',
  'Meio ambiente',
] as const

/** O botão "Encerrar RNC" só ativa com eficácia 'Eficaz' + todas as ações concluídas + visto do RT. */
export function podeEncerrarRnc(rnc: Rnc): boolean {
  const plano = (rnc.plano || []) as AcaoPlano[]
  return (
    rnc.eficacia_resultado === 'Eficaz' &&
    plano.length > 0 &&
    plano.every((a) => a.status === 'Concluída') &&
    rnc.visto_rt === true
  )
}

export function motivoBloqueioEncerramento(rnc: Rnc): string[] {
  const motivos: string[] = []
  const plano = (rnc.plano || []) as AcaoPlano[]
  if (rnc.eficacia_resultado !== 'Eficaz') motivos.push('Eficácia ainda não marcada como "Eficaz"')
  if (plano.length === 0) motivos.push('Plano de ação 5W2H vazio')
  else if (plano.some((a) => a.status !== 'Concluída'))
    motivos.push('Há ações do plano não concluídas')
  if (!rnc.visto_rt) motivos.push('Falta o visto do RT')
  return motivos
}

export function prazoDaCriticidade(c: Criticidade): number {
  return PRAZO_POR_CRITICIDADE[c]
}

export function gutTotal(g: number, u: number, t: number): number {
  return (g || 0) * (u || 0) * (t || 0)
}

export function rncVencida(r: Rnc): boolean {
  return r.status !== 'Encerrada' && !!r.prazo && new Date(r.prazo).getTime() < Date.now()
}

/** RNC vencida ou que vence nos próximos 3 dias (para o painel). */
export function rncCriticaPainel(r: Rnc): boolean {
  if (r.status === 'Encerrada' || !r.prazo) return false
  const ms = new Date(r.prazo).getTime() - Date.now()
  return ms < 3 * 86400000
}

// ------------------------------------------------------ FVS: item crítico → RNC
export interface RncDeItem {
  obra: string
  fvs: string
  item: ItemFvs
  local: string
  empreiteiro: string
  servico: string
  descricao: string
  requisito: string
}

/** Monta a RNC automática a partir do item crítico 'N' — regra da Engenharia. */
export function rncDeItemCritico(fvs: Fvs, item: ItemFvs, usuario: string): RncDeItem {
  return {
    obra: fvs.obra,
    fvs: fvs.id,
    item,
    local: [fvs.frente, fvs.trecho, fvs.estaca].filter(Boolean).join(', '),
    empreiteiro: fvs.empreiteiro,
    servico: fvs.servico,
    descricao:
      'FVS reprovada no item ' +
      (item.codigo || '—') +
      ' — ' +
      (item.descricao || '') +
      '. Valor medido: ' +
      (item.valor_medido || '(não informado)') +
      '. Observação: ' +
      (item.observacao || '(sem observação)') +
      '.',
    requisito: [
      item.codigo,
      item.descricao,
      'Padrão: ' + (item.valor_padrao || '—'),
      'Tolerância: ' + (item.tolerancia || '—'),
    ].join(' | '),
  }
}

// ------------------------------------------------------ modelos de serviço (itens exatos do usuário)
export const MODELOS_SEED: {
  nome: string
  itens: Omit<ItemFvs, 'resultado' | 'valor_medido' | 'observacao'>[]
}[] = [
  {
    nome: 'Meio-fio de concreto',
    itens: [
      {
        codigo: 'MF-01',
        descricao: 'Alinhamento',
        afericao: 'Linha de nylon + trena em 3 m',
        valor_padrao: 'Alinhado ao projeto',
        tolerancia: '±5 mm em 3 m',
        critico: true,
      },
      {
        codigo: 'MF-02',
        descricao: 'Nivelamento / cota de topo',
        afericao: 'Nível óptico',
        valor_padrao: 'Cota de projeto',
        tolerancia: '±5 mm',
        critico: true,
      },
      {
        codigo: 'MF-03',
        descricao: 'Rejuntamento',
        afericao: 'Visual',
        valor_padrao: 'Juntas preenchidas',
        tolerancia: '—',
        critico: false,
      },
      {
        codigo: 'MF-04',
        descricao: 'Altura de espelho 15 cm',
        afericao: 'Trena',
        valor_padrao: '15 cm',
        tolerancia: '±1 cm',
        critico: false,
      },
      {
        codigo: 'MF-05',
        descricao: 'Peças sem trincas',
        afericao: 'Visual',
        valor_padrao: 'Sem trincas',
        tolerancia: '—',
        critico: false,
      },
    ],
  },
  {
    nome: 'Passeio em concreto com corte de junta',
    itens: [
      {
        codigo: 'PJ-01',
        descricao: 'Espessura',
        afericao: 'Trena / prumo',
        valor_padrao: 'Conforme projeto',
        tolerancia: '−0,5 cm',
        critico: true,
      },
      {
        codigo: 'PJ-02',
        descricao: 'Caimento transversal 1% a 2%',
        afericao: 'Nível + trena em 3 m',
        valor_padrao: '1% a 2%',
        tolerancia: '—',
        critico: true,
      },
      {
        codigo: 'PJ-03',
        descricao: 'Juntas cortadas no prazo e alinhadas',
        afericao: 'Visual + régua',
        valor_padrao: 'Corte nas 24 h, alinhadas',
        tolerancia: '—',
        critico: true,
      },
      {
        codigo: 'PJ-04',
        descricao: 'Profundidade do corte 1/4 a 1/3 da espessura',
        afericao: 'Trena de profundidade',
        valor_padrao: '1/4 a 1/3 da espessura',
        tolerancia: '—',
        critico: false,
      },
      {
        codigo: 'PJ-05',
        descricao: 'Acabamento',
        afericao: 'Visual',
        valor_padrao: 'Superfície uniforme, sem desmoldagem excessiva',
        tolerancia: '—',
        critico: false,
      },
      {
        codigo: 'PJ-06',
        descricao: 'Cura',
        afericao: 'Visual + registro de cura',
        valor_padrao: 'Cura química ou molhada ≥ 72 h',
        tolerancia: '—',
        critico: false,
      },
    ],
  },
  {
    nome: 'Pavimento intertravado',
    itens: [
      {
        codigo: 'PI-01',
        descricao: 'Camada de areia 3 a 5 cm',
        afericao: 'Trena',
        valor_padrao: '3 a 5 cm',
        tolerancia: '—',
        critico: true,
      },
      {
        codigo: 'PI-02',
        descricao: 'Alinhamento das fiadas',
        afericao: 'Linha de nylon',
        valor_padrao: 'Fiadas alinhadas',
        tolerancia: '—',
        critico: false,
      },
      {
        codigo: 'PI-03',
        descricao: 'Juntas preenchidas',
        afericao: 'Visual',
        valor_padrao: 'Areia varrida e compactada',
        tolerancia: '—',
        critico: false,
      },
      {
        codigo: 'PI-04',
        descricao: 'Contenção lateral',
        afericao: 'Visual',
        valor_padrao: 'Contenção executada antes do assentamento',
        tolerancia: '—',
        critico: true,
      },
      {
        codigo: 'PI-05',
        descricao: 'Compactação final',
        afericao: 'Placa vibratória + placa de teste',
        valor_padrao: 'Compactado sem afundamento',
        tolerancia: '—',
        critico: true,
      },
    ],
  },
  {
    nome: 'Rede de drenagem',
    itens: [
      {
        codigo: 'DR-01',
        descricao: 'Declividade',
        afericao: 'Nível óptico',
        valor_padrao: 'Declividade de projeto',
        tolerancia: '—',
        critico: true,
      },
      {
        codigo: 'DR-02',
        descricao: 'Berço / assentamento',
        afericao: 'Visual',
        valor_padrao: 'Berço contínuo, tubo assentado',
        tolerancia: '—',
        critico: true,
      },
      {
        codigo: 'DR-03',
        descricao: 'Rejuntamento estanque',
        afericao: 'Visual + teste de água',
        valor_padrao: 'Juntas estanques',
        tolerancia: '—',
        critico: true,
      },
      {
        codigo: 'DR-04',
        descricao: 'Reaterro em camadas ≤ 20 cm',
        afericao: 'Controle de camadas',
        valor_padrao: 'Camadas ≤ 20 cm compactadas',
        tolerancia: '—',
        critico: false,
      },
      {
        codigo: 'DR-05',
        descricao: 'Caixas e bocas de lobo no nível',
        afericao: 'Nível + régua',
        valor_padrao: 'Niveladas ao pavimento',
        tolerancia: '—',
        critico: false,
      },
    ],
  },
]

// ------------------------------------------------------ helpers de item
export function itemVazio(): ItemFvs {
  return {
    codigo: '',
    descricao: '',
    afericao: '',
    valor_padrao: '',
    tolerancia: '',
    critico: false,
    resultado: '',
    valor_medido: '',
    observacao: '',
  }
}

export function respostaLabel(r: ResultadoItem): string {
  return r === 'S' ? 'C' : r === 'N' ? 'NC' : r === 'NA' ? 'NA' : '—'
}
