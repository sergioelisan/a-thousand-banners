#!/usr/bin/env bash
# Compila a versão para celular e a publica no GitHub Pages, pelo branch gh-pages.
# O branch guarda só a última publicação: não acumula as músicas a cada versão.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"

# A seção vira a data da publicação, para os jogadores verem o que há de novo.
if grep -q '^## Próxima publicação' ../CHANGELOG.md; then
  echo 'Em CHANGELOG.md, troque o título "Próxima publicação" pela data e a hora de agora antes de publicar.' >&2
  exit 1
fi

npm run build:phone
touch dist-phone/.nojekyll

GIT_INDEX_FILE="$(mktemp -u)"
export GIT_INDEX_FILE
trap 'rm -f "$GIT_INDEX_FILE"' EXIT
git_dir="$(git rev-parse --absolute-git-dir)"
git --git-dir="$git_dir" --work-tree=dist-phone add --all --force .
commit="$(git commit-tree "$(git write-tree)" -m "Versão para celular de $(git rev-parse --short HEAD)")"
git push --force origin "$commit:refs/heads/gh-pages"
