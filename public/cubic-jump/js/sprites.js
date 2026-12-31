/**
 * ============================================================================
 * CARREGADOR DE SPRITES EM PIXEL ART
 * ============================================================================
 * Carrega todas as imagens PNG criadas em `assets/sprites/` para o jogo
 * desenhar tudo bem nítido no Canvas (sem borrar os pixels!).
 */

import { CORES_PERSONAGEM } from "./configuracoes.js";

const ESTADOS_CUBO = ["correr1", "correr2", "pular", "agachar", "dano", "feliz"];

function carregarImagem(caminho) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Não foi possível carregar: ${caminho}`));
    img.src = caminho;
  });
}

export async function carregarTodosSprites() {
  const sprites = {
    cubos: {},
    pedra: null,
    fogo: [],
    moeda: [],
    vida: [],
  };

  const tarefas = [];

  // Carrega os 6 estados de cada uma das 4 cores Bauhaus
  for (const cor of CORES_PERSONAGEM) {
    sprites.cubos[cor.id] = {};
    for (const estado of ESTADOS_CUBO) {
      const url = `./assets/sprites/cubo_${cor.id}_${estado}.png`;
      tarefas.push(
        carregarImagem(url).then((img) => {
          sprites.cubos[cor.id][estado] = img;
        })
      );
    }
  }

  // Pedra
  tarefas.push(
    carregarImagem("./assets/sprites/pedra.png").then((img) => {
      sprites.pedra = img;
    })
  );

  // Fogo (3 frames)
  for (let i = 1; i <= 3; i++) {
    tarefas.push(
      carregarImagem(`./assets/sprites/fogo_${i}.png`).then((img) => {
        sprites.fogo[i - 1] = img;
      })
    );
  }

  // Moeda (4 frames)
  for (let i = 1; i <= 4; i++) {
    tarefas.push(
      carregarImagem(`./assets/sprites/moeda_${i}.png`).then((img) => {
        sprites.moeda[i - 1] = img;
      })
    );
  }

  // Vida / Coração (2 frames)
  for (let i = 1; i <= 2; i++) {
    tarefas.push(
      carregarImagem(`./assets/sprites/vida_${i}.png`).then((img) => {
        sprites.vida[i - 1] = img;
      })
    );
  }

  await Promise.all(tarefas);
  return sprites;
}
