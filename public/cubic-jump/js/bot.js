/**
 * ============================================================================
 * BOT SIMULADOR DE 2º JOGADOR — CUBIC JUMP (MODO 2P VS BOT)
 * ============================================================================
 * Olá, Daniel! 👋
 * Este arquivo cria o "RoboCubo", um bot que corre no MESMO mapa que você,
 * usando a MESMA física (pulo, pulo duplo, agachar, pedras, fogos e moedas/vidas
 * compartilhadas!). Você pode ajustar a inteligência dele logo abaixo!
 */

import {
  CORES_PERSONAGEM,
  FISICA,
  REGRAS,
  TELA,
  calcularMultiplicadorVelocidade2P,
  obterTurnoVelocidade2P,
} from "./configuracoes.js";

function colideRetangulo(a, b) {
  return (
    a.x < b.x + b.largura &&
    a.x + a.largura > b.x &&
    a.y < b.y + b.altura &&
    a.y + a.altura > b.y
  );
}

// Dica para o Daniel: mude estes números para deixar o Bot mais fácil ou difícil!
export const CONFIG_BOT = {
  APELIDO: "RoboCubo",
  CHANCE_ERRO_INICIAL: 0.11, // Na Fase 1, erra ~11% dos obstáculos (amigável, sem travar!)
  CHANCE_ERRO_FINAL: 0.05, // Na Fase 10, fica bem esperto (~5% de erro)
  CHANCE_BUSCAR_MOEDA: 0.65, // Chance de pular para disputar moedas com você
  TEMPO_FOCO_APOS_ERRO: 1.8, // Após errar, foca 100% por 1.8s para sair do erro e voltar à corrida
  // Quando vocês estão empatados, o Bot fica um pouquinho atrás para não ficar grudado!
  DISTANCIA_ATRAS_EMPATE: 74, // Pixels atrás de você quando empatados (~1 cubo + folga)
  MARGEM_EMPATE_FRENTE: 46, // Se estiver quase empatado um tiquinho à frente, também recua
  REDUCAO_VELOCIDADE_EMPATE: 0.1, // Reduz até 10% a velocidade para desgrudar suavemente
  MARGEM_EMPATE_CHEGADA: 36, // Se cruzarem a linha de chegada empatados/colados, você ganha!
};

/**
 * Escolhe uma cor inicial para o bot diferente da cor do jogador.
 */
export function escolherCorInicialBot(corJogador) {
  const opcoes = CORES_PERSONAGEM.filter((c) => c.id !== corJogador);
  const preferida = opcoes.find((c) => c.id === "azul") || opcoes[0];
  return preferida ? preferida.id : "azul";
}

/**
 * Entre uma fase e outra, se o bot tiver moedas sobrando, ele pode comprar
 * uma cor nova na loja — igual a um jogador de verdade!
 */
export function botComprarCorEntreFases(corAtualBot, corJogador, moedasBot) {
  const candidatas = CORES_PERSONAGEM.filter(
    (c) => c.preco > 0 && c.id !== corAtualBot && c.id !== corJogador && moedasBot >= c.preco
  );
  if (candidatas.length === 0 || Math.random() > 0.65) {
    return { comprou: false, cor: corAtualBot, moedas: moedasBot };
  }
  // Prefere a cor mais cara que consegue pagar
  const escolhida = candidatas[candidatas.length - 1];
  return {
    comprou: true,
    cor: escolhida.id,
    moedas: moedasBot - escolhida.preco,
    nomeCor: escolhida.nome,
  };
}

export class BotCubicJump {
  constructor({ mapa, corId = "azul", apelido = CONFIG_BOT.APELIDO, moedas = 0 }) {
    this.mapa = mapa;
    this.corId = corId;
    this.apelido = apelido;
    this.moedas = Math.max(0, moedas);
    this.vidas = REGRAS.VIDAS_INICIAIS;

    this.estado = {
      xMundo: -CONFIG_BOT.DISTANCIA_ATRAS_EMPATE,
      y: TELA.Y_CHAO - FISICA.ALTURA_EM_PE,
      vy: 0,
      largura: FISICA.LARGURA_EM_PE,
      altura: FISICA.ALTURA_EM_PE,
      noChao: true,
      agachado: false,
      pulosRestantes: FISICA.MAX_PULOS,
      tempoCoyote: 0,
      tempoRecuo: 0,
      tempoInvencivel: 0,
      tempoDanoVisual: 0,
      finalizado: false,
    };

    // Controles internos decididos pela IA do Bot
    this.tempoAgachar = 0;
    this.cooldownPulo = 0;
    this.tempoFocoRecuperacao = 0;
    this.decisoesObstaculo = new Map();
    this.decisoesMoeda = new Map();

    // Dificuldade cresce suavemente da Fase 1 até a Fase 10
    const progressoFase = ((mapa?.fase?.numero || 1) - 1) / 9;
    this.chanceErro =
      CONFIG_BOT.CHANCE_ERRO_INICIAL +
      (CONFIG_BOT.CHANCE_ERRO_FINAL - CONFIG_BOT.CHANCE_ERRO_INICIAL) * progressoFase;
  }

