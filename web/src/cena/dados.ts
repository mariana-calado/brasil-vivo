export type Estado = {
  uf: string
  pedidos: number
  pct_atraso: number
  prazo_medio: number
  nota_media: number
  frete_medio: number
  faturamento: number
  share_pedidos: number
}

export type Semana = { semana: string; pedidos: number; pct_atraso: number }

type Anel = [number, number][]
type Poligono = Anel[]

export type FeatureUF = {
  type: 'Feature'
  properties: { uf: string; nome: string }
  geometry: { type: 'Polygon'; coordinates: Poligono } | { type: 'MultiPolygon'; coordinates: Poligono[] }
}

export type Colecao = { type: 'FeatureCollection'; features: FeatureUF[] }

/** Cada envio ocupa 5 floats: lon/lat do vendedor, lon/lat do cliente e o dia da compra. */
export const CAMPOS_POR_ENVIO = 5

export type Arcos = { prazo: Float32Array; atraso: Float32Array; diaMax: number; inicio: string }

export type Dados = {
  estados: Map<string, Estado>
  geo: Colecao
  semanas: Semana[]
  arcos: Arcos
}

const BASE = `${import.meta.env.BASE_URL}data/`

async function json<T>(arquivo: string): Promise<T> {
  const r = await fetch(BASE + arquivo)
  if (!r.ok) throw new Error(`Não foi possível carregar ${arquivo}`)
  return r.json() as Promise<T>
}

async function binario(arquivo: string): Promise<Float32Array> {
  const r = await fetch(BASE + arquivo)
  if (!r.ok) throw new Error(`Não foi possível carregar ${arquivo}`)
  return new Float32Array(await r.arrayBuffer())
}

type MetaArcos = {
  inicio: string
  dia_max: number
  prazo: { arquivo: string }
  atraso: { arquivo: string }
}

export async function carregarDados(): Promise<Dados> {
  const [estados, geo, semanas, meta] = await Promise.all([
    json<Estado[]>('estados.json'),
    json<Colecao>('br-estados.geojson'),
    json<Semana[]>('semanas.json'),
    json<MetaArcos>('arcos.json'),
  ])
  const [prazo, atraso] = await Promise.all([binario(meta.prazo.arquivo), binario(meta.atraso.arquivo)])
  return {
    estados: new Map(estados.map((e) => [e.uf, e])),
    geo,
    semanas,
    arcos: { prazo, atraso, diaMax: meta.dia_max, inicio: meta.inicio },
  }
}

/** Índice do primeiro envio com dia >= limite. Os dias estão ordenados, então é busca binária. */
export function primeiroEnvio(buf: Float32Array, limite: number): number {
  let lo = 0
  let hi = buf.length / CAMPOS_POR_ENVIO
  while (lo < hi) {
    const meio = (lo + hi) >> 1
    if (buf[meio * CAMPOS_POR_ENVIO + 4] < limite) lo = meio + 1
    else hi = meio
  }
  return lo
}

/** Quantos envios caem no intervalo [de, ate). */
export function contarEnvios(buf: Float32Array, de: number, ate: number): number {
  return primeiroEnvio(buf, ate) - primeiroEnvio(buf, de)
}

/** Só os envios do intervalo [de, ate), sem copiar o buffer (subarray aponta para a mesma memória). */
export function enviosNoIntervalo(buf: Float32Array, de: number, ate: number): Float32Array {
  return buf.subarray(primeiroEnvio(buf, de) * CAMPOS_POR_ENVIO, primeiroEnvio(buf, ate) * CAMPOS_POR_ENVIO)
}
