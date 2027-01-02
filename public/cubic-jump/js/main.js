/**
 * ============================================================================
 * CONTROLADOR PRINCIPAL — CUBIC JUMP
 * ============================================================================
 * Conecta as telas, o motor 2D, a loja de cores, o áudio 8-bit, os controles
 * de teclado/celular (botões + gestos), o PWA e o modo multiplayer online.
 */

import {
  CORES_PERSONAGEM,
  FASES,
  REGRAS,
  obterCorPorId,
} from "./configuracoes.js";
import { carregarTodosSprites } from "./sprites.js";
import { gerarMapaDaFase } from "./fases.js";
import { MotorCubicJump } from "./jogo.js";
import { Audio8Bit } from "./audio.js";
import {
  carregarSessao,
  comprarCor,
  salvarSessao,
  verificarExpiracao24h,
} from "./sessao.js";
import { ClienteMultiplayer } from "./multiplayer.js";
import {
  BotCubicJump,
  CONFIG_BOT,
  botComprarCorEntreFases,
  escolherCorInicialBot,
} from "./bot.js";
import { registrarEventoMatomo } from "/matomo.js";

// Referências dos elementos HTML
const el = {
  telas: {
    inicio: document.getElementById("tela-inicio"),
    espera: document.getElementById("tela-espera"),
    jogo: document.getElementById("tela-jogo"),
    entreFases: document.getElementById("tela-entre-fases"),
    gameover: document.getElementById("tela-gameover"),
    vitoriaFinal: document.getElementById("tela-vitoria-final"),
  },
  btnSom: document.getElementById("btn-som"),
  btnInstalar: document.getElementById("btn-instalar"),
  previewCuboMenu: document.getElementById("preview-cubo-menu"),
  textoCorMenu: document.getElementById("texto-cor-menu"),
  moedasMenu: document.getElementById("moedas-menu"),
  inputApelido: document.getElementById("input-apelido"),
  btnSolo: document.getElementById("btn-jogar-solo"),
  btnAleatorio: document.getElementById("btn-jogar-aleatorio"),
  btnJogarBot: document.getElementById("btn-jogar-bot"),
  btnCriarSala: document.getElementById("btn-criar-sala"),
  formEntrarSala: document.getElementById("form-entrar-sala"),
  inputCodigoSala: document.getElementById("input-codigo-sala"),
  btnEntrarSala: document.getElementById("btn-entrar-sala"),

  // Espera online
  tituloEspera: document.getElementById("titulo-espera"),
  descricaoEspera: document.getElementById("descricao-espera"),
  blocoConvite: document.getElementById("bloco-convite"),
  textoCodigoSala: document.getElementById("texto-codigo-sala"),
  inputLinkSala: document.getElementById("input-link-sala"),
  btnCopiarLink: document.getElementById("btn-copiar-link"),
  feedbackCopia: document.getElementById("feedback-copia"),
  erroEspera: document.getElementById("erro-espera"),
  btnTrocarParaBot: document.getElementById("btn-trocar-para-bot"),
  btnCancelarEspera: document.getElementById("btn-cancelar-espera"),

  // Jogo e HUD
  canvas: document.getElementById("canvas-jogo"),
  palcoCanvas: document.getElementById("palco-canvas"),
  hudFase: document.getElementById("hud-fase"),
  hudNomeFase: document.getElementById("hud-nome-fase"),
  hudPlacar2p: document.getElementById("hud-placar-2p"),
  placarVoceNome: document.getElementById("placar-voce-nome"),
  placarVocePts: document.getElementById("placar-voce-pts"),
  placarAdvPts: document.getElementById("placar-adv-pts"),
  placarAdvNome: document.getElementById("placar-adv-nome"),
  hudVidas: document.getElementById("hud-vidas"),
  hudMoedasValor: document.getElementById("hud-moedas-valor"),
  btnSairPartida: document.getElementById("btn-sair-partida"),
  btnTouchPular: document.getElementById("btn-touch-pular"),
  btnTouchAgachar: document.getElementById("btn-touch-agachar"),

  // Entre fases + Loja
  spriteComemoracao: document.getElementById("sprite-comemoracao"),
  tituloFaseConcluida: document.getElementById("titulo-fase-concluida"),
  subtituloFaseConcluida: document.getElementById("subtitulo-fase-concluida"),
  bannerPlacarFase: document.getElementById("banner-placar-fase"),
  avisoAdversarioPronto: document.getElementById("aviso-adversario-pronto"),
  moedasLoja: document.getElementById("moedas-loja"),
  gradeLoja: document.getElementById("grade-loja"),
  mensagemLoja: document.getElementById("mensagem-loja"),
  btnProximaFase: document.getElementById("btn-proxima-fase"),
  btnMenuEntreFases: document.getElementById("btn-menu-entre-fases"),

  // Game Over
  spriteGameOver: document.getElementById("sprite-gameover"),
  textoGameOver: document.getElementById("texto-gameover"),
  gameOverMoedas: document.getElementById("gameover-moedas"),
  btnRecomecar: document.getElementById("btn-recomecar"),
  btnMenuGameOver: document.getElementById("btn-menu-gameover"),

  // Vitória Final
  tituloVitoriaFinal: document.getElementById("titulo-vitoria-final"),
  textoVitoriaFinal: document.getElementById("texto-vitoria-final"),
  placarFinal2p: document.getElementById("placar-final-2p"),
  btnJogarNovamenteFinal: document.getElementById("btn-jogar-novamente-final"),

  toast: document.getElementById("toast"),
};

