"""Gera os dados da cena 3D (web/public/data) a partir dos CSVs da Olist.

Saídas:
- estados.json: métricas por UF do cliente (pedidos, % atraso, prazo, nota, frete).
- semanas.json: pedidos e % de atraso por semana, para a linha do tempo.
- arcos_prazo.bin / arcos_atraso.bin: um envio por linha, Float32 em sequência
  [lon_vendedor, lat_vendedor, lon_cliente, lat_cliente, dia], ordenado por dia.
- arcos.json: metadados dos arquivos binários.

Uso: python pipeline/src/dados_cena.py
"""
from pathlib import Path
import json

import numpy as np
import pandas as pd

RAIZ = Path(__file__).resolve().parents[2]
RAW = RAIZ / "data" / "raw"
SAIDA = RAIZ / "web" / "public" / "data"
INICIO = pd.Timestamp("2016-09-01")


def carregar():
    datas = ["order_purchase_timestamp", "order_delivered_customer_date", "order_estimated_delivery_date"]
    orders = pd.read_csv(RAW / "olist_orders_dataset.csv",
                         usecols=["order_id", "customer_id", "order_status", *datas], parse_dates=datas)
    items = pd.read_csv(RAW / "olist_order_items_dataset.csv",
                        usecols=["order_id", "seller_id", "price", "freight_value"])
    customers = pd.read_csv(RAW / "olist_customers_dataset.csv",
                            usecols=["customer_id", "customer_zip_code_prefix", "customer_state"])
    sellers = pd.read_csv(RAW / "olist_sellers_dataset.csv",
                          usecols=["seller_id", "seller_zip_code_prefix", "seller_state"])
    reviews = pd.read_csv(RAW / "olist_order_reviews_dataset.csv",
                          usecols=["order_id", "review_score", "review_answer_timestamp"],
                          parse_dates=["review_answer_timestamp"])
    geo = pd.read_csv(RAW / "olist_geolocation_dataset.csv",
                      usecols=["geolocation_zip_code_prefix", "geolocation_lat", "geolocation_lng"])
    return orders, items, customers, sellers, reviews, geo


def pedidos_validos(orders):
    """Glossário: pedido válido = entregue e com data de entrega; atraso comparado por dia."""
    v = orders[orders.order_status.eq("delivered")].dropna(subset=["order_delivered_customer_date"]).copy()
    v["atrasado"] = v.order_delivered_customer_date.dt.normalize() > v.order_estimated_delivery_date
    v["dias_entrega"] = (v.order_delivered_customer_date - v.order_purchase_timestamp).dt.total_seconds() / 86400
    return v


def coordenadas_por_cep(geo):
    dentro = geo.geolocation_lat.between(-34, 6) & geo.geolocation_lng.between(-74, -34)
    return geo[dentro].groupby("geolocation_zip_code_prefix")[["geolocation_lng", "geolocation_lat"]].mean()


def metricas_estados(base):
    uf = base.groupby("customer_state").agg(
        pedidos=("order_id", "count"), pct_atraso=("atrasado", "mean"), prazo_medio=("dias_entrega", "mean"),
        nota_media=("review_score", "mean"), frete_medio=("frete", "mean"), faturamento=("total", "sum"))
    uf["pct_atraso"] *= 100
    uf["share_pedidos"] = uf.pedidos / uf.pedidos.sum() * 100
    return [{"uf": k, **{c: round(float(v), 3) for c, v in linha.items()}} for k, linha in uf.iterrows()]


def semanas(base):
    s = base.set_index("order_purchase_timestamp").resample("W-MON", label="left", closed="left")
    df = pd.DataFrame({"pedidos": s.order_id.count(), "pct_atraso": s.atrasado.mean() * 100}).fillna(0)
    return [{"semana": f"{d:%Y-%m-%d}", "pedidos": int(r.pedidos), "pct_atraso": round(float(r.pct_atraso), 2)}
            for d, r in df.iterrows()]


def arcos(base, items, sellers, coords):
    envios = (items[["order_id", "seller_id"]].drop_duplicates()
              .merge(base[["order_id", "order_purchase_timestamp", "atrasado", "customer_zip_code_prefix"]], on="order_id")
              .merge(sellers[["seller_id", "seller_zip_code_prefix"]], on="seller_id"))
    envios = (envios.merge(coords, left_on="seller_zip_code_prefix", right_index=True)
                    .rename(columns={"geolocation_lng": "lon_v", "geolocation_lat": "lat_v"})
                    .merge(coords, left_on="customer_zip_code_prefix", right_index=True)
                    .rename(columns={"geolocation_lng": "lon_c", "geolocation_lat": "lat_c"}))
    envios["dia"] = (envios.order_purchase_timestamp - INICIO).dt.total_seconds() / 86400
    envios = envios.sort_values("dia")
    meta = {"inicio": f"{INICIO:%Y-%m-%d}", "campos": ["lon_vendedor", "lat_vendedor", "lon_cliente", "lat_cliente", "dia"],
            "dia_max": round(float(envios.dia.max()), 2)}
    for nome, filtro in (("prazo", ~envios.atrasado), ("atraso", envios.atrasado)):
        bloco = envios.loc[filtro, ["lon_v", "lat_v", "lon_c", "lat_c", "dia"]].to_numpy(dtype=np.float32)
        (SAIDA / f"arcos_{nome}.bin").write_bytes(bloco.tobytes())
        meta[nome] = {"arquivo": f"arcos_{nome}.bin", "quantidade": int(len(bloco))}
    return meta


def main():
    SAIDA.mkdir(parents=True, exist_ok=True)
    orders, items, customers, sellers, reviews, geo = carregar()
    valor = items.groupby("order_id").agg(produto=("price", "sum"), frete=("freight_value", "sum"))
    valor["total"] = valor.produto + valor.frete
    nota = reviews.sort_values("review_answer_timestamp").drop_duplicates("order_id", keep="last")[["order_id", "review_score"]]
    base = (pedidos_validos(orders)
            .merge(valor, left_on="order_id", right_index=True, how="left")
            .merge(nota, on="order_id", how="left")
            .merge(customers, on="customer_id", how="left"))
    coords = coordenadas_por_cep(geo)
    (SAIDA / "estados.json").write_text(json.dumps(metricas_estados(base), ensure_ascii=False), encoding="utf-8")
    (SAIDA / "semanas.json").write_text(json.dumps(semanas(base), ensure_ascii=False), encoding="utf-8")
    meta = arcos(base, items, sellers, coords)
    (SAIDA / "arcos.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    total = meta["prazo"]["quantidade"] + meta["atraso"]["quantidade"]
    print(f"{len(base):,} pedidos válidos · {total:,} envios com coordenadas · dados em {SAIDA.relative_to(RAIZ)}")


if __name__ == "__main__":
    main()
