/**
 * ============================================================================
 * CLIENTE MULTIPLAYER ONLINE (WEBSOCKET + SINCRONIZAÇÃO DE RELÓGIO)
 * ============================================================================
 * Conecta o navegador ao servidor do Cubic Jump para:
 * - Partida aleatória (fila de sorteio entre jogadores online)
 * - Sala privada com link de convite (ex.: ?sala=AB12)
 * - Sincronização de relógio (ping_sync/pong_sync) para compensar latência
 *   e garantir que os dois jogadores vejam exatamente quem está na frente!
 */

export class ClienteMultiplayer {
  constructor(handlers = {}) {
    this.handlers = handlers;
    this.ws = null;
    this.conectado = false;

    // Estimativa do relógio do servidor e da latência (RTT)
    this.offsetServidorMs = null;
    this.rttMs = 80;
    this.melhorRttMs = Infinity;
    this.timerPing = null;
  }

  _montarUrlWebSocket() {
    const protocolo = window.location.protocol === "https:" ? "wss:" : "ws:";
    return `${protocolo}//${window.location.host}/ws/cubic-jump`;
  }

  /**
   * Estima o relógio atual do servidor em milissegundos.
   */
  obterRelogioServidorMs() {
    if (this.offsetServidorMs === null) return null;
    return performance.now() + this.offsetServidorMs;
  }

  obterLatenciaUnidirecionalMs() {
    return Math.max(10, Math.min(250, this.rttMs / 2));
  }

  _enviarPingSync() {
    this.enviar({ tipo: "ping_sync", tCliente: performance.now() });
  }

  _iniciarSyncRelogio() {
    this._pararSyncRelogio();
    this.melhorRttMs = Infinity;
    // Faz 3 pings rápidos logo ao conectar para calibrar rápido, depois a cada 4s
    this._enviarPingSync();
    setTimeout(() => this.conectado && this._enviarPingSync(), 180);
    setTimeout(() => this.conectado && this._enviarPingSync(), 420);
    this.timerPing = setInterval(() => {
      if (this.conectado) this._enviarPingSync();
    }, 4000);
  }

  _pararSyncRelogio() {
    if (this.timerPing) {
      clearInterval(this.timerPing);
      this.timerPing = null;
    }
  }

  _processarPong(msg) {
    const agora = performance.now();
    const tCliente = Number(msg.tCliente);
    const tServidor = Number(msg.tServidor);
    if (!Number.isFinite(tCliente) || !Number.isFinite(tServidor)) return;

    const rtt = Math.max(0, agora - tCliente);
    const offsetAmostra = tServidor + rtt / 2 - agora;

    if (this.offsetServidorMs === null || rtt <= this.melhorRttMs + 15) {
      this.melhorRttMs = Math.min(this.melhorRttMs, rtt);
      this.rttMs = this.offsetServidorMs === null ? rtt : this.rttMs * 0.7 + rtt * 0.3;
      this.offsetServidorMs =
        this.offsetServidorMs === null
          ? offsetAmostra
          : this.offsetServidorMs * 0.7 + offsetAmostra * 0.3;
    } else {
      // Mesmo se o ping atual teve pico, ajusta suavemente o RTT médio
      this.rttMs = this.rttMs * 0.85 + rtt * 0.15;
    }
  }

  conectar() {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return Promise.resolve();
    }

    return new Promise((resolve, reject) => {
      const url = this._montarUrlWebSocket();
      let resolveu = false;

      try {
        this.ws = new WebSocket(url);
      } catch (err) {
        reject(new Error("Não foi possível abrir conexão online."));
        return;
      }

      const timeout = setTimeout(() => {
        if (!resolveu) {
          resolveu = true;
          this.desconectar();
          reject(new Error("Tempo esgotado ao conectar no servidor online."));
        }
      }, 6000);

      this.ws.onopen = () => {
        clearTimeout(timeout);
        this.conectado = true;
        this._iniciarSyncRelogio();
        if (!resolveu) {
          resolveu = true;
          resolve();
        }
      };

      this.ws.onmessage = (evento) => {
        try {
          const msg = JSON.parse(evento.data);
          if (msg.tipo === "pong_sync") {
            this._processarPong(msg);
            return;
          }
          // Se ainda não tínhamos calibrado, usa tServidor da mensagem de início
          if (msg.tServidor !== undefined && this.offsetServidorMs === null) {
            this.offsetServidorMs = Number(msg.tServidor) + 40 - performance.now();
          }
          this.handlers.onMensagem?.(msg);
        } catch {
          // Ignora pacotes inválidos
        }
      };

      this.ws.onerror = () => {
        clearTimeout(timeout);
        if (!resolveu) {
          resolveu = true;
          reject(new Error("Servidor online indisponível no momento."));
        }
      };

      this.ws.onclose = () => {
        clearTimeout(timeout);
        this._pararSyncRelogio();
        const estavaConectado = this.conectado;
        this.conectado = false;
        this.ws = null;
        if (estavaConectado) {
          this.handlers.onDesconectado?.();
        }
      };
    });
  }

  enviar(objeto) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify(objeto));
    return true;
  }

  desconectar() {
    this._pararSyncRelogio();
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ok
      }
      this.ws = null;
    }
    this.conectado = false;
  }

  async entrarNaFila({ apelido, cor }) {
    await this.conectar();
    this.enviar({ tipo: "entrar_fila", apelido, cor });
  }

  async criarSala({ apelido, cor }) {
    await this.conectar();
    this.enviar({ tipo: "criar_sala", apelido, cor });
  }

  async entrarNaSala({ codigo, apelido, cor }) {
    await this.conectar();
    this.enviar({ tipo: "entrar_sala", codigo: codigo.toUpperCase(), apelido, cor });
  }

  enviarEstadoJogador(estado) {
    const tServ = this.obterRelogioServidorMs();
    this.enviar({
      tipo: "estado_jogador",
      ...estado,
      tServidor: tServ !== null ? Math.round(tServ) : undefined,
    });
  }

  notificarPerfil({ apelido, cor }) {
    this.enviar({ tipo: "atualizar_perfil", apelido, cor });
  }

  notificarColetaItem(item, id) {
    this.enviar({ tipo: "coletar_item", item, id });
  }

  notificarChegada(tempo) {
    this.enviar({ tipo: "cheguei_fim", tempo });
  }

  notificarSemVidas() {
    this.enviar({ tipo: "perdi_vidas" });
  }

  notificarProntoProxima() {
    this.enviar({ tipo: "pronto_proxima" });
  }

  sairDaSala() {
    this.enviar({ tipo: "sair_sala" });
    this.desconectar();
  }
}
