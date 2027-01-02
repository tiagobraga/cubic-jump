/**
 * ============================================================================
 * MOTOR PRINCIPAL DO JOGO — CUBIC JUMP (1P e 2P)
 * ============================================================================
 * Controla o loop de 60 quadros por segundo, física de corrida automática,
 * pulo, agachamento, colisão com pedras (recuo frontal + plataforma por cima),
 * colisão com fogo (perda de vida), coleta de moedas/corações e renderização
 * do adversário em segundo plano no modo online.
 */

import {
  FISICA,
  OBSTACULOS,
  REGRAS,
  TELA,
  calcularMultiplicadorVelocidade2P,
  obterCorPorId,
  obterTurnoVelocidade2P,
} from "./configuracoes.js";
import { desenharCenarioBauhaus, desenharLinhaChegada } from "./cenario.js";
import { CONFIG_BOT } from "./bot.js";

function colideRetangulo(a, b) {
  return (
    a.x < b.x + b.largura &&
    a.x + a.largura > b.x &&
    a.y < b.y + b.altura &&
    a.y + a.altura > b.y
  );
}

export class MotorCubicJump {
  constructor(canvas, sprites, audio, callbacks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.sprites = sprites;
    this.audio = audio;
    this.callbacks = callbacks || {};

    this.canvas.width = TELA.LARGURA;
    this.canvas.height = TELA.ALTURA;
    this.ctx.imageSmoothingEnabled = false;

    this.rodando = false;
    this.pausado = false;
    this.idAnimacao = null;
    this.ultimoTimestamp = 0;

    // Estado da corrida atual
    this.mapa = null;
    this.tempoFase = 0;
    this.contagemLargada = 0;
    this.ultimoNumeroContagem = 0;
    this.tempoAvisoVai = 0;
    this.tremorTela = 0;
    this.particulas = [];
    this.textosFlutuantes = [];

    // Dados do jogador local
    this.corId = "vermelho";
    this.apelido = "";
    this.vidas = REGRAS.VIDAS_INICIAIS;
    this.moedasNaFase = 0;
    this.modoMultiplayer = false;
    this.slotJogador = 0;

    this.jogador = this._criarEstadoJogador();

    // Controles ativos
    this.controles = {
      pularPressionado: false,
      agacharSegurado: false,
      tempoAgacharGesto: 0, // Quando arrasta para baixo no celular
    };

    // Estado do adversário (usado no modo 2P online ou 2P contra Bot)
    this.adversario = null;
    this.bot = null;
    this.acumuladorSync = 0;
    this.inicioServidorMs = null;
    this.largadaLiberada = true;
    this.tempoEsperaLargada = 0;
    this.obterRelogioServidorMs = null;
    this.obterLatenciaMs = null;
    this.ultimoAgachadoEnviado = false;
  }

  _criarEstadoJogador() {
    return {
      xMundo: 0,
      y: TELA.Y_CHAO - FISICA.ALTURA_EM_PE,
      vy: 0,
      largura: FISICA.LARGURA_EM_PE,
      altura: FISICA.ALTURA_EM_PE,
      noChao: true,
      agachado: false,
      pulosRestantes: FISICA.MAX_PULOS,
      tempoCoyote: 0,
      bufferPulo: 0,
      tempoRecuo: 0,
      tempoInvencivel: 0,
      tempoDanoVisual: 0,
      multiplicadorTurbo: 1,
      finalizado: false,
    };
  }

  /**
   * Prepara e inicia uma nova fase.
   */
  iniciarFase({
    mapa,
    corId,
    apelido,
    vidas,
    modoMultiplayer = false,
    slotJogador = 0,
    adversarioInicial = null,
    bot = null,
    inicioServidorMs = null,
    obterRelogioServidorMs = null,
    obterLatenciaMs = null,
  }) {
    this.parar();
    this.mapa = mapa;
    this.corId = corId || "vermelho";
    this.apelido = apelido || "";
    this.vidas = Math.max(1, Math.min(REGRAS.VIDAS_MAXIMAS, vidas ?? REGRAS.VIDAS_INICIAIS));
    this.moedasNaFase = 0;
    this.modoMultiplayer = modoMultiplayer;
    this.slotJogador = slotJogador;
    this.bot = bot;

    this.tempoFase = 0;
    this.contagemLargada = FISICA.PASSOS_LARGADA * FISICA.DURACAO_PASSO_LARGADA;
    this.ultimoNumeroContagem = FISICA.PASSOS_LARGADA;
    this.tempoAvisoVai = 0;
    this.tremorTela = 0;
    this.particulas = [];
    this.textosFlutuantes = [];
    this.jogador = this._criarEstadoJogador();
    this.acumuladorSync = 0;
    this.ultimoAgachadoEnviado = false;

    // Largada sincronizada pelo relógio do servidor no modo 2P online
    this.obterRelogioServidorMs = obterRelogioServidorMs;
    this.obterLatenciaMs = obterLatenciaMs;
    this.inicioServidorMs = modoMultiplayer && !bot ? inicioServidorMs : null;
    this.tempoEsperaLargada = 0;
    this.largadaLiberada = this.inicioServidorMs === null;
    if (this.largadaLiberada) {
      this.audio?.tocarContagem(false);
    }

    this.controles.pularPressionado = false;
    this.controles.agacharSegurado = false;
    this.controles.tempoAgacharGesto = 0;

    if (bot) {
      this.adversario = bot.obterEstadoVisual();
    } else if (modoMultiplayer && adversarioInicial) {
      this.adversario = {
        xMundo: 0,
        xAlvo: 0,
        vx: mapa?.fase?.velocidade || 300,
        baseY: TELA.Y_CHAO,
        baseYAlvo: TELA.Y_CHAO,
        agachado: false,
        corId: adversarioInicial.corId || "azul",
        apelido: adversarioInicial.apelido || "Adversário",
        vidas: REGRAS.VIDAS_INICIAIS,
        dano: false,
        recuo: false,
        finalizado: false,
        recebeuSync: false,
      };
    } else {
      this.adversario = null;
    }

    this.rodando = true;
    this.pausado = false;
    this.ultimoTimestamp = performance.now();
    this._notificarHUD();

    const ciclo = (agora) => {
      if (!this.rodando) return;
      const dt = Math.min(0.05, (agora - this.ultimoTimestamp) / 1000);
      this.ultimoTimestamp = agora;

      if (!this.pausado) {
        this._atualizar(dt);
      }
      this._desenhar();

      this.idAnimacao = requestAnimationFrame(ciclo);
    };
    this.idAnimacao = requestAnimationFrame(ciclo);
  }

  parar() {
    this.rodando = false;
    if (this.idAnimacao) {
      cancelAnimationFrame(this.idAnimacao);
      this.idAnimacao = null;
    }
  }

  // --- Ações de controle (teclado, botões e gestos touch) ---
  solicitarPulo() {
    if (!this.rodando || this.pausado || this.jogador.finalizado || this.contagemLargada > 0) {
      return;
    }
    this.jogador.bufferPulo = FISICA.BUFFER_PULO;
    // Se estava agachado por gesto rápido, libera ao pular
    this.controles.tempoAgacharGesto = 0;
  }

