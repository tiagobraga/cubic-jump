/**
 * ============================================================================
 * MATOMO ANALYTICS (matomo.curio.ia.br) — ARCADE DANIEL & CUBIC JUMP
 * ============================================================================
 * Acompanhamento de visitas e eventos de jogo respeitando a privacidade:
 * - Usa exclusivamente o servidor próprio matomo.curio.ia.br (sem terceiros).
 * - Só dispara no domínio de produção (não polui dados ao testar em localhost).
 * - Nunca envia apelidos nem dados pessoais — apenas métricas agregadas do jogo!
 */

const MATOMO_URL = "https://matomo.curio.ia.br/";
const MATOMO_SITE_ID = "7";

function ehAmbienteProducao() {
  const host = window.location.hostname;
  return host !== "localhost" && host !== "127.0.0.1" && host !== "";
}

export function inicializarMatomo() {
  if (!ehAmbienteProducao()) return;
  if (document.querySelector('script[data-matomo-arcade="true"]')) return;

  const _paq = (window._paq = window._paq || []);
  _paq.push(["trackPageView"]);
  _paq.push(["enableLinkTracking"]);
  _paq.push(["setTrackerUrl", `${MATOMO_URL}matomo.php`]);
  _paq.push(["setSiteId", MATOMO_SITE_ID]);

  const script = document.createElement("script");
  script.async = true;
  script.src = `${MATOMO_URL}matomo.js`;
  script.dataset.matomoArcade = "true";
  document.head.appendChild(script);
}

/**
 * Envia um evento anônimo de jogabilidade para o Matomo (ex.: fase concluída, cor comprada).
 */
export function registrarEventoMatomo(categoria, acao, nome = undefined, valor = undefined) {
  if (!ehAmbienteProducao()) return;
  const _paq = (window._paq = window._paq || []);
  const evento = ["trackEvent", categoria, acao];
  if (nome !== undefined) evento.push(String(nome));
  if (valor !== undefined) evento.push(Number(valor));
  _paq.push(evento);
}

// Inicializa automaticamente ao carregar o módulo na página
inicializarMatomo();