// Estado global da aplicação
const sessao = carregarSessao();
const audio = new Audio8Bit(sessao.somLigado);
let sprites = null;
let motor = null;
let eventoInstalarPWA = null;
let timerToast = null;
let timerBotPronto = null;
let botAtual = null;

// Estado da partida em andamento (1P, 2P online ou 2P contra Bot)
const partida = {
  modo: "solo", // 'solo', 'online' ou 'bot'
  slotJogador: 0, // 0 ou 1 (sincroniza o turno de velocidade 5s no 2P online e Bot)
  faseAtual: 1,
  vidasAtuais: REGRAS.VIDAS_INICIAIS,
  semente: 2026,
  placar: { voce: 0, adversario: 0 },
  adversario: { apelido: "Adversário", cor: "azul" },
  botMoedas: 0,
  inicioServidorMs: null,
  aguardandoAdversarioProxima: false,
  adversarioEsperando: false,
};

function ehModo2P() {
  return partida.modo === "online" || partida.modo === "bot";
}

// Cliente WebSocket
const rede = new ClienteMultiplayer({
  onMensagem: tratarMensagemRede,
  onDesconectado: () => {
    if (partida.modo === "online" && el.telas.inicio.classList.contains("ativa") === false) {
      motor?.parar();
      audio.pararMusica();
      mostrarToast("Conexão online encerrada.");
      voltarAoMenu();
    }
  },
});

// ============================================================================
// UTILITÁRIOS DE INTERFACE
// ============================================================================
function mostrarTela(nome) {
  Object.values(el.telas).forEach((sec) => sec.classList.remove("ativa"));
  el.telas[nome]?.classList.add("ativa");
}

function mostrarToast(texto, duracaoMs = 3000) {
  el.toast.textContent = texto;
  el.toast.classList.remove("oculto");
  clearTimeout(timerToast);
  timerToast = setTimeout(() => el.toast.classList.add("oculto"), duracaoMs);
}

function atualizarResumoMenu() {
  const corInfo = obterCorPorId(sessao.corAtual);
  el.previewCuboMenu.src = `./assets/sprites/cubo_${corInfo.id}_correr1.png`;
  el.textoCorMenu.textContent = corInfo.nome;
  el.moedasMenu.textContent = String(sessao.moedas);
  el.inputApelido.value = sessao.apelido;
  el.btnSom.textContent = audio.ligado ? "🔊 Som" : "🔇 Mudo";
}

function atualizarHUD({ vidas, fase }) {
  const configFase = FASES[(fase || partida.faseAtual) - 1] || FASES[0];
  el.hudFase.textContent = `Fase ${configFase.numero}/${FASES.length}`;
  el.hudNomeFase.textContent = configFase.nome;
  el.hudMoedasValor.textContent = String(sessao.moedas);

  // Desenha os 3 corações (cheios ou apagados)
  el.hudVidas.innerHTML = "";
  for (let i = 0; i < REGRAS.VIDAS_MAXIMAS; i++) {
    const img = document.createElement("img");
    img.src = "./assets/sprites/vida_1.png";
    img.alt = i < vidas ? "Vida ativa" : "Vida perdida";
    if (i >= vidas) img.classList.add("perdida");
    el.hudVidas.appendChild(img);
  }

  // Placar 2P (online ou contra Bot)
  if (ehModo2P()) {
    el.hudPlacar2p.classList.remove("oculto");
    el.placarVoceNome.textContent = sessao.apelido || "Você";
    el.placarVocePts.textContent = String(partida.placar.voce);
    el.placarAdvPts.textContent = String(partida.placar.adversario);
    el.placarAdvNome.textContent = partida.adversario.apelido || "2P";
  } else {
    el.hudPlacar2p.classList.add("oculto");
  }
}

function checarSessaoAntesDeAcao() {
  if (verificarExpiracao24h(sessao)) {
    atualizarResumoMenu();
    mostrarToast("Passaram mais de 24h! Sessão reiniciada do zero.");
  }
}

function limparParametroSalaUrl() {
  const url = new URL(window.location.href);
  if (url.searchParams.has("sala")) {
    url.searchParams.delete("sala");
    window.history.replaceState({}, "", url.pathname);
  }
}

