# Olist Insights · Brasil vivo

Painel de BI sobre cerca de 99 mil pedidos reais de um marketplace brasileiro. O Brasil aparece como uma cena 3D, em que cada pedido vira um arco do vendedor até o cliente. As consultas rodam direto no navegador, e uma camada de IA responde perguntas em português.

> Em construção.

## Dados

[Brazilian E-Commerce Public Dataset by Olist](https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce), no Kaggle: pedidos de set/2016 a out/2018. Os CSVs ficam em `data/raw/` e não são versionados. Para rodar o projeto, baixe o zip no Kaggle e extraia nessa pasta. Confira a licença na página da base antes de publicar.

## Estrutura

```
data/raw/          CSVs originais
data/processed/    saídas do pipeline (Parquet)
pipeline/          notebooks, código e testes em Python
web/               front-end (React + Vite + TypeScript)
docs/              números de referência e anotações
```

## Como rodar a exploração

```bash
python -m venv .venv
.venv\Scripts\activate        # no Windows; no Linux/macOS: source .venv/bin/activate
pip install -r pipeline/requirements.txt
jupyter lab pipeline/notebooks/01_exploracao.ipynb
```

## Como rodar o pipeline

```bash
python pipeline/src/modelo.py       # modelo estrela em Parquet (web/public/data/parquet)
python pipeline/src/dados_cena.py   # dados da cena 3D
python -m pytest pipeline/tests     # testes de dados
```

## Como rodar o protótipo da cena 3D

```bash
cd web
npm install
npm run dev
```

## Deploy

O site é publicado no Netlify a partir deste repositório. O `netlify.toml` da raiz já define a pasta (`web`), o build (`npm run build`), a publicação (`dist`) e o redirecionamento das rotas. É só conectar o repositório no Netlify.

## Primeiros números

| Indicador | Valor |
| --- | --- |
| Pedidos | 99.441 (96.470 entregues) |
| Faturamento | R$ 15,4 mi |
| Ticket médio | R$ 159,83 |
| Nota média | 4,16 |
| Entregas fora do prazo | 6,8% |
| Clientes que compraram uma vez só | 97% |
| Clientes que voltam no mês seguinte | menos de 1% |
