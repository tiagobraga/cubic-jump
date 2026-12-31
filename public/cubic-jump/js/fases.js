/**
 * ============================================================================
 * GERADOR DETERMINÍSTICO DAS 10 FASES
 * ============================================================================
 * Gera todos os obstáculos (pedras e fogos nos 3 níveis de altura),
 * moedas raras (máximo 7 por fase) e vidas raras (corações).
 *
 * Por que usamos uma "semente" (número secreto)?
 * Porque no modo online de 2 jogadores, os dois recebem a MESMA semente
 * e assim jogam exatamente no MESMO mapa!
 */

import { FASES, OBSTACULOS, REGRAS, TELA } from "./configuracoes.js";

/**
 * Gerador de números aleatórios previsíveis (Mulberry32).
 * Sempre que recebe a mesma semente, gera a mesma sequência de números!
 */
function criarAleatorio(semente) {
  let estado = (semente >>> 0) || 123456789;
  return function proximo() {
    estado = (estado + 0x6d2b79f5) | 0;
    let t = Math.imul(estado ^ (estado >>> 15), 1 | estado);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Calcula o Y do topo de um obstáculo baseado no nível: 'chao', 'medio' ou 'alto'.
 */
function calcularYObstaculo(nivel) {
  const elevacao = OBSTACULOS.ALTURAS[nivel] ?? 0;
  return TELA.Y_CHAO - OBSTACULOS.TAMANHO - elevacao;
}

/**
 * Gera o mapa completo de uma fase (1 a 10).
 */
export function gerarMapaDaFase(numeroFase, sementeBase = 2026) {
  const indice = Math.max(0, Math.min(FASES.length - 1, numeroFase - 1));
  const configFase = FASES[indice];
  const aleatorio = criarAleatorio(sementeBase * 97 + numeroFase * 7919);

  const distanciaTotal = Math.round(
    configFase.velocidade * configFase.duracaoSegundos
  );

  const obstaculos = [];
  const moedas = [];
  const vidas = [];

  // Dá um respiro inicial antes do primeiro obstáculo (~2 segundos)
  let xAtual = Math.round(TELA.POSICAO_X_PERSONAGEM + configFase.velocidade * 1.9);
  const xLimite = distanciaTotal - Math.round(configFase.velocidade * 1.6);

  // Espaçamento mínimo justo baseado na velocidade da fase
  const tempoReacaoBase = Math.max(0.95, 1.48 - indice * 0.05);
  const espacoMinimo = configFase.velocidade * tempoReacaoBase;
  const espacoExtraMax = configFase.velocidade * 0.55;

  // Lista de lugares bons para esconder moedas ou coração depois
  const pontosDeColetavel = [];

  let idObstaculo = 1;
  while (xAtual < xLimite) {
    const r = aleatorio();
    const tam = OBSTACULOS.TAMANHO;

    // Escolhe um padrão divertido e 100% possível de vencer!
    if (r < 0.24) {
      // Padrão 1: Pedra no chão (pula por cima ou corre sobre o topo dela!)
      obstaculos.push({
        id: idObstaculo++,
        tipo: "pedra",
        nivel: "chao",
        x: xAtual,
        y: calcularYObstaculo("chao"),
        largura: tam,
        altura: tam,
      });
      pontosDeColetavel.push({ x: xAtual + 8, y: calcularYObstaculo("chao") - 68 });
      xAtual += espacoMinimo + aleatorio() * espacoExtraMax;
    } else if (r < 0.46) {
      // Padrão 2: Fogo no chão (pula!)
      obstaculos.push({
        id: idObstaculo++,
        tipo: "fogo",
        nivel: "chao",
        x: xAtual,
        y: calcularYObstaculo("chao"),
        largura: tam,
        altura: tam,
      });
      pontosDeColetavel.push({ x: xAtual + 8, y: calcularYObstaculo("chao") - 74 });
      xAtual += espacoMinimo + aleatorio() * espacoExtraMax;
    } else if (r < 0.64) {
      // Padrão 3: Obstáculo flutuando a MÉDIA altura (agacha por baixo ou pula por cima!)
      const tipo = aleatorio() < 0.55 ? "fogo" : "pedra";
      obstaculos.push({
        id: idObstaculo++,
        tipo,
        nivel: "medio",
        x: xAtual,
        y: calcularYObstaculo("medio"),
        largura: tam,
        altura: tam,
      });
      // Moeda bem baixinha para recompensar quem agachou!
      pontosDeColetavel.push({ x: xAtual + 8, y: TELA.Y_CHAO - 34 });
      xAtual += espacoMinimo + aleatorio() * espacoExtraMax;
    } else if (r < 0.78) {
      // Padrão 4: Obstáculo flutuando no ALTO (cuidado ao pular! Pode ter moeda lá embaixo ou pedra antes)
      const tipo = aleatorio() < 0.5 ? "pedra" : "fogo";
      obstaculos.push({
        id: idObstaculo++,
        tipo,
        nivel: "alto",
        x: xAtual,
        y: calcularYObstaculo("alto"),
        largura: tam,
        altura: tam,
      });
      // Se for pedra alta, dá para alcançar pulando e pegar moeda no topo!
      if (tipo === "pedra") {
        pontosDeColetavel.push({ x: xAtual + 8, y: calcularYObstaculo("alto") - 46 });
      } else {
        pontosDeColetavel.push({ x: xAtual + 8, y: TELA.Y_CHAO - 42 });
      }
      xAtual += espacoMinimo * 0.92 + aleatorio() * espacoExtraMax;
    } else if (r < 0.90) {
      // Padrão 5: Plataforma de 2 pedras no chão (corre deslizando sobre elas!)
      obstaculos.push({
        id: idObstaculo++,
        tipo: "pedra",
        nivel: "chao",
        x: xAtual,
        y: calcularYObstaculo("chao"),
        largura: tam,
        altura: tam,
      });
      obstaculos.push({
        id: idObstaculo++,
        tipo: "pedra",
        nivel: "chao",
        x: xAtual + tam + 2,
        y: calcularYObstaculo("chao"),
        largura: tam,
        altura: tam,
      });
      pontosDeColetavel.push({
        x: xAtual + tam * 0.65,
        y: calcularYObstaculo("chao") - 60,
      });
      xAtual += tam + espacoMinimo * 1.12 + aleatorio() * espacoExtraMax;
    } else {
      // Padrão 6: Combo "Salto & Agacha" (pedra no chão seguida de obstáculo médio mais à frente)
      obstaculos.push({
        id: idObstaculo++,
        tipo: "pedra",
        nivel: "chao",
        x: xAtual,
        y: calcularYObstaculo("chao"),
        largura: tam,
        altura: tam,
      });
      const xSegundo = xAtual + Math.round(configFase.velocidade * 0.92);
      if (xSegundo < xLimite) {
        obstaculos.push({
          id: idObstaculo++,
          tipo: aleatorio() < 0.6 ? "fogo" : "pedra",
          nivel: "medio",
          x: xSegundo,
          y: calcularYObstaculo("medio"),
          largura: tam,
          altura: tam,
        });
        pontosDeColetavel.push({ x: xSegundo + 8, y: TELA.Y_CHAO - 34 });
        xAtual = xSegundo + espacoMinimo + aleatorio() * espacoExtraMax;
      } else {
        xAtual += espacoMinimo;
      }
    }
  }

  // Embaralha os pontos candidatos de forma determinística para distribuir moedas e vidas
  for (let i = pontosDeColetavel.length - 1; i > 0; i--) {
    const j = Math.floor(aleatorio() * (i + 1));
    [pontosDeColetavel[i], pontosDeColetavel[j]] = [
      pontosDeColetavel[j],
      pontosDeColetavel[i],
    ];
  }

  // Quantidade de moedas: rara, entre MIN (4) e MAX (7) por fase!
  const qtdMoedas = Math.min(
    REGRAS.MAX_MOEDAS_POR_FASE,
    Math.min(
      pontosDeColetavel.length,
      REGRAS.MIN_MOEDAS_POR_FASE +
        Math.floor(
          aleatorio() *
            (REGRAS.MAX_MOEDAS_POR_FASE - REGRAS.MIN_MOEDAS_POR_FASE + 1)
        )
    )
  );

  for (let i = 0; i < qtdMoedas; i++) {
    const p = pontosDeColetavel[i];
    moedas.push({
      id: i + 1,
      x: p.x,
      y: p.y,
      largura: 34,
      altura: 34,
      coletada: false,
    });
  }

  // Vidas (corações): ainda mais raras! No máximo 1 por fase (e só em algumas fases)
  const temVida =
    numeroFase >= 2 &&
    pontosDeColetavel.length > qtdMoedas &&
    aleatorio() < REGRAS.CHANCE_VIDA_POR_FASE;

  if (temVida) {
    const p = pontosDeColetavel[qtdMoedas];
    vidas.push({
      id: 1,
      x: p.x,
      y: p.y,
      largura: 34,
      altura: 34,
      coletada: false,
    });
  }

  // Ordena por posição X para facilitar buscas
  moedas.sort((a, b) => a.x - b.x);
  vidas.sort((a, b) => a.x - b.x);

  return {
    fase: configFase,
    distanciaTotal,
    obstaculos,
    moedas,
    vidas,
  };
}