function voltarAoMenu() {
  clearTimeout(timerBotPronto);
  botAtual = null;
  motor?.parar();
  audio.pararMusica();
  if (partida.modo === "online") {
    rede.sairDaSala();
  }
  partida.modo = "solo";
  partida.aguardandoAdversarioProxima = false;
  partida.adversarioEsperando = false;
  limparParametroSalaUrl();
  atualizarResumoMenu();
  mostrarTela("inicio");
}

// ============================================================================
// FLUXO DO MODO 1 JOGADOR (SOLO) E MODO 2P CONTRA BOT
// ============================================================================
function iniciarModoSolo(faseInicial = 1) {
  checarSessaoAntesDeAcao();
  clearTimeout(timerBotPronto);
  botAtual = null;
  partida.modo = "solo";
  partida.faseAtual = faseInicial;
  partida.slotJogador = 0;
  partida.vidasAtuais = REGRAS.VIDAS_INICIAIS;
  partida.semente = Math.floor(Math.random() * 900000) + 10000;
  registrarEventoMatomo("CubicJump", "Partida Iniciada", "solo");
  iniciarFaseAtual();
}

function iniciarModoBot() {
  checarSessaoAntesDeAcao();
  clearTimeout(timerBotPronto);

  // Se estava esperando na fila online ou sala privada, desconecta primeiro
  const estavaOnline = partida.modo === "online";
  partida.modo = "bot";
  if (estavaOnline) {
    rede.sairDaSala();
  }

  partida.faseAtual = 1;
  partida.slotJogador = 0;
  partida.vidasAtuais = REGRAS.VIDAS_INICIAIS;
  partida.semente = Math.floor(Math.random() * 900000) + 10000;
  partida.placar = { voce: 0, adversario: 0 };
  partida.botMoedas = 0;
  partida.adversario = {
    apelido: CONFIG_BOT.APELIDO,
    cor: escolherCorInicialBot(sessao.corAtual),
  };
  partida.adversarioEsperando = false;
  partida.aguardandoAdversarioProxima = false;

  limparParametroSalaUrl();
  registrarEventoMatomo("CubicJump", "Partida Iniciada", "bot_2p");
  mostrarToast(`Corrida 2P contra ${partida.adversario.apelido}! 🤖`, 2200);
  iniciarFaseAtual();
}

function iniciarFaseAtual() {
  checarSessaoAntesDeAcao();
  clearTimeout(timerBotPronto);
  const mapa = gerarMapaDaFase(partida.faseAtual, partida.semente);

  // No modo 2P (online ou Bot), cada fase começa com 3 vidas cheias!
  const vidasInicio = ehModo2P() ? REGRAS.VIDAS_INICIAIS : partida.vidasAtuais;

  if (partida.modo === "bot") {
    botAtual = new BotCubicJump({
      mapa,
      corId: partida.adversario.cor,
      apelido: partida.adversario.apelido,
      moedas: partida.botMoedas,
    });
  } else {
    botAtual = null;
  }

  mostrarTela("jogo");
  atualizarHUD({ vidas: vidasInicio, fase: partida.faseAtual });
  audio.pararMusica();

  motor.iniciarFase({
    mapa,
    corId: sessao.corAtual,
    apelido: sessao.apelido,
    vidas: vidasInicio,
    modoMultiplayer: ehModo2P(),
    slotJogador: partida.slotJogador ?? 0,
    adversarioInicial: ehModo2P()
      ? {
          corId: partida.adversario.cor,
          apelido: partida.adversario.apelido,
        }
      : null,
    bot: botAtual,
    inicioServidorMs: partida.modo === "online" ? partida.inicioServidorMs : null,
    obterRelogioServidorMs: () => rede.obterRelogioServidorMs(),
    obterLatenciaMs: () => rede.obterLatenciaUnidirecionalMs(),
  });
}

