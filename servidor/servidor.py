#!/usr/bin/env python3
"""
===============================================================================
SERVIDOR ONLINE DO ARCADE DANIEL & CUBIC JUMP (HTTP + WEBSOCKET)
===============================================================================
Usa apenas a biblioteca padrão do Python 3 (`asyncio`), sem precisar instalar
nenhum pacote externo!

O que este servidor faz:
1. Serve o portal Arcade Daniel em `/` (danielcb.curio.ia.br).
2. Serve o jogo Cubic Jump e seu Webapp/PWA em `/cubic-jump/`.
3. Gerencia o multiplayer online em tempo real via WebSocket em `/ws/cubic-jump`:
   - Fila aleatória (sorteio de 2 jogadores online)
   - Salas privadas com código e link de convite (`?sala=XXXX`)
   - Semente determinística para os dois correrem no mesmo mapa
   - Pontuação das 10 fases, vitória instantânea se o adversário perder 3 vidas
   - Sincronização de "Pronto para a próxima fase" com aviso ao adversário
"""

import asyncio
import base64
import hashlib
import json
import mimetypes
import os
import random
import string
import struct
import time
from urllib.parse import unquote, urlparse


def agora_ms():
    """Relógio monotônico do servidor em milissegundos para sincronização 2P."""
    return int(time.monotonic() * 1000)

# Configurações de rede (podem ser mudadas por variáveis de ambiente no servidor)
HOST = os.environ.get("HOST", "0.0.0.0")
PORTA = int(os.environ.get("PORT", "8080"))

RAIZ_PROJETO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PASTA_PUBLICA = os.path.join(RAIZ_PROJETO, "public")
WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
TOTAL_FASES = 10

mimetypes.add_type("application/manifest+json", ".webmanifest")
mimetypes.add_type("application/javascript", ".js")


# =============================================================================
# CAMADA WEBSOCKET (RFC 6455) EM PYTHON PURO
# =============================================================================
class ConexaoWS:
    """Representa um jogador conectado via WebSocket."""

    def __init__(self, reader, writer):
        self.reader = reader
        self.writer = writer
        self.fechada = False
        self.apelido = ""
        self.cor = "vermelho"
        self.sala = None
        self.slot = None  # 0 ou 1 dentro da sala

    async def enviar_json(self, dados):
        if self.fechada:
            return
        try:
            payload = json.dumps(dados, ensure_ascii=False).encode("utf-8")
            await self.enviar_frame(0x1, payload)
        except Exception:
            self.fechada = True

    async def enviar_frame(self, opcode, payload=b""):
        if self.fechada:
            return
        tamanho = len(payload)
        cabecalho = bytearray([0x80 | opcode])
        if tamanho < 126:
            cabecalho.append(tamanho)
        elif tamanho < 65536:
            cabecalho.append(126)
            cabecalho.extend(struct.pack(">H", tamanho))
        else:
            cabecalho.append(127)
            cabecalho.extend(struct.pack(">Q", tamanho))
        self.writer.write(bytes(cabecalho) + payload)
        await self.writer.drain()

    async def ler_mensagem(self):
        """Lê a próxima mensagem de texto completa do cliente (ou None se fechou)."""
        while not self.fechada:
            try:
                cab2 = await self.reader.readexactly(2)
            except (asyncio.IncompleteReadError, ConnectionError, OSError):
                self.fechada = True
                return None

            b1, b2 = cab2[0], cab2[1]
            opcode = b1 & 0x0F
            mascarado = bool(b2 & 0x80)
            tamanho = b2 & 0x7F

            if tamanho == 126:
                ext = await self.reader.readexactly(2)
                tamanho = struct.unpack(">H", ext)[0]
            elif tamanho == 127:
                ext = await self.reader.readexactly(8)
                tamanho = struct.unpack(">Q", ext)[0]

            # Proteção contra pacotes gigantes inválidos
            if tamanho > 65536:
                self.fechada = True
                return None

            mascara = await self.reader.readexactly(4) if mascarado else b""
            dados = await self.reader.readexactly(tamanho) if tamanho > 0 else b""

            if mascarado and dados:
                dados = bytes(b ^ mascara[i % 4] for i, b in enumerate(dados))

            if opcode == 0x8:  # Close
                self.fechada = True
                return None
            if opcode == 0x9:  # Ping -> responde Pong
                await self.enviar_frame(0xA, dados)
                continue
            if opcode == 0xA:  # Pong
                continue
            if opcode == 0x1:  # Texto UTF-8
                return dados.decode("utf-8", errors="replace")

        return None

    def fechar(self):
        self.fechada = True
        try:
            self.writer.close()
        except Exception:
            pass