  definirAgachar(ativo) {
    if (ativo && this.contagemLargada > 0) return;
    this.controles.agacharSegurado = Boolean(ativo);
    if (ativo && this.rodando && !this.pausado) {
      this.audio?.tocarAgachar();
    }
  }

  acionarAgacharPorGesto() {
    if (!this.rodando || this.pausado || this.contagemLargada > 0) return;
    this.controles.tempoAgacharGesto = 0.65;
    this.audio?.tocarAgachar();
  }

  /**
   * Atualiza o estado recebido da rede sobre o adversário (modo 2P),
   * compensando a latência da rede (dead reckoning) para os dois jogadores
   * enxergarem exatamente quem está na frente!
   */
  atualizarAdversario(dados) {
    const agachado = Boolean(dados.agachado);
    const alturaAtual = agachado ? FISICA.ALTURA_AGACHADA : FISICA.ALTURA_EM_PE;
    const baseYRecebida =
      dados.y !== undefined ? Math.min(TELA.Y_CHAO, dados.y + alturaAtual) : TELA.Y_CHAO;

    // Calcula a idade real do pacote usando o relógio sincronizado do servidor
    const agoraServ = this.obterRelogioServidorMs?.();
    let idadeMs = this.obterLatenciaMs?.() ?? 75;
    if (agoraServ !== null && agoraServ !== undefined && Number.isFinite(Number(dados.tEnvio))) {
      idadeMs = agoraServ - Number(dados.tEnvio);
    }
    const idadeSeg = Math.max(0, Math.min(0.35, idadeMs / 1000));

    const velPadrao = this.mapa?.fase?.velocidade || 300;
    const vxRecebido = Number.isFinite(Number(dados.vx))
      ? Number(dados.vx)
      : dados.recuo
      ? -FISICA.VELOCIDADE_RECUO_PEDRA
      : velPadrao;

    // Projeta onde o adversário está AGORA (posição enviada + velocidade * latência)
    const xBruto = Number(dados.x) || 0;
    const xProjetado = dados.finalizado
      ? Math.max(xBruto, this.mapa?.distanciaTotal || xBruto)
      : Math.max(0, xBruto + vxRecebido * idadeSeg);

    if (!this.adversario) {
      this.adversario = {
        xMundo: xProjetado,
        xAlvo: xProjetado,
        vx: vxRecebido,
        baseY: baseYRecebida,
        baseYAlvo: baseYRecebida,
        agachado,
        corId: dados.cor || "azul",
        apelido: dados.apelido || "",
        vidas: dados.vidas ?? REGRAS.VIDAS_INICIAIS,
        dano: Boolean(dados.dano),
        recuo: Boolean(dados.recuo),
        finalizado: Boolean(dados.finalizado),
        recebeuSync: true,
      };
      return;
    }

    const primeiroPacote = !this.adversario.recebeuSync;
    this.adversario.recebeuSync = true;
    this.adversario.xAlvo = xProjetado;
    this.adversario.vx = vxRecebido;
    if (primeiroPacote || Math.abs(xProjetado - this.adversario.xMundo) > 220) {
      this.adversario.xMundo = xProjetado;
    }
    if (dados.y !== undefined) {
      this.adversario.baseYAlvo = baseYRecebida;
      if (primeiroPacote) this.adversario.baseY = baseYRecebida;
    }
    this.adversario.agachado = agachado;
    if (dados.cor) this.adversario.corId = dados.cor;
    if (dados.apelido !== undefined) this.adversario.apelido = dados.apelido;
    if (dados.vidas !== undefined) this.adversario.vidas = dados.vidas;
    this.adversario.dano = Boolean(dados.dano);
    this.adversario.recuo = Boolean(dados.recuo);
    this.adversario.finalizado = Boolean(dados.finalizado);
  }

  _enviarEstadoImediato(velAtualX) {
    if (!this.modoMultiplayer || this.bot) return;
    const j = this.jogador;
    this.acumuladorSync = 0;
    this.ultimoAgachadoEnviado = j.agachado;
    this.callbacks.onEnviarEstadoRede?.({
      x: Math.round(j.xMundo),
      y: Math.round(j.y),
      vx: Math.round(velAtualX),
      vy: Math.round(j.vy),
      agachado: j.agachado,
      cor: this.corId,
      vidas: this.vidas,
      dano: j.tempoDanoVisual > 0,
      recuo: j.tempoRecuo > 0,
      finalizado: j.finalizado,
    });
  }

  _podeLevantarSemBater() {
    const j = this.jogador;
    if (!j.agachado) return true;
    const novaAltura = FISICA.ALTURA_EM_PE;
    const novaLargura = FISICA.LARGURA_EM_PE;
    const caixaEmPe = {
      x: j.xMundo,
      y: j.y + j.altura - novaAltura,
      largura: novaLargura,
      altura: novaAltura,
    };
    for (const obs of this.mapa.obstaculos) {
      if (obs.tipo !== "pedra") continue;
      if (obs.x > caixaEmPe.x + caixaEmPe.largura + 10) break;
      if (colideRetangulo(caixaEmPe, obs)) {
        return false;
      }
    }
    return true;
  }

  _estaNaRetaFinal2P() {
    if (!this.modoMultiplayer || !this.mapa) return false;
    const xLider = this.adversario
      ? Math.max(this.jogador.xMundo, this.adversario.xMundo)
      : this.jogador.xMundo;
    return xLider >= this.mapa.distanciaTotal * FISICA.RETA_FINAL_JUSTA_2P;
  }

