"""Monta o modelo estrela da base Olist em Parquet, pronto para o DuckDB-WASM do front.

Saídas em web/public/data/parquet/:
  fato_pedidos, fato_itens, fato_pagamentos, dim_clientes, dim_vendedores, dim_produtos, coorte
E em data/processed/ (não vai para o navegador):
  avaliacoes (com os comentários, para a classificação por IA)

As chaves são inteiras (_sk) no lugar dos ids de 32 caracteres, o que deixa os arquivos bem menores.
As regras de negócio seguem o glossário do CLAUDE.md.

Uso: python pipeline/src/modelo.py
"""
from pathlib import Path

import numpy as np
import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq

RAIZ = Path(__file__).resolve().parents[2]
RAW = RAIZ / "data" / "raw"
WEB = RAIZ / "web" / "public" / "data" / "parquet"
PROCESSADO = RAIZ / "data" / "processed"

REGIAO = {
    **{uf: "Sudeste" for uf in ["SP", "RJ", "MG", "ES"]},
    **{uf: "Sul" for uf in ["PR", "SC", "RS"]},
    **{uf: "Nordeste" for uf in ["MA", "PI", "CE", "RN", "PB", "PE", "AL", "SE", "BA"]},
    **{uf: "Centro-Oeste" for uf in ["GO", "MT", "MS", "DF"]},
    **{uf: "Norte" for uf in ["AM", "PA", "AC", "RO", "RR", "AP", "TO"]},
}

ACENTOS = {
    "saude": "saúde", "decoracao": "decoração", "informatica": "informática", "acessorios": "acessórios",
    "domesticas": "domésticas", "moveis": "móveis", "relogios": "relógios", "eletronicos": "eletrônicos",
    "audio": "áudio", "eletrodomesticos": "eletrodomésticos", "construcao": "construção", "seguranca": "segurança",
    "iluminacao": "iluminação", "musica": "música", "bebes": "bebês", "climatizacao": "climatização",
    "escritorio": "escritório", "eletroportateis": "eletroportáteis", "portateis": "portáteis",
    "impressao": "impressão", "tecnicos": "técnicos", "calcados": "calçados", "sinalizacao": "sinalização",
    "industria": "indústria", "comercio": "comércio", "servicos": "serviços", "colchao": "colchão",
    "servico": "serviço", "area": "área", "cafe": "café", "negocios": "negócios",
}

PAGAMENTO = {"credit_card": "cartão de crédito", "boleto": "boleto", "voucher": "voucher",
             "debit_card": "cartão de débito", "not_defined": "não definido"}


def salvar(df, caminho):
    """Parquet enxuto: datas em segundos com delta encoding, dicionário só para textos."""
    df = df.copy()
    for c in df.columns:
        if pd.api.types.is_datetime64_any_dtype(df[c]):
            df[c] = df[c].astype("datetime64[s]")
    tab = pa.Table.from_pandas(df, preserve_index=False)
    textos = [f.name for f in tab.schema if pa.types.is_string(f.type) or pa.types.is_large_string(f.type)]
    delta = {f.name: "DELTA_BINARY_PACKED" for f in tab.schema
             if pa.types.is_timestamp(f.type) or (pa.types.is_integer(f.type) and f.name.endswith("_sk"))}
    pq.write_table(tab, caminho, compression="zstd", compression_level=9,
                   use_dictionary=textos or False, column_encoding=delta)


def rotulo_categoria(cat):
    if pd.isna(cat):
        return "sem categoria"
    palavras = [p for p in str(cat).split("_") if p != "2"]
    return " ".join(ACENTOS.get(p, p) for p in palavras)


def chaves(valores):
    """Id original → chave inteira estável (ordem alfabética dos ids)."""
    return pd.Series(np.arange(1, len(u := np.sort(pd.unique(valores))) + 1, dtype="int32"), index=u)


def ler():
    datas = ["order_purchase_timestamp", "order_approved_at", "order_delivered_carrier_date",
             "order_delivered_customer_date", "order_estimated_delivery_date"]
    return {
        "orders": pd.read_csv(RAW / "olist_orders_dataset.csv", parse_dates=datas),
        "items": pd.read_csv(RAW / "olist_order_items_dataset.csv"),
        "payments": pd.read_csv(RAW / "olist_order_payments_dataset.csv"),
        "reviews": pd.read_csv(RAW / "olist_order_reviews_dataset.csv",
                               parse_dates=["review_creation_date", "review_answer_timestamp"]),
        "customers": pd.read_csv(RAW / "olist_customers_dataset.csv"),
        "sellers": pd.read_csv(RAW / "olist_sellers_dataset.csv"),
        "products": pd.read_csv(RAW / "olist_products_dataset.csv"),
        "geo": pd.read_csv(RAW / "olist_geolocation_dataset.csv"),
    }