# =============================================================================
# GERENCIADOR DE SALAS E MATCHMAKING DO CUBIC JUMP
# =============================================================================
class SalaPartida:
    """Uma corrida online entre 2 jogadores (10 fases sincronizadas)."""

    def __init__(self, codigo, criador):
        self.codigo = codigo
        self.jogadores = [criador, None]
        self.fase_atual = 1
        self.semente = random.randint(10000, 999999)
        self.pontos = [0, 0]
        self.fase_encerrada = False
        self.prontos = [False, False]
        self.itens_coletados = set()  # (tipo_item, id_item) já pegos na fase atual
        criador.sala = self
        criador.slot = 0

    def outro(self, slot):
        return self.jogadores[1 - slot]

    def completa(self):
        return self.jogadores[0] is not None and self.jogadores[1] is not None


class GerenciadorMultiplayer:
    def __init__(self):
        self.fila_aleatoria = []  # lista de ConexaoWS aguardando adversário
        self.salas = {}  # codigo -> SalaPartida

    def _gerar_codigo_sala(self):
        letras = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
        while True:
            codigo = "".join(random.choice(letras) for _ in range(5))
            if codigo not in self.salas:
                return codigo

    def _limpar_apelido(self, texto):
        return str(texto or "").strip()[:10]

    def _limpar_cor(self, cor):
        return cor if cor in ("vermelho", "amarelo", "verde", "azul") else "vermelho"

    async def remover_da_fila(self, conn):
        if conn in self.fila_aleatoria:
            self.fila_aleatoria.remove(conn)

    async def sair_da_sala(self, conn, notificar_adversario=True):
        await self.remover_da_fila(conn)
        sala = conn.sala
        if not sala:
            return
        slot = conn.slot
        conn.sala = None
        conn.slot = None

        adversario = sala.outro(slot)
        sala.jogadores[slot] = None

        if notificar_adversario and adversario and not adversario.fechada:
            adversario.sala = None
            adversario.slot = None
            await adversario.enviar_json({"tipo": "adversario_desconectou"})

        self.salas.pop(sala.codigo, None)

    async def iniciar_fase_da_sala(self, sala, primeiro_inicio=False):
        sala.fase_encerrada = False
        sala.prontos = [False, False]
        sala.itens_coletados.clear()
        tipo_evento = "partida_encontrada" if primeiro_inicio else "iniciar_fase"
        # Largada sincronizada: dá 400ms para ambos os navegadores largarem juntos!
        t_servidor = agora_ms()
        inicio_em = t_servidor + 400

        for idx in (0, 1):
            jogador = sala.jogadores[idx]
            adv = sala.jogadores[1 - idx]
            if not jogador or not adv:
                continue
            await jogador.enviar_json(
                {
                    "tipo": tipo_evento,
                    "codigo": sala.codigo,
                    "slot": idx,
                    "fase": sala.fase_atual,
                    "semente": sala.semente,
                    "tServidor": t_servidor,
                    "inicioEm": inicio_em,
                    "placar": {
                        "voce": sala.pontos[idx],
                        "adversario": sala.pontos[1 - idx],
                    },
                    "adversario": {
                        "apelido": adv.apelido,
                        "cor": adv.cor,
                    },
                }
            )

    async def encerrar_fase(self, sala, slot_vencedor, motivo):
        if sala.fase_encerrada:
            return
        sala.fase_encerrada = True
        sala.prontos = [False, False]
        sala.pontos[slot_vencedor] += 1

        acabou_jogo = sala.fase_atual >= TOTAL_FASES

        for idx in (0, 1):
            jogador = sala.jogadores[idx]
            if not jogador or jogador.fechada:
                continue
            await jogador.enviar_json(
                {
                    "tipo": "fim_fase",
                    "fase": sala.fase_atual,
                    "vencedor": "voce" if idx == slot_vencedor else "adversario",
                    "motivo": motivo,
                    "placar": {
                        "voce": sala.pontos[idx],
                        "adversario": sala.pontos[1 - idx],
                    },
                    "acabouJogo": acabou_jogo,
                }
            )

        if acabou_jogo:
            # Limpa sala após finalizar as 10 fases
            for j in sala.jogadores:
                if j:
                    j.sala = None
                    j.slot = None
            self.salas.pop(sala.codigo, None)

    async def processar(self, conn, msg):
        tipo = msg.get("tipo")

        if tipo == "ping_sync":
            await conn.enviar_json(
                {
                    "tipo": "pong_sync",
                    "tCliente": msg.get("tCliente", 0),
                    "tServidor": agora_ms(),
                }
            )
            return

        if tipo == "entrar_fila":
            await self.sair_da_sala(conn)
            conn.apelido = self._limpar_apelido(msg.get("apelido"))
            conn.cor = self._limpar_cor(msg.get("cor"))

            # Limpa conexões fechadas da fila
            self.fila_aleatoria = [c for c in self.fila_aleatoria if not c.fechada and c is not conn]

            if self.fila_aleatoria:
                # Sorteia um adversário disponível na fila!
                escolhido = random.choice(self.fila_aleatoria)
                self.fila_aleatoria.remove(escolhido)
                codigo = self._gerar_codigo_sala()
                sala = SalaPartida(codigo, escolhido)
                sala.jogadores[1] = conn
                conn.sala = sala
                conn.slot = 1
                self.salas[codigo] = sala
                await self.iniciar_fase_da_sala(sala, primeiro_inicio=True)
            else:
                self.fila_aleatoria.append(conn)
                await conn.enviar_json({"tipo": "fila_aguardando"})

        elif tipo == "criar_sala":
            await self.sair_da_sala(conn)
            conn.apelido = self._limpar_apelido(msg.get("apelido"))
            conn.cor = self._limpar_cor(msg.get("cor"))
            codigo = self._gerar_codigo_sala()
            sala = SalaPartida(codigo, conn)
            self.salas[codigo] = sala
            await conn.enviar_json({"tipo": "sala_criada", "codigo": codigo})

        elif tipo == "entrar_sala":
            await self.sair_da_sala(conn)
            codigo = str(msg.get("codigo") or "").strip().upper()
            conn.apelido = self._limpar_apelido(msg.get("apelido"))
            conn.cor = self._limpar_cor(msg.get("cor"))

            sala = self.salas.get(codigo)
            if not sala or sala.jogadores[0] is None or sala.jogadores[0].fechada:
                await conn.enviar_json(
                    {"tipo": "erro", "mensagem": f"Sala {codigo} não encontrada ou expirada."}
                )
                return
            if sala.completa():
                await conn.enviar_json(
                    {"tipo": "erro", "mensagem": f"A sala {codigo} já está cheia (2 jogadores)."}
                )
                return

            sala.jogadores[1] = conn
            conn.sala = sala
            conn.slot = 1
            await self.iniciar_fase_da_sala(sala, primeiro_inicio=True)

        elif tipo == "estado_jogador":
            sala = conn.sala
            if not sala or sala.fase_encerrada:
                return
            adv = sala.outro(conn.slot)
            if adv and not adv.fechada:
                await adv.enviar_json(
                    {
                        "tipo": "estado_adversario",
                        "x": msg.get("x", 0),
                        "y": msg.get("y", 400),
                        "vx": msg.get("vx", 0),
                        "vy": msg.get("vy", 0),
                        "tEnvio": msg.get("tServidor"),
                        "tRelay": agora_ms(),
                        "agachado": bool(msg.get("agachado", False)),
                        "cor": conn.cor,
                        "apelido": conn.apelido,
                        "vidas": msg.get("vidas", 3),
                        "dano": bool(msg.get("dano", False)),
                        "recuo": bool(msg.get("recuo", False)),
                        "finalizado": bool(msg.get("finalizado", False)),
                    }
                )

        elif tipo == "atualizar_perfil":
            conn.apelido = self._limpar_apelido(msg.get("apelido", conn.apelido))
            conn.cor = self._limpar_cor(msg.get("cor", conn.cor))
            sala = conn.sala
            if sala:
                adv = sala.outro(conn.slot)
                if adv and not adv.fechada:
                    await adv.enviar_json(
                        {"tipo": "adversario_cor", "cor": conn.cor, "apelido": conn.apelido}
                    )

        elif tipo == "coletar_item":
            sala = conn.sala
            if not sala or sala.fase_encerrada:
                return
            item = msg.get("item")
            item_id = msg.get("id")
            if item not in ("moeda", "vida") or not isinstance(item_id, int):
                return
            chave = (item, item_id)
            if chave in sala.itens_coletados:
                await conn.enviar_json(
                    {
                        "tipo": "item_coletado",
                        "item": item,
                        "id": item_id,
                        "por": "adversario",
                    }
                )
                return

            sala.itens_coletados.add(chave)
            await conn.enviar_json(
                {
                    "tipo": "item_coletado",
                    "item": item,
                    "id": item_id,
                    "por": "voce",
                }
            )
            adv = sala.outro(conn.slot)
            if adv and not adv.fechada:
                await adv.enviar_json(
                    {
                        "tipo": "item_coletado",
                        "item": item,
                        "id": item_id,
                        "por": "adversario",
                    }
                )

        elif tipo == "cheguei_fim":
            sala = conn.sala
            if sala and not sala.fase_encerrada:
                await self.encerrar_fase(sala, conn.slot, "chegada")

        elif tipo == "perdi_vidas":
            sala = conn.sala
            if sala and not sala.fase_encerrada:
                # Perdeu as 3 vidas -> o adversário ganha o ponto da fase!
                await self.encerrar_fase(sala, 1 - conn.slot, "sem_vidas")

        elif tipo == "pronto_proxima":
            sala = conn.sala
            if not sala or not sala.fase_encerrada:
                return
            sala.prontos[conn.slot] = True
            adv = sala.outro(conn.slot)
            if all(sala.prontos):
                sala.fase_atual += 1
                await self.iniciar_fase_da_sala(sala, primeiro_inicio=False)
            elif adv and not adv.fechada:
                # Avisa o adversário que este jogador já está esperando!
                await adv.enviar_json({"tipo": "adversario_esperando", "esperando": True})

        elif tipo == "sair_sala":
            await self.sair_da_sala(conn)


