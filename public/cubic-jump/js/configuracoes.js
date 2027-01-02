/**
 * ============================================================================
 * CONFIGURAÇÕES DO CUBIC JUMP — ARQUIVO DIDÁTICO DO DANIEL!
 * ============================================================================
 * Olá, Daniel! 👋
 * Este arquivo guarda todas as regras fáceis de mudar do Cubic Jump.
 * Você pode testar novos valores de velocidade, altura do pulo, preço das cores
 * e até criar novos climas para as fases. Depois de mudar e salvar, basta
 * recarregar a página no navegador para ver o resultado!
 */

// Dimensões internas da tela do jogo (proporção 16:9)
export const TELA = {
  LARGURA: 960,
  ALTURA: 540,
  Y_CHAO: 452, // Onde fica o chão onde a personagem corre
  POSICAO_X_PERSONAGEM: 420, // A personagem fica sempre perto do meio da tela!
};

// Tamanho e física da personagem (em pixels e pixels por segundo)
export const FISICA = {
  LARGURA_EM_PE: 52,
  ALTURA_EM_PE: 52,
  LARGURA_AGACHADA: 58,
  ALTURA_AGACHADA: 28,

  FORCA_PULO: -750, // Quanto mais negativo, mais alto a personagem pula!
  FORCA_PULO_DUPLO: -700, // Força do segundo pulo no ar (pulo duplo!)
  MAX_PULOS: 2, // Máximo de pulos seguidos (1 no chão + 1 no ar)
  GRAVIDADE: 1920, // Puxa a personagem de volta para o chão
  GRAVIDADE_QUEDA_RAPIDA: 4200, // Quando aperta agachar no ar, cai mais rápido!

  // Pequenas ajudas que deixam o controle super gostoso de jogar:
  TEMPO_COYOTE: 0.08, // Segundos extras para pular logo após sair de uma pedra
  BUFFER_PULO: 0.11, // Lembra o clique do pulo um tiquinho antes de tocar o chão

  // Regras da Pedra (empurrão para trás) e do Fogo (invencibilidade após dano)
  TEMPO_RECUO_PEDRA: 0.34, // Quanto tempo a personagem é jogada para trás
  VELOCIDADE_RECUO_PEDRA: 380, // Força do recuo para trás (faz perder tempo!)
  TEMPO_INVENCIVEL_FOGO: 1.35, // Segundos piscando sem perder outra vida seguida

  // Competitividade no modo 2P: quem está muito atrás corre mais rápido até alcançar!
  DISTANCIA_TURBO_2P: 135, // Ativa quando fica ~2,5 cubos atrás (sem anular a troca de 5s!)
  DISTANCIA_MAX_TURBO_2P: 380, // Distância onde o bônus chega ao máximo
  BONUS_VELOCIDADE_ATRAS_MIN: 0.08, // +8% de velocidade ao ficar atrás
  BONUS_VELOCIDADE_ATRAS_MAX: 0.22, // Até +22% quando estiver mais distante atrás

  // Variação de velocidade no modo 2P: alterna de 5 em 5 segundos quem fica um pouco mais rápido!
  INTERVALO_TURNO_VELOCIDADE_2P: 5, // Duração de cada turno em segundos
  BONUS_TURNO_VELOCIDADE_2P: 0.06, // +6% de velocidade no seu turno rápido
  RETA_FINAL_JUSTA_2P: 0.9, // Nos últimos 10% da fase (a partir de 90%), desliga o bônus para chegada justa!

  // Separação visual sutil no modo 2P online quando exatamente empatados
  FOLGA_VISUAL_EMPATE_2P: 24, // Deslocamento sutil (~meio cubo) só quando empatados
  ALCANCE_VISUAL_EMPATE_2P: 70, // Distância onde o deslocamento visual some completamente

  // Contagem regressiva de largada ("3, 2, 1, VAI!")
  PASSOS_LARGADA: 3, // Conta 3, 2, 1 antes de começar a correr
  DURACAO_PASSO_LARGADA: 0.7, // Duração de cada número em segundos (2,1s no total)
  DURACAO_AVISO_VAI: 0.55, // Quanto tempo o "VAI!" fica visível já correndo
};

// Obstáculos: Pedra (quadrado) e Fogo (triângulo) nos 3 níveis de altura
export const OBSTACULOS = {
  TAMANHO: 50,
  // Distância da BASE do obstáculo acima do chão (0 = encostado no chão)
  ALTURAS: {
    chao: 0, // No chão: precisa pular (ou subir por cima se for pedra)
    medio: 36, // Flutuando a média altura: agache para passar embaixo ou pule por cima!
    alto: 96, // Flutuando no alto: cuidado ao pular! Também pode servir de plataforma alta
  },
};