function encerrarFaseModoBot({ vencedor, motivo }) {
  motor?.parar();
  audio.pararMusica();

  if (botAtual) {
    partida.botMoedas = botAtual.moedas;
    botAtual = null;
  }

  if (vencedor === "voce") {
    partida.placar.voce += 1;
  } else {
    partida.placar.adversario += 1;
  }

  const nomeVoce = sessao.apelido || "Você";
  const nomeBot = partida.adversario.apelido || CONFIG_BOT.APELIDO;
  const textoPlacar = `Placar: ${nomeVoce} ${partida.placar.voce} × ${partida.placar.adversario} ${nomeBot}`;

  if (partida.faseAtual >= FASES.length) {
    registrarEventoMatomo("CubicJump", "Jogo Zerado", "bot_2p");
    let titulo = "FIM DAS 10 FASES! EMPATE ÉPICO! 🏆";
    if (partida.placar.voce > partida.placar.adversario) {
      titulo = `PARABÉNS, ${nomeVoce.toUpperCase()}! VOCÊ VENCEU O BOT! 🏆`;
    } else if (partida.placar.adversario > partida.placar.voce) {
      titulo = `${nomeBot.toUpperCase()} VENCEU A DISPUTA! 🤖🎉`;
    }
    abrirTelaVitoriaFinal(
      textoPlacar,
      titulo,
      "Todas as 4 personagens estão comemorando a disputa épica das 10 fases!"
    );
    return;
  }

  // Bot pode comprar uma cor nova na loja entre fases com as moedas que coletou!
  const compraBot = botComprarCorEntreFases(
    partida.adversario.cor,
    sessao.corAtual,
    partida.botMoedas
  );
  let avisoCompraBot = "";
  if (compraBot.comprou) {
    partida.adversario.cor = compraBot.cor;
    partida.botMoedas = compraBot.moedas;
    avisoCompraBot = ` (${nomeBot} comprou a cor ${compraBot.nomeCor} na loja!)`;
  }

  let titulo = `Fase ${partida.faseAtual} Encerrada!`;
  let subtitulo = "";
  if (vencedor === "voce") {
    audio.tocarFaseCompleta();
    titulo = `Você venceu a Fase ${partida.faseAtual}! (+1 ponto) 🎉`;
    subtitulo =
      motivo === "sem_vidas"
        ? `${nomeBot} perdeu as 3 vidas! Você levou o ponto da fase.${avisoCompraBot}`
        : `Você chegou primeiro na linha de chegada! Descanse ou compre uma cor.${avisoCompraBot}`;
  } else {
    audio.tocarGameOver();
    titulo = `${nomeBot} venceu a Fase ${partida.faseAtual}!`;
    subtitulo =
      motivo === "sem_vidas"
        ? `Você perdeu as 3 vidas nesta fase. Na próxima você volta com 3 vidas cheias!${avisoCompraBot}`
        : `${nomeBot} chegou primeiro! Prepare-se para virar o jogo na próxima fase.${avisoCompraBot}`;
  }

  partida.adversarioEsperando = false;
  abrirTelaEntreFases({ titulo, subtitulo, textoPlacar });

  // Simula o Bot clicando "Pronto" depois de 1,4 segundo
  clearTimeout(timerBotPronto);
  timerBotPronto = setTimeout(() => {
    if (partida.modo === "bot" && el.telas.entreFases.classList.contains("ativa")) {
      partida.adversarioEsperando = true;
      atualizarAvisoAdversarioPronto();
    }
  }, 1400);
}

function aoConcluirFaseLocal(resultado) {
  audio.pararMusica();
  partida.vidasAtuais = resultado.vidasRestantes;

  if (partida.modo === "online") {
    rede.notificarChegada(resultado.tempo);
    mostrarToast("Você chegou ao final! Aguardando confirmação da fase...", 2000);
    return;
  }

  if (partida.modo === "bot") {
    encerrarFaseModoBot({ vencedor: "voce", motivo: "chegada" });
    return;
  }

  // Modo Solo
  registrarEventoMatomo("CubicJump", "Fase Concluida", `Fase ${partida.faseAtual}`);
  if (partida.faseAtual >= FASES.length) {
    registrarEventoMatomo("CubicJump", "Jogo Zerado", "solo");
    abrirTelaVitoriaFinal();
  } else {
    audio.tocarFaseCompleta();
    abrirTelaEntreFases({
      titulo: `Fase ${partida.faseAtual} Concluída! 🎉`,
      subtitulo: `Você venceu "${FASES[partida.faseAtual - 1].nome}" em ${resultado.tempo.toFixed(1)}s! Descanse ou troque de cor antes de seguir.`,
      textoPlacar: null,
    });
  }
}

function aoPerderTodasVidasLocal() {
  audio.pararMusica();

  if (partida.modo === "online") {
    audio.tocarDano();
    rede.notificarSemVidas();
    mostrarToast("Você perdeu as 3 vidas nesta fase!");
    return;
  }

  if (partida.modo === "bot") {
    audio.tocarDano();
    encerrarFaseModoBot({ vencedor: "adversario", motivo: "sem_vidas" });
    return;
  }

  // Modo Solo: Game Over — mantém moedas e cor ao recomeçar da Fase 1!
  registrarEventoMatomo("CubicJump", "Game Over", `Fase ${partida.faseAtual}`);
  audio.tocarGameOver();
  el.spriteGameOver.src = `./assets/sprites/cubo_${sessao.corAtual}_dano.png`;
  el.textoGameOver.textContent = `Você perdeu as 3 vidas na Fase ${partida.faseAtual} (${FASES[partida.faseAtual - 1].nome}).`;
  el.gameOverMoedas.textContent = String(sessao.moedas);
  mostrarTela("gameover");
}

