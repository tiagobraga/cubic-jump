/**
 * ============================================================================
 * CENÁRIO BAUHAUS COM PARALAXE E MUDANÇA DE CLIMA POR FASE
 * ============================================================================
 * A personagem fica sempre no meio da tela e o cenário desliza em 3 camadas
 * de velocidade diferente (paralaxe), criando sensação de profundidade e movimento!
 */

import { TELA } from "./configuracoes.js";

export function desenharCenarioBauhaus(ctx, configFase, distanciaCamera, tempo) {
  const { clima } = configFase;
  const W = TELA.LARGURA;
  const H = TELA.ALTURA;
  const yChao = TELA.Y_CHAO;

  // 1. Gradiente do céu conforme o clima da fase
  const grad = ctx.createLinearGradient(0, 0, 0, yChao);
  grad.addColorStop(0, clima.ceuTopo);
  grad.addColorStop(1, clima.ceuBase);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, yChao);

  // 2. Estrelas pixeladas nas fases noturnas (Fases 7 a 10)
  if (clima.estrelas) {
    for (let i = 0; i < 36; i++) {
      const sx = ((i * 197 - distanciaCamera * 0.04) % (W + 40) + (W + 40)) % (W + 40) - 20;
      const sy = 26 + ((i * 83) % (yChao - 160));
      const pisca = Math.sin(tempo * 3 + i) > 0.2 ? 4 : 2;
      ctx.fillStyle = i % 5 === 0 ? clima.solOuLua : "rgba(255, 250, 235, 0.85)";
      ctx.fillRect(Math.round(sx), Math.round(sy), pisca, pisca);
    }
  }

  // 3. Sol ou Lua Bauhaus (camada bem lenta)
  const astroX = W - 150 - ((distanciaCamera * 0.015) % 120);
  const astroY = 92;
  ctx.fillStyle = clima.solOuLua;
  ctx.beginPath();
  ctx.arc(astroX, astroY, 44, 0, Math.PI * 2);
  ctx.fill();

  // Arco geométrico Bauhaus cruzando o sol/lua
  ctx.strokeStyle = clima.forma2;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(astroX + 16, astroY + 8, 56, -0.4, 1.3);
  ctx.stroke();

  // 4. Camada distante (paralaxe 0.16x): grandes formas geométricas Bauhaus
  const cicloLonge = 520;
  const offsetLonge = -((distanciaCamera * 0.16) % cicloLonge);
  ctx.save();
  ctx.globalAlpha = clima.estrelas ? 0.28 : 0.22;
  for (let bx = offsetLonge - cicloLonge; bx < W + cicloLonge; bx += cicloLonge) {
    // Grande círculo Bauhaus
    ctx.fillStyle = clima.forma1;
    ctx.beginPath();
    ctx.arc(bx + 110, yChao - 90, 96, Math.PI, 0);
    ctx.fill();

    // Retângulo alto estilo galeria
    ctx.fillStyle = clima.forma2;
    ctx.fillRect(bx + 240, yChao - 210, 72, 210);

    // Triângulo monumental
    ctx.fillStyle = clima.forma3;
    ctx.beginPath();
    ctx.moveTo(bx + 340, yChao);
    ctx.lineTo(bx + 420, yChao - 165);
    ctx.lineTo(bx + 500, yChao);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // 5. Camada média (paralaxe 0.42x): blocos, arcos e grades geométricas
  const cicloMedio = 360;
  const offsetMedio = -((distanciaCamera * 0.42) % cicloMedio);
  ctx.save();
  ctx.globalAlpha = clima.estrelas ? 0.45 : 0.34;
  for (let mx = offsetMedio - cicloMedio; mx < W + cicloMedio; mx += cicloMedio) {
    // Coluna com faixas
    ctx.fillStyle = clima.forma2;
    ctx.fillRect(mx + 30, yChao - 110, 34, 110);
    ctx.fillStyle = clima.forma1;
    ctx.fillRect(mx + 64, yChao - 68, 52, 68);

    // Semi-círculo
    ctx.fillStyle = clima.forma3;
    ctx.beginPath();
    ctx.arc(mx + 220, yChao, 54, Math.PI, 0);
    ctx.fill();

    // Linha vertical minimalista com bolinha no topo (estilo Kandinsky/Bauhaus)
    ctx.fillStyle = clima.chao;
    ctx.fillRect(mx + 306, yChao - 132, 4, 132);
    ctx.fillStyle = clima.solOuLua;
    ctx.beginPath();
    ctx.arc(mx + 308, yChao - 136, 12, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 6. Chão em velocidade real (1.0x) com faixas pixel art Bauhaus
  ctx.fillStyle = clima.chao;
  ctx.fillRect(0, yChao, W, H - yChao);

  // Linha superior brilhante do chão
  ctx.fillStyle = clima.faixaChao;
  ctx.fillRect(0, yChao, W, 6);

  // Blocos de pista correndo para dar forte sensação de velocidade
  const passoPista = 64;
  const offsetPista = -((distanciaCamera) % passoPista);
  for (let px = offsetPista - passoPista; px < W + passoPista; px += passoPista) {
    ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
    ctx.fillRect(Math.round(px), yChao + 18, 30, 8);
    ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
    ctx.fillRect(Math.round(px + 24), yChao + 42, 22, 6);
  }
}

/**
 * Desenha o portal / bandeira de linha de chegada no final da fase!
 */
export function desenharLinhaChegada(ctx, xTela) {
  if (xTela < -80 || xTela > TELA.LARGURA + 80) return;

  const yChao = TELA.Y_CHAO;
  const alturaMastro = 230;
  const yTopo = yChao - alturaMastro;

  // Mastro escuro Bauhaus
  ctx.fillStyle = "#181C26";
  ctx.fillRect(Math.round(xTela), yTopo, 10, alturaMastro);

  // Bandeira quadriculada colorida (estilo Bauhaus!)
  const cel = 14;
  const coresQuad = ["#F5EFE0", "#181C26"];
  for (let lin = 0; lin < 5; lin++) {
    for (let col = 0; col < 6; col++) {
      ctx.fillStyle = coresQuad[(lin + col) % 2];
      ctx.fillRect(
        Math.round(xTela + 10 + col * cel),
        yTopo + 6 + lin * cel,
        cel,
        cel
      );
    }
  }

  // Bolinha vermelha Bauhaus no topo do mastro
  ctx.fillStyle = "#D93829";
  ctx.beginPath();
  ctx.arc(xTela + 5, yTopo, 10, 0, Math.PI * 2);
  ctx.fill();

  // Tapete dourado no chão da linha de chegada
  ctx.fillStyle = "#F0B917";
  ctx.fillRect(Math.round(xTela - 8), yChao, 26, 8);
}
