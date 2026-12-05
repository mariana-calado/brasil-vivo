import { ArcLayer, GeoJsonLayer, LineLayer, PathLayer } from '@deck.gl/layers'
import { DataFilterExtension } from '@deck.gl/extensions'
import type { Layer } from '@deck.gl/core'
import { CAMPOS_POR_ENVIO, enviosNoIntervalo, type Dados, type Estado, type FeatureUF } from './dados'

type RGB = [number, number, number]
type RGBA = [number, number, number, number]

const CIANO: RGB = [57, 225, 255]
const VIOLETA: RGB = [155, 123, 255]
const CORAL: RGB = [255, 77, 122]

const mistura = (a: RGB, b: RGB, t: number): RGB => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t) as RGB

/** Cor pela % de entregas fora do prazo: ciano (pouco atraso) → violeta → coral (muito atraso). */
export function corAtraso(pct: number): RGB {
  const t = Math.min(1, Math.max(0, (pct - 3) / 18))
  return t < 0.4 ? mistura(CIANO, VIOLETA, t / 0.4) : mistura(VIOLETA, CORAL, (t - 0.4) / 0.6)
}

const ALTURA_MAX = 420_000 // metros, para o estado com mais pedidos

function alturaDoEstado(e: Estado | undefined, maiorShare: number) {
  if (!e) return 4_000
  return 6_000 + ALTURA_MAX * Math.pow(e.share_pedidos / maiorShare, 0.62)
}

// Mistura aditiva: o que se sobrepõe fica mais claro, como luz.
const ADITIVO = {
  depthWriteEnabled: false,
  blend: true,
  blendColorOperation: 'add',
  blendColorSrcFactor: 'src-alpha',
  blendColorDstFactor: 'one',
  blendAlphaOperation: 'add',
  blendAlphaSrcFactor: 'one',
  blendAlphaDstFactor: 'one-minus-src-alpha',
} as const

const SEM_PROFUNDIDADE = { depthWriteEnabled: false } as const

type Linha = { de: [number, number]; ate: [number, number]; alfa: number }

function gradeDoChao(): Linha[] {
  const linhas: Linha[] = []
  const centro: [number, number] = [-52, -14]
  for (let lon = -80; lon <= -26; lon += 2) {
    const alfa = Math.max(0, 34 * (1 - Math.abs(lon - centro[0]) / 30))
    if (alfa > 2) linhas.push({ de: [lon, -40], ate: [lon, 10], alfa })
  }
  for (let lat = -40; lat <= 10; lat += 2) {
    const alfa = Math.max(0, 34 * (1 - Math.abs(lat - centro[1]) / 28))
    if (alfa > 2) linhas.push({ de: [-80, lat], ate: [-26, lat], alfa })
  }
  return linhas
}

type Fatia = { caminho: [number, number, number][]; cor: RGBA }

function fatiasHolograficas(dados: Dados, maiorShare: number): Fatia[] {
  const fatias: Fatia[] = []
  for (const f of dados.geo.features) {
    const e = dados.estados.get(f.properties.uf)
    const h = alturaDoEstado(e, maiorShare)
    const cor = corAtraso(e?.pct_atraso ?? 0)
    const n = Math.max(2, Math.round(h / 22_000))
    const aneis = f.geometry.type === 'Polygon' ? [f.geometry.coordinates[0]] : f.geometry.coordinates.map((p) => p[0])
    for (let k = 1; k < n; k++) {
      const z = (h * k) / n
      const alfa = Math.round(16 + 110 * Math.pow(k / n, 1.4))
      for (const anel of aneis) fatias.push({ caminho: anel.map(([x, y]) => [x, y, z]), cor: [...cor, alfa] })
    }
  }
  return fatias
}