gerenciador = GerenciadorMultiplayer()


# =============================================================================
# SERVIDOR HTTP + UPGRADE WEBSOCKET
# =============================================================================
def resolver_arquivo_estatico(caminho_url):
    caminho = unquote(urlparse(caminho_url).path)
    if caminho == "/":
        caminho = "/index.html"
    elif caminho == "/cubic-jump":
        return ("REDIRECT", "/cubic-jump/")
    elif caminho.endswith("/"):
        caminho += "index.html"

    # Evita acesso fora da pasta `public/` (proteção contra path traversal)
    alvo = os.path.normpath(os.path.join(PASTA_PUBLICA, caminho.lstrip("/")))
    if not alvo.startswith(PASTA_PUBLICA):
        return ("403", None)
    if os.path.isfile(alvo):
        return ("OK", alvo)
    return ("404", None)


async def enviar_http(writer, status, cabecalhos, corpo=b""):
    linhas = [f"HTTP/1.1 {status}"]
    cabecalhos["Content-Length"] = str(len(corpo))
    cabecalhos.setdefault("Connection", "close")
    for k, v in cabecalhos.items():
        linhas.append(f"{k}: {v}")
    resposta = ("\r\n".join(linhas) + "\r\n\r\n").encode("utf-8") + corpo
    writer.write(resposta)
    await writer.drain()


