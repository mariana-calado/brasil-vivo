"""Testes de dados do modelo estrela.

Rodam sobre os Parquet gerados por pipeline/src/modelo.py. Os valores esperados
vêm do notebook 01 e servem para pegar regressões quando o pipeline mudar.

Uso: python -m pytest pipeline/tests
"""
from pathlib import Path

import duckdb
import pytest

PASTA = Path(__file__).resolve().parents[2] / "web" / "public" / "data" / "parquet"
TABELAS = ["fato_pedidos", "fato_itens", "fato_pagamentos", "dim_clientes", "dim_vendedores", "dim_produtos", "coorte"]


@pytest.fixture(scope="module")
def db():
    faltando = [t for t in TABELAS if not (PASTA / f"{t}.parquet").exists()]
    if faltando:
        pytest.skip(f"Rode pipeline/src/modelo.py antes. Faltam: {', '.join(faltando)}")
    con = duckdb.connect()
    for t in TABELAS:
        con.execute(f"CREATE VIEW {t} AS SELECT * FROM read_parquet('{(PASTA / f'{t}.parquet').as_posix()}')")
    return con


def um(db, sql):
    return db.execute(sql).fetchone()[0]


# --- totais do glossário ---------------------------------------------------

def test_pedidos(db):
    assert um(db, "SELECT COUNT(*) FROM fato_pedidos") == 99_441
    assert um(db, "SELECT COUNT(*) FROM fato_pedidos WHERE valido") == 96_470


def test_faturamento(db):
    assert um(db, "SELECT SUM(valor_total) FROM fato_pedidos WHERE valido") == pytest.approx(15_418_394.83, abs=50)


def test_ticket_medio(db):
    assert um(db, "SELECT SUM(valor_total) / COUNT(*) FROM fato_pedidos WHERE valido") == pytest.approx(159.83, abs=0.01)


def test_atraso_por_dia(db):
    assert um(db, "SELECT AVG(atrasado::INT) * 100 FROM fato_pedidos WHERE valido") == pytest.approx(6.77, abs=0.01)


def test_atraso_so_em_pedido_valido(db):
    assert um(db, "SELECT COUNT(*) FROM fato_pedidos WHERE NOT valido AND atrasado IS NOT NULL") == 0


def test_nota_media(db):
    assert um(db, "SELECT AVG(nota) FROM fato_pedidos WHERE valido") == pytest.approx(4.16, abs=0.01)


# --- chaves e integridade --------------------------------------------------

@pytest.mark.parametrize("tabela,chave", [
    ("fato_pedidos", "pedido_sk"), ("dim_clientes", "cliente_sk"),
    ("dim_vendedores", "vendedor_sk"), ("dim_produtos", "produto_sk"),
])
def test_chave_unica(db, tabela, chave):
    assert um(db, f"SELECT COUNT(*) - COUNT(DISTINCT {chave}) FROM {tabela}") == 0


def test_item_unico_por_pedido(db):
    assert um(db, "SELECT COUNT(*) FROM (SELECT pedido_sk, item FROM fato_itens GROUP BY 1, 2 HAVING COUNT(*) > 1)") == 0


@pytest.mark.parametrize("fato,chave,dim", [
    ("fato_itens", "pedido_sk", "fato_pedidos"), ("fato_itens", "produto_sk", "dim_produtos"),
    ("fato_itens", "vendedor_sk", "dim_vendedores"), ("fato_pagamentos", "pedido_sk", "fato_pedidos"),
    ("fato_pedidos", "cliente_sk", "dim_clientes"),
])
def test_integridade(db, fato, chave, dim):
    assert um(db, f"SELECT COUNT(*) FROM {fato} f ANTI JOIN {dim} d USING ({chave})") == 0


def test_valor_bate_com_itens(db):
    dif = um(db, """
        SELECT MAX(ABS(p.valor_total - i.soma)) FROM fato_pedidos p
        JOIN (SELECT pedido_sk, SUM(preco + frete) AS soma FROM fato_itens GROUP BY 1) i USING (pedido_sk)""")
    assert dif < 0.05


# --- coordenadas, segmentos e coorte ---------------------------------------

@pytest.mark.parametrize("dim", ["dim_clientes", "dim_vendedores"])
def test_coordenadas_no_brasil(db, dim):
    fora = um(db, f"SELECT COUNT(*) FROM {dim} WHERE lat IS NOT NULL AND (lat NOT BETWEEN -34 AND 6 OR lon NOT BETWEEN -74 AND -34)")
    assert fora == 0


def test_cobertura_de_coordenadas(db):
    assert um(db, "SELECT AVG((lat IS NOT NULL)::INT) FROM dim_clientes") > 0.99


def test_segmentos_conhecidos(db):
    segs = {r[0] for r in db.execute("SELECT DISTINCT segmento FROM dim_clientes").fetchall()}
    assert segs <= {"Campeões", "Leais", "Novos", "Promissores", "Em risco", "Hibernando", "Ocasionais", "Sem pedido entregue"}


def test_recorrentes_sao_3_por_cento(db):
    pct = um(db, "SELECT AVG((frequencia >= 2)::INT) * 100 FROM dim_clientes WHERE frequencia >= 1")
    assert pct == pytest.approx(3.0, abs=0.1)


def test_coorte_comeca_em_100(db):
    assert um(db, "SELECT MIN(pct) FROM coorte WHERE mes = 0") == pytest.approx(100)
    assert um(db, "SELECT MAX(pct) FROM coorte WHERE mes = 0") == pytest.approx(100)
