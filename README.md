<p align="center">
  <img src="docs/assets/logo.png" alt="Bigorna, martelo, moeda de ouro e seta de lucro" width="160" />
</p>

# Albion enchanting calculator

👉 **[Acessar a calculadora](https://matheusborgez.github.io/albion-enchanting-calculator/)**

[![CI](https://github.com/MatheusBorgez/albion-enchanting-calculator/actions/workflows/ci.yml/badge.svg)](https://github.com/MatheusBorgez/albion-enchanting-calculator/actions/workflows/ci.yml)
[![Pages](https://github.com/MatheusBorgez/albion-enchanting-calculator/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/MatheusBorgez/albion-enchanting-calculator/actions/workflows/deploy-pages.yml)
[![versão](https://img.shields.io/github/v/release/MatheusBorgez/albion-enchanting-calculator)](https://github.com/MatheusBorgez/albion-enchanting-calculator/releases)
[![licença MIT](https://img.shields.io/github/license/MatheusBorgez/albion-enchanting-calculator)](LICENSE)
[![site no ar](https://img.shields.io/badge/site-no_ar-2ea44f)](https://matheusborgez.github.io/albion-enchanting-calculator/)

Calcula o lucro de craft e de encantamento e mostra a melhor cidade para vender. Os preços e o volume do dia vêm do [Albion Online Data Project](https://www.albion-online-data.com/). A API pública está em `https://albion-enchanting-api-rk24fvompa-uc.a.run.app` ([/api/health](https://albion-enchanting-api-rk24fvompa-uc.a.run.app/api/health)).

Não é afiliado à Sandbox Interactive nem ao Albion Online.

## Como usar

1. Abra a [calculadora](https://matheusborgez.github.io/albion-enchanting-calculator/).
2. Os preços saem da API pública. Saúde do serviço: [/api/health](https://albion-enchanting-api-rk24fvompa-uc.a.run.app/api/health).
3. Na sua máquina: `npm ci`, `npm test` e `npm run dev`. O site fica em `http://127.0.0.1:5173` e a API em `http://127.0.0.1:8080`.

[English](#english)

Projeto pessoal de portfólio, público e fácil de forkear, pensado para custar quase nada na GCP: a API escala a zero no Cloud Run e o site é estático no GitHub Pages.

## O que faz

Para um subconjunto de equipamentos (bolsa, capa, armas e armaduras T4, mais a bolsa T5) a API:

- busca o preço atual e o volume diário vendido no [Albion Online Data Project](https://www.albion-online-data.com/);
- compra cada material na cidade com o menor sell order;
- vende o produto na cidade com o maior sell order;
- desconta imposto, taxa de criação da sell order, o custo efetivo dos materiais (com retorno de recursos) e a taxa da estação;
- devolve a lista ordenada por lucro, a margem e o volume do último dia;
- também responde onde o sell order de um item está mais alto.

Encantar consome o item no encantamento atual mais runas (`.0 → .1`), almas (`.1 → .2`) ou relíquias (`.2 → .3`). O produto é o item no nível seguinte. Essas peças não voltam, e a Artifact Foundry não gasta foco.

## Arquitetura

```mermaid
flowchart LR
  subgraph pages [GitHub Pages]
    Web["web/ React + Vite"]
  end
  subgraph run [Cloud Run, escala a zero]
    API["api/ Node + TypeScript"]
    Mem["cache em memória"]
    API --> Mem
  end
  Web -->|HTTPS| API
  API --> Core["packages/core: tipos e lucro"]
  API --> AODP["Albion Online Data Project\nwest / europe / east"]
  Mem --> FS[("Firestore\núltimo preço")]
```

Localmente o `docker compose` sobe a API, o site e um Redis no lugar do Firestore. O driver de cache é uma interface (`memory`, `redis` ou `firestore`) escolhida por `CACHE_DRIVER`. Não há banco de grafos.

| Pasta | Papel |
| --- | --- |
| `packages/core` | Fórmula, cidades, catálogo e testes. Sem I/O. |
| `api` | Serviço HTTP. Alvo de deploy: Cloud Run. |
| `web` | Site estático. Alvo de deploy: GitHub Pages. |

## Fórmula

```text
venda líquida = preço de venda − imposto − taxa de criação da sell order
custo dos materiais = Σ quantidade × preço × (1 − RRR)   para o que volta
                    + Σ quantidade × preço                 para o que não volta
taxa da estação = itemValue × 0,1125 × (prata por 100 de nutrição) / 100
lucro = venda líquida − custo dos materiais − taxa da estação − prata da receita
margem = lucro / custo
```

O preço de venda é o `sell_price_min` da cidade mais cara: o menor sell order que você precisa acompanhar. O material usa o `sell_price_min` da cidade mais barata, como uma compra instantânea, que não paga taxa de buy order. Transporte não entra. Foco não vira prata; ele só aumenta o retorno.

`RRR = bônus / (100 + bônus)`, com o bônus somado antes da divisão.

| Peça | Valor padrão |
| --- | --- |
| Imposto de venda com Premium | 4% |
| Imposto de venda sem Premium | 8% |
| Taxa de criação da sell order | 2,5% para todo mundo |
| Base da cidade real | 18 |
| Especialidade de crafting | +15 |
| Especialidade de refino | +40 |
| Foco | +59 |
| Bônus diário | 0, 10 ou 20, se você informar |
| Nutrição | 0,1125 por ponto de item value |

Exemplos usados nos testes: uma venda de 100.000 fica em 93.500 com Premium e 89.500 sem (2.500 + 4.000 ou 8.000). Cidade real sem especialidade devolve 18/118 ≈ 15,3%. Com especialidade de craft, 33/133 ≈ 24,8%. Com especialidade e foco, 92/192 ≈ 47,9%. Uma broadsword T4 (item value 384) numa estação a 500 de prata por 100 de nutrição custa 216.

Fontes, consultadas em 30 nov 2026:

- Imposto e taxa de criação: [Marketplace](https://wiki.albiononline.com/wiki/Marketplace) e [Margin](https://wiki.albiononline.com/wiki/Margin). A wiki arredonda as duas cobranças para cima. Premium não corta a taxa de 2,5%.
- Retorno de recursos e as especialidades das cidades: [Resource return rate](https://wiki.albiononline.com/wiki/Resource_return_rate). A mesma conta está em [Focus and resource return rate](https://albionoutpost.com/guides/focus-and-resource-return-rate).
- Taxa da estação: [patch Lands Awakened, 24 nov 2021](https://albiononline.com/changelog/LANDS%20AWAKENED%20UPDATE) e o exemplo numérico de [How crafting station fees are calculated](https://albionfreemarket.com/articles/view/how-crafting-station-fees-are-calculated-in-albion-online) (atualizado em 19 set 2026). O arredondamento final é para o inteiro mais próximo.
- Quantidade de runas, almas e relíquias: [Enchanting](https://wiki.albiononline.com/wiki/Enchantment), conferida contra o `upgraderequirements` do dump (2H 384, 1H 288, peito/bolsa 192, elmo/bota/capa/off-hand 96).

As taxas padrão ficam em `packages/core/src/economy.ts`. Dá para trocar na API com as variáveis `SALES_TAX_PREMIUM`, `SALES_TAX_NON_PREMIUM`, `SELL_ORDER_SETUP_FEE`, `NUTRITION_PER_ITEM_VALUE`, `CITY_BASE_BONUS`, `CRAFT_SPEC_BONUS`, `REFINE_SPEC_BONUS` e `FOCUS_BONUS`. A taxa da estação e o bônus diário também são parâmetros do pedido.

O item value do equipamento não vem pronto no dump. Ele é a soma do item value dos materiais da receita daquele encantamento. A broadsword T4 usa 16 barras (16) e 8 couros (16), total 384, o mesmo número do artigo da taxa.

## Como rodar localmente

Requer Node.js 22.

```bash
npm ci
npm test
npm run dev
```

A API fica em `http://127.0.0.1:8080` e o site em `http://127.0.0.1:5173`. O Vite encaminha `/api` para a API. O cache padrão fora do Docker é memória (`CACHE_DRIVER=memory`).

### Docker

```bash
docker compose up --build
```

- Site: `http://127.0.0.1:8081`
- API: `http://127.0.0.1:8080/api/health`
- Redis: só na rede interna do compose (`redis:6379`). A porta não é publicada no host.

Para apontar a API a um emulador do Firestore em vez do Redis, suba o emulador você mesmo e use `CACHE_DRIVER=firestore` com `FIRESTORE_EMULATOR_HOST=127.0.0.1:8086`. O cliente oficial respeita essa variável. Este repositório não sobe projeto nenhum na GCP.

## Deploy

Os dois deploys só rodam na `main` de `MatheusBorgez/albion-enchanting-calculator`. Fork não publica. Quem dispara é quem mantém o repositório.

### Site no GitHub Pages

O workflow `.github/workflows/deploy-pages.yml` publica `web/dist` em push na `main` (quando o site ou o core mudam) e também por `workflow_dispatch`. O job de publicação usa o environment `github-pages`.

No repositório, em Settings → Pages, a origem precisa ser **GitHub Actions**. Opcional: a variable `API_PUBLIC_URL` com a URL pública do Cloud Run, sem barra no fim. Sem ela, a página abre e a pessoa cola a URL da API no campo do topo. Ela fica salva no navegador.

O `base` do Vite é `/<nome-do-repositorio>/`, que é o caminho de um site de projeto.

### API no Cloud Run

O workflow `.github/workflows/deploy-cloud-run.yml` é **manual** (`workflow_dispatch`) e usa o environment `production`. Ele não roda em push e não cria recurso nenhum sozinho. O primeiro passo falha se a configuração abaixo não existir. Um deploy em andamento segura o próximo (`concurrency` no grupo `cloud-run-production`).

Guarde os secrets no environment `production`, não soltos no repositório.

Secrets:

| Secret | Exemplo |
| --- | --- |
| `GCP_WORKLOAD_IDENTITY_PROVIDER` | `projects/123/locations/global/workloadIdentityPools/github/providers/github` |
| `GCP_SERVICE_ACCOUNT` | `github-deploy@PROJECT_ID.iam.gserviceaccount.com` |

Variables:

| Variable | Uso |
| --- | --- |
| `GCP_PROJECT_ID` | Projeto que já existe. Obrigatória. |
| `GCP_BUILD_SERVICE_ACCOUNT` | Opcional. E-mail da conta que executa o Cloud Build. O padrão é `albion-build@GCP_PROJECT_ID.iam.gserviceaccount.com`. |
| `GCP_RUNTIME_SERVICE_ACCOUNT` | Opcional. E-mail da conta em que o serviço roda. O padrão é `albion-api@GCP_PROJECT_ID.iam.gserviceaccount.com`. |
| `API_PUBLIC_URL` | Só para o build do Pages, depois que o serviço existir. |

Na hora de disparar, dá para informar o nome do serviço (padrão `albion-enchanting-api`) e a região (padrão `us-central1`). O deploy usa `--source`, `--min-instances=0`, `--max-instances=2`, porta 8080, `CACHE_DRIVER=firestore` e `CORS_ORIGIN=https://matheusborgez.github.io`.

O build não usa a conta padrão do Compute Engine. A flag é `--build-service-account projects/PROJECT_ID/serviceAccounts/albion-build@PROJECT_ID.iam.gserviceaccount.com`. A revisão roda como `albion-api`. Sem `--service-account` o deploy tenta a conta padrão do Compute Engine e falha com `iam.serviceaccounts.actAs`.

Antes de rodar, no projeto que você criar por conta própria:

1. Ative Cloud Run, Cloud Build, Artifact Registry e Firestore no modo Native.
2. Crie a conta de runtime `albion-api@PROJECT_ID.iam.gserviceaccount.com` (ou outra, e grave o e-mail em `GCP_RUNTIME_SERVICE_ACCOUNT`). Ela precisa de `roles/datastore.user` e `roles/logging.logWriter`.
3. Crie a conta `albion-build` e dê a ela `roles/run.builder`. É ela que monta a imagem. Sem `--build-service-account` o build usa a conta padrão do Compute Engine.
4. Crie um pool de Workload Identity restrito a este repositório. A conta de deploy precisa de `roles/run.admin` e de `roles/iam.serviceAccountUser` em `albion-build` e em `albion-api`. Sem o actAs na conta de runtime, o deploy falha com `iam.serviceaccounts.actAs`.
5. Publique `firestore.rules` (`allow read, write: if false`). A API usa o Admin SDK com a conta de serviço e não passa por essas regras. Cliente web e mobile ficam sem acesso direto.

Nada disso é feito por este repositório.

## Segurança

- CI de pull request, inclusive de fork, usa token só de leitura e não recebe secret. Em Settings → Actions → General, deixe a aprovação de quem mantém obrigatória para workflow vindo de fork.
- Em produção a API exige `CORS_ORIGIN` (lista separada por vírgula). `*` é recusado. Fora de produção, sem a variável, só origens de localhost são aceitas. O compose define `http://localhost:8081` e `http://127.0.0.1:8081`.
- `/api/prices` só aceita id do catálogo (e `@1` a `@4` quando o item tem encantamento), no máximo 20, e a região `west`, `europe` ou `east`.
- Cada IP tem um limite em memória (padrão 60 pedidos por minuto; `/api/health` fica de fora). No Cloud Run o `trust proxy` é de 1 hop, o que o proxy acrescenta no `X-Forwarded-For`.
- Erro de upstream volta genérico. O corpo da resposta do Data Project fica só no log.
- O site no compose sobe com `nginxinc/nginx-unprivileged` na porta 8080, sem root.
- Reporte de vulnerabilidade: `SECURITY.md`, pelo aviso privado do GitHub.

## Como forkear

1. Faça o fork. A licença MIT acompanha o código; mantenha o aviso de copyright.
2. `npm ci && npm test && docker compose up --build`.
3. O catálogo é pequeno de propósito. Para refrescar as receitas a partir do dump da comunidade:

```bash
curl -fsSL -o /tmp/items.json \
  https://raw.githubusercontent.com/ao-data/ao-bin-dumps/master/items.json
curl -fsSL -o /tmp/formatted-items.json \
  https://raw.githubusercontent.com/ao-data/ao-bin-dumps/master/formatted/items.json
python3 scripts/extract-catalog.py /tmp/items.json /tmp/formatted-items.json
```

4. Ative Pages no fork se quiser o site. O workflow de Cloud Run continua manual e não cria projeto.
5. Seja gentil com o Data Project: o cache padrão segura o preço por 5 minutos (`CACHE_TTL_SECONDS`) e os pedidos vão em lote, com gzip.

## Dados

- Preços e volume: [Albion Online Data Project](https://www.albion-online-data.com/), hosts `west`, `europe` e `east`. Preço atual em `/api/v2/stats/prices/{ids}.json`. Histórico diário (`time-scale=24`, campo `item_count`) em `/api/v2/stats/history/{ids}.json`. Documentação em cada host, por exemplo [west/api](https://west.albion-online-data.com/api). O projeto é mantido por voluntários; um preço só é tão novo quanto a última vez que alguém com o client abriu aquele mercado.
- Receitas, item value, foco e nomes: [ao-data/ao-bin-dumps](https://github.com/ao-data/ao-bin-dumps), arquivos `items.json` e `formatted/items.json`. O snapshot deste repositório foi extraído em 2026-11-30. Ids de mercado: `T4_BAG@1` para equipamento, `T4_CLOTH_LEVEL1@1` para recurso refinado encantado.

## Fora desta fatia

Transporte, Black Market, taxa de distância do Smuggler, qualidade acima de Normal, refino, artefatos, o preço de oportunidade do foco e a lista completa de itens. A interface de cache e a fórmula já cabem esses passos sem trocar o modelo.

## Versões

A versão atual é **<!-- x-release-please-version -->0.1.2** ([SemVer](https://semver.org/lang/pt-BR/)). O histórico fica no `CHANGELOG.md`. Commits na `main` seguem [Conventional Commits](https://www.conventionalcommits.org/). O workflow `Release` usa o [release-please](https://github.com/googleapis/release-please) para abrir o PR da próxima versão, criar a tag `vX.Y.Z` e o GitHub Release. Não há publicação no npm.

Enquanto for `0.x`: `fix` sobe o patch, `feat` sobe o minor, e uma quebra também sobe o minor. A `1.0.0` é explícita. O detalhe do bootstrap da 0.1.0, da proteção da `main` e das labels está no `CONTRIBUTING.md`.

## English

Live app: https://matheusborgez.github.io/albion-enchanting-calculator/. Public API: https://albion-enchanting-api-rk24fvompa-uc.a.run.app (`/api/health`). Personal, public, fork-friendly profit calculator for Albion Online crafting and enchanting. `packages/core` holds the pure formula and the recipe subset. `api/` is a Node service aimed at Cloud Run scale-to-zero. `web/` is a Vite React app aimed at GitHub Pages. Prices come from the Albion Online Data Project; recipes come from ao-bin-dumps. Cache is an interface: memory, Redis, or Firestore. `docker compose up --build` runs the API, the site and Redis on the internal network only. The Cloud Run workflow is manual, limited to this repository's `main`, uses the `production` environment, and builds with the `albion-build` service account instead of the Compute Engine default. Optional variables: `GCP_BUILD_SERVICE_ACCOUNT` and `GCP_RUNTIME_SERVICE_ACCOUNT`. `firestore.rules` denies all client access; the API uses the server service account. Fork pull requests run CI with a read-only token and no secrets. Version <!-- x-release-please-version -->0.1.2 follows SemVer and Conventional Commits; release-please opens the next release PR and tags it. See the sections above for the formula, the cited rates, and the required GitHub secrets. Report vulnerabilities privately, as described in `SECURITY.md`.
