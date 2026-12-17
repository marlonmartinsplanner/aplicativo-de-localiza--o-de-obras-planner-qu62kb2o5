// Serviços de importação/exportação de COLABORADORES do SST por planilha
// (Excel/CSV), mesmo padrão da importação de materiais do Almoxarifado
// (importacaoMateriais.ts): ler → validar → preview → gravar em loop.
import * as XLSX from 'xlsx'
import type { ColaboradorSst } from '@/types/seguranca'
import { baixarXlsxPlannerAbas, type ValorCel } from '@/lib/exportarXlsxPlanner'

export interface LinhaColaboradorPlanilha {
  nome: string
  cpf: string
  funcao: string
  empresa: string
  obra: string
  matricula: string
  admissao: string
  situacao: string
  asoValidade: string
  treinamentoValidade: string
  contatoEmergencia: string
}

export interface ColaboradorValido {
  nome: string
  cpf: string
  funcao: string
  empresa: string
  obra: string
  matricula: string
  admissao: string
  situacao: string
  asoValidade: string
  treinamentoValidade: string
  contatoEmergencia: string
}

export interface ResultadoLeituraColaboradores {
  validos: ColaboradorValido[]
  erros: { linha: number; motivo: string }[]
}

const SITUACOES = ['Ativo', 'Afastado', 'Férias', 'Desligado']

function str(v: unknown): string {
  return v === undefined || v === null ? '' : String(v).trim()
}

/** Excel serializa data como número de dias desde 30/12/1899. */
function dataDe(v: unknown): string {
  const s = str(v)
  if (!s) return ''
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10)
  if (typeof v === 'number' && v > 20000 && v < 60000) {
    const d = new Date(Date.UTC(1899, 11, 30) + v * 24 * 60 * 60 * 1000)
    return d.toISOString().slice(0, 10)
  }
  // dd/mm/aaaa (padrão pt-BR)
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/)
  if (m) {
    const [, dd, mm, aa] = m
    const ano = aa.length === 2 ? `20${aa}` : aa
    const iso = `${ano}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`
    if (!isNaN(new Date(iso + 'T00:00:00').getTime())) return iso
  }
  return s
}

function situacaoDe(v: unknown): string {
  const s = str(v)
  if (!s) return 'Ativo'
  const achou = SITUACOES.find((x) => x.toLowerCase() === s.toLowerCase())
  return achou || ''
}

/** Lê a planilha (xlsx/csv) e devolve as linhas normalizadas. */
export function lerPlanilhaColaboradores(arquivo: File): Promise<LinhaColaboradorPlanilha[]> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Não foi possível ler o arquivo.'))
    reader.onload = () => {
      try {
        const wb = XLSX.read(reader.result, { type: 'array' })
        const ws = wb.Sheets[wb.SheetNames[0]]
        const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' })
        resolve(
          rows.map((r) => ({
            nome: str(r['nome'] ?? r['Nome'] ?? r['NOME']),
            cpf: str(r['cpf'] ?? r['CPF']),
            funcao: str(r['funcao'] ?? r['Função'] ?? r['FUNCAO'] ?? r['FUNÇÃO']),
            empresa: str(r['empresa'] ?? r['Empresa'] ?? r['EMPRESA']),
            obra: str(r['obra'] ?? r['Obra'] ?? r['OBRA']),
            matricula: str(r['matricula'] ?? r['Matrícula'] ?? r['MATRICULA'] ?? r['MATRÍCULA']),
            admissao: dataDe(r['admissao'] ?? r['Admissão'] ?? r['ADMISSAO'] ?? r['ADMISSÃO']),
            situacao: str(r['situacao'] ?? r['Situação'] ?? r['SITUACAO'] ?? r['SITUAÇÃO']),
            asoValidade: dataDe(
              r['aso_validade'] ?? r['ASO (validade)'] ?? r['aso (validade)'] ?? r['ASO'],
            ),
            treinamentoValidade: dataDe(
              r['treinamento_validade'] ?? r['Treinamento (validade)'] ?? r['Treinamento'],
            ),
            contatoEmergencia: str(
              r['contato_emergencia'] ?? r['Contato de emergência'] ?? r['Contato emergência'],
            ),
          })),
        )
      } catch (e) {
        reject(e as Error)
      }
    }
    reader.readAsArrayBuffer(arquivo)
  })
}

/** Valida as linhas lidas: nome obrigatório; situacao, se informada, precisa
 *  ser uma das do cadastro (default Ativo). Datas valem já normalizadas. */
export function processarLinhasColaboradores(
  linhas: LinhaColaboradorPlanilha[],
): ResultadoLeituraColaboradores {
  const validos: ColaboradorValido[] = []
  const erros: { linha: number; motivo: string }[] = []
  linhas.forEach((l, i) => {
    const num = i + 2 // +2: cabeçalho + 1-based
    if (!l.nome && !l.cpf && !l.funcao && !l.obra) return // linha vazia: ignora
    if (!l.nome) {
      erros.push({ linha: num, motivo: 'Nome obrigatório' })
      return
    }
    if (l.situacao && !situacaoDe(l.situacao)) {
      erros.push({
        linha: num,
        motivo: `Situação "${l.situacao}" inválida — use: ${SITUACOES.join(', ')}`,
      })
      return
    }
    for (const [campo, valor] of [
      ['admissão', l.admissao],
      ['validade do ASO', l.asoValidade],
      ['validade do treinamento', l.treinamentoValidade],
    ] as const) {
      if (valor && !/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
        erros.push({ linha: num, motivo: `Data de ${campo} inválida: "${valor}"` })
        return
      }
    }
    validos.push({
      nome: l.nome,
      cpf: l.cpf.replace(/\D/g, ''),
      funcao: l.funcao,
      empresa: l.empresa,
      obra: l.obra,
      matricula: l.matricula,
      admissao: l.admissao,
      situacao: situacaoDe(l.situacao) || 'Ativo',
      asoValidade: l.asoValidade,
      treinamentoValidade: l.treinamentoValidade,
      contatoEmergencia: l.contatoEmergencia,
    })
  })
  return { validos, erros }
}