  _atualizar(dt) {
    // Aguarda o instante exato de largada sincronizada no modo 2P online (~350ms)
    if (!this.largadaLiberada) {
      this.tempoEsperaLargada += dt;
      const agoraServ = this.obterRelogioServidorMs?.();
      if (
        this.tempoEsperaLargada >= 0.8 ||
        agoraServ === null ||
        agoraServ === undefined ||
        agoraServ >= this.inicioServidorMs
      ) {
        this.largadaLiberada = true;
        this.audio?.tocarContagem(false);
      } else {
        return;
      }
    }

    // Contagem regressiva antes da largada ("3, 2, 1, VAI!")
    if (this.contagemLargada > 0) {
      this.contagemLargada = Math.max(0, this.contagemLargada - dt);
      if (this.contagemLargada <= 0) {
        this.ultimoNumeroContagem = 0;
        this.tempoAvisoVai = FISICA.DURACAO_AVISO_VAI;
        this.audio?.tocarContagem(true);
        this.callbacks.onLargada?.();
      } else {
        const numeroAtual = Math.min(
          FISICA.PASSOS_LARGADA,
          Math.max(1, Math.ceil(this.contagemLargada / FISICA.DURACAO_PASSO_LARGADA))
        );
        if (numeroAtual < this.ultimoNumeroContagem) {
          this.ultimoNumeroContagem = numeroAtual;
          this.audio?.tocarContagem(false);
        }
      }
      return;
    }

    if (this.tempoAvisoVai > 0) {
      this.tempoAvisoVai = Math.max(0, this.tempoAvisoVai - dt);
    }

    const j = this.jogador;
    const velFase = this.mapa.fase.velocidade;
    let eventoImportanteRede = false;
    const emRetaFinal = this._estaNaRetaFinal2P();

    this.tempoFase += dt;
    if (this.tremorTela > 0) this.tremorTela = Math.max(0, this.tremorTela - dt * 28);
    if (j.tempoInvencivel > 0) j.tempoInvencivel = Math.max(0, j.tempoInvencivel - dt);
    if (j.tempoDanoVisual > 0) j.tempoDanoVisual = Math.max(0, j.tempoDanoVisual - dt);
    if (j.bufferPulo > 0) j.bufferPulo = Math.max(0, j.bufferPulo - dt);
    if (this.controles.tempoAgacharGesto > 0) {
      this.controles.tempoAgacharGesto = Math.max(0, this.controles.tempoAgacharGesto - dt);
    }

    const querAgachar =
      this.controles.agacharSegurado || this.controles.tempoAgacharGesto > 0;

    // 1. Atualiza estado de agachamento (mantendo os pés no mesmo nível!)
    if (querAgachar && j.noChao && !j.agachado) {
      const base = j.y + j.altura;
      j.agachado = true;
      j.largura = FISICA.LARGURA_AGACHADA;
      j.altura = FISICA.ALTURA_AGACHADA;
      j.y = base - j.altura;
    } else if (!querAgachar && j.agachado && this._podeLevantarSemBater()) {
      const base = j.y + j.altura;
      j.agachado = false;
      j.largura = FISICA.LARGURA_EM_PE;
      j.altura = FISICA.ALTURA_EM_PE;
      j.y = base - j.altura;
    }

    // 2. Executa pulo simples ou pulo duplo no ar (máximo de 2 pulos!)
    if (j.noChao) {
      j.tempoCoyote = FISICA.TEMPO_COYOTE;
      j.pulosRestantes = FISICA.MAX_PULOS;
    } else if (j.tempoCoyote > 0) {
      j.tempoCoyote = Math.max(0, j.tempoCoyote - dt);
    } else if (j.pulosRestantes >= FISICA.MAX_PULOS) {
      // Se saiu de uma pedra sem pular, ainda guarda 1 pulo no ar (máximo 2 no total)
      j.pulosRestantes = Math.max(0, FISICA.MAX_PULOS - 1);
    }

    if (j.bufferPulo > 0 && j.tempoRecuo <= 0.12) {
      const podePuloChao = j.tempoCoyote > 0;
      const podePuloAr = !podePuloChao && j.pulosRestantes > 0;

      if (podePuloChao || podePuloAr) {
        // Se estava agachado e apertou pular, levanta se possível
        if (j.agachado && this._podeLevantarSemBater()) {
          const base = j.y + j.altura;
          j.agachado = false;
          j.largura = FISICA.LARGURA_EM_PE;
          j.altura = FISICA.ALTURA_EM_PE;
          j.y = base - j.altura;
        }

        if (podePuloChao) {
          j.vy = FISICA.FORCA_PULO;
          j.pulosRestantes = Math.max(0, FISICA.MAX_PULOS - 1);
          this.audio?.tocarPulo();
          this._criarParticulas(
            TELA.POSICAO_X_PERSONAGEM + j.largura * 0.5,
            j.y + j.altura,
            "#F5EFE0",
            6
          );
        } else {
          // Segundo pulo no ar (pulo duplo!)
          j.vy = FISICA.FORCA_PULO_DUPLO;
          j.pulosRestantes -= 1;
          this.audio?.tocarPuloDuplo();
          const corCubo = obterCorPorId(this.corId).corClara;
          this._criarParticulas(
            TELA.POSICAO_X_PERSONAGEM + j.largura * 0.5,
            j.y + j.altura,
            corCubo,
            9
          );
        }

        j.noChao = false;
        j.tempoCoyote = 0;
        j.bufferPulo = 0;
        eventoImportanteRede = true;
      }
    }

    // 3. Movimento horizontal automático (ou recuo ao bater na pedra!)
    // No modo 2P, quem estiver atrás do adversário ganha aumento de velocidade!
    const yAnterior = j.y;
    const baseAnterior = yAnterior + j.altura;

    let multVelocidade = 1;
    if (this.modoMultiplayer && this.adversario && j.tempoRecuo <= 0) {
      if (this.adversario.recebeuSync) {
        multVelocidade = calcularMultiplicadorVelocidade2P(j.xMundo, this.adversario.xMundo);
      }
      // Variação de velocidade de 5 em 5 segundos (desliga nos últimos 10% para chegada justa!)
      const turnoVel = obterTurnoVelocidade2P(this.tempoFase, this.slotJogador, emRetaFinal);
      multVelocidade += turnoVel.bonus;
    }
    j.multiplicadorTurbo = multVelocidade;

    const velAtualX =
      j.tempoRecuo > 0 ? -FISICA.VELOCIDADE_RECUO_PEDRA : velFase * multVelocidade;

    if (j.tempoRecuo > 0) {
      j.tempoRecuo = Math.max(0, j.tempoRecuo - dt);
      // Empurrado para trás: perde progresso e tempo na fase!
      j.xMundo = Math.max(0, j.xMundo - FISICA.VELOCIDADE_RECUO_PEDRA * dt);
    } else {
      j.xMundo += velFase * multVelocidade * dt;
    }

    // 4. Física vertical (gravidade + queda rápida ao segurar agachar no ar)
    const gravidade = querAgachar && !j.noChao
      ? FISICA.GRAVIDADE_QUEDA_RAPIDA
      : FISICA.GRAVIDADE;
    j.vy += gravidade * dt;
    j.y += j.vy * dt;

    // Limite superior suave para o cubo nunca sumir para fora do topo da tela no pulo duplo
    if (j.y < 10) {
      j.y = 10;
      if (j.vy < 0) j.vy = 0;
    }

    // 5. Colisão com o chão principal
    j.noChao = false;
    if (j.y + j.altura >= TELA.Y_CHAO) {
      j.y = TELA.Y_CHAO - j.altura;
      j.vy = 0;
      j.noChao = true;
    }

    // 6. Colisão com obstáculos (Pedras e Fogos)
    const caixaJogador = {
      x: j.xMundo + 4,
      y: j.y + 3,
      largura: j.largura - 8,
      altura: j.altura - 4,
    };

    for (const obs of this.mapa.obstaculos) {
      // Pula obstáculos muito longe atrás ou muito à frente
      if (obs.x + obs.largura < j.xMundo - 80) continue;
      if (obs.x > j.xMundo + j.largura + 80) break;

      if (obs.tipo === "pedra") {
        if (colideRetangulo(caixaJogador, obs)) {
          // A) Pousou/correu por CIMA da pedra (usa como plataforma sem parar!)
          if (baseAnterior <= obs.y + 15 && j.vy >= 0) {
            j.y = obs.y - j.altura;
            j.vy = 0;
            j.noChao = true;
            caixaJogador.y = j.y + 3;
          }
          // B) Bateu a cabeça por BAIXO de uma pedra flutuante
          else if (yAnterior >= obs.y + obs.altura - 14 && j.vy < 0) {
            j.y = obs.y + obs.altura;
            j.vy = 60;
            caixaJogador.y = j.y + 3;
          }
          // C) Bateu de FRENTE na pedra: é jogado para trás, perde 1 moeda
          // (ou perde 1 vida se estiver sem nenhuma moeda!)
          else if (j.tempoRecuo <= 0) {
            j.xMundo = Math.max(0, obs.x - j.largura - 2);
            j.tempoRecuo = FISICA.TEMPO_RECUO_PEDRA;
            j.vy = Math.min(j.vy, -190);
            j.noChao = false;
            eventoImportanteRede = true;
            this.tremorTela = 8;
            this._criarParticulas(
              TELA.POSICAO_X_PERSONAGEM + j.largura,
              j.y + j.altura * 0.5,
              "#B7BFC9",
              8
            );

            const perdeuMoeda = Boolean(this.callbacks.onPerderMoeda?.());
            if (perdeuMoeda) {
              this.audio?.tocarBatidaPedra();
              this.audio?.tocarPerderMoeda();
              this._criarParticulas(
                TELA.POSICAO_X_PERSONAGEM + j.largura * 0.5,
                j.y + j.altura * 0.3,
                "#FFD84D",
                8
              );
              this._adicionarTextoFlutuante(
                TELA.POSICAO_X_PERSONAGEM + 10,
                j.y - 16,
                "-1 $",
                "#FFD84D"
              );
              this._notificarHUD();
            } else if (j.tempoInvencivel <= 0) {
              this._sofrerDanoVida("#B7BFC9");
              if (!this.rodando) return;
            } else {
              this.audio?.tocarBatidaPedra();
              this._adicionarTextoFlutuante(
                TELA.POSICAO_X_PERSONAGEM + 10,
                j.y - 12,
                "POW!",
                "#D8DCE3"
              );
            }
          }
        }
      } else if (obs.tipo === "fogo") {
        // Hitbox triangular justa para o fogo (um pouco menor nas pontas)
        const caixaFogo = {
          x: obs.x + 11,
          y: obs.y + 13,
          largura: obs.largura - 22,
          altura: obs.altura - 16,
        };
        if (j.tempoInvencivel <= 0 && colideRetangulo(caixaJogador, caixaFogo)) {
          this._sofrerDanoVida("#FF7B29");
          if (!this.rodando) return;
        }
      }
    }

    // 7. Coleta de Moedas (no 2P online passa pelo servidor; no 2P Bot compartilha direto!)
    for (const moeda of this.mapa.moedas) {
      if (moeda.coletada || moeda.pendente) continue;
      if (moeda.x > j.xMundo + j.largura + 40) break;
      if (colideRetangulo(caixaJogador, moeda)) {
        if (this.modoMultiplayer && !this.bot) {
          moeda.pendente = true;
          this.callbacks.onColetarItemRede?.("moeda", moeda.id);
        } else {
          this._aplicarColetaMoeda(moeda);
        }
      }
    }

    // 8. Coleta de Corações / Vidas raras (compartilhadas no 2P online e no 2P Bot!)
    for (const vida of this.mapa.vidas) {
      if (vida.coletada || vida.pendente) continue;
      if (colideRetangulo(caixaJogador, vida)) {
        if (this.modoMultiplayer && !this.bot) {
          vida.pendente = true;
          this.callbacks.onColetarItemRede?.("vida", vida.id);
        } else {
          this._aplicarColetaVida(vida);
        }
      }
    }

    // 9. Atualiza adversário (Bot local ou interpolação da rede no modo 2P online)
    if (this.bot) {
      const eventoBot = this.bot.atualizar(dt, {
        xAdversario: j.xMundo,
        adversarioEmRecuo: j.tempoRecuo > 0,
        tempoFase: this.tempoFase,
        emRetaFinal,
        onBotPegouItem: (tipoItem, item) => {
          const cameraX = j.xMundo - TELA.POSICAO_X_PERSONAGEM;
          const xTela = item.x - cameraX + item.largura / 2;
          if (xTela > -40 && xTela < TELA.LARGURA + 40) {
            const corParticula = tipoItem === "vida" ? "#FF6B6B" : "#FFE566";
            this._criarParticulas(xTela, item.y + item.altura / 2, corParticula, 7);
          }
        },
      });
      this.adversario = this.bot.obterEstadoVisual();

      if (eventoBot === "sem_vidas") {
        this.parar();
        this.callbacks.onBotSemVidas?.({
          tempo: this.tempoFase,
          vidasRestantes: this.vidas,
          moedasNaFase: this.moedasNaFase,
        });
        return;
      }
      if (eventoBot === "chegada" && !j.finalizado) {
        // Se você e o Bot chegarem empatados (no mesmo quadro ou coladinhos na linha), você vence!
        const empatadoNaChegada =
          j.xMundo >= this.mapa.distanciaTotal - CONFIG_BOT.MARGEM_EMPATE_CHEGADA;
        if (empatadoNaChegada) {
          j.finalizado = true;
          this.parar();
          this.callbacks.onFaseConcluida?.({
            motivo: "chegada",
            tempo: this.tempoFase,
            vidasRestantes: this.vidas,
            moedasNaFase: this.moedasNaFase,
          });
          return;
        }
        this.parar();
        this.callbacks.onBotChegouFim?.({ tempo: this.tempoFase });
        return;
      }
    } else if (this.adversario) {
      // Dead reckoning contínuo: avança o adversário na velocidade dele entre pacotes
      // para eliminar o atraso visual que fazia ambos acharem que estavam na frente!
      const vxAdv = this.adversario.finalizado ? 0 : this.adversario.vx || 0;
      const passoAdv = vxAdv * dt;
      this.adversario.xAlvo = Math.max(
        0,
        Math.min(this.mapa.distanciaTotal, this.adversario.xAlvo + passoAdv)
      );
      this.adversario.xMundo = Math.max(
        0,
        Math.min(this.mapa.distanciaTotal, this.adversario.xMundo + passoAdv)
      );
      const fatorX = Math.min(1, dt * 16);
      const fatorY = Math.min(1, dt * 18);
      this.adversario.xMundo += (this.adversario.xAlvo - this.adversario.xMundo) * fatorX;
      this.adversario.baseY += (this.adversario.baseYAlvo - this.adversario.baseY) * fatorY;
    }

    // 10. Envia posição para o servidor no modo 2P online (~22x/s + imediato em pulo/recuo/agachar)
    if (this.modoMultiplayer && !this.bot) {
      this.acumuladorSync += dt;
      const mudouAgachar = j.agachado !== this.ultimoAgachadoEnviado;
      if (eventoImportanteRede || mudouAgachar || this.acumuladorSync >= 0.045) {
        const vxReal =
          j.tempoRecuo > 0 ? -FISICA.VELOCIDADE_RECUO_PEDRA : velFase * multVelocidade;
        this._enviarEstadoImediato(vxReal);
      }
    }

    // 11. Partículas e textos flutuantes
    this._atualizarParticulas(dt);

    // 12. Verifica chegada ao final da fase!
    if (j.xMundo >= this.mapa.distanciaTotal && !j.finalizado) {
      j.finalizado = true;
      this.parar();
      this.callbacks.onFaseConcluida?.({
        motivo: "chegada",
        tempo: this.tempoFase,
        vidasRestantes: this.vidas,
        moedasNaFase: this.moedasNaFase,
      });
    }
  }

