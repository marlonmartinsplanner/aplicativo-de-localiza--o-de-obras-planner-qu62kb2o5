// Importação XLSX/CSV de ativos (carga inicial — planilha "Inventário de Máquinas e Equipamentos").
// Colunas: nome, nº/chassi, CAF, fabricante, modelo, potência, tensão, corrente,
// frequência, rotação, cilindrada, ano, dispositivos de segurança, responsável.
// Relatório linha a linha; nada é salvo automaticamente — a tela confirma antes.
import * as XLSX from 'xlsx'

export interface LinhaRelatorioAtivos {
  linha: number
  nome: string
  status: 'ok' | 'erro' | 'aviso'
  mensagem: string
  dados?: Record<string, string>
}

export interface ResultadoImportacaoAtivos {
  total: number
  ok: number
  erros: number
  avisos: number
  linhas: LinhaRelatorioAtivos[]
  registros: Record<string, string>[]
}

const CAB = [
  'Nome',
  'Nº/chassi',
  'CAF',
  'Fabricante',
  'Modelo',
  'Potência',
  'Tensão',
  'Corrente',
  'Frequência',
  'Rotação',
  'Cilindrada',
  'Ano',
  'Dispositivos de segurança',
  'Responsável',
  'Classe (A/B/C/D)',
]

export function baixarModeloAtivos() {
  const exemplo = [
    [
      'Martelete SDS-Plus',
      '',
      'CAF-0012',
      'Bosch',
      'GBH 2-26',
      '800 W',
      '220 V',
      '3,6 A',
      '60 Hz',
      '',
      '',
      '2021',
      'Trava de segurança, cabo dupla isolação',
      'Almoxarifado central',
      'B',
    ],
    [
      'Betoneira 400 L',
      '',
      'CAF-0031',
      'Columbus',
      'B-401',
      '2,0 CV',
      '220 V',
      '',
      '60 Hz',
      '1.750 rpm',
      '',
      '2020',
      'Proteção de partes rotativas, botoeira',
      'Almoxarifado',
      'C',
    ],
    [
      'Retroescavadeira',
      '9BWZZZ377VT004251',
      'CAF-0040',
      'Case',
      '580N',
      '',
      '',
      '',
      '',
      '',
      '4,5 L',
      '2019',
      'Alarme de ré, cinto, capotaria',
      'Operador: João',
      'D',
    ],
  ]
  const ws = XLSX.utils.aoa_to_sheet([CAB, ...exemplo])
  ws['!cols'] = CAB.map(() => ({ wch: 18 }))
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Inventário')
  const guia = [
    ['INSTRUÇÕES'],
    ['1. Não renomeie nem reordene as colunas da aba Inventário.'],
    ['2. Classe: A = manual/lote, B = elétrica portátil, C = estacionário, D = máquina/veículo.'],
    [
      '3. CAF: código patrimonial; Nº/chassi: número de série (classe D) — ao menos um é obrigatório para classes B, C e D.',
    ],
    ['4. Ano: 4 dígitos (ex.: 2021).'],
    [],
    [
      'LINHAS DA PLANILHA REAL "INVENTÁRIO DE MÁQUINAS E EQUIPAMENTOS" SÃO ACEITAS NESSA MESMA ORDEM.',
    ],
  ]
  const wsGuia = XLSX.utils.aoa_to_sheet(guia)
  wsGuia['!cols'] = [{ wch: 90 }]
  XLSX.utils.book_append_sheet(wb, wsGuia, 'Guia')
  XLSX.writeFile(wb, 'modelo-inventario-equipamentos.xlsx')
}

export async function importarAtivosPlanilha(file: File): Promise<ResultadoImportacaoAtivos> {
  const buf = await file.arrayBuffer()
  const wb = XLSX.read(buf, { type: 'array' })
  const aba = wb.Sheets[wb.SheetNames[0]]
  const linhas = XLSX.utils.sheet_to_json<string[]>(aba, { header: 1, raw: false }) as string[][]

  const resultado: ResultadoImportacaoAtivos = {
    total: 0,
    ok: 0,
    erros: 0,
    avisos: 0,
    linhas: [],
    registros: [],
  }
  if (linhas.length < 2) {
    resultado.linhas.push({
      linha: 1,
      nome: '',
      status: 'erro',
      mensagem: 'Planilha sem linhas de dados (só cabeçalho).',
    })
    resultado.erros++
    return resultado
  }

  for (let i = 1; i < linhas.length; i++) {
    const cel = linhas[i] || []
    const pega = (idx: number) => String(cel[idx] ?? '').trim()
    const nome = pega(0)
    const chassi = pega(1)
    const caf = pega(2)
    const classe = (pega(14) || 'B').toUpperCase()

    resultado.total++
    if (!nome) {
      resultado.linhas.push({
        linha: i + 1,
        nome,
        status: 'erro',
        mensagem: 'Coluna "Nome" vazia — linha ignorada.',
      })
      resultado.erros++
      continue
    }
    const anoBruto = pega(11)
    const ano = anoBruto ? parseInt(anoBruto.replace(/\D/g, ''), 10) : NaN
    if (anoBruto && (isNaN(ano) || ano < 1950 || ano > 2100)) {
      resultado.linhas.push({
        linha: i + 1,
        nome,
        status: 'aviso',
        mensagem: `Ano "${anoBruto}" inválido — ignorado.`,
      })
      resultado.avisos++
    }
    if (!['A', 'B', 'C', 'D'].includes(classe)) {
      resultado.linhas.push({
        linha: i + 1,
        nome,
        status: 'erro',
        mensagem: `Classe "${classe}" inválida (use A, B, C ou D) — linha ignorada.`,
      })
      resultado.erros++
      continue
    }
    if (classe !== 'A' && !caf && !chassi) {
      resultado.linhas.push({
        linha: i + 1,
        nome,
        status: 'aviso',
        mensagem: 'Classe serializada sem CAF nem nº de série — cadastro fica incompleto.',
      })
      resultado.avisos++
    }
    const dados = {
      descricao: nome,
      codigo_caf: caf,
      numero_serie: chassi,
      chassi,
      fabricante: pega(3),
      modelo: pega(4),
      potencia: pega(5),
      tensao: pega(6),
      corrente: pega(7),
      frequencia: pega(8),
      rotacao: pega(9),
      cilindrada: pega(10),
      ano: isNaN(ano) ? '' : String(ano),
      dispositivos_seguranca: pega(12),
      responsavel: pega(13),
      classe,
    }
    resultado.registros.push(dados)
    resultado.linhas.push({
      linha: i + 1,
      nome,
      status: 'ok',
      mensagem: 'Pronto para cadastrar (classe ' + classe + ').',
    })
    resultado.ok++
  }
  return resultado
}

export function relatorioAtivosTexto(r: ResultadoImportacaoAtivos): string {
  const partes = [
    `Importação de ativos — ${r.ok} ok, ${r.erros} erro(s), ${r.avisos} aviso(s) de ${r.total} linha(s):`,
  ]
  for (const l of r.linhas) {
    partes.push(
      `Linha ${l.linha} [${l.status.toUpperCase()}] ${l.nome || '(sem nome)'} — ${l.mensagem}`,
    )
  }
  return partes.join('\n')
}
