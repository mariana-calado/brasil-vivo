const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

export const inteiro = (v: number) => Math.round(v).toLocaleString('pt-BR')

export const decimal = (v: number, casas = 1) =>
  v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })

export const pct = (v: number, casas = 1) => `${decimal(v, casas)}%`

/** R$ 15,4 mi · R$ 846 mil · R$ 160 */
export function reais(v: number) {
  if (Math.abs(v) >= 1e6) return `R$ ${decimal(v / 1e6, v >= 1e7 ? 1 : 2)} mi`
  if (Math.abs(v) >= 1e4) return `R$ ${inteiro(v / 1e3)} mil`
  return `R$ ${inteiro(v)}`
}

/** "2017-11" → "nov/17" */
export function mesCurto(aaaamm: string) {
  const [a, m] = aaaamm.split('-')
  return `${MESES[Number(m) - 1]}/${a.slice(2)}`
}

/** "2017-11" → "nov 2017" */
export function mesLongo(aaaamm: string) {
  const [a, m] = aaaamm.split('-')
  return `${MESES[Number(m) - 1]} ${a}`
}