  /**
   * Processa a confirmação do servidor de que uma moeda ou vida foi coletada
   * (se o adversário pegou primeiro, some do mapa para ninguém pegar de novo!).
   */
  processarItemColetadoRede({ item, id, por }) {
    if (!this.mapa) return;
    const lista = item === "vida" ? this.mapa.vidas : this.mapa.moedas;
    const alvo = lista.find((it) => it.id === id);
    if (!alvo || alvo.coletada) return;

    alvo.pendente = false;
    if (por === "voce") {
      if (item === "vida") {
        this._aplicarColetaVida(alvo);
      } else {
        this._aplicarColetaMoeda(alvo);
      }
      return;
    }

    // O adversário pegou primeiro: marca como coletada e faz partículas se estiver na tela
    alvo.coletada = true;
    const cameraX = this.jogador.xMundo - TELA.POSICAO_X_PERSONAGEM;
    const xTela = alvo.x - cameraX + alvo.largura / 2;
    if (xTela > -40 && xTela < TELA.LARGURA + 40) {
      const corParticula = item === "vida" ? "#FF6B6B" : "#FFE566";
      this._criarParticulas(xTela, alvo.y + alvo.altura / 2, corParticula, 7);
    }
  }

  _aplicarColetaMoeda(moeda) {
    const j = this.jogador;
    moeda.coletada = true;
    moeda.pendente = false;
    this.moedasNaFase += 1;
    this.audio?.tocarMoeda();
    this._criarParticulas(
      moeda.x - (j.xMundo - TELA.POSICAO_X_PERSONAGEM) + 17,
      moeda.y + 17,
      "#FFE566",
      9
    );
    this._adicionarTextoFlutuante(
      TELA.POSICAO_X_PERSONAGEM + 14,
      j.y - 18,
      "+1 $",
      "#FFD84D"
    );
    this.callbacks.onPegarMoeda?.(1);
    this._notificarHUD();
  }