  _decisaoDoObstaculo(obsId) {
    if (!this.decisoesObstaculo.has(obsId)) {
      // Se acabou de errar, fica focado para não encadear erros seguidos!
      const podeErrar = this.tempoFocoRecuperacao <= 0;
      this.decisoesObstaculo.set(obsId, {
        vaiErrar: podeErrar && Math.random() < this.chanceErro,
        folgaX: (Math.random() - 0.45) * 24,
      });
    }
    return this.decisoesObstaculo.get(obsId);
  }

  /**
   * Chamado sempre que o Bot bate em uma pedra ou encosta no fogo:
   * limpa o "vaiErrar" desse obstáculo e dos próximos imediatos para ele
   * conseguir sair do erro na próxima tentativa sem ficar preso!
   */
  _ativarRecuperacaoAposErro(obsBatido) {
    this.tempoFocoRecuperacao = CONFIG_BOT.TEMPO_FOCO_APOS_ERRO;
    const xRef = obsBatido ? obsBatido.x : this.estado.xMundo;

    for (const obs of this.mapa.obstaculos) {
      if (obs.x + obs.largura < xRef - 40) continue;
      if (obs.x > xRef + 340) break;
      this.decisoesObstaculo.set(obs.id, {
        vaiErrar: false,
        folgaX: 16, // Margem generosa para saltar/agachar com segurança!
      });
    }
  }

  _querBuscarMoeda(moedaId) {
    if (!this.decisoesMoeda.has(moedaId)) {
      this.decisoesMoeda.set(moedaId, Math.random() < CONFIG_BOT.CHANCE_BUSCAR_MOEDA);
    }
    return this.decisoesMoeda.get(moedaId);
  }

  _podeLevantarSemBater() {
    const b = this.estado;
    if (!b.agachado) return true;
    const caixaEmPe = {
      x: b.xMundo,
      y: b.y + b.altura - FISICA.ALTURA_EM_PE,
      largura: FISICA.LARGURA_EM_PE,
      altura: FISICA.ALTURA_EM_PE,
    };
    for (const obs of this.mapa.obstaculos) {
      if (obs.tipo !== "pedra") continue;
      if (obs.x > caixaEmPe.x + caixaEmPe.largura + 10) break;
      if (colideRetangulo(caixaEmPe, obs)) return false;
    }
    return true;
  }