// ============================================================================
// LOJA DE CORES E TELA COMEMORATIVA ENTRE FASES
// ============================================================================
function renderizarLojaCores() {
  el.moedasLoja.textContent = String(sessao.moedas);
  el.spriteComemoracao.src = `./assets/sprites/cubo_${sessao.corAtual}_feliz.png`;
  el.gradeLoja.innerHTML = "";

  for (const cor of CORES_PERSONAGEM) {
    const ehAtual = sessao.corAtual === cor.id;
    const podePagar = sessao.moedas >= cor.preco;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `card-cor${ehAtual ? " ativa" : ""}`;
    btn.disabled = ehAtual || !podePagar;

    const rotuloPreco = ehAtual
      ? "EM USO ✓"
      : cor.preco === 0
      ? "GRÁTIS"
      : `${cor.preco} moedas`;

    btn.innerHTML = `
      <img src="./assets/sprites/cubo_${cor.id}_correr1.png" alt="Cubo ${cor.nome}" />
      <span class="cor-nome">${cor.nome}</span>
      <span class="cor-preco">${rotuloPreco}</span>
    `;

    btn.addEventListener("click", () => {
      const res = comprarCor(sessao, cor.id);
      if (!res.ok) {
        el.mensagemLoja.textContent = res.motivo;
        return;
      }
      audio.tocarCompra();
      registrarEventoMatomo("CubicJump", "Cor Selecionada", cor.id, cor.preco);
      el.mensagemLoja.textContent =
        cor.preco === 0
          ? `Você voltou para o cubo ${cor.nome} (gratuito)!`
          : `Parabéns! Você equipou o cubo ${cor.nome} por ${cor.preco} moedas!`;
      renderizarLojaCores();
      atualizarResumoMenu();

      if (partida.modo === "online") {
        rede.notificarPerfil({ apelido: sessao.apelido, cor: sessao.corAtual });
      }
    });

    el.gradeLoja.appendChild(btn);
  }
}

function abrirTelaEntreFases({ titulo, subtitulo, textoPlacar }) {
  partida.aguardandoAdversarioProxima = false;
  el.tituloFaseConcluida.textContent = titulo;
  el.subtituloFaseConcluida.textContent = subtitulo;
  el.mensagemLoja.textContent = "";

  if (textoPlacar) {
    el.bannerPlacarFase.textContent = textoPlacar;
    el.bannerPlacarFase.classList.remove("oculto");
  } else {
    el.bannerPlacarFase.classList.add("oculto");
  }

  atualizarAvisoAdversarioPronto();

  const proxima = partida.faseAtual + 1;
  el.btnProximaFase.disabled = false;
  el.btnProximaFase.textContent = `Iniciar Fase ${proxima} →`;

  renderizarLojaCores();
  mostrarTela("entreFases");
}

function atualizarAvisoAdversarioPronto() {
  if (ehModo2P() && partida.adversarioEsperando) {
    const nome = partida.adversario.apelido || "Seu adversário";
    el.avisoAdversarioPronto.textContent =
      `⚡ ${nome} já clicou e está esperando você para a próxima fase!`;
    el.avisoAdversarioPronto.classList.remove("oculto");
  } else {
    el.avisoAdversarioPronto.classList.add("oculto");
  }
}

function abrirTelaVitoriaFinal(placarTexto = null, tituloCustom = null, subCustom = null) {
  audio.pararMusica();
  audio.tocarVitoriaFinal();

  el.tituloVitoriaFinal.textContent =
    tituloCustom || "PARABÉNS! VOCÊ ZEROU O CUBIC JUMP! 🏆";
  el.textoVitoriaFinal.textContent =
    subCustom ||
    "Todas as 4 personagens estão comemorando! Você venceu todas as 10 fases!";

  if (placarTexto) {
    el.placarFinal2p.textContent = placarTexto;
    el.placarFinal2p.classList.remove("oculto");
  } else {
    el.placarFinal2p.classList.add("oculto");
  }

  mostrarTela("vitoriaFinal");
}

// ============================================================================
// FLUXO ONLINE (2 JOGADORES)
// ============================================================================
function mostrarErroEspera(msg) {
  el.erroEspera.textContent = msg;
  el.erroEspera.classList.remove("oculto");
}

async function iniciarOnlineAleatorio() {
  checarSessaoAntesDeAcao();
  partida.modo = "online";
  registrarEventoMatomo("CubicJump", "Partida Iniciada", "online_aleatorio");
  el.tituloEspera.textContent = "Procurando adversário...";
  el.descricaoEspera.textContent = "Estamos sorteando outro jogador online para correr com você!";
  el.blocoConvite.classList.add("oculto");
  el.erroEspera.classList.add("oculto");
  mostrarTela("espera");

  try {
    await rede.entrarNaFila({ apelido: sessao.apelido, cor: sessao.corAtual });
  } catch (err) {
    mostrarErroEspera(err.message);
  }
}

