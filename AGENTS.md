# AGENTS.md — Guia de Contexto para IAs e Desenvolvedores

Este arquivo resume tudo o que uma IA ou desenvolvedor precisa saber ao abrir o repositório **`cubic-jump`** em qualquer computador para continuar o desenvolvimento sem perder contexto.

---

## 1. Contexto do Projeto
- **Criador:** Daniel (9 anos), aprendendo a programar, autor de todos os desenhos originais em `imagens iniciais/`.
- **Princípio didático:** manter o código em **JavaScript modular puro (ES Modules)** e **Python 3 padrão (zero dependências externas)**, sempre organizado e **comentado em português**, preservando `public/cubic-jump/js/configuracoes.js`, `scripts/gerar_pixelart.py` e `public/jogos.js` fáceis de ler e editar por uma criança.
- **Portal e Jogo:**
  - Portal **Arcade Daniel** (`public/index.html`, `public/jogos.js`) servido em `https://danielcb.curio.ia.br/`.
  - Jogo **Cubic Jump** (`public/cubic-jump/`) servido em `https://danielcb.curio.ia.br/cubic-jump/` (Webapp/PWA instalável no celular).

---

## 2. Regras do Jogo (Não Quebrar Sem Pedido Explícito)
1. **Estética:** Pixel art inspirada nos desenhos em `imagens iniciais/`, paleta **Bauhaus** (Vermelho, Amarelo, Verde, Azul), olhos horizontais `- -` sempre acima da boca `_`, capa em pixel art com profundidade (`public/cubic-jump/assets/capa.jpg`).
2. **Movimento e Controles:**
   - Corrida automática (*auto-runner*); a personagem fica sempre na região central enquanto o cenário desliza em paralaxe.
   - PC: `↑`/`W`/`Espaço` (pular, com **pulo duplo** no ar — máximo 2 pulos seguidos), `↓`/`S` (agachar). Celular: 2 botões grandes na tela + gestos de arrastar para cima (pular / pulo duplo) e para baixo (agachar).
3. **Obstáculos (3 alturas: chão, médio flutuante, alto flutuante):**
   - **Pedra (quadrado):** batida frontal joga a personagem para trás (*knockback*) e tira **1 moeda** (ou **1 vida** com breve invencibilidade se estiver com 0 moedas); por cima funciona como plataforma contínua (sem parar).
   - **Fogo (triângulo flamejante):** encostar tira 1 vida (com breve invencibilidade ao piscar).
4. **Vidas, Moedas, Loja e Sessão:**
   - Começa com **3 vidas**; **máximo sempre 3 vidas** (corações no mapa são raros e só recuperam vidas perdidas).
   - **Moedas raras** espalhadas apenas durante as fases (**máximo 7 moedas por fase**).
   - **Loja entre fases (ponto de parada):** Vermelho = `0` (sempre gratuito), Amarelo = `5`, Verde = `10`, Azul = `15`. Comprar uma cor paga gasta as moedas; voltar depois a uma cor paga exige pagar novamente.
   - **Game Over (1P):** ao clicar em Recomeçar, volta à **Fase 1** mantendo moedas e cor atual.
   - **Sessão (`sessionStorage`):** mantém progresso em pausas, mas zera ao **fechar o navegador** ou após **24 horas**.
5. **10 Fases & Telas:**
   - 10 fases (~26–38s cada), velocidade crescente e clima/paleta Bauhaus dinâmico por fase, com contagem regressiva `3, 2, 1, VAI!` antes da largada.
   - Tela comemorativa entre cada fase (pausada até clicar); tela final especial após a Fase 10 com **todas as 4 personagens** parabenizando.
6. **Multiplayer Online (2 Jogadores — WebSocket `/ws/cubic-jump`):**
   - Modos: **Sozinho (1P)**, **Online Aleatório (sorteio)**, **2P contra Bot (`RoboCubo`)** (acessível no menu inicial e também na tela de espera online) e **Sala Privada** (por link `?sala=CODIGO` ou digitando o código da sala no menu inicial).
   - Apelido opcional (até **10 caracteres**, pode ficar em branco).
   - Mesmo mapa determinístico por `semente`; adversário corre no mesmo chão e escala do jogador local, sempre desenhado atrás do jogador local, ambos com linha marcadora colorida abaixo (com leve separação visual quando empatados no 2P online).
   - Moedas e corações (vidas) são **compartilhados** na partida 2P: quem pegar primeiro fica com o item e ele some imediatamente para o adversário.
   - **Competitividade 2P:**
     - **Variação de velocidade de 5 em 5 segundos:** alterna entre os dois jogadores quem recebe `+6%` de velocidade, desligando automaticamente nos últimos **10% da fase** (*Reta Final* justa).
     - **Turbo de alcance 2P:** quando um jogador fica muito atrás do adversário (online ou contra Bot), sua velocidade aumenta progressivamente (`+8%` até `+22%`) até alcançá-lo.
     - **Bot (`RoboCubo`):** mantém distância um pouco atrás quando empatados (sem ficar grudado), e em caso de empate na linha de chegada a vitória é do jogador.
   - Quem chega primeiro ganha `1` ponto; se um jogador perder as 3 vidas na fase, o adversário vence a fase imediatamente e ganha o ponto.
   - Ambos avançam juntos entre fases, com aviso visual quando o adversário já está pronto esperando.
7. **Telemetria (Matomo):**
   - `public/matomo.js` envia pageviews e eventos anônimos para `https://matomo.curio.ia.br/` (`idsite = 7`), **somente fora de `localhost`/`127.0.0.1`** e sem jamais enviar apelidos ou dados pessoais.
   - `public/cubic-jump/sw.js` não deve interceptar origens externas nem `/ws/`.

---

## 3. Comandos Essenciais

```bash
# Rodar localmente (porta 8080)
python3 servidor/servidor.py

# Rodar bateria completa de testes (HTTP, PWA, sprites e 2P WebSocket real)
python3 scripts/testar_sistema.py

# Regerar sprites PNG caso edite scripts/gerar_pixelart.py
python3 scripts/gerar_pixelart.py

# Publicar nova versão no servidor (requer .env.deploy configurado localmente)
./scripts/publicar_servidor.sh
```

---

## 4. Arquitetura de Produção
- **Configuração de deploy:** definida localmente em `.env.deploy` (veja `.env.deploy.example`, nunca versionar IPs privados, credenciais ou senhas no Git!).
- **Contêiner Docker:** serviço `arcade-daniel` (`container_name: curio-arcade-daniel`, porta interna `8080`, exposta no host na porta `8097`). Ao publicar, reconstruir **apenas** este serviço (`docker compose up -d --build arcade-daniel`), sem reiniciar outros serviços do host.
- **Domínio:** `https://danielcb.curio.ia.br` (+ `www.`) publicado via **Cloudflare Tunnel** (`cloudflared`), com HTTPS e `wss://` nativos.
- **Documentação interna do servidor:** ao alterar portas, rotas ou dependências, manter atualizada a documentação operacional privada no próprio servidor.
