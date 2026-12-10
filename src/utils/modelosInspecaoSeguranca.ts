// Modelos prontos de Inspeção de Canteiro (FOR-SST-08 rev.00), redigidos com
// base nas normas técnicas de segurança do trabalho (NRs) e da construção
// civil. Mesmo padrão dos modelos de FVS de engenharia (modelosFvsEngenharia):
// vivem em código, sem coleção nova. Cada item tem o FORMATO que a
// AbaInspecoes grava em sst_inspecao_canteiro — { codigo, descricao, area } —
// convertida pela UI em ItemForm/ItemInspecaoCanteiro (com conforme/obs/origem),
// sem nenhuma mudança no servidor.
//
// `area` usa os códigos 01–24 do catálogo SST (mesma numeração do agrupamento
// "Área NN" da aba): 01 Áreas de vivência (NR-24) · 02 Proteções coletivas ·
// 03 Andaimes · 04 Escadas e rampas · 05 Escavações e fundações · 06
// Instalações elétricas provisórias (NR-10) · 07 Combate a incêndio · 08
// Máquinas e equipamentos (NR-12) · 09 Movimentação de carga (NR-11) · 10
// Terraplenagem · 11 Concreto, formas e armadura · 12 Alvenaria e
// revestimentos · 13 Estruturas metálicas · 14 Pavimentação e redes · 15
// Trabalho em altura (NR-35) · 16 Impermeabilização e serviços a quente · 17
// EPIs e sinalização.

export interface ItemModeloInspecaoSst {
  /** código do item de modelo (prefixo próprio, fora da faixa SST-001..288) */
  codigo: string
  /** descrição com a norma citada entre parênteses */
  descricao: string
  /** código da área 01–24 do catálogo SST */
  area: string
}

export interface ModeloInspecaoSst {
  nome: string
  itens: ItemModeloInspecaoSst[]
}

/** Helper para declarar cada item em uma linha (área, código, descrição com norma). */
const it = (area: string, codigo: string, descricao: string): ItemModeloInspecaoSst => ({
  codigo,
  descricao,
  area,
})