async function iniciarCriarSala() {
  checarSessaoAntesDeAcao();
  partida.modo = "online";
  registrarEventoMatomo("CubicJump", "Partida Iniciada", "sala_privada");
  el.tituloEspera.textContent = "Sala Privada Criada!";
  el.descricaoEspera.textContent =
    "Envie o código ou o link abaixo para o seu amigo entrar na mesma corrida:";
  el.blocoConvite.classList.add("oculto");
  el.erroEspera.classList.add("oculto");
  el.feedbackCopia.textContent = "";
  mostrarTela("espera");

  try {
    await rede.criarSala({ apelido: sessao.apelido, cor: sessao.corAtual });
  } catch (err) {
    mostrarErroEspera(err.message);
  }
}

async function entrarEmSalaPorConvite(codigo, origem = "convite_link") {
  checarSessaoAntesDeAcao();
  partida.modo = "online";
  registrarEventoMatomo("CubicJump", "Partida Iniciada", origem);
  el.tituloEspera.textContent = `Entrando na sala ${codigo}...`;
  el.descricaoEspera.textContent = "Conectando com o seu amigo!";
  el.blocoConvite.classList.add("oculto");
  el.erroEspera.classList.add("oculto");
  mostrarTela("espera");

  try {
    await rede.entrarNaSala({ codigo, apelido: sessao.apelido, cor: sessao.corAtual });
  } catch (err) {
    mostrarErroEspera(err.message);
  }
}

function tratarMensagemRede(msg) {
  switch (msg.tipo) {
    case "fila_aguardando":
      el.descricaoEspera.textContent = "Você está na fila! Assim que outra pessoa entrar, a corrida começa.";
      break;

    case "sala_criada": {
      const link = `${window.location.origin}${window.location.pathname}?sala=${msg.codigo}`;
      el.textoCodigoSala.textContent = msg.codigo;
      el.inputLinkSala.value = link;
      el.blocoConvite.classList.remove("oculto");
      break;
    }

    case "erro":
      mostrarErroEspera(msg.mensagem || "Erro na sala online.");
      break;

    case "partida_encontrada":
    case "iniciar_fase":
      partida.modo = "online";
      partida.slotJogador = msg.slot ?? 0;
      partida.faseAtual = msg.fase || 1;
      partida.semente = msg.semente || 2026;
      partida.inicioServidorMs = msg.inicioEm ?? null;
      partida.placar = msg.placar || { voce: 0, adversario: 0 };
      partida.adversario = msg.adversario || { apelido: "2P", cor: "azul" };
      partida.adversarioEsperando = false;
      partida.aguardandoAdversarioProxima = false;
      if (el.inputCodigoSala) el.inputCodigoSala.value = "";
      limparParametroSalaUrl();
      iniciarFaseAtual();
      break;

    case "estado_adversario":
      motor?.atualizarAdversario(msg);
      break;

    case "item_coletado":
      motor?.processarItemColetadoRede(msg);
      break;

    case "adversario_cor":
      if (msg.cor) partida.adversario.cor = msg.cor;
      if (msg.apelido !== undefined) partida.adversario.apelido = msg.apelido;
      break;

    case "adversario_esperando":
      partida.adversarioEsperando = true;
      atualizarAvisoAdversarioPronto();
      break;

    case "fim_fase": {
      motor?.parar();
      audio.pararMusica();
      partida.placar = msg.placar || partida.placar;
      partida.adversarioEsperando = false;

      const nomeVoce = sessao.apelido || "Você";
      const nomeAdv = partida.adversario.apelido || "Adversário";
      const textoPlacar = `Placar: ${nomeVoce} ${partida.placar.voce} × ${partida.placar.adversario} ${nomeAdv}`;

      if (msg.acabouJogo) {
        registrarEventoMatomo("CubicJump", "Jogo Zerado", "online");
        let titulo = "FIM DAS 10 FASES! EMPATE ÉPICO! 🏆";
        if (partida.placar.voce > partida.placar.adversario) {
          titulo = `PARABÉNS, ${nomeVoce.toUpperCase()}! VOCÊ É CAMPEÃO! 🏆`;
        } else if (partida.placar.adversario > partida.placar.voce) {
          titulo = `${nomeAdv.toUpperCase()} VENCEU A DISPUTA! 🎉`;
        }
        abrirTelaVitoriaFinal(
          textoPlacar,
          titulo,
          "Todas as 4 personagens estão parabenizando os dois jogadores pelas 10 fases!"
        );
        return;
      }

      // Fase intermediária (1 a 9)
      let titulo = `Fase ${msg.fase} Encerrada!`;
      let subtitulo = "";
      if (msg.vencedor === "voce") {
        audio.tocarFaseCompleta();
        titulo = `Você venceu a Fase ${msg.fase}! (+1 ponto) 🎉`;
        subtitulo =
          msg.motivo === "sem_vidas"
            ? `${nomeAdv} perdeu as 3 vidas! Você levou o ponto da fase.`
            : "Você chegou primeiro na linha de chegada! Descanse ou compre uma cor.";
      } else {
        audio.tocarGameOver();
        titulo = `${nomeAdv} venceu a Fase ${msg.fase}!`;
        subtitulo =
          msg.motivo === "sem_vidas"
            ? "Você perdeu as 3 vidas nesta fase. Na próxima fase você volta com 3 vidas cheias!"
            : `${nomeAdv} chegou primeiro! Prepare-se para virar o jogo na próxima fase.`;
      }

      abrirTelaEntreFases({ titulo, subtitulo, textoPlacar });
      break;
    }

    case "adversario_desconectou":
      motor?.parar();
      audio.pararMusica();
      mostrarToast("O adversário saiu da partida.");
      voltarAoMenu();
      break;
  }
}

