import type { ReactNode } from 'react'

type Props = {
  rotulo: string
  titulo: string
  etiqueta?: string
  classe?: string
  carregando?: boolean
  erro?: string | null
  children: ReactNode
}

export function Cartao({ rotulo, titulo, etiqueta, classe = '', carregando, erro, children }: Props) {
  return (
    <section className={`cartao ${classe}`}>
      <header className="cartao-topo">
        <div>
          <p className="rotulo">{rotulo}</p>
          <h2>{titulo}</h2>
        </div>
        {etiqueta && <span className="etiqueta">{etiqueta}</span>}
      </header>
      <div className={`cartao-corpo ${carregando ? 'carregando' : ''}`}>
        {erro ? <p className="erro">Não foi possível consultar: {erro}</p> : children}
      </div>
    </section>
  )
}
