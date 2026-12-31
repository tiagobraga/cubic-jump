# 🕹️ Cubic Jump — **Arcade Daniel**

Jogo 2D em pixel art no estilo **Bauhaus** criado pelo Daniel (9 anos), com desenhos originais feitos à mão ([imagens iniciais/](imagens%20iniciais/)) transformados em sprites, **10 fases** com velocidade e climas progressivos, loja de cores, áudio 8-bit retrô, modo **online para 2 jogadores** e suporte a **Webapp instalável no celular (PWA)**.

🌐 **Jogue online agora:**
- **Portal Arcade Daniel:** https://danielcb.curio.ia.br/
- **Cubic Jump:** https://danielcb.curio.ia.br/cubic-jump/

---

## ▶️ Como rodar no computador

Não precisa instalar nenhuma biblioteca — usa apenas **Python 3**:

```bash
python3 servidor/servidor.py
```

Depois abra no navegador:
- `http://localhost:8080/` (Portal Arcade Daniel)
- `http://localhost:8080/cubic-jump/` (Cubic Jump)

Para rodar a bateria de testes automatizados (HTTP + PWA + WebSocket multiplayer 2P):

```bash
python3 scripts/testar_sistema.py
```

---

## 🎨 Guia para o Daniel aprender e modificar o jogo

Todo o código está organizado e comentado em português:
- `public/cubic-jump/js/configuracoes.js` — mude velocidades das 10 fases, altura do pulo, preços das cores Bauhaus, máximo de moedas por fase e climas.
- `scripts/gerar_pixelart.py` — edite os desenhos em texto (cada letra é um pixel!) e rode `python3 scripts/gerar_pixelart.py` para regerar os sprites.
- `public/jogos.js` — lista de jogos exibidos no portal **Arcade Daniel**.

---

## 🚀 Como publicar uma nova versão em `danielcb.curio.ia.br`

O jogo roda em contêiner Docker (`curio-arcade-daniel`, porta `8097`), publicado via Cloudflare Tunnel com HTTPS e WebSocket (`wss://`).

Na primeira vez em um computador, copie o modelo de configuração local (ignorado pelo Git):

```bash
cp .env.deploy.example .env.deploy
# Edite .env.deploy com o endereço SSH e pasta do seu servidor
```

Depois de testar suas mudanças localmente e salvar no GitHub:

```bash
./scripts/publicar_servidor.sh
```

---

## 🐙 Fluxo de Versões (Git & GitHub)

1. Crie uma branch para testar uma ideia nova sem quebrar o jogo no ar:
   ```bash
   git checkout -b ideia/minha-melhoria
   ```
2. Teste localmente (`python3 scripts/testar_sistema.py`) e faça seus commits.
3. Junte na `main`, crie uma nova tag (ex.: `v1.1.0`) e envie para o GitHub:
   ```bash
   git checkout main
   git merge ideia/minha-melhoria
   git tag -a v1.1.0 -m "Descrição da novidade"
   git push origin main --tags
   ```
4. Publique no servidor com `./scripts/publicar_servidor.sh`.