// ============================================================================
// CONTROLES: TECLADO + BOTÕES MOBILE + GESTOS DE ARRASTAR (SWIPE ↑ / ↓)
// ============================================================================
function configurarControles() {
  // 1. Teclado (PC): ↑ / W = Pular | ↓ / S = Agachar
  window.addEventListener("keydown", (e) => {
    if (!el.telas.jogo.classList.contains("ativa")) return;
    if (e.code === "ArrowUp" || e.code === "KeyW" || e.code === "Space") {
      e.preventDefault();
      if (!e.repeat) {
        motor?.solicitarPulo();
      }
    } else if (e.code === "ArrowDown" || e.code === "KeyS") {
      e.preventDefault();
      motor?.definirAgachar(true);
    }
  });

  window.addEventListener("keyup", (e) => {
    if (e.code === "ArrowDown" || e.code === "KeyS") {
      motor?.definirAgachar(false);
    }
  });

  // 2. Botões touch na tela (Celular e Mouse)
  const iniciarPuloBtn = (e) => {
    e.preventDefault();
    el.btnTouchPular.classList.add("ativo");
    motor?.solicitarPulo();
  };
  const soltarPuloBtn = () => el.btnTouchPular.classList.remove("ativo");

  el.btnTouchPular.addEventListener("pointerdown", iniciarPuloBtn);
  el.btnTouchPular.addEventListener("pointerup", soltarPuloBtn);
  el.btnTouchPular.addEventListener("pointercancel", soltarPuloBtn);
  el.btnTouchPular.addEventListener("pointerleave", soltarPuloBtn);

  const iniciarAgacharBtn = (e) => {
    e.preventDefault();
    el.btnTouchAgachar.classList.add("ativo");
    motor?.definirAgachar(true);
  };
  const soltarAgacharBtn = () => {
    el.btnTouchAgachar.classList.remove("ativo");
    motor?.definirAgachar(false);
  };

  el.btnTouchAgachar.addEventListener("pointerdown", iniciarAgacharBtn);
  el.btnTouchAgachar.addEventListener("pointerup", soltarAgacharBtn);
  el.btnTouchAgachar.addEventListener("pointercancel", soltarAgacharBtn);
  el.btnTouchAgachar.addEventListener("pointerleave", soltarAgacharBtn);

  // 3. Gestos de arrastar no canvas: arrastar para CIMA pula, para BAIXO agacha!
  let toqueInicioY = null;
  let gestoDisparado = false;

  el.canvas.addEventListener(
    "touchstart",
    (e) => {
      if (e.touches.length === 0) return;
      toqueInicioY = e.touches[0].clientY;
      gestoDisparado = false;
    },
    { passive: true }
  );

  el.canvas.addEventListener(
    "touchmove",
    (e) => {
      if (toqueInicioY === null || gestoDisparado || e.touches.length === 0) return;
      const deltaY = e.touches[0].clientY - toqueInicioY;
      if (deltaY < -28) {
        // Arrastou para cima -> Pular!
        gestoDisparado = true;
        motor?.solicitarPulo();
      } else if (deltaY > 28) {
        // Arrastou para baixo -> Agachar!
        gestoDisparado = true;
        motor?.acionarAgacharPorGesto();
      }
    },
    { passive: true }
  );

  el.canvas.addEventListener(
    "touchend",
    () => {
      toqueInicioY = null;
      gestoDisparado = false;
    },
    { passive: true }
  );
}

// ============================================================================
// REGISTRO PWA (WEBAPP INSTALÁVEL NO CELULAR)
// ============================================================================
function configurarPWA() {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    eventoInstalarPWA = e;
    el.btnInstalar.classList.remove("oculto");
  });

  el.btnInstalar.addEventListener("click", async () => {
    if (!eventoInstalarPWA) return;
    eventoInstalarPWA.prompt();
    await eventoInstalarPWA.userChoice.catch(() => {});
    eventoInstalarPWA = null;
    el.btnInstalar.classList.add("oculto");
  });
}