  _decidirAcoes(velFase) {
    const b = this.estado;
    let querPular = false;
    let querAgachar = this.tempoAgachar > 0;

    if (b.tempoRecuo > 0.12) {
      return { querPular: false, querAgachar: false };
    }

    // 1. Olha os próximos obstáculos (até 2 à frente, para lidar bem com combos!)
    const distanciaVisao = velFase * 0.48 + 90;
    const proximos = [];
    for (const obs of this.mapa.obstaculos) {
      if (obs.x + obs.largura < b.xMundo - 4) continue;
      if (obs.x > b.xMundo + b.largura + distanciaVisao) break;
      proximos.push(obs);
      if (proximos.length >= 2) break;
    }

    const proximoObs = proximos[0] || null;

    for (const obs of proximos) {
      const dec = this._decisaoDoObstaculo(obs.id);
      if (dec.vaiErrar) continue;

      const distFrente = obs.x - (b.xMundo + b.largura);

      if (obs.nivel === "chao") {
        // Janela confortável para pular tanto em velocidade normal quanto logo após recuo
        const janelaPulo = Math.max(95, velFase * 0.29 + dec.folgaX);
        if (distFrente <= janelaPulo && obs.x + obs.largura > b.xMundo + 6) {
          if (b.noChao || b.tempoCoyote > 0) {
            // Só pula no chão se ainda estiver antes do obstáculo (ou quase encostando)
            if (distFrente >= -14) {
              querPular = true;
              break;
            }
          } else if (
            b.vy > -40 &&
            b.pulosRestantes > 0 &&
            b.y + b.altura > obs.y - 10
          ) {
            // Usa pulo duplo no ar para não cair em cima do fogo ou na frente de uma segunda pedra!
            querPular = true;
            break;
          }
        }
      } else if (obs.nivel === "medio") {
        const janelaAgachar = Math.max(90, velFase * 0.28 + dec.folgaX);
        if (distFrente <= janelaAgachar && obs.x + obs.largura > b.xMundo - 10) {
          const jaEstaBemAcima = !b.noChao && b.y + b.altura < obs.y + 12;
          if (jaEstaBemAcima) {
            // Se já está por cima do obstáculo médio, usa pulo duplo se estiver caindo nele
            if (b.vy > 0 && b.pulosRestantes > 0) {
              querPular = true;
              break;
            }
          } else {
            // Agacha no chão OU usa queda rápida no ar para pousar já agachado embaixo!
            querAgachar = true;
            this.tempoAgachar = Math.max(this.tempoAgachar, 0.26);
            break;
          }
        }
      } else if (obs.nivel === "alto" && obs.tipo === "fogo") {
        // Se está no ar indo em direção a um fogo alto, cai rápido para passar embaixo
        if (!b.noChao && distFrente < velFase * 0.28 && b.y < obs.y + obs.altura + 14) {
          querAgachar = true;
          break;
        }
      }
    }

    // 2. Se não está evitando perigo imediato, tenta disputar corações e moedas!
    if (!querPular && !querAgachar && (b.noChao || b.tempoCoyote > 0)) {
      const temPerigoAlto =
        proximoObs &&
        proximoObs.nivel === "alto" &&
        proximoObs.tipo === "fogo" &&
        proximoObs.x - (b.xMundo + b.largura) < velFase * 0.35;

      const temPerigoMedioLogo =
        proximoObs &&
        proximoObs.nivel === "medio" &&
        proximoObs.x - (b.xMundo + b.largura) < velFase * 0.38;

      if (!temPerigoAlto && !temPerigoMedioLogo) {
        // Prioridade 1: coração se perdeu alguma vida
        if (this.vidas < REGRAS.VIDAS_MAXIMAS) {
          for (const vida of this.mapa.vidas) {
            if (vida.coletada || vida.pendente) continue;
            const d = vida.x - (b.xMundo + b.largura);
            if (d > -10 && d < velFase * 0.24 && vida.y < b.y - 12) {
              querPular = true;
              break;
            }
          }
        }
        // Prioridade 2: moedas próximas
        if (!querPular) {
          for (const moeda of this.mapa.moedas) {
            if (moeda.coletada || moeda.pendente) continue;
            const d = moeda.x - (b.xMundo + b.largura);
            if (d > velFase * 0.26) break;
            if (d > -10 && moeda.y < b.y - 14 && this._querBuscarMoeda(moeda.id)) {
              querPular = true;
              break;
            }
          }
        }
      }
    }

    return { querPular, querAgachar };
  }

  /**
   * Calcula o multiplicador de velocidade do Bot em relação ao jogador:
   * - A cada 5 segundos alterna quem corre um pouco mais rápido (+6% no turno do Bot).
   * - Se ficar muito atrás, ganha o turbo 2P até encostar na distância de empate.
   * - Se estiver empatado fora do seu turno rápido, desacelera suavemente
   *   para ficar sempre um pouco atrás de você!
   * - Se abrir boa vantagem na frente (ex.: você bateu na pedra), corre normal + turno.
   */
  _calcularMultiplicadorVelocidade(
    xAdversario,
    adversarioEmRecuo = false,
    turnoBot = null
  ) {
    if (xAdversario === undefined || this.estado.tempoRecuo > 0) {
      return 1;
    }

    const bonusTurno = turnoBot?.bonus || 0;
    const xAlvoEmpate = xAdversario - CONFIG_BOT.DISTANCIA_ATRAS_EMPATE;
    const xBot = this.estado.xMundo;

    // 1. Muito atrás do ponto de empate -> ativa o turbo para alcançar até ficar logo atrás
    if (xBot < xAlvoEmpate) {
      return calcularMultiplicadorVelocidade2P(xBot, xAlvoEmpate) + bonusTurno;
    }

    // 2. Empatados -> no turno rápido do Bot ele corre mais rápido; no turno normal recua um pouco atrás
    const limiteFrenteEmpate = xAdversario + CONFIG_BOT.MARGEM_EMPATE_FRENTE;
    if (!adversarioEmRecuo && xBot <= limiteFrenteEmpate) {
      if (turnoBot?.meuTurno) {
        return 1 + bonusTurno;
      }
      const excesso = xBot - xAlvoEmpate;
      const proporcao = Math.min(1, excesso / CONFIG_BOT.DISTANCIA_ATRAS_EMPATE);
      return 1 - CONFIG_BOT.REDUCAO_VELOCIDADE_EMPATE * proporcao;
    }

    // 3. Claramente na frente -> mantém velocidade normal da fase + turno de 5s
    return 1 + bonusTurno;
  }

