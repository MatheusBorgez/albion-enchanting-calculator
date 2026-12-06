# Changelog

O versionamento segue [SemVer](https://semver.org/lang/pt-BR/). As entradas novas são montadas pelo [release-please](https://github.com/googleapis/release-please) a partir de [Conventional Commits](https://www.conventionalcommits.org/) na `main`.

Enquanto a versão for `0.x`:

- `fix` sobe o patch (`0.1.1`)
- `feat` sobe o minor (`0.2.0`)
- `feat!` ou `BREAKING CHANGE` também sobe o minor, e não abre a `1.0.0`
- a `1.0.0` é uma decisão explícita, com `release-as` no `release-please-config.json`

Os pacotes do monorepo (`albion-enchanting-calculator`, `@albion/core`, `@albion/api`, `@albion/web`) compartilham o mesmo número. Nenhum deles é publicado no npm.

## [0.1.2](https://github.com/MatheusBorgez/albion-enchanting-calculator/compare/v0.1.1...v0.1.2) (2026-12-06)


### Bug Fixes

* endurece CI, API e deploy contra contribuições externas ([#9](https://github.com/MatheusBorgez/albion-enchanting-calculator/issues/9)) ([24205cd](https://github.com/MatheusBorgez/albion-enchanting-calculator/commit/24205cdc43deb853b8f63b4c9e2263c9f27a48f4))

## [0.1.1](https://github.com/MatheusBorgez/albion-enchanting-calculator/compare/v0.1.0...v0.1.1) (2026-12-06)


### Bug Fixes

* **deploy:** rodar API com a service account albion-api ([#3](https://github.com/MatheusBorgez/albion-enchanting-calculator/issues/3)) ([323b14f](https://github.com/MatheusBorgez/albion-enchanting-calculator/commit/323b14f657e8bb1741365ba8da91687f400c7a21))

## [0.1.0] - 2026-11-30

Primeira versão pública da calculadora de lucro de crafting e encantamento.

### Features

- Monorepo TypeScript com `packages/core`, `api/` (Cloud Run) e `web/` (GitHub Pages).
- Fórmula de lucro com imposto, taxa de sell order, retorno de recursos e taxa da estação, com testes.
- Encantamento na Artifact Foundry: o item atual mais runas, almas ou relíquias vira o próximo nível.
- API com ranking de crafts e consulta de onde vender, cache em memória, Redis ou Firestore.
- Catálogo inicial extraído do ao-bin-dumps e preços do Albion Online Data Project.
- `docker compose` com API, site e Redis.
- CI de lint, typecheck, testes e build. Deploy do site no GitHub Pages. Deploy da API no Cloud Run só manual, sem criar recursos na GCP.

### Documentation

- README com arquitetura, fórmula, fontes das taxas e como forkear.
- Templates de issue e de pull request, labels sugeridas e fluxo de release.
