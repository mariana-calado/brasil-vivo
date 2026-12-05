import { useEffect, useRef } from 'react'
import * as echarts from 'echarts/core'
import { BarChart, HeatmapChart, LineChart } from 'echarts/charts'
import { GridComponent, MarkPointComponent, PolarComponent, TooltipComponent, VisualMapComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'

echarts.use([BarChart, HeatmapChart, LineChart, GridComponent, MarkPointComponent, PolarComponent, TooltipComponent,
  VisualMapComponent, CanvasRenderer])

export type OpcaoGrafico = echarts.EChartsCoreOption

export const TEMA = {
  texto: '#e8eef8',
  suave: '#8899b8',
  linha: 'rgba(255,255,255,0.12)',
  grade: 'rgba(255,255,255,0.06)',
  mono: 'JetBrains Mono, monospace',
  sans: 'Space Grotesk, sans-serif',
  dica: {
    backgroundColor: 'rgba(10,16,30,0.94)',
    borderColor: 'rgba(255,255,255,0.1)',
    textStyle: { color: '#e8eef8', fontFamily: 'Space Grotesk, sans-serif', fontSize: 12 },
  },
}

/** Wrapper fino do ECharts: cria uma vez, atualiza a opção e acompanha o tamanho do contêiner. */
export function Grafico({ opcao, altura, rotulo }: { opcao: OpcaoGrafico; altura: number; rotulo: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const grafico = useRef<echarts.ECharts | null>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const g = echarts.init(el, undefined, { renderer: 'canvas' })
    grafico.current = g
    const ro = new ResizeObserver(() => g.resize())
    ro.observe(el)
    return () => {
      ro.disconnect()
      g.dispose()
      grafico.current = null
    }
  }, [])

  useEffect(() => {
    grafico.current?.setOption({ animationDuration: 700, animationEasing: 'cubicOut', ...opcao }, true)
  }, [opcao])

  return <div ref={ref} role="img" aria-label={rotulo} style={{ height: altura, width: '100%' }} />
}
