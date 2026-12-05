import * as duckdb from '@duckdb/duckdb-wasm'
import mvpWasm from '@duckdb/duckdb-wasm/dist/duckdb-mvp.wasm?url'
import mvpWorker from '@duckdb/duckdb-wasm/dist/duckdb-browser-mvp.worker.js?url'
import ehWasm from '@duckdb/duckdb-wasm/dist/duckdb-eh.wasm?url'
import ehWorker from '@duckdb/duckdb-wasm/dist/duckdb-browser-eh.worker.js?url'

export const TABELAS = [
  'fato_pedidos', 'fato_itens', 'fato_pagamentos', 'dim_clientes', 'dim_vendedores', 'dim_produtos', 'coorte',
] as const

let conexao: Promise<duckdb.AsyncDuckDBConnection> | null = null

async function iniciar() {
  const bundle = await duckdb.selectBundle({
    mvp: { mainModule: mvpWasm, mainWorker: mvpWorker },
    eh: { mainModule: ehWasm, mainWorker: ehWorker },
  })
  const db = new duckdb.AsyncDuckDB(new duckdb.VoidLogger(), new Worker(bundle.mainWorker!))
  await db.instantiate(bundle.mainModule, bundle.pthreadWorker)
  const base = new URL(`${import.meta.env.BASE_URL}data/parquet/`, window.location.href).href
  // Os Parquet ficam no servidor; o DuckDB lê por HTTP só as colunas e blocos que cada consulta precisa.
  for (const t of TABELAS) await db.registerFileURL(`${t}.parquet`, `${base}${t}.parquet`, duckdb.DuckDBDataProtocol.HTTP, false)
  const con = await db.connect()
  for (const t of TABELAS) await con.query(`CREATE VIEW ${t} AS SELECT * FROM read_parquet('${t}.parquet')`)
  return con
}

export function banco() {
  // Se a carga falhar (rede instável, por exemplo), a próxima consulta tenta de novo.
  conexao ??= iniciar().catch((e: unknown) => {
    conexao = null
    throw e
  })
  return conexao
}

// Uma consulta por vez na mesma conexão.
let fila: Promise<unknown> = Promise.resolve()

export function consultar<T>(sql: string): Promise<T[]> {
  const proxima = fila.then(async () => {
    const con = await banco()
    const tabela = await con.query(sql)
    return tabela.toArray().map((linha) => linha.toJSON() as T)
  })
  fila = proxima.catch(() => undefined)
  return proxima
}
