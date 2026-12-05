# Olist Insights · Brasil vivo

Instruções para qualquer sessão do Claude que trabalhe neste repositório.

## Commits e autoria (regra fixa)

- Nunca colocar o Claude como co-autor. Nada de `Co-Authored-By`, `Claude-Session` ou "Generated with Claude Code" em commits, pull requests ou descrições.
- A única autora dos commits é a Mariana Calado.
- Não fazer commit nem push sem pedido explícito da Mariana.

## O projeto

Painel de BI para portfólio sobre a base pública da Olist: cerca de 99 mil pedidos de set/2016 a out/2018. A interface tem uma cena 3D do Brasil (deck.gl), consultas que rodam no navegador (DuckDB-WASM sobre Parquet) e uma camada de IA, o "Pergunte aos dados".

## Estrutura

```
data/raw/          CSVs originais do Kaggle (não versionar)
data/processed/    saídas do pipeline em Parquet
pipeline/          notebooks/, src/, tests/ e requirements.txt
web/               front-end React + Vite + TypeScript
docs/              números reais (numeros_reais.json) e anotações
```

## Glossário de métricas (fonte da verdade)

| Métrica | Definição |
| --- | --- |
| Pedido válido | status `delivered` e com data de entrega ao cliente preenchida |
| Faturamento | soma de preço + frete dos itens dos pedidos válidos |
| Ticket médio | faturamento ÷ número de pedidos válidos |
| Atraso | data de entrega ao cliente depois da data estimada, comparando só o dia (a estimada não tem horário) |
| Cliente | `customer_unique_id` (o `customer_id` muda a cada pedido) |
| Cliente recorrente | cliente com 2 ou mais pedidos válidos |
| Nota do pedido | se houver mais de uma avaliação, vale a mais recente |

Comparando por dia, o atraso do país é 6,8%. Comparando pelo horário exato, sobe para 8,1%. A definição por dia é a adotada; se mudar, atualize esta tabela, o notebook 01 e o README.

## Modelo de dados

Gerado por `pipeline/src/modelo.py` em `web/public/data/parquet/`. As chaves `_sk` são inteiros no lugar dos ids da Olist.

| Tabela | Grão | Observação |
| --- | --- | --- |
| fato_pedidos | 1 linha por pedido (todos os status) | use `WHERE valido` para as métricas; `atrasado` e `dias_atraso` só existem em pedido válido |
| fato_itens | 1 linha por item do pedido | preço e frete por item |
| fato_pagamentos | 1 linha por pagamento | tipo em português, parcelas e valor |
| dim_clientes | 1 linha por `customer_unique_id` | endereço do pedido mais recente, coordenadas, RFM e segmento |
| dim_vendedores | 1 linha por vendedor | cidade, UF, região e coordenadas |
| dim_produtos | 1 linha por produto | `categoria_rotulo` é o nome legível, com acentos |
| coorte | safra × mês | retenção mensal por safra de primeira compra |

As avaliações com comentário ficam em `data/processed/avaliacoes.parquet` e não vão para o navegador.

## Segmentos de clientes (RFM)

Calculados só com pedidos válidos. A data de referência é o dia seguinte à última compra da base. R (recência) e M (valor) vão de 1 a 5 por quintis, com 5 como o melhor. F é o número de pedidos.

| Segmento | Regra |
| --- | --- |
| Campeões | 2 ou mais pedidos e R ≥ 4 |
| Leais | 2 ou mais pedidos e R ≤ 3 |
| Novos | 1 pedido e R = 5 |
| Promissores | 1 pedido, R entre 3 e 4 e M ≥ 4 |
| Em risco | 1 pedido, R ≤ 2 e M ≥ 4 |
| Hibernando | 1 pedido, R ≤ 2 e M ≤ 3 |
| Ocasionais | o restante |

## Coorte

Safra é o mês da primeira compra válida do cliente; `mes` conta os meses desde a safra; `pct` é a fatia da safra que comprou naquele mês. Ao exibir, use só safras com 100 clientes ou mais: as primeiras safras têm 1 ou 2 clientes e distorcem as médias.

## Testes

`python -m pytest pipeline/tests` confere os totais do glossário, as chaves, a integridade entre fatos e dimensões, as coordenadas e a coorte. Rode depois de qualquer mudança no pipeline.

## Convenções

- Textos da interface em português do Brasil; valores em R$ com vírgula decimal.
- Os números do protótipo no Figma são ilustrativos. Os valores reais estão em `docs/numeros_reais.json`, gerado pelo notebook `pipeline/notebooks/01_exploracao.ipynb`.
