import type { Semana } from './dados'

type Props = {
  semanas: Semana[]
  dia: number
  diaMax: number
  data: string
  tocando: boolean
  velocidade: number
  aoTocar: () => void
  aoTrocarVelocidade: () => void
  aoMudarDia: (dia: number) => void
}

const L = 1000
const H = 56

export function LinhaDoTempo({ semanas, dia, diaMax, data, tocando, velocidade, aoTocar, aoTrocarVelocidade, aoMudarDia }: Props) {
  const maxPedidos = Math.max(...semanas.map((s) => s.pedidos))
  const larg = L / semanas.length
  const x = (dia / diaMax) * L
  // Semanas com poucos pedidos geram % instáveis (1 pedido atrasado = 100%), então ficam fora da linha.
  const MIN_PEDIDOS = 50
  let linha = ''
  let emTrecho = false
  semanas.forEach((s, i) => {
    if (s.pedidos < MIN_PEDIDOS) {
      emTrecho = false
      return
    }
    linha += `${emTrecho ? 'L' : 'M'}${(i + 0.5) * larg} ${H - Math.min(1, s.pct_atraso / 30) * H}`
    emTrecho = true
  })

  return (
    <footer className="linha-do-tempo">
      <button className="tocar" onClick={aoTocar} aria-label={tocando ? 'Pausar' : 'Tocar'}>
        {tocando ? '❚❚' : '▶'}
      </button>
      <div className="momento">
        <strong>{data}</strong>
        <button className="velocidade" onClick={aoTrocarVelocidade}>
          {velocidade} dias/s
        </button>
      </div>
      <div className="ondas">
        <svg viewBox={`0 0 ${L} ${H}`} preserveAspectRatio="none" aria-hidden="true">
          {semanas.map((s, i) => {
            const h = Math.max(1.5, (s.pedidos / maxPedidos) * H)
            const passou = (i + 1) * larg <= x
            return (
              <rect key={s.semana} x={i * larg + 0.6} y={H - h} width={Math.max(0.5, larg - 1.6)} height={h} rx={1}
                className={passou ? 'barra passou' : 'barra'} />
            )
          })}
          <path d={linha} className="linha-atraso" />
          <line x1={x} x2={x} y1={0} y2={H} className="cursor" />
        </svg>
        <input
          type="range"
          min={0}
          max={diaMax}
          step={0.5}
          value={dia}
          onChange={(e) => aoMudarDia(Number(e.target.value))}
          aria-label="Dia da linha do tempo"
        />
        <div className="chaves">
          <span><i className="chave-pedidos" /> pedidos por semana</span>
          <span><i className="chave-atraso" /> % fora do prazo</span>
        </div>
      </div>
    </footer>
  )
}