  _aplicarColetaVida(vida) {
    const j = this.jogador;
    vida.coletada = true;
    vida.pendente = false;
    const recuperou = this.vidas < REGRAS.VIDAS_MAXIMAS;
    if (recuperou) {
      this.vidas = Math.min(REGRAS.VIDAS_MAXIMAS, this.vidas + 1);
    }
    this.audio?.tocarVida();
    this._criarParticulas(
      vida.x - (j.xMundo - TELA.POSICAO_X_PERSONAGEM) + 17,
      vida.y + 17,
      "#FF6B6B",
      11
    );
    this._adicionarTextoFlutuante(
      TELA.POSICAO_X_PERSONAGEM + 10,
      j.y - 20,
      recuperou ? "+1 VIDA!" : "VIDA CHEIA!",
      "#FF6B6B"
    );
    this._notificarHUD();
  }

  _sofrerDanoVida(corParticula = "#FF7B29") {
    const j = this.jogador;
    this.vidas = Math.max(0, this.vidas - 1);
    j.tempoInvencivel = FISICA.TEMPO_INVENCIVEL_FOGO;
    j.tempoDanoVisual = 0.45;
    this.tremorTela = 12;

    this.audio?.tocarDano();
    this._criarParticulas(
      TELA.POSICAO_X_PERSONAGEM + j.largura * 0.5,
      j.y + j.altura * 0.5,
      corParticula,
      14
    );
    this._adicionarTextoFlutuante(
      TELA.POSICAO_X_PERSONAGEM + 10,
      j.y - 16,
      "-1 VIDA",
      "#FF5242"
    );
    this._notificarHUD();

    if (this.modoMultiplayer && !this.bot) {
      const vxReal =
        j.tempoRecuo > 0
          ? -FISICA.VELOCIDADE_RECUO_PEDRA
          : (this.mapa?.fase?.velocidade || 300) * (j.multiplicadorTurbo || 1);
      this._enviarEstadoImediato(vxReal);
    }

    if (this.vidas <= 0) {
      this.parar();
      this.callbacks.onSemVidas?.({
        tempo: this.tempoFase,
        moedasNaFase: this.moedasNaFase,
      });
    }
  }

  _criarParticulas(x, y, cor, quantidade) {
    for (let i = 0; i < quantidade; i++) {
      const angulo = Math.random() * Math.PI * 2;
      const vel = 60 + Math.random() * 190;
      this.particulas.push({
        x,
        y,
        vx: Math.cos(angulo) * vel,
        vy: Math.sin(angulo) * vel - 60,
        tamanho: 4 + Math.floor(Math.random() * 5),
        cor,
        vida: 0.25 + Math.random() * 0.3,
        vidaMax: 0.55,
      });
    }
  }

  _adicionarTextoFlutuante(x, y, texto, cor) {
    this.textosFlutuantes.push({
      x,
      y,
      texto,
      cor,
      vida: 0.85,
    });
  }

