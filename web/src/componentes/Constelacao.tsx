import { pct } from '../formato'

type Segmento = { segmento: string; clientes: number }

const UMA_COMPRA: { nome: string; cor: string; angulo: number }[] = [
  { nome: 'Novos', cor: '#39e1ff', angulo: -125 },
  { nome: 'Promissores', cor: '#9b7bff', angulo: -55 },
  { nome: 'Em risco', cor: '#ff4d7a', angulo: 35 },
  { nome: 'Hibernando', cor: '#6f86b3', angulo: 115 },
  { nome: 'Ocasionais', cor: '#5fb8ff', angulo: 185 },
]

// Pontos fixos da "nuvem" (gerador com semente: o desenho não muda entre renderizações).
const POEIRA = (() => {
  let s = 5
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  return Array.from({ length: 260 }, () => {
    const a = r() * 2 * Math.PI
    const d = 82 * Math.sqrt(r())
    return { x: 120 + d * Math.cos(a), y: 120 + d * Math.sin(a) * 0.92, raio: 0.6 + r() * 1.1, op: 0.12 + r() * 0.35 }
  })
})()

/** Clientes como constelação: a nuvem de quem comprou uma vez e o núcleo de quem voltou. */
export function Constelacao({ segmentos }: { segmentos: Segmento[] }) {
  const qtd = (nome: string) => segmentos.find((s) => s.segmento === nome)?.clientes ?? 0
  const total = segmentos.reduce((s, x) => s + x.clientes, 0) || 1
  const recorrentes = qtd('Campeões') + qtd('Leais')
  const unica = total - recorrentes
  const raio = (n: number) => 3 + 16 * Math.sqrt(n / total)

  return (
    <svg viewBox="0 0 470 240" className="constelacao" role="img"
      aria-label={`${pct((unica / total) * 100, 0)} dos clientes compraram uma vez; ${pct((recorrentes / total) * 100)} voltaram`}>
      <g transform="translate(44 0)">
      {POEIRA.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={p.raio} fill="#8fb7ff" opacity={p.op} />)}
      <text x="120" y="118" textAnchor="middle" className="cons-grande">{pct((unica / total) * 100, 0)}</text>
      <text x="120" y="136" textAnchor="middle" className="cons-mono">compraram 1 vez</text>
      {UMA_COMPRA.map(({ nome, cor, angulo }) => {
        const a = (angulo * Math.PI) / 180
        const x = 120 + 68 * Math.cos(a)
        const y = 120 + 62 * Math.sin(a)
        const n = qtd(nome)
        const direita = Math.cos(a) >= 0
        return (
          <g key={nome}>
            <circle cx={x} cy={y} r={raio(n) * 2} fill={cor} opacity={0.12} />
            <circle cx={x} cy={y} r={raio(n)} fill={cor} />
            <text x={x + (direita ? 1 : -1) * (raio(n) + 6)} y={y - 2} textAnchor={direita ? 'start' : 'end'} className="cons-mono" fill={cor}>{nome}</text>
            <text x={x + (direita ? 1 : -1) * (raio(n) + 6)} y={y + 10} textAnchor={direita ? 'start' : 'end'} className="cons-mono suave">{pct((n / total) * 100, 0)}</text>
          </g>
        )
      })}
      <line x1="206" y1="120" x2="300" y2="120" stroke="#e8eef8" strokeOpacity="0.4" strokeDasharray="3 4" />
      <text x="253" y="112" textAnchor="middle" className="cons-mono ciano">{pct((recorrentes / total) * 100)} voltam</text>
      {[['Campeões', 372, 66, '#ffffff'], ['Leais', 372, 176, '#39e1ff']].map(([nome, x, y, cor]) => {
        const n = qtd(nome as string)
        return (
          <g key={nome as string}>
            <line x1="316" y1="120" x2={x as number} y2={y as number} stroke="#e8eef8" strokeOpacity="0.25" />
            <circle cx={x as number} cy={y as number} r={Math.max(5, raio(n) * 1.6) * 2} fill={cor as string} opacity={0.12} />
            <circle cx={x as number} cy={y as number} r={Math.max(5, raio(n) * 1.6)} fill={cor as string} />
            <text x={x as number} y={(y as number) + 24} textAnchor="middle" className="cons-mono">{nome as string} · {pct((n / total) * 100)}</text>
          </g>
        )
      })}
      <circle cx="316" cy="120" r="26" fill="#39e1ff" opacity="0.12" />
      <circle cx="316" cy="120" r="13" fill="#39e1ff" />
      </g>
    </svg>
  )
}
