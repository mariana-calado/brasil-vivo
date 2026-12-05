import { mesesDoPeriodo, UFS, useFiltros } from '../banco/filtros'
import { useConsulta } from '../banco/useConsulta'
import { mesLongo } from '../formato'

const SQL_CATEGORIAS = `
  SELECT d.categoria, any_value(d.categoria_rotulo) AS rotulo
  FROM fato_itens i JOIN dim_produtos d USING (produto_sk)
  GROUP BY 1 HAVING COUNT(*) >= 100 ORDER BY 2`

const MESES = mesesDoPeriodo()

/** Filtros globais: período, UF do cliente e categoria. Tudo fica na URL. */
export function Filtros() {
  const { filtros, mudar, limpar, ativos } = useFiltros()
  const categorias = useConsulta<{ categoria: string; rotulo: string }>(SQL_CATEGORIAS)

  return (
    <div className="filtros" role="group" aria-label="Filtros">
      <label className="chip">
        <span className="sr">Mês inicial</span>
        <select value={filtros.de} onChange={(e) => mudar({ de: e.target.value })}>
          {MESES.map((m) => <option key={m} value={m}>{mesLongo(m)}</option>)}
        </select>
        <span className="sep">—</span>
        <span className="sr">Mês final</span>
        <select value={filtros.ate} onChange={(e) => mudar({ ate: e.target.value })}>
          {MESES.map((m) => <option key={m} value={m}>{mesLongo(m)}</option>)}
        </select>
      </label>
      <label className="chip">
        <span className="sr">UF do cliente</span>
        <select value={filtros.uf ?? ''} onChange={(e) => mudar({ uf: e.target.value || null })}>
          <option value="">Todas as UFs</option>
          {UFS.map((uf) => <option key={uf} value={uf}>{uf}</option>)}
        </select>
      </label>
      <label className="chip">
        <span className="sr">Categoria</span>
        <select value={filtros.categoria ?? ''} onChange={(e) => mudar({ categoria: e.target.value || null })}>
          <option value="">Todas as categorias</option>
          {(categorias.dados ?? []).map((c) => <option key={c.categoria} value={c.categoria}>{c.rotulo}</option>)}
        </select>
      </label>
      {ativos && <button className="limpar" onClick={limpar}>limpar</button>}
    </div>
  )
}