/** Camadas que só mudam quando os dados mudam (estados, grade, fatias). */
export function camadasFixas(dados: Dados): Layer[] {
  const maiorShare = Math.max(...[...dados.estados.values()].map((e) => e.share_pedidos))
  const cor = (f: FeatureUF) => corAtraso(dados.estados.get(f.properties.uf)?.pct_atraso ?? 0)
  return [
    new LineLayer<Linha>({
      id: 'grade',
      data: gradeDoChao(),
      getSourcePosition: (d) => d.de,
      getTargetPosition: (d) => d.ate,
      getColor: (d) => [91, 124, 255, d.alfa],
      getWidth: 1,
    }),
    new GeoJsonLayer<FeatureUF['properties']>({
      id: 'estados-base',
      data: dados.geo as never,
      filled: true,
      stroked: true,
      getFillColor: (f) => [...cor(f as unknown as FeatureUF), 16] as RGBA,
      getLineColor: [111, 143, 208, 110],
      lineWidthMinPixels: 0.7,
      parameters: SEM_PROFUNDIDADE,
    }),
    new PathLayer<Fatia>({
      id: 'estados-fatias',
      data: fatiasHolograficas(dados, maiorShare),
      getPath: (d) => d.caminho,
      getColor: (d) => d.cor,
      getWidth: 0.7,
      widthUnits: 'pixels',
      parameters: ADITIVO,
    }),
    new GeoJsonLayer<FeatureUF['properties']>({
      id: 'estados-volume',
      data: dados.geo as never,
      extruded: true,
      wireframe: true,
      pickable: true,
      autoHighlight: true,
      highlightColor: [255, 255, 255, 40],
      material: false,
      getElevation: (f) => alturaDoEstado(dados.estados.get((f as unknown as FeatureUF).properties.uf), maiorShare),
      getFillColor: (f) => [...cor(f as unknown as FeatureUF), 30] as RGBA,
      getLineColor: (f) => [...cor(f as unknown as FeatureUF), 230] as RGBA,
      parameters: SEM_PROFUNDIDADE,
    }),
  ]
}

function atributosBinarios(buf: Float32Array) {
  const passo = CAMPOS_POR_ENVIO * 4
  return {
    length: buf.length / CAMPOS_POR_ENVIO,
    attributes: {
      getSourcePosition: { value: buf, size: 2, stride: passo, offset: 0 },
      getTargetPosition: { value: buf, size: 2, stride: passo, offset: 8 },
      getFilterValue: { value: buf, size: 1, stride: passo, offset: 16 },
    },
  }
}

const filtro = new DataFilterExtension({ filterSize: 1 })

/**
 * Arcos dos envios feitos nos últimos `janela` dias até o dia `t`. Os mais antigos vão apagando.
 * Só o trecho visível vai para a GPU (cerca de mil arcos em vez de 97 mil), o que mantém o FPS alto.
 */
export function camadasDeArcos(dados: Dados, t: number, janela: number): Layer[] {
  const faixa: [number, number] = [t - janela, t]
  const prazo = enviosNoIntervalo(dados.arcos.prazo, t - janela, t)
  const atraso = enviosNoIntervalo(dados.arcos.atraso, t - janela, t)
  const suave: [number, number] = [t - janela * 0.35, t]
  const comum = {
    extensions: [filtro],
    filterRange: faixa,
    filterSoftRange: suave,
    filterTransformColor: true,
    widthUnits: 'pixels' as const,
    numSegments: 32,
    parameters: ADITIVO,
  }
  return [
    new ArcLayer({
      id: 'arcos-prazo',
      data: atributosBinarios(prazo) as never,
      getSourceColor: [57, 225, 255, 40],
      getTargetColor: [120, 240, 255, 200],
      getWidth: 1.1,
      getHeight: 0.45,
      ...comum,
    }),
    new ArcLayer({
      id: 'arcos-atraso',
      data: atributosBinarios(atraso) as never,
      getSourceColor: [255, 77, 122, 60],
      getTargetColor: [255, 110, 150, 255],
      getWidth: 1.8,
      getHeight: 0.55,
      ...comum,
    }),
  ]
}
