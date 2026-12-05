import { useMemo } from 'react'
import { condicaoPedidos, useFiltros } from '../banco/filtros'
import { useConsulta } from '../banco/useConsulta'
import { Cartao } from '../componentes/Cartao'
import { Constelacao } from '../componentes/Constelacao'
import { Grafico, TEMA, type OpcaoGrafico } from '../componentes/Grafico'
import { corAtraso } from '../cena/cena'
import { decimal, inteiro, mesCurto, mesLongo, pct, reais } from '../formato'

type Kpi = { pedidos: number; faturamento: number | null; nota: number | null; pct_atraso: number | null }
type Mes = { mes: string; faturamento: number; pedidos: number; pct_atraso: number }
type Seg = { segmento: string; clientes: number }
type Faixa = { faixa: number; nota: number; pedidos: number }
type CelulaCoorte = { safra: string; mes: number; pct: number }

const FAIXAS = ['No prazo', '1 a 3 dias', '4 a 7 dias', '8 a 14 dias', '15 dias ou mais']
const COR_FAIXA = ['#39e1ff', '#9b7bff', '#c46dd6', '#ff5f8f', '#ff4d7a']

const rgb = (c: number[]) => `rgb(${c.map(Math.round).join(',')})`
const eixo = {
  axisLine: { lineStyle: { color: TEMA.linha } },
  axisTick: { show: false },
  axisLabel: { color: TEMA.suave, fontFamily: TEMA.mono, fontSize: 10 },
}

const SQL_COORTE = `
  SELECT c.safra, c.mes::INTEGER AS mes, c.pct::DOUBLE AS pct
  FROM coorte c JOIN (SELECT safra FROM coorte WHERE mes = 0 AND clientes >= 100) b USING (safra)
  WHERE c.mes BETWEEN 1 AND 6 ORDER BY c.safra, c.mes`