/** Modelo de planilha com as colunas aceitas (nomes pt-BR, como na leitura). */
export function baixarModeloColaboradores(obras: { nome: string }[]) {
  const exemploObra = obras[0]?.nome || 'Obra exemplo'
  const dados = [
    {
      nome: 'João da Silva',
      cpf: '123.456.789-00',
      função: 'Mestre de obras',
      empresa: 'Planner Engenharia',
      obra: exemploObra,
      matrícula: '00123',
      admissão: '2025-01-15',
      situação: 'Ativo',
      'ASO (validade)': '2026-01-15',
      'Treinamento (validade)': '2026-06-15',
      'Contato de emergência': '(48) 99999-0000',
    },
  ]
  const ws = XLSX.utils.json_to_sheet(dados)
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Colaboradores')
  XLSX.writeFile(wb, 'modelo-colaboradores-sst.xlsx')
}

/** Criação em lote — resolução nome→id contra as listas JÁ carregadas na aba
 *  (funções, empresas, obras). Linha sem nome é problema reportado, não criada. */
export interface ResultadoImportacaoColaboradores {
  importados: number
  problemas: { linha: number; motivo: string }[]
}

export async function importarColaboradores(
  validos: ColaboradorValido[],
  listas: {
    funcoes: { id: string; nome: string }[]
    empresas: { id: string; nome: string }[]
    obras: { id: string; nome: string }[]
  },
  criar: (dados: Record<string, unknown>) => Promise<unknown>,
): Promise<ResultadoImportacaoColaboradores> {
  const idPorNome = (nome: string, lista: { id: string; nome: string }[]): string => {
    if (!nome) return ''
    const alvo = nome.trim().toLowerCase()
    return lista.find((x) => x.nome.trim().toLowerCase() === alvo)?.id || ''
  }

  const problemas: ResultadoImportacaoColaboradores['problemas'] = []
  let importados = 0

  for (let i = 0; i < validos.length; i++) {
    const v = validos[i]
    const num = i + 2 // +2: cabeçalho + 1-based (mesma numeração do parser)
    const funcaoId = idPorNome(v.funcao, listas.funcoes)
    const empresaId = idPorNome(v.empresa, listas.empresas)
    const obraId = idPorNome(v.obra, listas.obras)
    if (!funcaoId) {
      problemas.push({
        linha: num,
        motivo: `Função "${v.funcao || '—'}" não encontrada no cadastro`,
      })
      continue
    }
    if (!obraId) {
      problemas.push({ linha: num, motivo: `Obra "${v.obra || '—'}" não encontrada no cadastro` })
      continue
    }
    try {
      await criar({
        nome: v.nome,
        cpf: v.cpf.replace(/\D/g, ''),
        matricula: v.matricula,
        funcao: funcaoId,
        empresa: empresaId || undefined,
        obra: obraId,
        admissao: v.admissao || undefined,
        situacao: v.situacao || 'Ativo',
        aso_validade: v.asoValidade || undefined,
        treinamento_validade: v.treinamentoValidade || undefined,
        contato_emergencia: v.contatoEmergencia || undefined,
        os_assinada: false,
      })
      importados++
    } catch (e) {
      problemas.push({
        linha: num,
        motivo: `${v.nome}: ${(e as Error).message || 'erro ao gravar'}`,
      })
    }
  }
  return { importados, problemas }
}

/** Exporta a lista ATUAL de colaboradores no padrão Planner (logo azul etc.).
 *  Aceita expand opcional — nomes de função/empresa/obra resolvidos fora. */
export function exportarColaboradoresXlsx(colaboradores: ColaboradorSst[]): void {
  const nomeFuncao = (c: ColaboradorSst) =>
    (typeof c.funcao === 'object' ? c.funcao?.nome : c.expand?.funcao?.nome) || ''
  const nomeEmpresa = (c: ColaboradorSst) =>
    (typeof c.empresa === 'object' ? c.empresa?.nome : c.expand?.empresa?.nome) || ''
  const nomeObra = (c: ColaboradorSst) =>
    (typeof c.obra === 'object' ? c.obra?.nome : c.expand?.obra?.nome) || ''
  const abas = [
    {
      nomeAba: 'Colaboradores',
      titulo: 'Colaboradores — Segurança do Trabalho',
      subtitulo: `Lista completa · ${colaboradores.length} colaborador(es) · Emitido em ${new Date().toLocaleString('pt-BR')}`,
      cabecalho: [
        'Nome',
        'CPF',
        'Matrícula',
        'Função',
        'Empresa',
        'Obra',
        'Admissão',
        'Situação',
        'ASO (validade)',
        'Treinamento (validade)',
        'Contato de emergência',
      ],
      linhas: colaboradores.map<ValorCel[]>((c) => [
        c.nome,
        c.cpf || '',
        c.matricula || '',
        nomeFuncao(c),
        nomeEmpresa(c),
        nomeObra(c),
        c.admissao ? c.admissao.slice(0, 10) : '',
        c.situacao || '',
        c.aso_validade ? c.aso_validade.slice(0, 10) : '',
        c.treinamento_validade ? c.treinamento_validade.slice(0, 10) : '',
        c.contato_emergencia || '',
      ]),
    },
  ]
  baixarXlsxPlannerAbas('colaboradores-sst.xlsx', abas)
}
