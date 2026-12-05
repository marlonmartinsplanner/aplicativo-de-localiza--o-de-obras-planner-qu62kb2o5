// Utilidades do módulo Terceirizados — CPF/CNPJ (máscara e validação de dígitos),
// datas pt-BR, moeda R$ e exportação CSV.

export const UNIDADES = ['m²', 'm³', 'm', 'un', 'vb', 'h'] as const

export const METODOS_AFERICAO = ['visual', 'trena', 'nivel', 'prumo', 'esquadro', 'ensaio'] as const

export const TIPOS_DOCUMENTO = [
  'Contrato social',
  'Cartão CNPJ',
  'CND federal',
  'CNDT',
  'Certidão municipal',
  'ART/RRT',
  'ASO',
  'Treinamentos NR',
] as const

/** Remove qualquer coisa que não seja dígito */
export const soDigitos = (v: string) => (v || '').replace(/\D/g, '')

/** Aplica máscara progressiva de CPF (000.000.000-00) ou CNPJ (00.000.000/0000-00) */
export function mascaraCpfCnpj(valor: string, tipo: 'PF' | 'PJ'): string {
  const d = soDigitos(valor).slice(0, tipo === 'PF' ? 11 : 14)
  if (tipo === 'PF') {
    return d
      .replace(/(\d{3})(\d)/, '$1.$2')
      .replace(/(\d{3})(\d)/, '$1.$2')
      .replace(/(\d{3})(\d{1,2})$/, '$1-$2')
  }
  return d
    .replace(/(\d{2})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1/$2')
    .replace(/(\d{4})(\d{1,2})$/, '$1-$2')
}

/** Validação real dos dígitos verificadores do CPF */
export function cpfValido(valor: string): boolean {
  const c = soDigitos(valor)
  if (c.length !== 11 || /^(\d)\1{10}$/.test(c)) return false
  const calc = (fator: number) => {
    let soma = 0
    for (let i = 0; i < fator - 1; i++) soma += parseInt(c[i], 10) * (fator - i)
    const resto = (soma * 10) % 11
    return resto === 10 ? 0 : resto
  }
  return calc(10) === parseInt(c[9], 10) && calc(11) === parseInt(c[10], 10)
}

/** Validação real dos dígitos verificadores do CNPJ */
export function cnpjValido(valor: string): boolean {
  const c = soDigitos(valor)
  if (c.length !== 14 || /^(\d)\1{13}$/.test(c)) return false
  const calc = (pesos: number[]) => {
    let soma = 0
    for (let i = 0; i < pesos.length; i++) soma += parseInt(c[i], 10) * pesos[i]
    const resto = soma % 11
    return resto < 2 ? 0 : 11 - resto
  }
  const d1 = calc([5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2])
  const d2 = calc([6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2])
  return d1 === parseInt(c[12], 10) && d2 === parseInt(c[13], 10)
}

/** Valida CPF (PF) ou CNPJ (PJ) conforme o tipo */
export function documentoValido(valor: string, tipo: 'PF' | 'PJ'): boolean {
  return tipo === 'PF' ? cpfValido(valor) : cnpjValido(valor)
}

/** Formata número como moeda R$ pt-BR */
export function moeda(valor: number): string {
  return (valor || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

/** Formata data ISO/Date como dd/mm/aaaa */
export function dataBR(iso?: string | null): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('pt-BR')
}

/** Diferença em dias entre hoje e uma data (positivo = dias restantes) */
export function diasRestantes(iso?: string | null): number | null {
  if (!iso) return null
  const d = new Date(iso)
  if (isNaN(d.getTime())) return null
  const hoje = new Date()
  hoje.setHours(0, 0, 0, 0)
  d.setHours(0, 0, 0, 0)
  return Math.round((d.getTime() - hoje.getTime()) / 86400000)
}

/** ISO de hoje (yyyy-mm-dd) para inputs type="date" */
export function hojeISO(): string {
  return new Date().toISOString().slice(0, 10)
}

/** Agora em ISO completo (yyyy-mm-dd hh:mm:ss.SSSZ) para campos autodate */
export function agoraISO(): string {
  return new Date().toISOString()
}

/** Baixa uma lista de objetos como CSV (separador ; e BOM para Excel pt-BR) */
export function baixarCSV(nomeArquivo: string, linhas: Record<string, unknown>[]) {
  if (linhas.length === 0) return
  const colunas = Object.keys(linhas[0])
  const escapar = (v: unknown) => {
    const s = v === null || v === undefined ? '' : String(v)
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const csv = [
    colunas.join(';'),
    ...linhas.map((l) => colunas.map((c) => escapar(l[c])).join(';')),
  ].join('\r\n')
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nomeArquivo
  a.click()
  URL.revokeObjectURL(url)
}