export default function VisaoGeral() {
  const { filtros } = useFiltros()
  const onde = condicaoPedidos(filtros)

  const kpi = useConsulta<Kpi>(`
    SELECT COUNT(*)::INTEGER AS pedidos, SUM(valor_total)::DOUBLE AS faturamento, AVG(nota)::DOUBLE AS nota,
           AVG(atrasado::INT)::DOUBLE * 100 AS pct_atraso
    FROM fato_pedidos p WHERE ${onde}`)
  const mensal = useConsulta<Mes>(`
    SELECT strftime(data_compra, '%Y-%m') AS mes, SUM(valor_total)::DOUBLE AS faturamento,
           COUNT(*)::INTEGER AS pedidos, AVG(atrasado::INT)::DOUBLE * 100 AS pct_atraso
    FROM fato_pedidos p WHERE ${onde} GROUP BY 1 ORDER BY 1`)
  const segmentos = useConsulta<Seg>(`
    SELECT c.segmento, COUNT(DISTINCT c.cliente_sk)::INTEGER AS clientes
    FROM fato_pedidos p JOIN dim_clientes c USING (cliente_sk) WHERE ${onde} GROUP BY 1`)
  const faixas = useConsulta<Faixa>(`
    SELECT CASE WHEN NOT atrasado THEN 0 WHEN dias_atraso <= 3 THEN 1 WHEN dias_atraso <= 7 THEN 2
                WHEN dias_atraso <= 14 THEN 3 ELSE 4 END AS faixa,
           AVG(nota)::DOUBLE AS nota, COUNT(*)::INTEGER AS pedidos
    FROM fato_pedidos p WHERE ${onde} AND nota IS NOT NULL GROUP BY 1 ORDER BY 1`)
  const coorte = useConsulta<CelulaCoorte>(SQL_COORTE)

  const k = kpi.dados?.[0]
  const meses = useMemo(() => mensal.dados ?? [], [mensal.dados])
  const maiorMes = meses.reduce<Mes | null>((m, x) => (!m || x.faturamento > m.faturamento ? x : m), null)
  // Meses com poucos pedidos geram % instáveis: entram no destaque só os que têm 10% do maior mês (mínimo 30).
  const minimo = Math.max(30, 0.1 * Math.max(0, ...meses.map((m) => m.pedidos)))
  const confiaveis = meses.filter((m) => m.pedidos >= minimo)
  const pior = confiaveis.reduce<Mes | null>((m, x) => (!m || x.pct_atraso > m.pct_atraso ? x : m), null)
  const melhor = confiaveis.reduce<Mes | null>((m, x) => (!m || x.pct_atraso < m.pct_atraso ? x : m), null)

  const fat = useMemo<OpcaoGrafico>(() => ({
    grid: { left: 64, right: 20, top: 30, bottom: 26 },
    tooltip: { trigger: 'axis', ...TEMA.dica, valueFormatter: (v: number) => reais(v) },
    xAxis: { type: 'category', data: meses.map((m) => mesCurto(m.mes)), boundaryGap: false, ...eixo },
    yAxis: { type: 'value', splitLine: { lineStyle: { color: TEMA.grade } }, ...eixo, axisLine: { show: false },
      axisLabel: { ...eixo.axisLabel, formatter: (v: number) => (v >= 1e6 ? `${decimal(v / 1e6)} mi` : v === 0 ? '0' : `${inteiro(v / 1e3)} mil`) } },
    series: [{
      type: 'line', data: meses.map((m) => m.faturamento), smooth: 0.25, showSymbol: false,
      lineStyle: { color: '#39e1ff', width: 2 }, itemStyle: { color: '#39e1ff' },
      areaStyle: { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: 'rgba(57,225,255,0.38)' }, { offset: 1, color: 'rgba(57,225,255,0)' }] } },
      markPoint: { symbol: 'circle', symbolSize: 10, itemStyle: { color: '#ffbd52' }, data: [{ type: 'max' }],
        label: { position: 'top', distance: 8, color: '#ffbd52', fontFamily: TEMA.mono, fontSize: 10, formatter: (p: { value: number }) => `maior mês · ${reais(p.value)}` } },
    }],
  }), [meses])

  const relogio = useMemo<OpcaoGrafico>(() => {
    const maxPed = Math.max(1, ...meses.map((m) => m.pedidos))
    const minimoMes = Math.max(30, 0.1 * maxPed)
    return {
      polar: { radius: ['28%', '94%'], center: ['50%', '52%'] },
      angleAxis: { type: 'category', data: meses.map((m) => m.mes), startAngle: 90, axisLine: { show: false }, axisTick: { show: false }, axisLabel: { show: false }, splitLine: { show: false } },
      radiusAxis: { show: false, max: maxPed * 1.02 },
      tooltip: { ...TEMA.dica, formatter: (p: { dataIndex: number }) => { const m = meses[p.dataIndex]; return `${mesLongo(m.mes)}<br/>${inteiro(m.pedidos)} pedidos<br/>${pct(m.pct_atraso)} fora do prazo` } },
      series: [{
        type: 'bar', coordinateSystem: 'polar', barWidth: '62%', roundCap: true,
        data: meses.map((m) => ({ value: m.pedidos, itemStyle: { color: m.pedidos >= minimoMes ? rgb(corAtraso(m.pct_atraso)) : 'rgba(136,153,184,0.3)' } })),
      }],
    }
  }, [meses])

  const coorteOpcao = useMemo<OpcaoGrafico>(() => {
    const safras = [...new Set((coorte.dados ?? []).map((c) => c.safra))]
    return {
      grid: { left: 52, right: 8, top: 22, bottom: 4 },
      tooltip: { ...TEMA.dica, formatter: (p: { value: [number, number, number] }) => `safra ${mesLongo(safras[p.value[1]])}<br/>mês ${p.value[0] + 1}: ${pct(p.value[2], 2)} voltaram` },
      xAxis: { type: 'category', position: 'top', data: ['M1', 'M2', 'M3', 'M4', 'M5', 'M6'], ...eixo, axisLine: { show: false } },
      yAxis: { type: 'category', inverse: true, data: safras.map(mesCurto), ...eixo, axisLine: { show: false } },
      visualMap: { show: false, min: 0, max: 0.75, inRange: { color: ['rgba(155,123,255,0.06)', '#9b7bff'] } },
      series: [{
        type: 'heatmap', data: (coorte.dados ?? []).map((c) => [c.mes - 1, safras.indexOf(c.safra), c.pct]),
        itemStyle: { borderColor: 'rgba(8,12,22,1)', borderWidth: 2, borderRadius: 3 },
      }],
    }
  }, [coorte.dados])

  const linhasFaixa = faixas.dados ?? []
  const notaOpcao = useMemo<OpcaoGrafico>(() => ({
    grid: { left: 112, right: 48, top: 6, bottom: 6 },
    tooltip: { ...TEMA.dica, formatter: (p: { dataIndex: number }) => { const f = linhasFaixa[p.dataIndex]; return `${FAIXAS[f.faixa]}<br/>nota média ${decimal(f.nota, 2)}<br/>${inteiro(f.pedidos)} pedidos` } },
    xAxis: { type: 'value', min: 1, max: 5, show: false },
    yAxis: { type: 'category', inverse: true, data: linhasFaixa.map((f) => FAIXAS[f.faixa]), axisLine: { show: false }, axisTick: { show: false },
      axisLabel: { color: TEMA.texto, fontFamily: TEMA.sans, fontSize: 12.5 } },
    series: [{
      type: 'bar', barWidth: 14, showBackground: true, backgroundStyle: { color: 'rgba(255,255,255,0.05)', borderRadius: 7 },
      data: linhasFaixa.map((f) => ({ value: f.nota, itemStyle: { color: COR_FAIXA[f.faixa], borderRadius: 7 } })),
      label: { show: true, position: 'right', color: TEMA.texto, fontFamily: TEMA.mono, fontSize: 11, formatter: (p: { value: number }) => decimal(p.value, 2) },
    }],
  }), [linhasFaixa])

  const totalClientes = (segmentos.dados ?? []).reduce((s, x) => s + x.clientes, 0)
  const voltaram = (segmentos.dados ?? []).filter((s) => s.segmento === 'Campeões' || s.segmento === 'Leais').reduce((s, x) => s + x.clientes, 0)
  const notaPrazo = linhasFaixa.find((f) => f.faixa === 0)
  const atrasados = linhasFaixa.filter((f) => f.faixa > 0)
  const nAtrasados = atrasados.reduce((s, f) => s + f.pedidos, 0)
  const notaAtraso = nAtrasados ? atrasados.reduce((s, f) => s + f.nota * f.pedidos, 0) / nAtrasados : null
  const vazio = k && k.pedidos === 0

  return (
    <main className="pagina">
      <section className="kpis" aria-label="Indicadores">
        {[
          ['FATURAMENTO', k?.faturamento != null ? reais(k.faturamento) : '—'],
          ['PEDIDOS ENTREGUES', k ? inteiro(k.pedidos) : '—'],
          ['TICKET MÉDIO', k?.faturamento != null && k.pedidos ? `R$ ${decimal(k.faturamento / k.pedidos, 2)}` : '—'],
          ['NOTA MÉDIA', k?.nota != null ? decimal(k.nota, 2) : '—'],
          ['FORA DO PRAZO', k?.pct_atraso != null ? pct(k.pct_atraso) : '—'],
        ].map(([r, v], i) => (
          <div key={r} className={`kpi ${i === 4 ? 'alerta' : ''}`}>
            <span className="rotulo">{r}</span>
            <strong>{v}</strong>
          </div>
        ))}
      </section>

      {kpi.carregando && !k && (
        <div className="ligando" role="status">
          <span className="barra-ligando" />
          Ligando o banco de dados no seu navegador. Na primeira visita isso leva alguns segundos.
        </div>
      )}
      {kpi.erro && <p className="aviso-filtro">Não foi possível carregar os dados: {kpi.erro}</p>}
      {vazio && <p className="aviso-filtro">Nenhum pedido entregue com esses filtros.</p>}

      <div className="grade-cartoes">
        <Cartao classe="c8" rotulo="FATURAMENTO MENSAL" titulo={k?.faturamento != null ? `${reais(k.faturamento)} em ${meses.length} meses` : 'Faturamento'}
          carregando={mensal.carregando} erro={mensal.erro}>
          <Grafico opcao={fat} altura={230} rotulo="Faturamento mês a mês" />
        </Cartao>

        <Cartao classe="c4" rotulo="RELÓGIO DE ENTREGAS" titulo="Atraso mês a mês, em volta do relógio" carregando={mensal.carregando} erro={mensal.erro}>
          <div className="relogio">
            <div className="relogio-grafico">
              <Grafico opcao={relogio} altura={230} rotulo="Pedidos e atraso por mês em gráfico radial" />
              <div className="relogio-centro">
                <strong>{k?.pct_atraso != null ? pct(k.pct_atraso) : '—'}</strong>
                <span>atraso</span>
              </div>
            </div>
            <dl className="destaques">
              {pior && <div><dt>MÊS MAIS CRÍTICO</dt><dd className="coral">{mesCurto(pior.mes)} · {pct(pior.pct_atraso, 0)}</dd></div>}
              {maiorMes && <div><dt>MAIOR VOLUME</dt><dd className="ambar">{mesCurto(maiorMes.mes)} · {pct(maiorMes.pct_atraso, 0)}</dd></div>}
              {melhor && <div><dt>MELHOR MÊS</dt><dd className="ciano">{mesCurto(melhor.mes)} · {pct(melhor.pct_atraso, 0)}</dd></div>}
              <div className="nota-relogio">comprimento = pedidos<br />cor = % fora do prazo</div>
            </dl>
          </div>
        </Cartao>

        <Cartao classe="c4" rotulo="CLIENTES · RFM" titulo="Quase todo mundo compra uma vez só" carregando={segmentos.carregando} erro={segmentos.erro}>
          {segmentos.dados && totalClientes > 0 && <Constelacao segmentos={segmentos.dados} />}
        </Cartao>

        <Cartao classe="c4" rotulo="COORTE DE RETENÇÃO" titulo="Quem volta nos meses seguintes" etiqueta="base inteira" carregando={coorte.carregando} erro={coorte.erro}>
          <Grafico opcao={coorteOpcao} altura={250} rotulo="Mapa de calor de retenção por safra" />
          <p className="rodape">% de cada safra que comprou de novo no mês seguinte (M1) e depois. Só safras com 100+ clientes.</p>
        </Cartao>

        <Cartao classe="c4" rotulo="SATISFAÇÃO" titulo="Cada semana de atraso derruba a nota" carregando={faixas.carregando} erro={faixas.erro}>
          <Grafico opcao={notaOpcao} altura={210} rotulo="Nota média por faixa de atraso" />
          <p className="rodape">Nota média (1 a 5) dos pedidos entregues, pela quantidade de dias de atraso.</p>
        </Cartao>
      </div>

      <section className="achados" aria-label="Achados">
        <article className="achado ciano">
          <span className="rotulo">ACHADO 01</span>
          <strong>{totalClientes ? pct(((totalClientes - voltaram) / totalClientes) * 100, 0) : '—'}</strong>
          <p>dos clientes compraram uma única vez. Recompra é a maior alavanca de crescimento.</p>
        </article>
        <article className="achado coral">
          <span className="rotulo">ACHADO 02</span>
          <strong>{notaAtraso != null && notaPrazo ? `${decimal(notaAtraso)} × ${decimal(notaPrazo.nota)}` : '—'}</strong>
          <p>é a nota média de pedidos atrasados contra os entregues no prazo.</p>
        </article>
        <article className="achado ambar">
          <span className="rotulo">ACHADO 03</span>
          <strong>{maiorMes ? reais(maiorMes.faturamento) : '—'}</strong>
          <p>{maiorMes ? `em vendas em ${mesLongo(maiorMes.mes)}, o maior mês do período.` : 'Sem vendas no período.'}</p>
        </article>
      </section>
    </main>
  )
}
