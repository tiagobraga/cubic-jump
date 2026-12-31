/**
 * ============================================================================
 * CONTROLE DE SESSÃO (MOEDAS, COR, APELIDO E EXPIRAÇÃO DE 24 HORAS)
 * ============================================================================
 * Regras combinadas:
 * 1. Usa `sessionStorage`, então se o jogador FECHAR o navegador/aba,
 *    tudo recomeça do zero automaticamente!
 * 2. Se ficar aberto em pausa (ex.: foi ao banheiro ou descansou entre fases),
 *    mantém moedas, cor e fase normalmente.
 * 3. Se passar mais de 24 horas desde a última atividade, zera automaticamente!
 * 4. Se o jogador perder no modo solo e clicar em "Recomeçar", volta para a
 *    Fase 1 mantendo as moedas e a cor atual.
 */

import { CORES_PERSONAGEM, REGRAS } from "./configuracoes.js";

const CHAVE_SESSAO = "cubic_jump_sessao_v1";
const LIMITE_MS = REGRAS.TEMPO_EXPIRACAO_HORAS * 60 * 60 * 1000;

function criarEstadoInicial() {
  return {
    moedas: 0,
    corAtual: "vermelho",
    faseAtual: 1,
    apelido: "",
    somLigado: true,
    ultimaAtividade: Date.now(),
  };
}

export function carregarSessao() {
  try {
    const bruto = sessionStorage.getItem(CHAVE_SESSAO);
    if (!bruto) {
      const novo = criarEstadoInicial();
      salvarSessao(novo);
      return novo;
    }

    const dados = JSON.parse(bruto);
    const agora = Date.now();

    // Se demorou mais de 24 horas para voltar, recomeça tudo do zero!
    if (!dados.ultimaAtividade || agora - dados.ultimaAtividade > LIMITE_MS) {
      const zerado = criarEstadoInicial();
      salvarSessao(zerado);
      return zerado;
    }

    // Garante integridade dos campos
    const corValida = CORES_PERSONAGEM.some((c) => c.id === dados.corAtual);
    return {
      moedas: Math.max(0, Number(dados.moedas) || 0),
      corAtual: corValida ? dados.corAtual : "vermelho",
      faseAtual: Math.max(1, Math.min(10, Number(dados.faseAtual) || 1)),
      apelido: String(dados.apelido || "").slice(0, REGRAS.MAX_CARACTERES_APELIDO),
      somLigado: dados.somLigado !== false,
      ultimaAtividade: agora,
    };
  } catch {
    return criarEstadoInicial();
  }
}

export function salvarSessao(estado) {
  try {
    const copia = {
      ...estado,
      ultimaAtividade: Date.now(),
    };
    sessionStorage.setItem(CHAVE_SESSAO, JSON.stringify(copia));
  } catch {
    // Se o navegador bloquear storage em modo privado restrito, segue só em memória
  }
}

/**
 * Verifica se já passaram 24 horas enquanto a aba ficou aberta parada.
 * Retorna true se precisou resetar!
 */
export function verificarExpiracao24h(estado) {
  if (!estado.ultimaAtividade) return false;
  if (Date.now() - estado.ultimaAtividade > LIMITE_MS) {
    Object.assign(estado, criarEstadoInicial());
    salvarSessao(estado);
    return true;
  }
  estado.ultimaAtividade = Date.now();
  salvarSessao(estado);
  return false;
}

/**
 * Regra da Loja de Cores:
 * - Vermelho é sempre gratuito (0 moedas).
 * - Comprar outra cor gasta o preço dela.
 * - Se comprar outra cor depois, para voltar a uma cor paga anterior paga de novo!
 */
export function comprarCor(estado, idCor) {
  const cor = CORES_PERSONAGEM.find((c) => c.id === idCor);
  if (!cor) return { ok: false, motivo: "Cor inválida" };
  if (estado.corAtual === idCor) {
    return { ok: false, motivo: "Você já está usando esta cor!" };
  }
  if (estado.moedas < cor.preco) {
    return {
      ok: false,
      motivo: `Faltam ${cor.preco - estado.moedas} moeda(s) para o ${cor.nome}.`,
    };
  }

  estado.moedas -= cor.preco;
  estado.corAtual = cor.id;
  salvarSessao(estado);
  return { ok: true, cor };
}
