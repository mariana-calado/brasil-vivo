import { lazy, Suspense, useEffect, useRef } from 'react'
import { Navigate, NavLink, Route, Routes, useLocation } from 'react-router'
import { Filtros } from './componentes/Filtros'
import BrasilVivo from './telas/BrasilVivo'
import { banco } from './banco/duckdb'

const VisaoGeral = lazy(() => import('./telas/VisaoGeral'))

export default function App() {
  const { pathname, search } = useLocation()
  const naVisaoGeral = pathname === '/visao-geral'
  const cabecalho = useRef<HTMLElement>(null)

  // A altura do cabeçalho muda quando os filtros quebram linha; o conteúdo começa logo abaixo dele.
  useEffect(() => {
    const el = cabecalho.current
    if (!el) return
    const ro = new ResizeObserver(() => document.documentElement.style.setProperty('--altura-cabecalho', `${el.offsetHeight}px`))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // O DuckDB (~35 MB) começa a carregar alguns segundos depois da abertura, enquanto a cena 3D roda.
  useEffect(() => {
    const id = window.setTimeout(() => void banco().catch(() => undefined), 4000)
    return () => window.clearTimeout(id)
  }, [])

  return (
    <div className="app">
      <header ref={cabecalho} className={`cabecalho ${naVisaoGeral ? 'solido' : ''}`}>
        <div className="marca">
          <span className="ponto" /> olist <em>insights</em>
        </div>
        <nav className="abas" aria-label="Seções">
          <NavLink to="/" end>Brasil vivo</NavLink>
          <NavLink to={{ pathname: '/visao-geral', search: naVisaoGeral ? search : '' }}>Visão geral</NavLink>
        </nav>
        {naVisaoGeral && <Filtros />}
      </header>
      <Suspense fallback={<div className="aviso">Carregando…</div>}>
        <Routes>
          <Route path="/" element={<BrasilVivo />} />
          <Route path="/visao-geral" element={<VisaoGeral />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </div>
  )
}