def coordenadas(geo):
    dentro = geo.geolocation_lat.between(-34, 6) & geo.geolocation_lng.between(-74, -34)
    return (geo[dentro].groupby("geolocation_zip_code_prefix")[["geolocation_lng", "geolocation_lat"]].mean()
            .rename(columns={"geolocation_lng": "lon", "geolocation_lat": "lat"}).astype("float32"))


def fato_pedidos(d, sk_pedido, sk_cliente):
    o = d["orders"].merge(d["customers"], on="customer_id", how="left")
    valido = o.order_status.eq("delivered") & o.order_delivered_customer_date.notna()
    atraso_dias = (o.order_delivered_customer_date.dt.normalize() - o.order_estimated_delivery_date).dt.days
    valor = d["items"].groupby("order_id").agg(valor_produtos=("price", "sum"), valor_frete=("freight_value", "sum"),
                                               itens=("order_item_id", "count"))
    nota = (d["reviews"].sort_values("review_answer_timestamp").drop_duplicates("order_id", keep="last")
            .set_index("order_id").review_score)
    f = pd.DataFrame({
        "pedido_sk": o.order_id.map(sk_pedido).astype("int32"),
        "cliente_sk": o.customer_unique_id.map(sk_cliente).astype("int32"),
        "status": o.order_status,
        "valido": valido,
        "data_compra": o.order_purchase_timestamp,
        "data_aprovacao": o.order_approved_at,
        "data_envio": o.order_delivered_carrier_date,
        "data_entrega": o.order_delivered_customer_date,
        "data_prometida": o.order_estimated_delivery_date,
        "dias_entrega": ((o.order_delivered_customer_date - o.order_purchase_timestamp).dt.total_seconds() / 86400).astype("float32"),
        "dias_atraso": atraso_dias.where(valido).astype("Int16"),
        "atrasado": (atraso_dias > 0).where(valido).astype("boolean"),
        "nota": o.order_id.map(nota).astype("Int8"),
        "uf_cliente": o.customer_state,
        "regiao_cliente": o.customer_state.map(REGIAO),
    })
    f = f.join(o[["order_id"]].join(valor, on="order_id").drop(columns="order_id").astype(
        {"valor_produtos": "float32", "valor_frete": "float32", "itens": "Int16"}))
    f["valor_total"] = (f.valor_produtos + f.valor_frete).astype("float32")
    return f.sort_values("data_compra").reset_index(drop=True)


def segmentar_rfm(fp):
    """RFM sobre os pedidos válidos. R e M em quintis (5 = melhor); F separa quem comprou mais de uma vez."""
    v = fp[fp.valido]
    ref = v.data_compra.max().normalize() + pd.Timedelta(days=1)
    c = v.groupby("cliente_sk").agg(ultima=("data_compra", "max"), primeira=("data_compra", "min"),
                                    frequencia=("pedido_sk", "count"), valor=("valor_total", "sum"))
    c["recencia_dias"] = (ref - c.ultima).dt.days.astype("int16")
    c["r"] = pd.qcut(c.recencia_dias.rank(method="first"), 5, labels=[5, 4, 3, 2, 1]).astype("int8")
    c["m"] = pd.qcut(c.valor.rank(method="first"), 5, labels=[1, 2, 3, 4, 5]).astype("int8")
    recorrente = c.frequencia >= 2
    c["segmento"] = np.select(
        [recorrente & (c.r >= 4), recorrente, c.r == 5, (c.r >= 3) & (c.m >= 4), (c.r <= 2) & (c.m >= 4), c.r <= 2],
        ["Campeões", "Leais", "Novos", "Promissores", "Em risco", "Hibernando"], default="Ocasionais")
    return c


def coorte(fp):
    v = fp[fp.valido][["cliente_sk", "data_compra"]].copy()
    v["mes"] = v.data_compra.dt.to_period("M")
    v["safra"] = v.groupby("cliente_sk").mes.transform("min")
    v["offset"] = (v.mes - v.safra).apply(lambda x: x.n).astype("int16")
    t = v.groupby(["safra", "offset"]).cliente_sk.nunique().rename("clientes").reset_index()
    base = t[t.offset.eq(0)].set_index("safra").clientes
    t["pct"] = (t.clientes / t.safra.map(base) * 100).astype("float32")
    t["safra"] = t.safra.astype(str)
    return t.rename(columns={"offset": "mes"})


