# web · Brasil vivo

Front-end do painel em React + Vite + TypeScript, com a cena 3D em [deck.gl](https://deck.gl).

Por enquanto é o **protótipo da cena 3D**: estados em relevo holográfico (altura = pedidos, cor = % de entregas fora do prazo), arcos dos 97 mil envios reais filtrados por tempo na GPU, linha do tempo com play e um medidor de FPS para validar o desempenho.

## Rodar

```bash
cd web
npm install
npm run dev
```

Os dados da cena ficam em `public/data/` e são gerados pelo pipeline:

```bash
python pipeline/src/dados_cena.py
```

O contorno dos estados (`public/data/br-estados.geojson`) vem do [Natural Earth](https://www.naturalearthdata.com), em domínio público.
