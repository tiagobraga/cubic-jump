#!/usr/bin/env bash
# Script de atualização rápida do Arcade Daniel (Cubic Jump) no servidor
# Configure as variáveis em `.env.deploy` (copie `.env.deploy.example`) ou no ambiente.
# Uso: ./scripts/publicar_servidor.sh
set -euo pipefail

ORIGEM="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

if [[ -f "$ORIGEM/.env.deploy" ]]; then
  # shellcheck disable=SC1091
  source "$ORIGEM/.env.deploy"
fi

if [[ -z "${DEPLOY_HOST:-}" || -z "${DEPLOY_DIR:-}" ]]; then
  echo "❌ Configure DEPLOY_HOST e DEPLOY_DIR em .env.deploy (veja .env.deploy.example)."
  exit 1
fi

DEPLOY_COMPOSE_DIR="${DEPLOY_COMPOSE_DIR:-$(dirname "$DEPLOY_DIR")}"
DESTINO="${DEPLOY_HOST}:${DEPLOY_DIR%/}/"

echo "📦 Enviando public/, servidor/ e Dockerfile para o servidor..."
rsync -avz --delete \
  --include='public/***' \
  --include='servidor/***' \
  --include='Dockerfile' \
  --exclude='*' \
  "$ORIGEM/" "$DESTINO"

echo "🐳 Reconstruindo apenas o contêiner curio-arcade-daniel..."
ssh "$DEPLOY_HOST" "cd '$DEPLOY_COMPOSE_DIR' && docker compose up -d --build arcade-daniel && docker ps --filter name=curio-arcade-daniel"

echo "✅ Publicação concluída! Acesse https://danielcb.curio.ia.br/"