  _atualizarParticulas(dt) {
    for (let i = this.particulas.length - 1; i >= 0; i--) {
      const p = this.particulas[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 420 * dt;
      p.vida -= dt;
      if (p.vida <= 0) this.particulas.splice(i, 1);
    }

    for (let i = this.textosFlutuantes.length - 1; i >= 0; i--) {
      const t = this.textosFlutuantes[i];
      t.y -= 42 * dt;
      t.vida -= dt;
      if (t.vida <= 0) this.textosFlutuantes.splice(i, 1);
    }
  }

  _notificarHUD() {
    this.callbacks.onAtualizarHUD?.({
      vidas: this.vidas,
      moedasNaFase: this.moedasNaFase,
      fase: this.mapa?.fase?.numero || 1,
    });
  }

  // ==========================================================================
  // RENDERIZAÇÃO PIXEL ART
  // ==========================================================================
  _desenhar() {
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;

    const j = this.jogador;
    const cameraX = j.xMundo - TELA.POSICAO_X_PERSONAGEM;

    ctx.save();
    // Efeito de tremor suave ao bater na pedra ou no fogo
    if (this.tremorTela > 0) {
      const tx = (Math.random() - 0.5) * this.tremorTela;
      const ty = (Math.random() - 0.5) * this.tremorTela;
      ctx.translate(Math.round(tx), Math.round(ty));
    }

    // 1. Fundo Bauhaus em paralaxe
    desenharCenarioBauhaus(ctx, this.mapa.fase, j.xMundo, this.tempoFase);

    // 2. Linha de chegada no final da fase
    desenharLinhaChegada(ctx, this.mapa.distanciaTotal - cameraX);

    // 3. Obstáculos (Pedras e Fogos)
    const frameFogo = Math.floor(this.tempoFase * 10) % this.sprites.fogo.length;
    for (const obs of this.mapa.obstaculos) {
      const xTela = Math.round(obs.x - cameraX);
      if (xTela < -80 || xTela > TELA.LARGURA + 80) continue;

      // Sombra no chão para ajudar o jogador a perceber obstáculos flutuando!
      if (obs.nivel !== "chao") {
        ctx.fillStyle = "rgba(0, 0, 0, 0.18)";
        const larguraSombra = obs.nivel === "alto" ? 30 : 38;
        ctx.fillRect(
          Math.round(xTela + (obs.largura - larguraSombra) / 2),
          TELA.Y_CHAO - 4,
          larguraSombra,
          4
        );
      }

      if (obs.tipo === "pedra") {
        ctx.drawImage(this.sprites.pedra, xTela, Math.round(obs.y), obs.largura, obs.altura);
      } else {
        ctx.drawImage(
          this.sprites.fogo[frameFogo],
          xTela,
          Math.round(obs.y),
          obs.largura,
          obs.altura
        );
      }
    }

    // 4. Moedas girando
    const frameMoeda = Math.floor(this.tempoFase * 7) % this.sprites.moeda.length;
    for (const moeda of this.mapa.moedas) {
      if (moeda.coletada || moeda.pendente) continue;
      const xTela = Math.round(moeda.x - cameraX);
      if (xTela < -50 || xTela > TELA.LARGURA + 50) continue;
      const flutuar = Math.round(Math.sin(this.tempoFase * 5 + moeda.id) * 4);
      ctx.drawImage(
        this.sprites.moeda[frameMoeda],
        xTela,
        Math.round(moeda.y + flutuar),
        moeda.largura,
        moeda.altura
      );
    }

    // 5. Corações / Vidas pulsando
    const frameVida = Math.floor(this.tempoFase * 4) % this.sprites.vida.length;
    for (const vida of this.mapa.vidas) {
      if (vida.coletada || vida.pendente) continue;
      const xTela = Math.round(vida.x - cameraX);
      if (xTela < -50 || xTela > TELA.LARGURA + 50) continue;
      const flutuar = Math.round(Math.sin(this.tempoFase * 4) * 5);
      ctx.drawImage(
        this.sprites.vida[frameVida],
        xTela,
        Math.round(vida.y + flutuar),
        vida.largura,
        vida.altura
      );
    }

    // 6. Adversário no MESMO chão e tamanho, mas desenhado ATRÁS do jogador local!
    if (this.modoMultiplayer && this.adversario) {
      this._desenharAdversario(ctx, cameraX);
    }

    // 7. Jogador principal sempre NA FRENTE (sempre no meio da tela!)
    this._desenharJogadorLocal(ctx);

    // 8. Partículas e textos flutuantes
    for (const p of this.particulas) {
      ctx.fillStyle = p.cor;
      ctx.globalAlpha = Math.max(0, p.vida / p.vidaMax);
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.tamanho, p.tamanho);
    }
    ctx.globalAlpha = 1;

    ctx.font = "bold 16px 'Courier New', monospace";
    ctx.textAlign = "center";
    for (const t of this.textosFlutuantes) {
      ctx.globalAlpha = Math.min(1, t.vida * 1.4);
      ctx.fillStyle = "#11131A";
      ctx.fillText(t.texto, Math.round(t.x + 2), Math.round(t.y + 2));
      ctx.fillStyle = t.cor;
      ctx.fillText(t.texto, Math.round(t.x), Math.round(t.y));
    }
    ctx.globalAlpha = 1;

    ctx.restore();

    // 9. Barra de progresso da fase no topo do canvas (com os dois jogadores no 2P!)
    this._desenharBarraProgresso(ctx);

    // 10. Contagem regressiva "3, 2, 1, VAI!" (sincronizada pelo servidor no 2P online!)
    if (!this.largadaLiberada || this.contagemLargada > 0 || this.tempoAvisoVai > 0) {
      this._desenharContagemLargada(ctx);
    }
  }

  _escolherSpriteCubo(corId, { agachado, noChao, dano, faseTempo }) {
    const conjunto = this.sprites.cubos[corId] || this.sprites.cubos.vermelho;
    if (dano) return conjunto.dano;
    if (agachado) return conjunto.agachar;
    if (!noChao) return conjunto.pular;
    if (this.contagemLargada > 0) return conjunto.correr1;
    return Math.floor(faseTempo * 10) % 2 === 0 ? conjunto.correr1 : conjunto.correr2;
  }

  _desenharJogadorLocal(ctx) {
    const j = this.jogador;
    const corInfo = obterCorPorId(this.corId);

    // Pisca enquanto está invencível após encostar no fogo
    if (j.tempoInvencivel > 0 && Math.floor(this.tempoFase * 16) % 2 === 0) {
      ctx.globalAlpha = 0.45;
    }

    const xTela = TELA.POSICAO_X_PERSONAGEM;
    const sprite = this._escolherSpriteCubo(this.corId, {
      agachado: j.agachado,
      noChao: j.noChao,
      dano: j.tempoDanoVisual > 0 || j.tempoRecuo > 0,
      faseTempo: this.tempoFase,
    });

    // Sombra no chão
    const alturaChao = Math.max(0, TELA.Y_CHAO - (j.y + j.altura));
    const larguraSombra = Math.max(20, j.largura - alturaChao * 0.16);
    ctx.fillStyle = "rgba(0, 0, 0, 0.25)";
    ctx.fillRect(
      Math.round(xTela + (j.largura - larguraSombra) / 2),
      TELA.Y_CHAO - 3,
      Math.round(larguraSombra),
      4
    );

    // Linhas de velocidade atrás do cubo quando estiver no seu turno rápido de 5s!
    if (this.modoMultiplayer && this.adversario && j.tempoRecuo <= 0 && this.contagemLargada <= 0) {
      const turnoVel = obterTurnoVelocidade2P(
        this.tempoFase,
        this.slotJogador,
        this._estaNaRetaFinal2P()
      );
      if (turnoVel.ativo && turnoVel.meuTurno) {
        this._desenharLinhasVelocidade(ctx, xTela, j.y, j.altura, corInfo.corMarcador);
      }
    }

    // Desenho do sprite (quando agachado, sprite 16x16 já tem o corpo achatado na parte de baixo!)
    const desenharH = j.agachado ? FISICA.ALTURA_EM_PE : j.altura;
    const desenharY = j.agachado ? j.y + j.altura - desenharH : j.y;
    ctx.drawImage(sprite, Math.round(xTela), Math.round(desenharY), j.largura, desenharH);

    ctx.globalAlpha = 1;

    // Linha marcadora de cor abaixo do personagem (destaca o jogador principal!)
    const yMarcador = Math.round(j.y + j.altura + 5);
    ctx.fillStyle = "#11131A";
    ctx.fillRect(Math.round(xTela + 2), yMarcador - 1, j.largura - 4, 7);
    ctx.fillStyle = corInfo.corMarcador;
    ctx.fillRect(Math.round(xTela + 4), yMarcador, j.largura - 8, 5);

    // Apelido acima da personagem (se preenchido ou no modo 2P)
    const rotulo = this.apelido || (this.modoMultiplayer ? "VOCÊ" : "");
    if (rotulo) {
      this._desenharEtiquetaNome(
        ctx,
        xTela + j.largura / 2,
        j.y - 10,
        rotulo,
        corInfo.corMarcador,
        true
      );
    }
  }

