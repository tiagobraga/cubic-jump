# Plano para Versionamento no GitHub — **Cubic Jump**

## 1. Convenções Adotadas
- **Repositório:** `cubic-jump` (público — cada novo jogo do Daniel terá seu próprio repositório).
- **Desenhos originais:** pasta `imagens iniciais/` preservada no histórico do Git.
- **Segurança:** nenhuma senha, token, IP privado ou dado interno de servidor deve ser versionado (configurações locais de deploy ficam em `.env.deploy`, listado no `.gitignore`).

---

## 2. Fluxo Didático de Versões (Git & GitHub)
1. **Criar uma branch para experimentar sem medo:**
   ```bash
   git checkout -b ideia/nova-cor
   ```
2. **Testar localmente** (`python3 servidor/servidor.py` e `python3 scripts/testar_sistema.py`) e fazer commits claros explicando o que mudou.
3. **Juntar na `main`, criar nova tag (`v1.1.0`) e enviar ao GitHub:**
   ```bash
   git checkout main
   git merge ideia/nova-cor
   git tag -a v1.1.0 -m "Descrição da novidade"
   git push origin main --tags
   ```
4. **Publicar no servidor** com `./scripts/publicar_servidor.sh` (usando `.env.deploy` local).
