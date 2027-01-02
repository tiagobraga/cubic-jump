/**
 * ============================================================================
 * ÁUDIO 8-BIT PROCEDURAL (WEB AUDIO API)
 * ============================================================================
 * Cria efeitos sonoros retrô estilo videogame clássico e uma musiquinha
 * animada diretamente no navegador — sem precisar baixar arquivos MP3 pesados!
 */

export class Audio8Bit {
  constructor(ligadoInicial = true) {
    this.ligado = ligadoInicial;
    this.ctx = null;
    this.musicaAtiva = false;
    this.timerMusica = null;
    this.passoMusica = 0;
  }

  _garantirContexto() {
    if (!this.ligado) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  definirLigado(ativo) {
    this.ligado = Boolean(ativo);
    if (!this.ligado) {
      this.pararMusica();
    }
  }

  _tocarNota(freq, duracao, tipo = "square", volume = 0.09, atraso = 0, freqFinal = null) {
    const ctx = this._garantirContexto();
    if (!ctx) return;

    const inicio = ctx.currentTime + atraso;
    const osc = ctx.createOscillator();
    const ganho = ctx.createGain();

    osc.type = tipo;
    osc.frequency.setValueAtTime(freq, inicio);
    if (freqFinal) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqFinal), inicio + duracao);
    }

    ganho.gain.setValueAtTime(0.001, inicio);
    ganho.gain.linearRampToValueAtTime(volume, inicio + 0.01);
    ganho.gain.exponentialRampToValueAtTime(0.001, inicio + duracao);

    osc.connect(ganho);
    ganho.connect(ctx.destination);

    osc.start(inicio);
    osc.stop(inicio + duracao + 0.02);
  }

  tocarContagem(ehVai = false) {
    if (ehVai) {
      this._tocarNota(880, 0.14, "square", 0.11, 0); // A5
      this._tocarNota(1174.66, 0.22, "square", 0.11, 0.06); // D6
    } else {
      this._tocarNota(440, 0.09, "square", 0.09, 0); // A4
    }
  }

  tocarPulo() {
    this._tocarNota(260, 0.14, "square", 0.09, 0, 620);
  }

  tocarPuloDuplo() {
    this._tocarNota(380, 0.12, "square", 0.09, 0, 880);
    this._tocarNota(620, 0.09, "triangle", 0.07, 0.05, 980);
  }

  tocarAgachar() {
    this._tocarNota(220, 0.07, "triangle", 0.08, 0, 130);
  }

  tocarBatidaPedra() {
    this._tocarNota(150, 0.16, "sawtooth", 0.12, 0, 65);
    this._tocarNota(95, 0.12, "square", 0.08, 0.04, 50);
  }

  tocarDano() {
    this._tocarNota(340, 0.12, "sawtooth", 0.13, 0, 110);
    this._tocarNota(210, 0.18, "sawtooth", 0.12, 0.1, 75);
  }

  tocarMoeda() {
    this._tocarNota(987.77, 0.07, "square", 0.09, 0); // B5
    this._tocarNota(1318.51, 0.16, "square", 0.09, 0.07); // E6
  }

  tocarPerderMoeda() {
    this._tocarNota(740, 0.07, "square", 0.08, 0.03, 520);
    this._tocarNota(480, 0.11, "square", 0.07, 0.1, 300);
  }

  tocarVida() {
    this._tocarNota(523.25, 0.08, "triangle", 0.11, 0); // C5
    this._tocarNota(659.25, 0.08, "triangle", 0.11, 0.08); // E5
    this._tocarNota(783.99, 0.08, "triangle", 0.11, 0.16); // G5
    this._tocarNota(1046.5, 0.2, "triangle", 0.12, 0.24); // C6
  }

  tocarCompra() {
    this._tocarNota(587.33, 0.07, "square", 0.09, 0);
    this._tocarNota(880, 0.08, "square", 0.09, 0.07);
    this._tocarNota(1174.66, 0.16, "square", 0.1, 0.15);
  }

  tocarFaseCompleta() {
    const notas = [523.25, 659.25, 783.99, 1046.5];
    notas.forEach((n, i) => {
      this._tocarNota(n, i === 3 ? 0.28 : 0.1, "square", 0.1, i * 0.1);
    });
  }

  tocarVitoriaFinal() {
    const melodia = [
      [523.25, 0.11],
      [659.25, 0.11],
      [783.99, 0.11],
      [1046.5, 0.18],
      [783.99, 0.11],
      [1046.5, 0.35],
    ];
    let atraso = 0;
    for (const [freq, dur] of melodia) {
      this._tocarNota(freq, dur, "square", 0.11, atraso);
      atraso += dur + 0.02;
    }
  }

  tocarGameOver() {
    const notas = [392, 349.23, 329.63, 261.63];
    notas.forEach((n, i) => {
      this._tocarNota(n, i === 3 ? 0.35 : 0.14, "sawtooth", 0.09, i * 0.15);
    });
  }

  /**
   * Trilha chiptune Bauhaus alegre que acelera levemente nas fases mais altas!
   */
  iniciarMusica(numeroFase = 1) {
    this.pararMusica();
    if (!this.ligado) return;

    this.musicaAtiva = true;
    this.passoMusica = 0;

    // Melodia simples e cativante em Dó maior (8-bit)
    const melodia = [
      523.25, 0, 659.25, 783.99, 659.25, 0, 587.33, 523.25,
      440.0, 0, 523.25, 659.25, 587.33, 0, 493.88, 392.0,
    ];
    const baixo = [
      130.81, 0, 196.0, 0, 130.81, 0, 196.0, 0,
      110.0, 0, 164.81, 0, 146.83, 0, 196.0, 0,
    ];

    const intervaloMs = Math.max(125, 195 - (numeroFase - 1) * 7);

    const tocarPasso = () => {
      if (!this.musicaAtiva || !this.ligado) return;
      const idx = this.passoMusica % melodia.length;
      if (melodia[idx] > 0) {
        this._tocarNota(melodia[idx], 0.1, "square", 0.032, 0);
      }
      if (baixo[idx] > 0) {
        this._tocarNota(baixo[idx], 0.12, "triangle", 0.045, 0);
      }
      this.passoMusica++;
    };

    tocarPasso();
    this.timerMusica = setInterval(tocarPasso, intervaloMs);
  }

  pararMusica() {
    this.musicaAtiva = false;
    if (this.timerMusica) {
      clearInterval(this.timerMusica);
      this.timerMusica = null;
    }
  }
}
