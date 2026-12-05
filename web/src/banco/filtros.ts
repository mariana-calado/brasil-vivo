import { useSearchParams } from 'react-router'

export type Filtros = { de: string; ate: string; uf: string | null; categoria: string | null }

export const PERIODO = { min: '2016-09', max: '2018-10' }
export const UFS = ['AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG', 'MS', 'MT', 'PA', 'PB', 'PE',
  'PI', 'PR', 'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO']

const MES = /^\d{4}-(0[1-9]|1[0-2])$/
const CATEGORIA = /^[a-z0-9_]+$/

/** Meses de PERIODO.min a PERIODO.max, no formato AAAA-MM. */
export function mesesDoPeriodo(): string[] {
  const meses: string[] = []
  let [a, m] = PERIODO.min.split('-').map(Number)
  const [aFim, mFim] = PERIODO.max.split('-').map(Number)
  while (a < aFim || (a === aFim && m <= mFim)) {
    meses.push(`${a}-${String(m).padStart(2, '0')}`)
    m += 1
    if (m > 12) { m = 1; a += 1 }
  }
  return meses
}

/** Filtros globais guardados na URL (?de=2017-01&ate=2017-12&uf=SP&categoria=beleza_saude). */
export function useFiltros() {
  const [params, setParams] = useSearchParams()
  const ler = (chave: string, ok: (v: string) => boolean) => {
    const v = params.get(chave)
    return v && ok(v) ? v : null
  }
  let de = ler('de', (v) => MES.test(v) && v >= PERIODO.min && v <= PERIODO.max) ?? PERIODO.min
  let ate = ler('ate', (v) => MES.test(v) && v >= PERIODO.min && v <= PERIODO.max) ?? PERIODO.max
  if (de > ate) [de, ate] = [ate, de]
  const filtros: Filtros = {
    de,
    ate,
    uf: ler('uf', (v) => UFS.includes(v)),
    categoria: ler('categoria', (v) => CATEGORIA.test(v)),
  }
  const padrao: Filtros = { de: PERIODO.min, ate: PERIODO.max, uf: null, categoria: null }

  function mudar(novo: Partial<Filtros>) {
    const proximo = new URLSearchParams(params)
    for (const [chave, valor] of Object.entries(novo) as [keyof Filtros, string | null][]) {
      if (valor == null || valor === padrao[chave]) proximo.delete(chave)
      else proximo.set(chave, valor)
    }
    setParams(proximo, { replace: true })
  }

  const ativos = filtros.de !== padrao.de || filtros.ate !== padrao.ate || filtros.uf != null || filtros.categoria != null
  return { filtros, mudar, limpar: () => setParams(new URLSearchParams(), { replace: true }), ativos }
}

/**
 * Condição SQL dos pedidos válidos dentro dos filtros. Os valores já passaram pelas
 * validações acima (meses, lista de UFs, categoria só com [a-z0-9_]), então podem ir no texto.
 */
export function condicaoPedidos(f: Filtros, alias = 'p'): string {
  const a = `${alias}.`
  const partes = [
    `${a}valido`,
    `${a}data_compra >= DATE '${f.de}-01'`,
    `${a}data_compra < DATE '${f.ate}-01' + INTERVAL 1 MONTH`,
  ]
  if (f.uf) partes.push(`${a}uf_cliente = '${f.uf}'`)
  if (f.categoria) {
    partes.push(`${a}pedido_sk IN (SELECT i.pedido_sk FROM fato_itens i JOIN dim_produtos d USING (produto_sk) WHERE d.categoria = '${f.categoria}')`)
  }
  return partes.join(' AND ')
}
