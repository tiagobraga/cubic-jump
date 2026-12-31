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
  obterCorPorId,
} from "./configuracoes.js";
import { desenharCenarioBauhaus, desenharLinhaChegada } from "./cenario.js";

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
    this.tremorTela = 0;
    this.particulas = [];
    this.textosFlutuantes = [];

    // Dados do jogador local
    this.corId = "vermelho";
    this.apelido = "";
    this.vidas = REGRAS.VIDAS_INICIAIS;
    this.moedasNaFase = 0;
    this.modoMultiplayer = false;

    this.jogador = this._criarEstadoJogador();

    // Controles ativos
    this.controles = {
      pularPressionado: false,
      agacharSegurado: false,
      tempoAgacharGesto: 0, // Quando arrasta para baixo no celular
    };

    // Estado do adversário (usado no modo 2P online)
    this.adversario = null;
    this.acumuladorSync = 0;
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
      tempoCoyote: 0,
      bufferPulo: 0,
      tempoRecuo: 0,
      tempoInvencivel: 0,
      tempoDanoVisual: 0,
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
    adversarioInicial = null,
  }) {
    this.parar();
    this.mapa = mapa;
    this.corId = corId || "vermelho";
    this.apelido = apelido || "";
    this.vidas = Math.max(1, Math.min(REGRAS.VIDAS_MAXIMAS, vidas ?? REGRAS.VIDAS_INICIAIS));
    this.moedasNaFase = 0;
    this.modoMultiplayer = modoMultiplayer;

    this.tempoFase = 0;
    this.tremorTela = 0;
    this.particulas = [];
    this.textosFlutuantes = [];
    this.jogador = this._criarEstadoJogador();

    this.controles.pularPressionado = false;
    this.controles.agacharSegurado = false;
    this.controles.tempoAgacharGesto = 0;

    if (modoMultiplayer && adversarioInicial) {
      this.adversario = {
        xMundo: 0,
        xAlvo: 0,
        y: TELA.Y_CHAO - FISICA.ALTURA_EM_PE,
        yAlvo: TELA.Y_CHAO - FISICA.ALTURA_EM_PE,
        agachado: false,
        corId: adversarioInicial.corId || "azul",
        apelido: adversarioInicial.apelido || "Adversário",
        vidas: REGRAS.VIDAS_INICIAIS,
        dano: false,
        recuo: false,
        finalizado: false,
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
    if (!this.rodando || this.pausado || this.jogador.finalizado) return;
    this.jogador.bufferPulo = FISICA.BUFFER_PULO;
    // Se estava agachado por gesto rápido, libera ao pular
    this.controles.tempoAgacharGesto = 0;
  }

  definirAgachar(ativo) {
    this.controles.agacharSegurado = Boolean(ativo);
    if (ativo && this.rodando && !this.pausado) {
      this.audio?.tocarAgachar();
    }
  }

  acionarAgacharPorGesto() {
    if (!this.rodando || this.pausado) return;
    this.controles.tempoAgacharGesto = 0.65;
    this.audio?.tocarAgachar();
  }

  /**
   * Atualiza o estado recebido da rede sobre o adversário (modo 2P).
   */
  atualizarAdversario(dados) {
    if (!this.adversario) {
      this.adversario = {
        xMundo: dados.x || 0,
        xAlvo: dados.x || 0,
        y: dados.y ?? TELA.Y_CHAO - FISICA.ALTURA_EM_PE,
        yAlvo: dados.y ?? TELA.Y_CHAO - FISICA.ALTURA_EM_PE,
        agachado: Boolean(dados.agachado),
        corId: dados.cor || "azul",
        apelido: dados.apelido || "",
        vidas: dados.vidas ?? REGRAS.VIDAS_INICIAIS,
        dano: Boolean(dados.dano),
        recuo: Boolean(dados.recuo),
        finalizado: Boolean(dados.finalizado),
      };
      return;
    }
    this.adversario.xAlvo = dados.x ?? this.adversario.xAlvo;
    this.adversario.yAlvo = dados.y ?? this.adversario.yAlvo;
    this.adversario.agachado = Boolean(dados.agachado);
    if (dados.cor) this.adversario.corId = dados.cor;
    if (dados.apelido !== undefined) this.adversario.apelido = dados.apelido;
    if (dados.vidas !== undefined) this.adversario.vidas = dados.vidas;
    this.adversario.dano = Boolean(dados.dano);
    this.adversario.recuo = Boolean(dados.recuo);
    this.adversario.finalizado = Boolean(dados.finalizado);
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

  _atualizar(dt) {
    const j = this.jogador;
    const velFase = this.mapa.fase.velocidade;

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

    // 2. Executa pulo (com Coyote Time + Jump Buffer para resposta imediata!)
    if (j.noChao) {
      j.tempoCoyote = FISICA.TEMPO_COYOTE;
    } else if (j.tempoCoyote > 0) {
      j.tempoCoyote = Math.max(0, j.tempoCoyote - dt);
    }

    if (j.bufferPulo > 0 && j.tempoCoyote > 0 && j.tempoRecuo <= 0.12) {
      // Se estava agachado e apertou pular, levanta se possível
      if (j.agachado && this._podeLevantarSemBater()) {
        const base = j.y + j.altura;
        j.agachado = false;
        j.largura = FISICA.LARGURA_EM_PE;
        j.altura = FISICA.ALTURA_EM_PE;
        j.y = base - j.altura;
      }
      j.vy = FISICA.FORCA_PULO;
      j.noChao = false;
      j.tempoCoyote = 0;
      j.bufferPulo = 0;
      this.audio?.tocarPulo();
      this._criarParticulas(
        TELA.POSICAO_X_PERSONAGEM + j.largura * 0.5,
        j.y + j.altura,
        "#F5EFE0",
        6
      );
    }

    // 3. Movimento horizontal automático (ou recuo ao bater na pedra!)
    const yAnterior = j.y;
    const baseAnterior = yAnterior + j.altura;

    if (j.tempoRecuo > 0) {
      j.tempoRecuo = Math.max(0, j.tempoRecuo - dt);
      // Empurrado para trás: perde progresso e tempo na fase!
      j.xMundo = Math.max(0, j.xMundo - FISICA.VELOCIDADE_RECUO_PEDRA * dt);
    } else {
      j.xMundo += velFase * dt;
    }

    // 4. Física vertical (gravidade + queda rápida ao segurar agachar no ar)
    const gravidade = querAgachar && !j.noChao
      ? FISICA.GRAVIDADE_QUEDA_RAPIDA
      : FISICA.GRAVIDADE;
    j.vy += gravidade * dt;
    j.y += j.vy * dt;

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
          // C) Bateu de FRENTE na pedra: é jogado para trás e perde tempo!
          else if (j.tempoRecuo <= 0) {
            j.xMundo = Math.max(0, obs.x - j.largura - 2);
            j.tempoRecuo = FISICA.TEMPO_RECUO_PEDRA;
            j.vy = Math.min(j.vy, -190);
            j.noChao = false;
            this.tremorTela = 8;
            this.audio?.tocarBatidaPedra();
            this._criarParticulas(
              TELA.POSICAO_X_PERSONAGEM + j.largura,
              j.y + j.altura * 0.5,
              "#B7BFC9",
              10
            );
            this._adicionarTextoFlutuante(
              TELA.POSICAO_X_PERSONAGEM + 10,
              j.y - 12,
              "POW!",
              "#D8DCE3"
            );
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
          this._sofrerDanoFogo();
          if (!this.rodando) return;
        }
      }
    }

    // 7. Coleta de Moedas
    for (const moeda of this.mapa.moedas) {
      if (moeda.coletada) continue;
      if (moeda.x > j.xMundo + j.largura + 40) break;
      if (colideRetangulo(caixaJogador, moeda)) {
        moeda.coletada = true;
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
    }

    // 8. Coleta de Corações (Vidas raras — máximo de 3 vidas!)
    for (const vida of this.mapa.vidas) {
      if (vida.coletada) continue;
      if (colideRetangulo(caixaJogador, vida)) {
        vida.coletada = true;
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
    }

    // 9. Suaviza movimento visual do adversário (modo 2P)
    if (this.adversario) {
      const fator = Math.min(1, dt * 14);
      this.adversario.xMundo += (this.adversario.xAlvo - this.adversario.xMundo) * fator;
      this.adversario.y += (this.adversario.yAlvo - this.adversario.y) * fator;
    }

    // 10. Envia posição para o servidor no modo 2P (~20 vezes por segundo)
    if (this.modoMultiplayer) {
      this.acumuladorSync += dt;
      if (this.acumuladorSync >= 0.05) {
        this.acumuladorSync = 0;
        this.callbacks.onEnviarEstadoRede?.({
          x: Math.round(j.xMundo),
          y: Math.round(j.y),
          agachado: j.agachado,
          cor: this.corId,
          vidas: this.vidas,
          dano: j.tempoDanoVisual > 0,
          recuo: j.tempoRecuo > 0,
          finalizado: j.finalizado,
        });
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

  _sofrerDanoFogo() {
    const j = this.jogador;
    this.vidas = Math.max(0, this.vidas - 1);
    j.tempoInvencivel = FISICA.TEMPO_INVENCIVEL_FOGO;
    j.tempoDanoVisual = 0.45;
    this.tremorTela = 12;

    this.audio?.tocarDano();
    this._criarParticulas(
      TELA.POSICAO_X_PERSONAGEM + j.largura * 0.5,
      j.y + j.altura * 0.5,
      "#FF7B29",
      14
    );
    this._adicionarTextoFlutuante(
      TELA.POSICAO_X_PERSONAGEM + 10,
      j.y - 16,
      "-1 VIDA",
      "#FF5242"
    );
    this._notificarHUD();

    if (this.modoMultiplayer) {
      this.callbacks.onEnviarEstadoRede?.({
        x: Math.round(j.xMundo),
        y: Math.round(j.y),
        agachado: j.agachado,
        cor: this.corId,
        vidas: this.vidas,
        dano: true,
        recuo: false,
        finalizado: false,
      });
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
      if (moeda.coletada) continue;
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
      if (vida.coletada) continue;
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

    // 6. Adversário em SEGUNDO PLANO (menor e um pouco mais atrás em perspectiva!)
    if (this.modoMultiplayer && this.adversario) {
      this._desenharAdversario(ctx);
    }

    // 7. Jogador principal em PRIMEIRO PLANO (sempre no meio da tela!)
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
  }

  _escolherSpriteCubo(corId, { agachado, noChao, dano, faseTempo }) {
    const conjunto = this.sprites.cubos[corId] || this.sprites.cubos.vermelho;
    if (dano) return conjunto.dano;
    if (agachado) return conjunto.agachar;
    if (!noChao) return conjunto.pular;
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

  _desenharAdversario(ctx) {
    const adv = this.adversario;
    const escala = 0.76; // Um pouco menor e mais atrás!
    const largura = Math.round(
      (adv.agachado ? FISICA.LARGURA_AGACHADA : FISICA.LARGURA_EM_PE) * escala
    );
    const altura = Math.round(
      (adv.agachado ? FISICA.ALTURA_AGACHADA : FISICA.ALTURA_EM_PE) * escala
    );

    // Posição horizontal relativa ao jogador local
    const diffX = (adv.xMundo - this.jogador.xMundo) * 0.72;
    const xTela = Math.round(TELA.POSICAO_X_PERSONAGEM + diffX - 10);

    // Se o adversário estiver fora da tela, mostramos uma setinha na borda!
    const corInfo = obterCorPorId(adv.corId);
    if (xTela < -40 || xTela > TELA.LARGURA + 40) {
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

    // Deslocado levemente para cima (-18px) para sensação de profundidade (mais atrás!)
    const alturaDoChao = TELA.Y_CHAO - (adv.y + (adv.agachado ? FISICA.ALTURA_AGACHADA : FISICA.ALTURA_EM_PE));
    const yBaseTela = TELA.Y_CHAO - 18 - alturaDoChao * escala;
    const yTela = Math.round(yBaseTela - altura);

    const sprite = this._escolherSpriteCubo(adv.corId, {
      agachado: adv.agachado,
      noChao: alturaDoChao < 4,
      dano: adv.dano || adv.recuo,
      faseTempo: this.tempoFase + 0.2,
    });

    ctx.save();
    ctx.globalAlpha = 0.84;

    const desenharH = adv.agachado ? Math.round(FISICA.ALTURA_EM_PE * escala) : altura;
    const desenharY = adv.agachado ? yTela + altura - desenharH : yTela;
    ctx.drawImage(sprite, xTela, desenharY, largura, desenharH);

    // Linha marcadora de cor abaixo do adversário
    const yMarcador = Math.round(yTela + altura + 4);
    ctx.fillStyle = "#11131A";
    ctx.fillRect(xTela + 2, yMarcador - 1, largura - 4, 6);
    ctx.fillStyle = corInfo.corMarcador;
    ctx.fillRect(xTela + 4, yMarcador, largura - 8, 4);

    // Nome do adversário acima
    const rotulo = adv.apelido || "2P";
    this._desenharEtiquetaNome(
      ctx,
      xTela + largura / 2,
      yTela - 8,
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
  }
}