// Regras de vidas, moedas e sessão
export const REGRAS = {
  VIDAS_INICIAIS: 3,
  VIDAS_MAXIMAS: 3, // Máximo sempre 3 vidas!
  MAX_MOEDAS_POR_FASE: 7, // Moedas são raras: no máximo 7 por fase
  MIN_MOEDAS_POR_FASE: 4,
  CHANCE_VIDA_POR_FASE: 0.38, // Vidas são bem raras! (no máximo 1 por fase)
  TEMPO_EXPIRACAO_HORAS: 24, // Depois de 24h sem jogar, reinicia tudo do zero
  MAX_CARACTERES_APELIDO: 10,
};

// Cores Bauhaus disponíveis na loja entre fases
export const CORES_PERSONAGEM = [
  {
    id: "vermelho",
    nome: "Vermelho",
    preco: 0, // Sempre gratuito!
    corHex: "#D93829",
    corClara: "#F26859",
    corMarcador: "#FF4D3D",
  },
  {
    id: "amarelo",
    nome: "Amarelo",
    preco: 5,
    corHex: "#F0B917",
    corClara: "#FFDC66",
    corMarcador: "#FFD84D",
  },
  {
    id: "verde",
    nome: "Verde",
    preco: 10,
    corHex: "#3E9B4F",
    corClara: "#6DC97D",
    corMarcador: "#52D969",
  },
  {
    id: "azul",
    nome: "Azul",
    preco: 15,
    corHex: "#1D5EA8",
    corClara: "#4E92DE",
    corMarcador: "#4DA3FF",
  },
];

/**
 * As 10 fases do Cubic Jump!
 * O que muda de uma fase para outra:
 * - velocidade: cada vez mais rápida!
 * - duracaoSegundos: ~25 a 40 segundos para chegar ao final
 * - clima: cores Bauhaus do cenário de fundo que evoluem da manhã até a aurora final
 */
export const FASES = [
  {
    numero: 1,
    nome: "Manhã Bauhaus",
    velocidade: 300,
    duracaoSegundos: 26,
    clima: {
      ceuTopo: "#F6F0E1",
      ceuBase: "#EAE0C8",
      solOuLua: "#F0B917",
      forma1: "#D93829",
      forma2: "#1D5EA8",
      forma3: "#3E9B4F",
      chao: "#262B36",
      faixaChao: "#F0B917",
      estrelas: false,
    },
  },
  {
    numero: 2,
    nome: "Atelier Solar",
    velocidade: 335,
    duracaoSegundos: 27,
    clima: {
      ceuTopo: "#FFF3D6",
      ceuBase: "#F7DC9E",
      solOuLua: "#E85D2A",
      forma1: "#1D5EA8",
      forma2: "#D93829",
      forma3: "#2E7D47",
      chao: "#2B241E",
      faixaChao: "#D93829",
      estrelas: false,
    },
  },
  {
    numero: 3,
    nome: "Jardim Geométrico",
    velocidade: 370,
    duracaoSegundos: 28,
    clima: {
      ceuTopo: "#E6F4EA",
      ceuBase: "#C4E6CE",
      solOuLua: "#F0B917",
      forma1: "#3E9B4F",
      forma2: "#1D5EA8",
      forma3: "#D93829",
      chao: "#1E2E24",
      faixaChao: "#6DC97D",
      estrelas: false,
    },
  },
  {
    numero: 4,
    nome: "Vento Azul",
    velocidade: 405,
    duracaoSegundos: 30,
    clima: {
      ceuTopo: "#DFEEFA",
      ceuBase: "#B6D6F2",
      solOuLua: "#FFF2B2",
      forma1: "#1D5EA8",
      forma2: "#F0B917",
      forma3: "#D93829",
      chao: "#182436",
      faixaChao: "#4E92DE",
      estrelas: false,
    },
  },
  {
    numero: 5,
    nome: "Tarde Terracota",
    velocidade: 440,
    duracaoSegundos: 31,
    clima: {
      ceuTopo: "#FCE2D2",
      ceuBase: "#F2B694",
      solOuLua: "#D93829",
      forma1: "#A82A1E",
      forma2: "#F0B917",
      forma3: "#1D5EA8",
      chao: "#2E1C1A",
      faixaChao: "#F0B917",
      estrelas: false,
    },
  },
  {
    numero: 6,
    nome: "Pôr do Sol Cubista",
    velocidade: 475,
    duracaoSegundos: 32,
    clima: {
      ceuTopo: "#E88B6B",
      ceuBase: "#F4C27F",
      solOuLua: "#FFF0A6",
      forma1: "#5B2A5E",
      forma2: "#D93829",
      forma3: "#1D5EA8",
      chao: "#26182B",
      faixaChao: "#F77F1E",
      estrelas: false,
    },
  },
  {
    numero: 7,
    nome: "Crepúsculo Índigo",
    velocidade: 510,
    duracaoSegundos: 34,
    clima: {
      ceuTopo: "#273A6B",
      ceuBase: "#5A6CA8",
      solOuLua: "#FFE699",
      forma1: "#F0B917",
      forma2: "#D93829",
      forma3: "#3E9B4F",
      chao: "#141A2E",
      faixaChao: "#F0B917",
      estrelas: true,
    },
  },
  {
    numero: 8,
    nome: "Noite na Galeria",
    velocidade: 545,
    duracaoSegundos: 35,
    clima: {
      ceuTopo: "#141B30",
      ceuBase: "#243459",
      solOuLua: "#F5EFE0",
      forma1: "#1D5EA8",
      forma2: "#F0B917",
      forma3: "#D93829",
      chao: "#0D111F",
      faixaChao: "#4E92DE",
      estrelas: true,
    },
  },
  {
    numero: 9,
    nome: "Tempestade Elétrica",
    velocidade: 580,
    duracaoSegundos: 36,
    clima: {
      ceuTopo: "#1A1D29",
      ceuBase: "#323A52",
      solOuLua: "#FFD633",
      forma1: "#F0B917",
      forma2: "#D93829",
      forma3: "#4E92DE",
      chao: "#10121A",
      faixaChao: "#FFD633",
      estrelas: true,
    },
  },
  {
    numero: 10,
    nome: "Aurora Bauhaus",
    velocidade: 620,
    duracaoSegundos: 38,
    clima: {
      ceuTopo: "#121324",
      ceuBase: "#2A244A",
      solOuLua: "#FFF5CC",
      forma1: "#D93829",
      forma2: "#F0B917",
      forma3: "#3E9B4F",
      chao: "#0C0D17",
      faixaChao: "#52D969",
      estrelas: true,
    },
  },
];

