/**
 * ============================================================================
 * CLIENTE MULTIPLAYER ONLINE (WEBSOCKET)
 * ============================================================================
 * Conecta o navegador ao servidor do Cubic Jump para:
 * - Partida aleatória (fila de sorteio entre jogadores online)
 * - Sala privada com link de convite (ex.: ?sala=AB12)
 * - Sincronização em tempo real do adversário, placar e espera entre fases
 */

export class ClienteMultiplayer {
  constructor(handlers = {}) {
    this.handlers = handlers;
    this.ws = null;
    this.conectado = false;
  }

  _montarUrlWebSocket() {
    const protocolo = window.location.protocol === "https:" ? "wss:" : "ws:";
    return `${protocolo}//${window.location.host}/ws/cubic-jump`;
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
        if (!resolveu) {
          resolveu = true;
          resolve();
        }
      };

      this.ws.onmessage = (evento) => {
        try {
          const msg = JSON.parse(evento.data);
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
    this.enviar({ tipo: "estado_jogador", ...estado });
  }

  notificarColetaItem(item, id) {
    this.enviar({ tipo: "coletar_item", item, id });
  }

  notificarPerfil({ apelido, cor }) {
    this.enviar({ tipo: "atualizar_perfil", apelido, cor });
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
