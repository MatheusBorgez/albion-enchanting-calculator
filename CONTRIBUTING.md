# Contribuindo

O projeto é um portfólio público. Forks são bem-vindos. A licença é MIT. O Albion Online e os dados do jogo pertencem à Sandbox Interactive. Este repositório não é afiliado a ela.

## Segurança das contribuições

Pull request de fork roda o CI com token só de leitura. Nenhum secret do repositório entra nesse job. Workflow disparado por fork não roda sozinho: em Settings → Actions → General, a aprovação de quem mantém precisa estar ligada para colaboradores de fora.

Deploy da API e do Pages só acontece neste repositório (`MatheusBorgez/albion-enchanting-calculator`), na `main`, por quem mantém. O Cloud Run é `workflow_dispatch` no environment `production`. O Pages usa o environment `github-pages`. Não coloque secret de GCP num workflow que rode em `pull_request`.

Vulnerabilidade se reporta em privado. O caminho está no `SECURITY.md`.

## Branches

A `main` é a linha estável. Ela deve ficar protegida no GitHub (Settings → Rules → Rulesets, ou Branch protection rules):

- pull request obrigatório para entrar na `main`
- sem push direto e sem force-push
- o job `check` do workflow CI precisa passar
- aprovações ficam a critério de quem mantém; num projeto pessoal, zero aprovadores ainda impede o push direto

O trabalho acontece numa branch saída da `main`:

- `feat/...` para capacidade nova
- `fix/...` para correção
- `docs/...`, `chore/...` e `ci/...` para o resto

Abra o pull request contra `main`. O template em `.github/PULL_REQUEST_TEMPLATE.md` já vem no corpo. Prefira squash: o título do PR vira o commit da `main`, então o título tem que ser um Conventional Commit.

## Commits

Usamos [Conventional Commits](https://www.conventionalcommits.org/).

```text
<tipo>(<escopo opcional>): <resumo>

[corpo]

[BREAKING CHANGE: o que quebrou]
```

Tipos que mudam a versão: `feat`, `fix`, e qualquer tipo com `!` ou com o rodapé `BREAKING CHANGE`. `docs`, `chore`, `ci`, `test`, `build`, `style` e `refactor` não sobem o número sozinhos. `refactor` e `docs` ainda aparecem no changelog; o restante fica de fora da nota de release.

O CI recusa um PR cujo título ou algum commit fuja desse formato. Dá para conferir na máquina com `npx commitlint --from origin/main --to HEAD`.

## Versão

[SemVer](https://semver.org/lang/pt-BR/), começando em **0.1.0**. Os quatro `package.json` andam juntos. Nada é publicado no npm (`private: true`).

Enquanto for `0.x`, `fix` sobe o patch, `feat` sobe o minor, e uma quebra também sobe o minor. A `1.0.0` não sai de um `BREAKING CHANGE` automático. Quando o cálculo estiver estável, quem mantém coloca `"release-as": "1.0.0"` no `release-please-config.json` por um release e tira esse campo depois.

O [release-please](https://github.com/googleapis/release-please) lê a `main` e abre um pull request `chore: release x.y.z` que atualiza o `CHANGELOG.md`, o manifesto e as versões. O merge desse PR cria a tag `vX.Y.Z` e o GitHub Release. Não edite o changelog de uma versão que o release-please já gerou.

A `0.1.0` já está descrita no changelog. No primeiro push na `main`, o workflow `Release` publica essa tag se ela não existir e abre um PR só para gravar o `bootstrap-sha`. Esse segundo PR precisa ser mergeado. Sem ele, o release-please tentaria versionar de novo o que já é a 0.1.0. Em Settings → Actions → General, ligue "Allow GitHub Actions to create and approve pull requests".

## Issues e labels

Use os templates Bug e Feature. As labels sugeridas estão em `.github/labels.yml`. Elas não são criadas no fork sozinhas: Actions → **Sync labels** → Run workflow. O workflow não apaga labels que você tenha criado à parte.

Sugestão: `bug`, `enhancement`, `documentation`, `good first issue`, `help wanted`, `question`, `dependencies`, `ci`, `duplicate`, `wontfix`, mais `autorelease: pending` e `autorelease: tagged`, que o release-please usa.

## Código

1. Mantenha a mudança pequena.
2. Rode `npm run lint`, `npm run typecheck` e `npm test`.
3. Não commite `.env`, credencial de GCP nem o dump completo do jogo. O subconjunto de receitas fica em `packages/core/src/data/catalog.json`.
4. Se uma taxa ou uma receita mudar no jogo, cite a fonte no comentário e no README. Para refrescar o catálogo, baixe o `items.json` e o `formatted/items.json` do [ao-data/ao-bin-dumps](https://github.com/ao-data/ao-bin-dumps) e rode `python3 scripts/extract-catalog.py`.
