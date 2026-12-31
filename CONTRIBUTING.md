# Como Contribuir com o **Cubic Jump** 🎮

Que legal que você quer ajudar a melhorar o **Cubic Jump**! Este projeto está sendo criado pelo Daniel (9 anos) enquanto aprende programação, então toda contribuição deve manter o código **simples, limpo e bem comentado em português**.

---

## Como enviar uma contribuição (Fork + Pull Request)

1. Clique em **Fork** no topo do repositório `tiagobraga/cubic-jump` para criar uma cópia na sua conta do GitHub.
2. Clone o seu fork e crie uma branch para a sua ideia:
   ```bash
   git clone git@github.com:SEU-USUARIO/cubic-jump.git
   cd cubic-jump
   git checkout -b ideia/nome-da-melhoria
   ```
3. Rode o jogo localmente (só precisa de **Python 3**, sem instalar pacotes):
   ```bash
   python3 servidor/servidor.py
   ```
   Abra `http://localhost:8080/cubic-jump/` no navegador.
4. Antes de enviar, rode os testes automatizados para garantir que nada quebrou:
   ```bash
   python3 scripts/testar_sistema.py
   ```
5. Faça seus commits, envie para o seu fork e abra um **Pull Request** explicando o que mudou (prints ou GIFs da novidade ajudam muito!).

> **Segurança:** nenhuma mudança entra automaticamente na branch `main` nem no site `danielcb.curio.ia.br` — todos os Pull Requests são revisados e aprovados pelos mantenedores do repositório primeiro.

## Dicas importantes
- Evite adicionar frameworks ou dependências pesadas sem combinar antes em uma *Issue*.
- Mantenha o arquivo `public/cubic-jump/js/configuracoes.js` simples e bem explicado.
- Nunca inclua senhas, tokens ou arquivos `.env` nos commits.
