/**
 * ============================================================================
 * LISTA DE JOGOS DO ARCADE DANIEL (danielcb.curio.ia.br)
 * ============================================================================
 * Olá, Daniel! 👋
 * Sempre que você criar um novo jogo, basta adicionar mais um bloco na lista
 * JOGOS_DO_ARCADE abaixo e ele aparece automaticamente na página inicial!
 */

const JOGOS_DO_ARCADE = [
  {
    id: "cubic-jump",
    titulo: "Cubic Jump",
    descricao:
      "Corra, pule pedras e desvie de fogos em 10 fases no estilo Bauhaus! Colete moedas, troque de cor e dispute online com amigos.",
    url: "/cubic-jump/",
    icone: "/cubic-jump/assets/icone-192.png",
    capa: "/cubic-jump/assets/capa.jpg",
    disponivel: true,
    etiqueta: "1P / 2P ONLINE",
  },
  {
    id: "proximo-jogo-1",
    titulo: "Próximo Jogo do Daniel",
    descricao:
      "Espaço reservado para a próxima aventura criada pelo Daniel. Qual será o próximo desafio?",
    disponivel: false,
    etiqueta: "EM BREVE",
  },
];

function montarPortal() {
  const grade = document.getElementById("grade-jogos");
  if (!grade) return;

  grade.innerHTML = "";

  for (const jogo of JOGOS_DO_ARCADE) {
    if (jogo.disponivel) {
      const link = document.createElement("a");
      link.href = jogo.url;
      link.className = "card-jogo disponivel";
      link.innerHTML = `
        <div class="card-topo-icone">
          <img src="${jogo.capa}" alt="Capa de ${jogo.titulo}" class="card-capa-fundo" />
          <img src="${jogo.icone}" alt="Ícone de ${jogo.titulo}" class="card-icone-flutuante" />
        </div>
        <div class="card-corpo">
          <div class="card-titulo-linha">
            <h3>${jogo.titulo}</h3>
            <span class="tag-status">${jogo.etiqueta}</span>
          </div>
          <p>${jogo.descricao}</p>
          <span class="btn-jogar-card">▶ Jogar Agora</span>
        </div>
      `;
      grade.appendChild(link);
    } else {
      const card = document.createElement("article");
      card.className = "card-jogo em-breve";
      card.innerHTML = `
        <div class="card-topo-icone">
          <span class="icone-em-breve" aria-hidden="true">🎨</span>
        </div>
        <div class="card-corpo">
          <div class="card-titulo-linha">
            <h3>${jogo.titulo}</h3>
            <span class="tag-status breve">${jogo.etiqueta}</span>
          </div>
          <p>${jogo.descricao}</p>
        </div>
      `;
      grade.appendChild(card);
    }
  }
}

montarPortal();
