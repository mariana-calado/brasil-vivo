import { useEffect, useState } from 'react'
import { consultar } from './duckdb'

type Estado<T> = { dados: T[] | null; erro: string | null; carregando: boolean }

/** Roda o SQL no DuckDB do navegador sempre que o texto da consulta muda. */
export function useConsulta<T>(sql: string): Estado<T> {
  const [estado, setEstado] = useState<Estado<T>>({ dados: null, erro: null, carregando: true })
  useEffect(() => {
    let vivo = true
    setEstado((s) => ({ ...s, carregando: true }))
    consultar<T>(sql)
      .then((dados) => vivo && setEstado({ dados, erro: null, carregando: false }))
      .catch((e: unknown) => vivo && setEstado({ dados: null, erro: e instanceof Error ? e.message : String(e), carregando: false }))
    return () => {
      vivo = false
    }
  }, [sql])
  return estado
}