// Função auxiliar para encontrar uma cor pelo ID
export function obterCorPorId(idCor) {
  return CORES_PERSONAGEM.find((c) => c.id === idCor) || CORES_PERSONAGEM[0];
}

// Calcula o bônus de velocidade no modo 2P quando um jogador está atrás do adversário
export function calcularMultiplicadorVelocidade2P(xProprio, xAdversario) {
  const atraso = xAdversario - xProprio;
  if (atraso <= FISICA.DISTANCIA_TURBO_2P) return 1;
  const faixa = Math.max(1, FISICA.DISTANCIA_MAX_TURBO_2P - FISICA.DISTANCIA_TURBO_2P);
  const proporcao = Math.min(1, (atraso - FISICA.DISTANCIA_TURBO_2P) / faixa);
  const bonus =
    FISICA.BONUS_VELOCIDADE_ATRAS_MIN +
    proporcao * (FISICA.BONUS_VELOCIDADE_ATRAS_MAX - FISICA.BONUS_VELOCIDADE_ATRAS_MIN);
  return 1 + bonus;
}

/**
 * Alterna a velocidade no modo 2P de 5 em 5 segundos:
 * - Primeiros 5s (turno 0): adversário/Bot (slot 1) um pouco mais rápido; você (slot 0) normal.
 * - Próximos 5s (turno 1): você (slot 0) um pouco mais rápido; adversário/Bot (slot 1) normal.
 * - Nos últimos 10% da fase (reta final), desliga para a chegada ser 100% justa!
 */
export function obterTurnoVelocidade2P(tempoFase, slotJogador = 0, emRetaFinal = false) {
  if (emRetaFinal) {
    return {
      ativo: false,
      emRetaFinal: true,
      meuTurno: false,
      slotMaisRapido: -1,
      bonus: 0,
      segundosRestantes: 0,
    };
  }
  const tempo = Math.max(0, tempoFase || 0);
  const intervalo = FISICA.INTERVALO_TURNO_VELOCIDADE_2P;
  const indiceTurno = Math.floor(tempo / intervalo);
  const slotMaisRapido = indiceTurno % 2 === 0 ? 1 : 0;
  const meuTurno = slotJogador === slotMaisRapido;
  const segundosRestantes = Math.max(1, Math.ceil(intervalo - (tempo % intervalo)));
  return {
    ativo: true,
    emRetaFinal: false,
    meuTurno,
    slotMaisRapido,
    bonus: meuTurno ? FISICA.BONUS_TURNO_VELOCIDADE_2P : 0,
    segundosRestantes,
  };
}