def main():
    WEB.mkdir(parents=True, exist_ok=True)
    PROCESSADO.mkdir(parents=True, exist_ok=True)
    d = ler()
    geo = coordenadas(d["geo"])
    sk_pedido = chaves(d["orders"].order_id)
    sk_cliente = chaves(d["customers"].customer_unique_id)
    sk_vendedor = chaves(d["sellers"].seller_id)
    sk_produto = chaves(d["products"].product_id)

    fp = fato_pedidos(d, sk_pedido, sk_cliente)

    it = d["items"]
    fi = pd.DataFrame({
        "pedido_sk": it.order_id.map(sk_pedido).astype("int32"),
        "item": it.order_item_id.astype("int8"),
        "produto_sk": it.product_id.map(sk_produto).astype("int32"),
        "vendedor_sk": it.seller_id.map(sk_vendedor).astype("int32"),
        "preco": it.price.astype("float32"),
        "frete": it.freight_value.astype("float32"),
    })

    pg = d["payments"]
    fpg = pd.DataFrame({
        "pedido_sk": pg.order_id.map(sk_pedido).astype("int32"),
        "sequencia": pg.payment_sequential.astype("int8"),
        "tipo": pg.payment_type.map(PAGAMENTO),
        "parcelas": pg.payment_installments.astype("int8"),
        "valor": pg.payment_value.astype("float32"),
    })

    # Cliente: o endereço do pedido mais recente vale para a dimensão.
    cli = (d["orders"][["customer_id", "order_purchase_timestamp"]].merge(d["customers"], on="customer_id")
           .sort_values("order_purchase_timestamp").drop_duplicates("customer_unique_id", keep="last"))
    dc = pd.DataFrame({
        "cliente_sk": cli.customer_unique_id.map(sk_cliente).astype("int32").values,
        "cep_prefixo": cli.customer_zip_code_prefix.astype("int32").values,
        "cidade": cli.customer_city.values,
        "uf": cli.customer_state.values,
        "regiao": cli.customer_state.map(REGIAO).values,
    }).join(geo, on="cep_prefixo")
    rfm = segmentar_rfm(fp)
    dc = dc.merge(rfm[["primeira", "frequencia", "valor", "recencia_dias", "r", "m", "segmento"]]
                  .rename(columns={"primeira": "primeira_compra", "valor": "valor_total"}),
                  left_on="cliente_sk", right_index=True, how="left").sort_values("cliente_sk")
    dc["frequencia"] = dc.frequencia.fillna(0).astype("int16")
    dc["valor_total"] = dc.valor_total.astype("float32")
    dc["segmento"] = dc.segmento.fillna("Sem pedido entregue")

    s = d["sellers"]
    dv = pd.DataFrame({
        "vendedor_sk": s.seller_id.map(sk_vendedor).astype("int32"),
        "cep_prefixo": s.seller_zip_code_prefix.astype("int32"),
        "cidade": s.seller_city,
        "uf": s.seller_state,
        "regiao": s.seller_state.map(REGIAO),
    }).join(geo, on="cep_prefixo").sort_values("vendedor_sk")

    p = d["products"]
    dp = pd.DataFrame({
        "produto_sk": p.product_id.map(sk_produto).astype("int32"),
        "categoria": p.product_category_name.fillna("sem_categoria"),
        "categoria_rotulo": p.product_category_name.map(rotulo_categoria),
        "peso_g": p.product_weight_g.astype("float32"),
        "volume_cm3": (p.product_length_cm * p.product_height_cm * p.product_width_cm).astype("float32"),
        "fotos": p.product_photos_qty.astype("Int8"),
    }).sort_values("produto_sk")

    rv = d["reviews"]
    av = pd.DataFrame({
        "pedido_sk": rv.order_id.map(sk_pedido).astype("int32"),
        "nota": rv.review_score.astype("int8"),
        "titulo": rv.review_comment_title,
        "comentario": rv.review_comment_message,
        "data_criacao": rv.review_creation_date,
        "data_resposta": rv.review_answer_timestamp,
    })

    tabelas = {"fato_pedidos": fp, "fato_itens": fi, "fato_pagamentos": fpg, "dim_clientes": dc,
               "dim_vendedores": dv, "dim_produtos": dp, "coorte": coorte(fp)}
    for nome, df in tabelas.items():
        salvar(df, WEB / f"{nome}.parquet")
    salvar(av, PROCESSADO / "avaliacoes.parquet")
    for nome in tabelas:
        tam = (WEB / f"{nome}.parquet").stat().st_size / 1024
        print(f"{nome:16s} {len(tabelas[nome]):>8,} linhas  {tam:8,.0f} KB")


if __name__ == "__main__":
    main()
