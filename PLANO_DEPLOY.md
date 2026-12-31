# Plano de Instalação — **Arcade Daniel (Cubic Jump)** em `danielcb.curio.ia.br`

> Guia de arquitetura de publicação usando **Docker Compose** + **Cloudflare Tunnel** (sem expor IPs privados, credenciais ou identificadores internos no repositório público).

---

## 1. Arquitetura de Publicação

| Item | Definição |
| :--- | :--- |
| **Serviço Docker Compose** | `arcade-daniel` (`container_name: curio-arcade-daniel`) |
| **Imagem** | Build local (`Dockerfile` baseado em `python:3.12-slim`, zero dependências externas) |
| **Porta Host → Contêiner** | `8097:8080` |
| **Healthcheck Docker** | Verificação HTTP em `http://127.0.0.1:8080/health` a cada 60s |
| **Domínios Públicos** | `https://danielcb.curio.ia.br` e `https://www.danielcb.curio.ia.br` |
| **WebSocket Multiplayer** | `wss://danielcb.curio.ia.br/ws/cubic-jump` (via Cloudflare Tunnel) |
| **Analytics (Privacidade)** | Matomo auto-hospedado em `https://matomo.curio.ia.br` (`idsite = 7`) |
| **Banco de Dados** | Nenhum (sessão no navegador com reset ao fechar / 24h; salas online em memória) |

---

## 2. Etapas Executadas na Instalação

1. **Envio dos arquivos de produção** (`public/`, `servidor/`, `Dockerfile`) para o diretório `arcade-daniel/` no servidor via `scripts/publicar_servidor.sh` (usando `.env.deploy` local, ignorado pelo Git).
2. **Registro no `docker-compose.yml`** com `ports: ["8097:8080"]`, `restart: unless-stopped` e `healthcheck` em `/health`, subindo apenas este serviço (`docker compose up -d --build arcade-daniel`).
3. **Configuração do Cloudflare Tunnel & DNS:** criação das rotas CNAME (`danielcb.curio.ia.br` e `www.danielcb.curio.ia.br`) apontando para `http://localhost:8097`, validação com `cloudflared tunnel ingress validate` e recarga do serviço.
4. **Observabilidade e Documentação:** inclusão no painel interno do servidor, registro do site no Matomo (`idsite = 7`) e atualização da documentação operacional privada no servidor.
5. **Validação em Produção:** testes ao vivo de HTTPS (`/` e `/cubic-jump/`), PWA (`manifest.webmanifest` e `sw.js`) e multiplayer real via `wss://danielcb.curio.ia.br/ws/cubic-jump`.