  _desenharAdversario(ctx, cameraX) {
    const adv = this.adversario;
    const largura = adv.agachado ? FISICA.LARGURA_AGACHADA : FISICA.LARGURA_EM_PE;
    const altura = adv.agachado ? FISICA.ALTURA_AGACHADA : FISICA.ALTURA_EM_PE;

    // Usa as MESMAS coordenadas do mundo (chão e obstáculos) que o jogador local!
    // No 2P online, quando os dois estão empatados, desloca suavemente o adversário
    // um pouco para trás para cada jogador sempre ver o próprio personagem na frente.
    let xMundoDesenho = adv.xMundo;
    if (!this.bot) {
      xMundoDesenho += this._calcularDeslocamentoVisualEmpate2P(
        adv.xMundo - this.jogador.xMundo
      );
    }
    const xTela = Math.round(xMundoDesenho - cameraX);
    const corInfo = obterCorPorId(adv.corId);

    // Se o adversário estiver fora da tela, mostramos uma setinha na borda!
    if (xTela < -largura - 10 || xTela > TELA.LARGURA + 10) {
      const estaNaFrente = xTela > TELA.LARGURA;
      const indX = estaNaFrente ? TELA.LARGURA - 66 : 16;
      const indY = TELA.Y_CHAO - 120;
      ctx.fillStyle = "rgba(18, 22, 34, 0.85)";
      ctx.fillRect(indX, indY, 52, 26);
      ctx.strokeStyle = corInfo.corMarcador;
      ctx.lineWidth = 2;
      ctx.strokeRect(indX, indY, 52, 26);
      ctx.fillStyle = "#FFF";
      ctx.font = "bold 12px 'Courier New', monospace";
      ctx.textAlign = "center";
      ctx.fillText(estaNaFrente ? "2P >>" : "<< 2P", indX + 26, indY + 17);
      return;
    }

    // Pés firmes no mesmo chão (TELA.Y_CHAO) — sem flutuar!
    const yBaseTela = Math.min(TELA.Y_CHAO, adv.baseY);
    const yTela = Math.round(yBaseTela - altura);
    const alturaDoChao = Math.max(0, TELA.Y_CHAO - yBaseTela);

    const sprite = this._escolherSpriteCubo(adv.corId, {
      agachado: adv.agachado,
      noChao: alturaDoChao < 4,
      dano: adv.dano || adv.recuo,
      faseTempo: this.tempoFase + 0.2,
    });

    ctx.save();

    // Sombra no chão igual à do jogador local (ajuda a ver quando está no chão ou pulando!)
    const larguraSombra = Math.max(20, largura - alturaDoChao * 0.16);
    ctx.fillStyle = "rgba(0, 0, 0, 0.20)";
    ctx.fillRect(
      Math.round(xTela + (largura - larguraSombra) / 2),
      TELA.Y_CHAO - 3,
      Math.round(larguraSombra),
      4
    );

    // Linhas de velocidade atrás do adversário quando for o turno rápido dele!
    if (this.contagemLargada <= 0) {
      const turnoVelAdv = obterTurnoVelocidade2P(
        this.tempoFase,
        this.slotJogador,
        this._estaNaRetaFinal2P()
      );
      if (turnoVelAdv.ativo && !turnoVelAdv.meuTurno && !adv.recuo) {
        this._desenharLinhasVelocidade(ctx, xTela, yTela, altura, corInfo.corMarcador);
      }
    }

    // Levemente mais suave para destacar que este é o adversário (sempre atrás de você!)
    ctx.globalAlpha = 0.82;

    const desenharH = adv.agachado ? FISICA.ALTURA_EM_PE : altura;
    const desenharY = adv.agachado ? yBaseTela - desenharH : yTela;
    ctx.drawImage(sprite, xTela, Math.round(desenharY), largura, desenharH);

    // Linha marcadora de cor abaixo do adversário
    const yMarcador = Math.round(yBaseTela + 5);
    ctx.fillStyle = "#11131A";
    ctx.fillRect(xTela + 2, yMarcador - 1, largura - 4, 7);
    ctx.fillStyle = corInfo.corMarcador;
    ctx.fillRect(xTela + 4, yMarcador, largura - 8, 5);

    // Nome do adversário acima (sobe um pouquinho se estiver exatamente atrás de você)
    const pertoDoLocal =
      Math.abs(xTela - TELA.POSICAO_X_PERSONAGEM) < 52 &&
      Math.abs(yTela - this.jogador.y) < 36;
    const yEtiqueta = pertoDoLocal ? yTela - 28 : yTela - 10;
    const rotulo = adv.apelido || "2P";
    this._desenharEtiquetaNome(
      ctx,
      xTela + largura / 2,
      yEtiqueta,
      rotulo,
      corInfo.corMarcador,
      false
    );

    ctx.restore();
  }

  _desenharEtiquetaNome(ctx, cx, y, texto, corBorda, principal) {
    ctx.font = principal
      ? "bold 13px 'Courier New', monospace"
      : "bold 11px 'Courier New', monospace";
    const larguraTexto = ctx.measureText(texto).width;
    const padX = 6;
    const w = Math.round(larguraTexto + padX * 2);
    const h = principal ? 18 : 15;
    const x = Math.round(cx - w / 2);
    const top = Math.round(y - h);

    ctx.fillStyle = "rgba(18, 22, 34, 0.82)";
    ctx.fillRect(x, top, w, h);
    ctx.fillStyle = corBorda;
    ctx.fillRect(x, top + h - 2, w, 2);

    ctx.fillStyle = "#FFFFFF";
    ctx.textAlign = "center";
    ctx.fillText(texto, Math.round(cx), top + h - 5);
  }