  /**
   * Atualiza um quadro da simulação do Bot.
   * Retorna: "chegada", "sem_vidas" ou null.
   */
  atualizar(dt, callbacks = {}) {
    const b = this.estado;
    if (b.finalizado || this.vidas <= 0) return null;

    const velFase = this.mapa.fase.velocidade;
    // Competitividade 2P + turno alternado de 5s (Bot = slot 1, desligado nos últimos 10%) + efeito de empate
    const turnoBot = obterTurnoVelocidade2P(
      callbacks.tempoFase ?? 0,
      1,
      Boolean(callbacks.emRetaFinal)
    );
    const multVelocidade = this._calcularMultiplicadorVelocidade(
      callbacks.xAdversario,
      callbacks.adversarioEmRecuo,
      turnoBot
    );
    const velAtual = velFase * multVelocidade;

    if (b.tempoInvencivel > 0) b.tempoInvencivel = Math.max(0, b.tempoInvencivel - dt);
    if (b.tempoDanoVisual > 0) b.tempoDanoVisual = Math.max(0, b.tempoDanoVisual - dt);
    if (this.tempoAgachar > 0) this.tempoAgachar = Math.max(0, this.tempoAgachar - dt);
    if (this.cooldownPulo > 0) this.cooldownPulo = Math.max(0, this.cooldownPulo - dt);
    if (this.tempoFocoRecuperacao > 0) {
      this.tempoFocoRecuperacao = Math.max(0, this.tempoFocoRecuperacao - dt);
    }

    const { querPular, querAgachar } = this._decidirAcoes(velAtual);

    // 1. Agachamento
    if (querAgachar && b.noChao && !b.agachado) {
      const base = b.y + b.altura;
      b.agachado = true;
      b.largura = FISICA.LARGURA_AGACHADA;
      b.altura = FISICA.ALTURA_AGACHADA;
      b.y = base - b.altura;
    } else if (!querAgachar && b.agachado && this._podeLevantarSemBater()) {
      const base = b.y + b.altura;
      b.agachado = false;
      b.largura = FISICA.LARGURA_EM_PE;
      b.altura = FISICA.ALTURA_EM_PE;
      b.y = base - b.altura;
    }

    // 2. Pulo simples e pulo duplo (máximo 2 pulos!)
    if (b.noChao) {
      b.tempoCoyote = FISICA.TEMPO_COYOTE;
      b.pulosRestantes = FISICA.MAX_PULOS;
    } else if (b.tempoCoyote > 0) {
      b.tempoCoyote = Math.max(0, b.tempoCoyote - dt);
    } else if (b.pulosRestantes >= FISICA.MAX_PULOS) {
      b.pulosRestantes = Math.max(0, FISICA.MAX_PULOS - 1);
    }

    if (querPular && this.cooldownPulo <= 0 && b.tempoRecuo <= 0.12) {
      const podeChao = b.tempoCoyote > 0;
      const podeAr = !podeChao && b.pulosRestantes > 0;
      if (podeChao || podeAr) {
        if (b.agachado && this._podeLevantarSemBater()) {
          const base = b.y + b.altura;
          b.agachado = false;
          b.largura = FISICA.LARGURA_EM_PE;
          b.altura = FISICA.ALTURA_EM_PE;
          b.y = base - b.altura;
        }
        if (podeChao) {
          b.vy = FISICA.FORCA_PULO;
          b.pulosRestantes = Math.max(0, FISICA.MAX_PULOS - 1);
        } else {
          b.vy = FISICA.FORCA_PULO_DUPLO;
          b.pulosRestantes -= 1;
        }
        b.noChao = false;
        b.tempoCoyote = 0;
        this.cooldownPulo = 0.16;
      }
    }

    // 3. Movimento horizontal (corrida automática ou recuo da pedra)
    const yAnterior = b.y;
    const baseAnterior = yAnterior + b.altura;

    if (b.tempoRecuo > 0) {
      b.tempoRecuo = Math.max(0, b.tempoRecuo - dt);
      b.xMundo = Math.max(
        -CONFIG_BOT.DISTANCIA_ATRAS_EMPATE,
        b.xMundo - FISICA.VELOCIDADE_RECUO_PEDRA * dt
      );
    } else {
      b.xMundo += velAtual * dt;
    }

    // 4. Física vertical
    const gravidade = querAgachar && !b.noChao
      ? FISICA.GRAVIDADE_QUEDA_RAPIDA
      : FISICA.GRAVIDADE;
    b.vy += gravidade * dt;
    b.y += b.vy * dt;

    if (b.y < 10) {
      b.y = 10;
      if (b.vy < 0) b.vy = 0;
    }

    // 5. Chão principal
    b.noChao = false;
    if (b.y + b.altura >= TELA.Y_CHAO) {
      b.y = TELA.Y_CHAO - b.altura;
      b.vy = 0;
      b.noChao = true;
    }

    // 6. Colisão com obstáculos (mesmas regras do jogador!)
    const caixaBot = {
      x: b.xMundo + 4,
      y: b.y + 3,
      largura: b.largura - 8,
      altura: b.altura - 4,
    };

    for (const obs of this.mapa.obstaculos) {
      if (obs.x + obs.largura < b.xMundo - 80) continue;
      if (obs.x > b.xMundo + b.largura + 80) break;

      if (obs.tipo === "pedra") {
        if (colideRetangulo(caixaBot, obs)) {
          if (baseAnterior <= obs.y + 15 && b.vy >= 0) {
            b.y = obs.y - b.altura;
            b.vy = 0;
            b.noChao = true;
            caixaBot.y = b.y + 3;
          } else if (yAnterior >= obs.y + obs.altura - 14 && b.vy < 0) {
            b.y = obs.y + obs.altura;
            b.vy = 60;
            caixaBot.y = b.y + 3;
          } else if (b.tempoRecuo <= 0) {
            b.xMundo = Math.max(0, obs.x - b.largura - 2);
            b.tempoRecuo = FISICA.TEMPO_RECUO_PEDRA;
            b.vy = Math.min(b.vy, -190);
            b.noChao = false;
            // Aprende com o erro para passar desta pedra na retomada!
            this._ativarRecuperacaoAposErro(obs);
            if (this.moedas > 0) {
              this.moedas -= 1;
            } else if (b.tempoInvencivel <= 0) {
              if (this._sofrerDano()) return "sem_vidas";
            }
          }
        }
      } else if (obs.tipo === "fogo") {
        const caixaFogo = {
          x: obs.x + 11,
          y: obs.y + 13,
          largura: obs.largura - 22,
          altura: obs.altura - 16,
        };
        if (b.tempoInvencivel <= 0 && colideRetangulo(caixaBot, caixaFogo)) {
          this._ativarRecuperacaoAposErro(obs);
          if (this._sofrerDano()) return "sem_vidas";
        }
      }
    }

    // 7. Coleta de Moedas COMPARTILHADAS (se o Bot pegar, some para o jogador!)
    for (const moeda of this.mapa.moedas) {
      if (moeda.coletada || moeda.pendente) continue;
      if (moeda.x > b.xMundo + b.largura + 40) break;
      if (colideRetangulo(caixaBot, moeda)) {
        moeda.coletada = true;
        this.moedas += 1;
        callbacks.onBotPegouItem?.("moeda", moeda);
      }
    }

    // 8. Coleta de Corações COMPARTILHADOS
    for (const vida of this.mapa.vidas) {
      if (vida.coletada || vida.pendente) continue;
      if (colideRetangulo(caixaBot, vida)) {
        vida.coletada = true;
        if (this.vidas < REGRAS.VIDAS_MAXIMAS) {
          this.vidas = Math.min(REGRAS.VIDAS_MAXIMAS, this.vidas + 1);
        }
        callbacks.onBotPegouItem?.("vida", vida);
      }
    }

    // 9. Verifica linha de chegada
    if (b.xMundo >= this.mapa.distanciaTotal) {
      b.finalizado = true;
      return "chegada";
    }

    return null;
  }

  _sofrerDano() {
    this.vidas = Math.max(0, this.vidas - 1);
    this.estado.tempoInvencivel = FISICA.TEMPO_INVENCIVEL_FOGO;
    this.estado.tempoDanoVisual = 0.45;
    return this.vidas <= 0;
  }

  obterEstadoVisual() {
    const b = this.estado;
    return {
      xMundo: b.xMundo,
      xAlvo: b.xMundo,
      vx: 0,
      baseY: Math.min(TELA.Y_CHAO, b.y + b.altura),
      baseYAlvo: Math.min(TELA.Y_CHAO, b.y + b.altura),
      agachado: b.agachado,
      corId: this.corId,
      apelido: this.apelido,
      vidas: this.vidas,
      dano: b.tempoDanoVisual > 0,
      recuo: b.tempoRecuo > 0,
      finalizado: b.finalizado,
      recebeuSync: true,
    };
  }
}
