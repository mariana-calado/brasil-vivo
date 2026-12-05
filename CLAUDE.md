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

## Convenções

- Textos da interface em português do Brasil; valores em R$ com vírgula decimal.
- Os números do protótipo no Figma são ilustrativos. Os valores reais estão em `docs/numeros_reais.json`, gerado pelo notebook `pipeline/notebooks/01_exploracao.ipynb`.
