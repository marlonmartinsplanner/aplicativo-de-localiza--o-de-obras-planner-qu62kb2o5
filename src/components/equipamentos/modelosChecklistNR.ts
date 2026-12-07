// Modelos de checklist NR (PARTE 1, item 2) — conteúdo das NRs vigentes aplicáveis
// a equipamentos/ferramentas. Usado pela AbaParametros (modelos) e pelo checklist
// individual por ativo (equip_checklists_ativo).
import type { ItemModeloChecklist } from '@/types/equipamentos'

export interface ModeloNrDef {
  nome: string
  tipo: 'Pré-uso' | 'Recebimento' | 'Periódico' | 'Devolução' | 'Lote'
  norma: string
  aplicavel_classe: 'A' | 'B' | 'C' | 'D' | ''
  itens: ItemModeloChecklist[]
}

export const MODELOS_NR: ModeloNrDef[] = [
  {
    nome: 'Checklist pré-uso NR-12 — Máquinas e ferramentas',
    tipo: 'Pré-uso',
    norma: 'NR-12',
    aplicavel_classe: 'C',
    itens: [
      {
        ordem: 1,
        texto: 'Proteções físicas das partes móveis instaladas e íntegras',
        critico: true,
      },
      { ordem: 2, texto: 'Botão de emergência acessível e funcional (categoria 0)', critico: true },
      { ordem: 3, texto: 'Aterramento elétrico conforme projeto', critico: true },
      { ordem: 4, texto: 'Dispositivos de partida/parada identificados e operáveis' },
      { ordem: 5, texto: 'Dispositivo de acionamento tipo "cofre" (two-hand) quando aplicável' },
      { ordem: 6, texto: 'Iluminação da área de trabalho adequada' },
      { ordem: 7, texto: 'Sinalização de segurança visível e legível' },
      { ordem: 8, texto: 'Manual do fabricante disponível no local' },
      { ordem: 9, texto: 'Piso estável, seco e sem obstruções ao redor da máquina' },
      { ordem: 10, texto: 'Manutenção preventiva em dia (registro da última OS)' },
      { ordem: 11, texto: 'Operador capacitado/treinado NR-12 (registro disponível)' },
    ],
  },
  {
    nome: 'Checklist pré-uso NR-10 — Instalações e serviços em eletricidade',
    tipo: 'Pré-uso',
    norma: 'NR-10',
    aplicavel_classe: 'B',
    itens: [
      { ordem: 1, texto: 'Cabo de alimentação sem emendas ou danos no isolamento', critico: true },
      { ordem: 2, texto: 'Plugue/connector adequado (sem adaptações tipo "T")', critico: true },
      { ordem: 3, texto: 'Chave térmica/disjuntor DR funcionando', critico: true },
      { ordem: 4, texto: 'Aterramento contínuo e confirmado' },
      { ordem: 5, texto: 'Caixa de passagem/conexões fechadas e sem risco de contato' },
      { ordem: 6, texto: 'Não há partes energizadas expostas' },
      { ordem: 7, texto: 'Trabalho realizado por eletricista habilitado NR-10 (quando reparo)' },
      { ordem: 8, texto: 'Sinalização/bloqueio (LOTO) aplicado em intervenção' },
      { ordem: 9, texto: 'Procedimento de liberação para serviço (SEP) quando aplicável' },
    ],
  },
  {
    nome: 'Checklist pré-uso NR-11 — Transporte, movimentação e empilhamento',
    tipo: 'Pré-uso',
    norma: 'NR-11',
    aplicavel_classe: 'D',
    itens: [
      { ordem: 1, texto: 'Operador com CNH/certificação compatível (NR-11) válida', critico: true },
      { ordem: 2, texto: 'Frenagem de serviço e estacionamento testada', critico: true },
      { ordem: 3, texto: 'Buzina/sinalização sonora funcionando' },
      { ordem: 4, texto: 'Cinto de segurança do operador íntegro' },
      { ordem: 5, texto: 'Cabine com proteção FOPS/ROPS íntegra (quando aplicável)' },
      { ordem: 6, texto: 'Hidráulica sem vazamentos' },
      { ordem: 7, texto: 'Garfos/cestos/engate sem trincas ou deformação' },
      { ordem: 8, texto: 'Retrovisores/luzes/pisca alerta funcionando' },
      { ordem: 9, texto: 'Estabilidade de carga respeitada (tabela de carga)' },
      { ordem: 10, texto: 'Piso de circulação e manobra adequado' },
    ],
  },
  {
    nome: 'Checklist pré-uso NR-18 — Canteiro e máquinas de obra',
    tipo: 'Pré-uso',
    norma: 'NR-18',
    aplicavel_classe: 'D',
    itens: [
      { ordem: 1, texto: 'Cabine com cinto e proteção contra capotamento', critico: true },
      { ordem: 2, texto: 'Sirene de ré e espelhos funcionando', critico: true },
      { ordem: 3, texto: 'Dispositivo contra queda de materiais na bomba/tecniforma' },
      { ordem: 4, texto: 'Proteção contra contato com partes móveis (correias, polias)' },
      { ordem: 5, texto: 'Escadas e acessos do equipamento íntegros' },
      { ordem: 6, texto: 'Extintor a bordo (quando exigido) com carga válida' },
      { ordem: 7, texto: 'Pneus/esteiras em condição segura de operação' },
      { ordem: 8, texto: 'Não há vazamento de combustível/hidráulico' },
      { ordem: 9, texto: 'Operador treinado na máquina e na NR-18' },
    ],
  },
  {
    nome: 'Checklist pré-uso NR-33 — Espaço confinado',
    tipo: 'Pré-uso',
    norma: 'NR-33',
    aplicavel_classe: 'D',
    itens: [
      { ordem: 1, texto: 'Equipamento apto a operar em área de espaço confinado', critico: true },
      { ordem: 2, texto: 'Ventilação/exaustão do equipamento íntegra', critico: true },
      { ordem: 3, texto: 'Motor a combustão com exaustão direcionada para fora', critico: true },
      { ordem: 4, texto: 'Sistema de resgate e comunicação disponível' },
      { ordem: 5, texto: 'Supervisor de entrada (NR-33) designado' },
      { ordem: 6, texto: 'Medição de gases antes da entrada (PET preenchido)' },
      { ordem: 7, texto: 'Iluminação à prova de explosão quando exigido' },
      { ordem: 8, texto: 'Dispositivo de bloqueio de energia (LOTO) aplicado' },
    ],
  },
  {
    nome: 'Checklist pré-uso NR-35 — Trabalho em altura',
    tipo: 'Pré-uso',
    norma: 'NR-35',
    aplicavel_classe: 'D',
    itens: [
      { ordem: 1, texto: 'Plataforma/cesta com guarda-corpo e rodaplaca íntegros', critico: true },
      { ordem: 2, texto: 'Dispositivo de emergência descida/acionamento testado', critico: true },
      { ordem: 3, texto: 'Estabilizadores/pés nivelados e travados', critico: true },
      { ordem: 4, texto: 'Operador com NR-35 válida', critico: true },
      { ordem: 5, texto: 'Talabarte duplo e trava-quedas disponíveis' },
      { ordem: 6, texto: 'Limite de carga da plataforma respeitado' },
      { ordem: 7, texto: 'Área de sombra/delimitação no piso sinalizada' },
      { ordem: 8, texto: 'Condições climáticas seguras (vento, chuva)' },
      { ordem: 9, texto: 'Inspeção prévia documentada (checklist do fabricante)' },
    ],
  },
]

/** Converte o modelo NR em linhas de resposta usadas nos checklists por ativo. */
export function itensNrParaRespostas(
  modelo: ModeloNrDef,
): { texto: string; ok: boolean; obs: string }[] {
  return modelo.itens.map((i) => ({ texto: i.texto, ok: false, obs: '' }))
}