  _desenharBarraProgresso(ctx) {
    const barraW = 360;
    const barraH = 12;
    const barraX = Math.round((TELA.LARGURA - barraW) / 2);
    const barraY = 18;

    // Fundo da barra
    ctx.fillStyle = "rgba(18, 22, 34, 0.72)";
    ctx.fillRect(barraX - 3, barraY - 3, barraW + 6, barraH + 6);
    ctx.fillStyle = "rgba(255, 255, 255, 0.16)";
    ctx.fillRect(barraX, barraY, barraW, barraH);

    const progMeu = Math.max(
      0,
      Math.min(1, this.jogador.xMundo / this.mapa.distanciaTotal)
    );
    const corMeu = obterCorPorId(this.corId).corMarcador;

    // Preenchimento do jogador
    ctx.fillStyle = corMeu;
    ctx.fillRect(barraX, barraY, Math.round(barraW * progMeu), barraH);

    // Marcador do adversário (se 2P)
    if (this.modoMultiplayer && this.adversario) {
      const progAdv = Math.max(
        0,
        Math.min(1, this.adversario.xMundo / this.mapa.distanciaTotal)
      );
      const corAdv = obterCorPorId(this.adversario.corId).corMarcador;
      const ax = barraX + Math.round(barraW * progAdv);
      ctx.fillStyle = "#11131A";
      ctx.fillRect(ax - 5, barraY - 5, 10, 10);
      ctx.fillStyle = corAdv;
      ctx.fillRect(ax - 3, barraY - 3, 6, 6);
    }

    // Marcador do jogador local
    const mx = barraX + Math.round(barraW * progMeu);
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(mx - 6, barraY + 1, 12, 14);
    ctx.fillStyle = corMeu;
    ctx.fillRect(mx - 4, barraY + 3, 8, 10);

    // Bandeirinha no final da barra
    ctx.fillStyle = "#F5EFE0";
    ctx.fillRect(barraX + barraW + 6, barraY - 3, 4, 18);
    ctx.fillStyle = "#F0B917";
    ctx.fillRect(barraX + barraW + 10, barraY - 3, 10, 8);

    // Indicador do turno de velocidade alternado (ou aviso de Reta Final justa!) no modo 2P
    if (this.modoMultiplayer && this.adversario && this.contagemLargada <= 0) {
      const emRetaFinal = this._estaNaRetaFinal2P();
      const turnoVel = obterTurnoVelocidade2P(this.tempoFase, this.slotJogador, emRetaFinal);

      let textoTurno;
      let corDestaque;
      if (emRetaFinal) {
        textoTurno = "RETA FINAL! VELOCIDADE IGUAL";
        corDestaque = "#F0B917";
      } else {
        const nomeRapido = turnoVel.meuTurno
          ? this.apelido || "VOCÊ"
          : this.adversario.apelido || "2P";
        corDestaque = turnoVel.meuTurno
          ? corMeu
          : obterCorPorId(this.adversario.corId).corMarcador;
        textoTurno = `>> ${nomeRapido.toUpperCase()} +VEL (${turnoVel.segundosRestantes}s)`;
      }

      ctx.font = "bold 11px 'Courier New', monospace";
      const larguraTexto = ctx.measureText(textoTurno).width;
      const w = Math.round(larguraTexto + 16);
      const h = 18;
      const x = Math.round(TELA.LARGURA / 2 - w / 2);
      const y = barraY + barraH + 10;

      ctx.fillStyle = "rgba(18, 22, 34, 0.80)";
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = corDestaque;
      ctx.fillRect(x, y + h - 2, w, 2);

      ctx.fillStyle = "#FFFFFF";
      ctx.textAlign = "center";
      ctx.fillText(textoTurno, Math.round(TELA.LARGURA / 2), y + h - 5);
    }
  }

  _desenharContagemLargada(ctx) {
    const ehVai = this.contagemLargada <= 0;
    const numero = ehVai
      ? 0
      : Math.min(
          FISICA.PASSOS_LARGADA,
          Math.max(1, Math.ceil(this.contagemLargada / FISICA.DURACAO_PASSO_LARGADA))
        );

    const cores = {
      3: "#D93829", // Vermelho Bauhaus
      2: "#F0B917", // Amarelo Bauhaus
      1: "#1D5EA8", // Azul Bauhaus
      0: "#3E9B4F", // Verde Bauhaus (VAI!)
    };
    const texto = ehVai ? "VAI!" : String(numero);
    const cor = cores[numero] || "#F0B917";

    // Pequeno pulso ao trocar de número + fade suave no "VAI!"
    let alfa = 1;
    let escala = 1;
    if (ehVai) {
      const frac = this.tempoAvisoVai / FISICA.DURACAO_AVISO_VAI;
      alfa = Math.min(1, frac * 1.6);
      escala = 1 + (1 - frac) * 0.14;
    } else {
      const restanteNoPasso =
        this.contagemLargada - (numero - 1) * FISICA.DURACAO_PASSO_LARGADA;
      const progressoPasso = Math.max(
        0,
        Math.min(1, 1 - restanteNoPasso / FISICA.DURACAO_PASSO_LARGADA)
      );
      escala = 1 + Math.max(0, 1 - progressoPasso * 3) * 0.18;
    }

    const cx = Math.round(TELA.LARGURA / 2);
    const cy = 192;

    ctx.save();
    ctx.globalAlpha = alfa;
    ctx.translate(cx, cy);
    ctx.scale(escala, escala);

    const w = ehVai ? 176 : 112;
    const h = 88;
    const x = Math.round(-w / 2);
    const y = Math.round(-h / 2);

    // Sombra pixel art + moldura Bauhaus
    ctx.fillStyle = "rgba(17, 19, 26, 0.88)";
    ctx.fillRect(x + 6, y + 6, w, h);
    ctx.fillStyle = cor;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "#11131A";
    ctx.lineWidth = 4;
    ctx.strokeRect(x, y, w, h);

    // Texto principal centralizado
    ctx.font = "bold 52px 'Courier New', monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#11131A";
    ctx.fillText(texto, 3, 4);
    ctx.fillStyle = "#FFFFFF";
    ctx.fillText(texto, 0, 1);

    // Subtítulo pequeno acima durante 3, 2, 1
    if (!ehVai) {
      const rotulo = "PREPARE-SE!";
      ctx.font = "bold 13px 'Courier New', monospace";
      const rw = 128;
      const rh = 22;
      ctx.fillStyle = "rgba(17, 19, 26, 0.88)";
      ctx.fillRect(Math.round(-rw / 2), y - rh - 8, rw, rh);
      ctx.fillStyle = "#F5EFE0";
      ctx.fillText(rotulo, 0, y - rh / 2 - 7);
    }

    ctx.restore();
  }

  /**
   * No 2P online, quando os jogadores estão empatados (diferencaX perto de 0),
   * afasta suavemente o desenho do adversário para trás para não sobrepor no mesmo espaço
   * e cada jogador enxergar o próprio personagem na frente.
   */
  _calcularDeslocamentoVisualEmpate2P(diferencaX) {
    const alcance = FISICA.ALCANCE_VISUAL_EMPATE_2P;
    const distAbs = Math.abs(diferencaX);
    if (distAbs >= alcance) return 0;
    const fator = 0.5 * (1 + Math.cos((Math.PI * distAbs) / alcance));
    return -FISICA.FOLGA_VISUAL_EMPATE_2P * fator;
  }

  _desenharLinhasVelocidade(ctx, xCubo, yCubo, alturaCubo, cor) {
    const pulso = Math.floor(this.tempoFase * 18) % 3;
    ctx.save();
    ctx.fillStyle = cor;
    ctx.globalAlpha = 0.7;
    for (let i = 0; i < 3; i++) {
      const comp = 10 + ((i + pulso) % 3) * 6;
      const lx = Math.round(xCubo - comp - 6 - ((i * 5 + pulso * 3) % 8));
      const ly = Math.round(yCubo + 6 + i * Math.max(7, Math.floor((alturaCubo - 12) / 2)));
      ctx.fillRect(lx, ly, comp, 3);
    }
    ctx.restore();
  }
}
