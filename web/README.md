# web · Brasil vivo

Front-end do painel em React + Vite + TypeScript.

## Telas

- **Brasil vivo** (`/`): cena 3D em [deck.gl](https://deck.gl) com os estados em relevo (altura = pedidos, cor = % fora do prazo), os 97 mil envios reais como arcos animados no tempo e um medidor de FPS.
- **Visão geral** (`/visao-geral`): KPIs, faturamento mensal, relógio de entregas, clientes por segmento (RFM), coorte, nota × atraso e achados. Todos os números saem de SQL rodado no navegador.

## Dados no navegador

O [DuckDB-WASM](https://duckdb.org/docs/api/wasm/overview) lê os Parquet de `public/data/parquet/` por HTTP, baixando só as colunas que cada consulta usa. Na primeira consulta, ele baixa a extensão `parquet` de `extensions.duckdb.org`.

Os filtros (período, UF e categoria) ficam na URL, por exemplo `/visao-geral?de=2017-06&ate=2018-05&uf=BA`, para dar para compartilhar uma visão pelo link.

## Rodar

```bash
cd web
npm install
npm run dev
```

Os dados vêm do pipeline em Python (veja o README da raiz). O contorno dos estados (`public/data/br-estados.geojson`) vem do [Natural Earth](https://www.naturalearthdata.com), em domínio público.
