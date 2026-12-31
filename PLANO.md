# Plano do Projeto — **Cubic Jump** (Arcade Daniel)

## 1. Visão Geral
- **Portal:** **Arcade Daniel** (`danielcb.curio.ia.br`) — página inicial que reúne os jogos criados pelo Daniel, começando com o **Cubic Jump** como primeiro ícone/jogo.
- **Jogo:** **Cubic Jump** (`/cubic-jump/`), jogo 2D de corrida automática (*auto-runner*) em pixel art com estética **Bauhaus**, jogável no navegador (PC e celular) e instalável como **Webapp (PWA)**.
- **Foco didático:** código modular em JavaScript puro, bem organizado e comentado em português, com um arquivo `configuracoes.js` fácil de editar para experimentar novas velocidades, cores, preços e desafios.

---

## 2. Regras do Jogo
1. **Personagens e Cores (Estilo Bauhaus):**
   - Cubos com rosto minimalista (olhos horizontais acima da boca), inspirados nos desenhos em `imagens iniciais/`.
   - Cores disponíveis: **Vermelho** (padrão, sempre gratuito), **Amarelo** (5 moedas), **Verde** (10 moedas) e **Azul** (15 moedas).
   - Compra/troca disponível entre fases (ponto de parada). Comprar uma cor paga desconta as moedas; voltar depois a uma cor paga exige pagar novamente (Vermelho é sempre 0 moedas).
2. **Movimento e Controles:**
   - **Corrida automática** para frente (a personagem fica na região central e o cenário/obstáculos se movem).
   - **Pular:** `↑` ou `W` no PC; botão **PULAR** ou arrastar para cima no celular.
   - **Agachar:** `↓` ou `S` no PC; botão **AGACHAR** ou arrastar para baixo no celular.
3. **Obstáculos (3 alturas: chão, meio flutuante, alto flutuante):**
   - **Pedra (Quadrado cinza/grafite):** bater de frente joga a personagem para trás (*knockback*), fazendo perder tempo/progresso na fase. Pular por cima permite usar o topo da pedra como plataforma contínua (sem parar, mantendo o avanço automático).
   - **Fogo (Triângulo flamejante animado):** encostar tira 1 vida (com breve invencibilidade ao piscar).
4. **Vidas, Moedas e Persistência:**
   - Começa com **3 vidas** (máximo de **3 vidas** — corações raros no mapa recuperam vidas perdidas até o teto de 3).
   - **Moedas raras** espalhadas apenas durante as fases (**máximo de 7 moedas por fase**).
   - **Game Over (1P):** ao perder as 3 vidas, o jogo acaba; clicar em **Recomeçar** volta à **Fase 1**, mantendo moedas e cor atual.
   - **Sessão:** mantém tudo enquanto o navegador/aba estiver aberto (ex.: pausas entre fases), mas recomeça do zero ao **fechar o navegador** ou após **24 horas**.
5. **10 Fases e Telas:**
   - **10 fases** (~25 a 40 segundos cada), ficando progressivamente mais rápidas e mudando o clima/paleta Bauhaus do fundo em paralaxe.
   - **Tela comemorativa entre fases** com pausa (só inicia a próxima fase ao clicar) e acesso à loja de cores.
   - **Tela final especial (após Fase 10)** com todas as **4 personagens** parabenizando o jogador.

---

## 3. Modo Online para 2 Jogadores
- **Modos:** Jogar Sozinho (1P), Partida Aleatória (sorteio online) e Sala Privada (link de convite).
- **Apelido opcional:** até 10 caracteres (pode deixar em branco).
- **Disputa:** os dois correm ao mesmo tempo no mesmo mapa determinístico. O jogador vê seu cubo em primeiro plano e o adversário um pouco mais atrás e menor, ambos com linha marcadora colorida abaixo da personagem e barra de progresso no topo.
- **Pontuação:** quem chegar primeiro ganha 1 ponto na fase. Se um jogador perder as 3 vidas, o adversário vence a fase e ganha o ponto imediatamente.
- **Transição sincronizada:** ambos avançam juntos para a próxima fase (com 3 vidas restauradas); cada um clica quando estiver pronto, com aviso quando o adversário já está esperando. Ao final das 10 fases, vence quem tiver mais pontos.

---

## 4. Etapas de Execução
1. **Etapa 1 — Estrutura & Pixel Art:** pastas do projeto, sprites pixel art inspirados nos desenhos e capa com profundidade 3D.
2. **Etapa 2 — Motor do Jogo (1P):** física, corrida automática, pulo/agachamento, pedra/fogo, 3 alturas, 10 fases determinísticas e fundos Bauhaus com paralaxe e clima dinâmico.
3. **Etapa 3 — Moedas, Vidas, Loja & Telas:** coletáveis, tela inicial, pausa/comemoração entre fases com loja, Game Over, tela final com 4 personagens e regra de sessão (fechar/24h).
4. **Etapa 4 — Áudio 8-bit, Mobile & PWA:** sons retrô + música chiptune com mudo, controles touch (2 botões + gestos), manifest PWA, ícones e Service Worker.
5. **Etapa 5 — Multiplayer Online & Portal Arcade Daniel:** servidor Node.js + WebSocket (fila aleatória, convite por link, sync 2P) e página inicial do **Arcade Daniel** com o Cubic Jump como primeiro ícone.
6. **Etapa 6 — Testes & Guia de Deploy (`danielcb.curio.ia.br`):** testes completos (1P, 2P, PWA, sessão) e preparação para publicação no servidor `curio.ia.br`.

---

## 5. Próximos Passos — Instalação no Servidor (`curio.ia.br`)
*(Detalhes gerais em `PLANO_DEPLOY.md`, seguindo a arquitetura Docker Compose + Cloudflare Tunnel)*

7. **Etapa 7 — Envio e Contêiner Docker (`curio-arcade-daniel` na porta `8097`):** enviar para a pasta do projeto no servidor, registrar no `docker-compose.yml` com `healthcheck` e subir sem impactar outros serviços.
8. **Etapa 8 — Cloudflare Tunnel & DNS (`danielcb.curio.ia.br` + `www.`):** criar rotas DNS CNAME no túnel, atualizar a configuração do `cloudflared` em sincronia, validar e recarregar o serviço.
9. **Etapa 9 — Dashboard, Documentação & Validação em Produção:** registrar no painel interno, atualizar a documentação operacional no servidor e testar HTTPS, WebSocket (`wss://`) e PWA ao vivo em `https://danielcb.curio.ia.br`.

