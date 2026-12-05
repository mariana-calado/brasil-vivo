import { useEffect, useMemo, useRef, useState } from 'react'
import DeckGL from '@deck.gl/react'
import type { PickingInfo } from '@deck.gl/core'
import { carregarDados, contarEnvios, type Dados, type FeatureUF } from '../cena/dados'
import { camadasDeArcos, camadasFixas } from '../cena/cena'
import { LinhaDoTempo } from '../cena/LinhaDoTempo'

// O zoom acompanha o tamanho da janela: o Brasil ocupa a mesma fração da tela em qualquer monitor.
function visaoInicial() {
  const escala = Math.min(window.innerWidth / 1440, window.innerHeight / 900)
  return { longitude: -50.5, latitude: -18.5, zoom: 3.95 + Math.log2(Math.max(0.35, escala)), pitch: 54, bearing: -8, maxPitch: 75 }
}
// Em telas de alta densidade, renderizar em até 1,25× a resolução mantém o traço fino sem pesar na GPU.
const PIXELS = Math.min(window.devicePixelRatio || 1, 1.25)
const JANELA_DIAS = 10
const VELOCIDADES = [6, 12, 30] // dias por segundo

const pct = (v: number) => `${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`
const num = (v: number) => v.toLocaleString('pt-BR')

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

function dataDoDia(inicio: string, dia: number) {
  const d = new Date(`${inicio}T00:00:00`)
  d.setDate(d.getDate() + Math.floor(dia))
  return `${String(d.getDate()).padStart(2, '0')} ${MESES[d.getMonth()]} ${d.getFullYear()}`
}

function dicaDoEstado(dados: Dados, info: PickingInfo) {
  const f = info.object as FeatureUF | undefined
  if (!f) return null
  const e = dados.estados.get(f.properties.uf)
  if (!e) return null
  return {
    html: `<strong>${f.properties.nome}</strong><br/>${pct(e.share_pedidos)} dos pedidos<br/>${pct(e.pct_atraso)} fora do prazo<br/>prazo médio ${e.prazo_medio.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} dias<br/>nota ${e.nota_media.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}`,
    className: 'dica',
  }
}

export default function BrasilVivo() {
  const [dados, setDados] = useState<Dados | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [dia, setDia] = useState(30)
  const [tocando, setTocando] = useState(true)
  const [vel, setVel] = useState(1)
  const [fps, setFps] = useState(0)
  const quadros = useRef({ n: 0, desde: performance.now() })
  const [visao] = useState(visaoInicial)

  useEffect(() => {
    carregarDados().then(setDados).catch((e: Error) => setErro(e.message))
  }, [])

  // Relógio da animação + medidor de FPS
  useEffect(() => {
    let ultimo = performance.now()
    let id = 0
    const passo = (agora: number) => {
      const dt = (agora - ultimo) / 1000
      ultimo = agora
      if (tocando && dados) setDia((d) => (d + VELOCIDADES[vel] * dt > dados.arcos.diaMax ? 0 : d + VELOCIDADES[vel] * dt))
      const q = quadros.current
      q.n += 1
      if (agora - q.desde > 500) {
        setFps(Math.round((q.n * 1000) / (agora - q.desde)))
        q.n = 0
        q.desde = agora
      }
      id = requestAnimationFrame(passo)
    }
    id = requestAnimationFrame(passo)
    return () => cancelAnimationFrame(id)
  }, [tocando, vel, dados])

  const fixas = useMemo(() => (dados ? camadasFixas(dados) : []), [dados])
  const arcos = useMemo(() => (dados ? camadasDeArcos(dados, dia, JANELA_DIAS) : []), [dados, dia])

  if (erro) return <div className="aviso">{erro}</div>
  if (!dados) return <div className="aviso">Carregando 97 mil envios…</div>

  const total = (dados.arcos.prazo.length + dados.arcos.atraso.length) / 5
  const naTela = contarEnvios(dados.arcos.prazo, dia - JANELA_DIAS, dia) + contarEnvios(dados.arcos.atraso, dia - JANELA_DIAS, dia)
  const atrasadosNaTela = contarEnvios(dados.arcos.atraso, dia - JANELA_DIAS, dia)

  return (
    <div className="tela">
      <DeckGL
        initialViewState={visao}
        useDevicePixels={PIXELS}
        controller={{ dragRotate: true, touchRotate: true }}
        layers={[...fixas, ...arcos]}
        getTooltip={(info) => dicaDoEstado(dados, info)}
      />


      <section className="hud">
        <p className="rotulo">01 — VISÃO DO PAÍS</p>
        <h1>Brasil vivo</h1>
        <p className="sub">
          Cada arco é um envio do vendedor até o cliente. A altura do estado mostra o volume de pedidos; a cor, o atraso.
        </p>
        <div className="legenda">
          <div className="escala" />
          <div className="escala-rotulos">
            <span>3%</span>
            <span>% fora do prazo</span>
            <span>21%+</span>
          </div>
        </div>
      </section>

      <aside className="medidor">
        <div>
          <span className="rotulo">FPS</span>
          <strong className={fps >= 50 ? 'ok' : fps >= 30 ? 'medio' : 'ruim'}>{fps}</strong>
        </div>
        <div>
          <span className="rotulo">ENVIOS NA TELA</span>
          <strong>{num(naTela)}</strong>
          <small>{num(atrasadosNaTela)} atrasados</small>
        </div>
        <div>
          <span className="rotulo">ENVIOS CARREGADOS</span>
          <strong>{num(total)}</strong>
        </div>
        <p className="ajuda">Arraste para mover · botão direito ou Ctrl + arraste para girar e inclinar</p>
      </aside>

      <LinhaDoTempo
        semanas={dados.semanas}
        dia={dia}
        diaMax={dados.arcos.diaMax}
        data={dataDoDia(dados.arcos.inicio, dia)}
        tocando={tocando}
        velocidade={VELOCIDADES[vel]}
        aoTocar={() => setTocando((t) => !t)}
        aoTrocarVelocidade={() => setVel((v) => (v + 1) % VELOCIDADES.length)}
        aoMudarDia={(d) => setDia(d)}
      />
    </div>
  )
}