export const MODELOS_INSPECAO_SST: ModeloInspecaoSst[] = [
  {
    nome: 'Terraplenagem e movimentação de terra (NR-18.5 / NR-11)',
    itens: [
      it(
        '10',
        'TP-01',
        'Circulação de máquinas e pedestres segregada e sinalizada (NR-11 / NR-18)',
      ),
      it(
        '08',
        'TP-02',
        'Operadores de máquinas com treinamento e documentação em dia (NR-12 / NR-11)',
      ),
      it('08', 'TP-03', 'Máquinas com alarme de ré, buzina e faróis funcionando (NR-12)'),
      it('10', 'TP-04', 'Taludes de corte e aterro estáveis, sem indício de desabamento (NR-18.5)'),
      it('02', 'TP-05', 'Proteção de bordas de cortes e aterros contra queda de pessoas (NR-18.5)'),
      it(
        '07',
        'TP-06',
        'Abastecimento de máquinas com extintores e sem fontes de ignição (NR-20 / NR-23)',
      ),
      it(
        '10',
        'TP-07',
        'Controle de poeira com umidificação das vias de circulação (NR-15 / NR-18)',
      ),
      it(
        '09',
        'TP-08',
        'Empilhamento de solo e materiais com estabilidade e afastamento de bordas (NR-11)',
      ),
    ],
  },
  {
    nome: 'Fundações e escavações (NR-18.5 / NBR 6122)',
    itens: [
      it(
        '05',
        'FE-01',
        'Paredes de escavação escoradas ou com talude estável conforme profundidade e solo (NR-18.5)',
      ),
      it(
        '02',
        'FE-02',
        'Proteção de bordas de escavação contra queda de pessoas e materiais (NR-18.5)',
      ),
      it('04', 'FE-03', 'Acesso seguro às escavações por escada ou rampa (NR-18.5)'),
      it(
        '05',
        'FE-04',
        'Sobrecargas (terra, blocos, máquinas) afastadas da borda da escavação (NR-18.5)',
      ),
      it(
        '05',
        'FE-05',
        'Interferências enterradas (gás, energia, água) localizadas antes de escavar (NR-18.5)',
      ),
      it(
        '05',
        'FE-06',
        'Ventilação e avaliação de atmosfera em escavações profundas ou confinadas (NR-33)',
      ),
      it(
        '09',
        'FE-07',
        'Cabos, guinchos e acessórios de içamento da estaqueira inspecionados (NR-11 / NR-12)',
      ),
      it(
        '10',
        'FE-08',
        'Sinalização e iluminação da escavação, inclusive para o turno noturno (NR-18)',
      ),
    ],
  },
  {
    nome: 'Concreto, formas e armadura (NR-18.6 / NR-18)',
    itens: [
      it('11', 'CF-01', 'Escoramento das formas dimensionado, apoiado e travado (NR-18.6)'),
      it(
        '11',
        'CF-02',
        'Desforma somente após liberação técnica, com proteção de borda restabelecida (NR-18.6)',
      ),
      it('11', 'CF-03', 'Pontas de armadura expostas protegidas com coifas ou madeira (NR-18)'),
      it(
        '11',
        'CF-04',
        'Plataformas de trabalho e passagens seguras sobre a armadura (NR-18.6 / NR-35)',
      ),
      it(
        '06',
        'CF-05',
        'Vibradores e equipamentos elétricos da concretagem com proteção e aterramento (NR-10)',
      ),
      it('17', 'CF-06', 'EPIs para concreto (luvas, botas, óculos) disponíveis e em uso (NR-6)'),
      it(
        '09',
        'CF-07',
        'Bomba de concreto estabilizada e mangote inspecionado, sem pessoas sob a linha (NR-11 / NR-12)',
      ),
      it(
        '02',
        'CF-08',
        'Guarda-corpo e proteção de bordas de laje mantidos durante a concretagem (NR-18 / NR-35)',
      ),
    ],
  },
  {
    nome: 'Alvenaria e revestimentos (NR-18 / NR-17)',
    itens: [
      it(
        '03',
        'AL-01',
        'Andaimes e plataformas de alvenaria com guarda-corpo, rodapé e escada (NR-18.13)',
      ),
      it(
        '12',
        'AL-02',
        'Transporte e empilhamento de blocos sem sobrecarga manual e com estabilidade (NR-17 / NR-11)',
      ),
      it(
        '12',
        'AL-03',
        'Elevadores de carga com trava de segurança e sinalização de operação (NR-12 / NR-18)',
      ),
      it(
        '12',
        'AL-04',
        'Aberturas de shafts, janelas e vãos protegidas conforme o avanço do pavimento (NR-18)',
      ),
      it('12', 'AL-05', 'Corte de blocos com proteção contra poeira e ruído (NR-15 / NR-18)'),
      it(
        '12',
        'AL-06',
        'Argamassas preparadas em local ventilado, sem risco de contato com olhos e pele (NR-15 / NR-6)',
      ),
      it('12', 'AL-07', 'Passarelas e acessos sobre vãos e contrapisos recém-executados (NR-18)'),
    ],
  },
  {
    nome: 'Pavimentação (NR-18 / DNIT)',
    itens: [
      it(
        '14',
        'PV-01',
        'Sinalização da pista, desvios e balizadores conforme plano de tráfego (DNIT / CTB)',
      ),
      it(
        '17',
        'PV-02',
        'Trabalhadores com coletes refletivos e sinalização individual (NR-6 / NR-18)',
      ),
      it('08', 'PV-03', 'Compactadores e pavimentadoras com alarme de ré e proteções (NR-12)'),
      it('14', 'PV-04', 'Trabalho a quente com EPIs apropriados ao asfalto (NR-6 / NR-15)'),
      it(
        '14',
        'PV-05',
        'Área de usinagem/aquecimento isolada, com ventilação e afastamento (NR-15 / NR-18)',
      ),
      it(
        '09',
        'PV-06',
        'Veículos de apoio com cinto, cabine fechada e proibição de excesso de passageiros (NR-18)',
      ),
      it(
        '07',
        'PV-07',
        'Kit de primeiros socorros e plano de emergência disponíveis na frente de serviço (NR-7 / NR-23)',
      ),
      it(
        '07',
        'PV-08',
        'Combustíveis e inflamáveis com contenção e distância de fontes de calor (NR-20)',
      ),
    ],
  },
  {
    nome: 'Redes subterrâneas — água, esgoto e drenagem (NR-18.5 / NR-33)',
    itens: [
      it('05', 'RS-01', 'Valas com escoramento ou talude estável conforme profundidade (NR-18.5)'),
      it(
        '05',
        'RS-02',
        'Poços de visita e cavidades testados quanto à atmosfera antes do trabalho (NR-33)',
      ),
      it(
        '02',
        'RS-03',
        'Proteção de bordas, tampas e barreiras nas cavidades abertas (NR-18 / NR-18.5)',
      ),
      it(
        '06',
        'RS-04',
        'Bombas de drenagem elétricas com aterramento e proteção contra água (NR-10)',
      ),
      it(
        '09',
        'RS-05',
        'Tráfego de máquinas afastado das valas e com pontos de passagem definidos (NR-11)',
      ),
      it('04', 'RS-06', 'Escadas de acesso distribuídas ao longo das valas (NR-18.5)'),
      it(
        '14',
        'RS-07',
        'Reaterro e recomposição com sinalização até a liberação do trecho (NR-18 / DNIT)',
      ),
    ],
  },
  {
    nome: 'Estruturas metálicas (NR-18.6 / NR-35)',
    itens: [
      it('13', 'EM-01', 'Montagem com projeto e ART de responsável técnico disponíveis (NR-18.6)'),
      it(
        '15',
        'EM-02',
        'Linhas de vida e pontos de ancoragem certificados para a montagem (NR-35)',
      ),
      it('17', 'EM-03', 'Cinturão tipo paraquedista com talabarte duplo em uso (NR-35 / NR-6)'),
      it('09', 'EM-04', 'Içamento com área isolada, sinalização e sinais de carga (NR-11)'),
      it('13', 'EM-05', 'Ferramentas de mão com trava contra queda em trabalho em altura (NR-35)'),
      it(
        '13',
        'EM-06',
        'Solda e corte com proteção contra radiação, fagulhas e incêndio (NR-18.6 / NR-23)',
      ),
      it(
        '13',
        'EM-07',
        'Escoramento provisório mantido até o reaperto final das ligações (NR-18.6)',
      ),
    ],
  },
  {
    nome: 'Impermeabilização (NR-20 / NR-15)',
    itens: [
      it(
        '16',
        'IM-01',
        'Produtos inflamáveis armazenados em local próprio, ventilado e sinalizado (NR-20)',
      ),
      it(
        '16',
        'IM-02',
        'Ventilação forçada ou natural em ambientes fechados durante a aplicação (NR-15)',
      ),
      it(
        '17',
        'IM-03',
        'Máscaras, luvas e óculos adequados ao produto, conforme FISPQ (NR-6 / NR-26)',
      ),
      it(
        '07',
        'IM-04',
        'Extintores próximos aos serviços a quente (maçarico) e operador habilitado (NR-23)',
      ),
      it('02', 'IM-05', 'Proteção de bordas de laje mantida durante o serviço (NR-18 / NR-35)'),
      it('16', 'IM-06', 'FISPQ dos produtos disponível no canteiro e equipe treinada (NR-26)'),
    ],
  },
  {
    nome: 'Instalações elétricas provisórias (NR-10)',
    itens: [
      it('06', 'EL-01', 'Quadros de distribuição com DR, DPS, identificação e fechamento (NR-10)'),
      it('06', 'EL-02', 'Aterramento das massas e das estruturas metálicas (NR-10)'),
      it('06', 'EL-03', 'Cabos sem emendas improvisadas e protegidos do tráfego e da água (NR-10)'),
      it('06', 'EL-04', 'Tomadas e conexões à prova de tempo, sem fiação exposta (NR-10)'),
      it('06', 'EL-05', 'Bloqueio, etiquetagem e permissão de trabalho nas intervenções (NR-10)'),
      it('06', 'EL-06', 'Eletricistas com curso NR-10 válido (SEP quando aplicável) (NR-10)'),
    ],
  },
  {
    nome: 'Trabalho em altura (NR-35 / NR-18.13)',
    itens: [
      it('15', 'AC-01', 'Treinamento NR-35 válido de todos os envolvidos (NR-35)'),
      it(
        '15',
        'AC-02',
        'Permissão de trabalho emitida e assinada para a atividade (NR-35 / NR-18)',
      ),
      it(
        '03',
        'AC-03',
        'Andaimes com guarda-corpo, rodapé, base travada e escada de acesso (NR-18.13)',
      ),
      it('15', 'AC-04', 'Pontos de ancoragem certificados e linhas de vida dimensionadas (NR-35)'),
      it(
        '17',
        'AC-05',
        'Cinturão paraquedista com talabarte duplo e dupla trava inspecionado (NR-35 / NR-6)',
      ),
      it(
        '15',
        'AC-06',
        'Área sob o serviço isolada e sinalizada contra queda de materiais (NR-18.13)',
      ),
      it(
        '15',
        'AC-07',
        'Plano de resgate conhecido pela equipe e meio de acesso às vítimas (NR-35)',
      ),
      it('15', 'AC-08', 'Condições climáticas (vento, chuva) avaliadas antes do início (NR-35)'),
    ],
  },
  {
    nome: 'Canteiro de obras — condição geral (NR-18 / NR-24)',
    itens: [
      it(
        '01',
        'CG-01',
        'Refeitório limpo, mesas/bancos íntegros e conforto adequado (NR-24 / NR-18)',
      ),
      it(
        '01',
        'CG-02',
        'Instalações sanitárias suficientes, limpas e segregadas por gênero (NR-18 / NR-24)',
      ),
      it('01', 'CG-03', 'Água potável filtrada disponível nos pontos de trabalho (NR-24 / NR-18)'),
      it(
        '01',
        'CG-04',
        'Alojamento (quando houver) ventilado, com camas e armários individuais (NR-24)',
      ),
      it(
        '02',
        'CG-05',
        'Ordem e limpeza: circulações desobstruídas e materiais empilhados (NR-18)',
      ),
      it('17', 'CG-06', 'Sinalização de segurança e placas informativas visíveis (NR-18 / NR-26)'),
      it(
        '17',
        'CG-07',
        'EPIs: ficha de entrega em dia, uso correto e prazos de troca (NR-6 / NR-18)',
      ),
      it('07', 'CG-08', 'Extintores e hidrantes com inspeção em dia e acesso livre (NR-23)'),
      it('01', 'CG-09', 'DDS do dia realizado e registrado com a equipe (NR-1 / PGR)'),
    ],
  },
]
