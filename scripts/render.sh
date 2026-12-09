#!/usr/bin/env bash
# Atalhos para acompanhar o projeto no Render pelo terminal (ou pelo VS Code: Terminal > Executar Tarefa).
#
# Uso:
#   scripts/render.sh logs   [api|site]   -> logs ao vivo
#   scripts/render.sh erros  [api|site]   -> só os erros, ao vivo
#   scripts/render.sh deploys [api|site]  -> últimos deploys (qual commit, se deu certo)
#   scripts/render.sh deploy [api|site]   -> faz um deploy agora do último commit e mostra o build
#   scripts/render.sh testar              -> confere se a API e o site estão respondendo
#
# Antes, uma vez só:  render login   (e, se tiver mais de um workspace, render workspace set)
set -euo pipefail

# Nomes dos serviços no painel do Render (veja render.yaml)
API="Lava-Rapido-Chumbim"
SITE="Lava-Rapido-Chumbim-1"
URL_API="https://lava-rapido-chumbim.onrender.com"
URL_SITE="https://lava-rapido-chumbim-1.onrender.com"

if ! command -v render > /dev/null; then
  echo "Render CLI não encontrado. Instale: https://render.com/docs/cli" >&2
  exit 1
fi

# Descobre o ID (srv-...) do serviço pelo nome, assim ninguém precisa decorar o ID.
id_do_servico() {
  local nome="$1" id
  if ! id=$(render services -o json 2> /dev/null |
    jq -r --arg n "$nome" '[.. | objects | select(.name? == $n and ((.id? // "") | startswith("srv-"))) | .id][0] // empty'); then
    id=""
  fi
  if [[ -z "$id" ]]; then
    echo "Não achei o serviço \"$nome\". Você já rodou 'render login'? O workspace certo está ativo ('render workspace set')?" >&2
    exit 1
  fi
  echo "$id"
}

servico() {
  case "${1:-api}" in
    api) echo "$API" ;;
    site) echo "$SITE" ;;
    *) echo "Use 'api' ou 'site'." >&2; exit 1 ;;
  esac
}

comando="${1:-ajuda}"
alvo="$(servico "${2:-api}")"

case "$comando" in
  logs)
    echo "Logs ao vivo de $alvo (Ctrl+C para parar)…"
    render logs --resources "$(id_do_servico "$alvo")" --tail --start "$(date -u -d "-10 min" +%Y-%m-%dT%H:%M:%SZ)" -o text
    ;;
  erros)
    echo "Erros ao vivo de $alvo (Ctrl+C para parar)…"
    render logs --resources "$(id_do_servico "$alvo")" --tail --start "$(date -u -d "-10 min" +%Y-%m-%dT%H:%M:%SZ)" --level error,critical -o text
    ;;
  deploys)
    render deploys list "$(id_do_servico "$alvo")" -o text
    ;;
  deploy)
    echo "Fazendo deploy de $alvo com o último commit do GitHub…"
    render deploys create "$(id_do_servico "$alvo")" --wait --confirm -o text
    ;;
  testar)
    echo "API:  $(curl -s -m 90 -o /dev/null -w '%{http_code} em %{time_total}s' "$URL_API/api/loja")  ($URL_API/api/loja)"
    echo "Site: $(curl -s -m 90 -o /dev/null -w '%{http_code} em %{time_total}s' "$URL_SITE/")  ($URL_SITE)"
    echo "(200 = no ar. Se demorar ~1 min, o plano grátis estava 'dormindo'.)"
    ;;
  *)
    sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//'
    ;;
esac