// ============================================================================
// EVENTOS DOS BOTÕES E INICIALIZAÇÃO
// ============================================================================
function configurarEventosUI() {
  el.inputApelido.addEventListener("input", () => {
    sessao.apelido = el.inputApelido.value
      .replace(/\s+/g, " ")
      .trimStart()
      .slice(0, REGRAS.MAX_CARACTERES_APELIDO);
    el.inputApelido.value = sessao.apelido;
    salvarSessao(sessao);
  });

  el.btnSom.addEventListener("click", () => {
    audio.definirLigado(!audio.ligado);
    sessao.somLigado = audio.ligado;
    salvarSessao(sessao);
    el.btnSom.textContent = audio.ligado ? "🔊 Som" : "🔇 Mudo";
    if (audio.ligado && el.telas.jogo.classList.contains("ativa")) {
      audio.iniciarMusica(partida.faseAtual);
    }
  });

  el.btnSolo.addEventListener("click", () => iniciarModoSolo(1));
  el.btnAleatorio.addEventListener("click", iniciarOnlineAleatorio);
  el.btnJogarBot.addEventListener("click", iniciarModoBot);
  el.btnTrocarParaBot.addEventListener("click", iniciarModoBot);
  el.btnCriarSala.addEventListener("click", iniciarCriarSala);

  el.inputCodigoSala.addEventListener("input", () => {
    el.inputCodigoSala.value = el.inputCodigoSala.value
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 8);
  });

  el.formEntrarSala.addEventListener("submit", (e) => {
    e.preventDefault();
    const codigo = el.inputCodigoSala.value
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 8);
    el.inputCodigoSala.value = codigo;

    if (codigo.length < 4) {
      mostrarToast("Digite o código da sala (ex.: AB34K).");
      el.inputCodigoSala.focus();
      return;
    }

    entrarEmSalaPorConvite(codigo, "codigo_sala");
  });

  el.btnCopiarLink.addEventListener("click", async () => {
    const link = el.inputLinkSala.value;
    try {
      await navigator.clipboard.writeText(link);
      el.feedbackCopia.textContent = "Link copiado! Agora é só colar e mandar para o amigo.";
    } catch {
      el.inputLinkSala.select();
      document.execCommand("copy");
      el.feedbackCopia.textContent = "Link selecionado/copiado!";
    }
  });

  el.btnCancelarEspera.addEventListener("click", voltarAoMenu);
  el.btnSairPartida.addEventListener("click", voltarAoMenu);
  el.btnMenuEntreFases.addEventListener("click", voltarAoMenu);
  el.btnMenuGameOver.addEventListener("click", voltarAoMenu);

  el.btnProximaFase.addEventListener("click", () => {
    checarSessaoAntesDeAcao();
    if (partida.modo === "online") {
      partida.aguardandoAdversarioProxima = true;
      el.btnProximaFase.disabled = true;
      el.btnProximaFase.textContent = "Pronto! Aguardando adversário...";
      rede.notificarProntoProxima();
    } else {
      partida.faseAtual += 1;
      iniciarFaseAtual();
    }
  });

  el.btnRecomecar.addEventListener("click", () => {
    // Volta para a Fase 1 mantendo moedas e cor comprada!
    iniciarModoSolo(1);
  });

  el.btnJogarNovamenteFinal.addEventListener("click", () => {
    voltarAoMenu();
  });
}

async function inicializar() {
  atualizarResumoMenu();
  configurarEventosUI();
  configurarControles();
  configurarPWA();

  try {
    sprites = await carregarTodosSprites();
  } catch (err) {
    mostrarToast("Erro ao carregar os sprites do jogo.");
    console.error(err);
    return;
  }

  motor = new MotorCubicJump(el.canvas, sprites, audio, {
    onAtualizarHUD: atualizarHUD,
    onPegarMoeda: (qtd) => {
      sessao.moedas += qtd;
      salvarSessao(sessao);
      atualizarResumoMenu();
    },
    onPerderMoeda: () => {
      if (sessao.moedas <= 0) return false;
      sessao.moedas -= 1;
      salvarSessao(sessao);
      atualizarResumoMenu();
      return true;
    },
    onEnviarEstadoRede: (estado) => rede.enviarEstadoJogador(estado),
    onColetarItemRede: (item, id) => rede.notificarColetaItem(item, id),
    onFaseConcluida: aoConcluirFaseLocal,
    onLargada: () => {
      if (motor?.rodando) {
        audio.iniciarMusica(partida.faseAtual);
      }
    },
    onSemVidas: aoPerderTodasVidasLocal,
    onBotChegouFim: () => encerrarFaseModoBot({ vencedor: "adversario", motivo: "chegada" }),
    onBotSemVidas: () => encerrarFaseModoBot({ vencedor: "voce", motivo: "sem_vidas" }),
  });

  // Se a pessoa abriu o jogo por um link de convite (?sala=XXXX), entra direto!
  const params = new URLSearchParams(window.location.search);
  const codigoConvite = params.get("sala");
  if (codigoConvite && /^[A-Za-z0-9]{4,8}$/.test(codigoConvite)) {
    entrarEmSalaPorConvite(codigoConvite.toUpperCase());
  }
}

inicializar();
