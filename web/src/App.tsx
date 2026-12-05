import { lazy, Suspense } from 'react'
import { Navigate, NavLink, Route, Routes, useLocation } from 'react-router'
import { Filtros } from './componentes/Filtros'
import BrasilVivo from './telas/BrasilVivo'

const VisaoGeral = lazy(() => import('./telas/VisaoGeral'))

export default function App() {
  const { pathname, search } = useLocation()
  const naVisaoGeral = pathname === '/visao-geral'

  return (
    <div className="app">
      <header className="cabecalho">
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