async def atender_cliente(reader, writer):
    try:
        bruto = await asyncio.wait_for(reader.readuntil(b"\r\n\r\n"), timeout=10)
    except Exception:
        writer.close()
        return

    texto_cab = bruto.decode("utf-8", errors="replace")
    linhas = texto_cab.split("\r\n")
    if not linhas:
        writer.close()
        return

    partes = linhas[0].split(" ")
    if len(partes) < 2:
        writer.close()
        return

    metodo, caminho_url = partes[0].upper(), partes[1]
    headers = {}
    for linha in linhas[1:]:
        if ":" in linha:
            k, v = linha.split(":", 1)
            headers[k.strip().lower()] = v.strip()

    # 1. Upgrade para WebSocket em /ws/cubic-jump
    if (
        urlparse(caminho_url).path == "/ws/cubic-jump"
        and headers.get("upgrade", "").lower() == "websocket"
        and "sec-websocket-key" in headers
    ):
        chave = headers["sec-websocket-key"]
        aceite = base64.b64encode(
            hashlib.sha1((chave + WS_GUID).encode("utf-8")).digest()
        ).decode("utf-8")

        handshake = (
            "HTTP/1.1 101 Switching Protocols\r\n"
            "Upgrade: websocket\r\n"
            "Connection: Upgrade\r\n"
            f"Sec-WebSocket-Accept: {aceite}\r\n\r\n"
        ).encode("utf-8")
        writer.write(handshake)
        await writer.drain()

        conn = ConexaoWS(reader, writer)
        try:
            while True:
                texto = await conn.ler_mensagem()
                if texto is None:
                    break
                try:
                    msg = json.loads(texto)
                except json.JSONDecodeError:
                    continue
                if isinstance(msg, dict):
                    await gerenciador.processar(conn, msg)
        finally:
            await gerenciador.sair_da_sala(conn, notificar_adversario=True)
            conn.fechada = True
            try:
                writer.close()
            except Exception:
                pass
        return

    # 2. Endpoint de saúde para monitoramento no servidor
    if urlparse(caminho_url).path == "/health":
        corpo = json.dumps(
            {
                "status": "ok",
                "salas_ativas": len(gerenciador.salas),
                "fila_online": len(gerenciador.fila_aleatoria),
            }
        ).encode("utf-8")
        await enviar_http(
            writer, "200 OK", {"Content-Type": "application/json; charset=utf-8"}, corpo
        )
        writer.close()
        return

    # 3. Arquivos estáticos (Arcade Daniel e Cubic Jump)
    if metodo not in ("GET", "HEAD"):
        await enviar_http(writer, "405 Method Not Allowed", {"Content-Type": "text/plain"}, b"Metodo nao permitido")
        writer.close()
        return

    status_res, destino = resolver_arquivo_estatico(caminho_url)
    if status_res == "REDIRECT":
        await enviar_http(writer, "301 Moved Permanently", {"Location": destino})
    elif status_res == "403":
        await enviar_http(writer, "403 Forbidden", {"Content-Type": "text/plain"}, b"Acesso negado")
    elif status_res == "404":
        await enviar_http(writer, "404 Not Found", {"Content-Type": "text/plain; charset=utf-8"}, b"Pagina nao encontrada")
    else:
        tipo_mime, _ = mimetypes.guess_type(destino)
        if not tipo_mime:
            tipo_mime = "application/octet-stream"
        if tipo_mime.startswith("text/") or tipo_mime in ("application/javascript", "application/json"):
            tipo_mime += "; charset=utf-8"

        with open(destino, "rb") as f:
            conteudo = f.read()

        cache_ctrl = "no-cache" if destino.endswith((".html", ".js", ".css", ".webmanifest")) else "public, max-age=3600"
        await enviar_http(
            writer,
            "200 OK",
            {"Content-Type": tipo_mime, "Cache-Control": cache_ctrl},
            b"" if metodo == "HEAD" else conteudo,
        )

    try:
        writer.close()
    except Exception:
        pass


async def main():
    servidor = await asyncio.start_server(atender_cliente, HOST, PORTA)
    print(f"🕹️  Arcade Daniel + Cubic Jump rodando em http://{HOST}:{PORTA}")
    print(f"   → Portal:     http://localhost:{PORTA}/")
    print(f"   → Cubic Jump: http://localhost:{PORTA}/cubic-jump/")
    print(f"   → WebSocket:  ws://localhost:{PORTA}/ws/cubic-jump")
    async with servidor:
        await servidor.serve_forever()


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        print("\nServidor encerrado.")
