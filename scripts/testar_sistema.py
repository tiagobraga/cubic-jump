#!/usr/bin/env python3
"""
Testes automatizados completos do Arcade Daniel & Cubic Jump:
1. Verifica todos os arquivos, sprites e integridade do manifest PWA.
2. Sobe o servidor real em porta temporária e testa todas as rotas HTTP.
3. Conecta dois clientes WebSocket reais (RFC 6455) e valida:
   - Fila aleatória (matchmaking) + semente idêntica
   - Troca de posição em tempo real (estado_jogador -> estado_adversario)
   - Vitória por chegada + atualização de placar
   - Troca de cor na loja entre fases (adversario_cor)
   - Sincronização de "Pronto" com aviso de espera (adversario_esperando)
   - Regra de perder as 3 vidas dando o ponto ao adversário
   - Criação de sala privada + entrada por código de convite
"""

import asyncio
import base64
import json
import os
import struct
import subprocess
import sys
import time
import urllib.request

PORTA_TESTE = 18089
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class ClienteWSTeste:
    def __init__(self, reader, writer):
        self.reader = reader
        self.writer = writer

    @classmethod
    async def conectar(cls, porta):
        reader, writer = await asyncio.open_connection("127.0.0.1", porta)
        chave = base64.b64encode(os.urandom(16)).decode("ascii")
        req = (
            "GET /ws/cubic-jump HTTP/1.1\r\n"
            f"Host: 127.0.0.1:{porta}\r\n"
            "Upgrade: websocket\r\n"
            "Connection: Upgrade\r\n"
            f"Sec-WebSocket-Key: {chave}\r\n"
            "Sec-WebSocket-Version: 13\r\n\r\n"
        ).encode("utf-8")
        writer.write(req)
        await writer.drain()
        cab = await reader.readuntil(b"\r\n\r\n")
        assert b"101 Switching Protocols" in cab, f"Handshake falhou: {cab}"
        return cls(reader, writer)

    async def enviar(self, obj):
        dados = json.dumps(obj).encode("utf-8")
        mascara = os.urandom(4)
        cab = bytearray([0x81])
        tam = len(dados)
        if tam < 126:
            cab.append(0x80 | tam)
        else:
            cab.append(0x80 | 126)
            cab.extend(struct.pack(">H", tam))
        mascarado = bytes(b ^ mascara[i % 4] for i, b in enumerate(dados))
        self.writer.write(bytes(cab) + mascara + mascarado)
        await self.writer.drain()

    async def receber(self, timeout=3.0):
        cab2 = await asyncio.wait_for(self.reader.readexactly(2), timeout=timeout)
        tam = cab2[1] & 0x7F
        if tam == 126:
            tam = struct.unpack(">H", await self.reader.readexactly(2))[0]
        elif tam == 127:
            tam = struct.unpack(">Q", await self.reader.readexactly(8))[0]
        dados = await asyncio.wait_for(self.reader.readexactly(tam), timeout=timeout)
        return json.loads(dados.decode("utf-8"))

    def fechar(self):
        self.writer.close()


def testar_arquivos_http():
    rotas = [
        ("/", "ARCADE DANIEL"),
        ("/jogos.js", "cubic-jump"),
        ("/arcade.css", "faixa-bauhaus-portal"),
        ("/cubic-jump/", "CUBIC JUMP"),
        ("/cubic-jump/", "input-codigo-sala"),
        ("/cubic-jump/", "btn-entrar-sala"),
        ("/cubic-jump/", "btn-jogar-bot"),
        ("/cubic-jump/", "btn-trocar-para-bot"),
        ("/cubic-jump/estilo.css", "btn-bauhaus"),
        ("/cubic-jump/manifest.webmanifest", '"short_name": "Cubic Jump"'),
        ("/cubic-jump/sw.js", "CACHE_NOME"),
        ("/cubic-jump/js/configuracoes.js", "CORES_PERSONAGEM"),
        ("/cubic-jump/js/jogo.js", "MotorCubicJump"),
        ("/cubic-jump/js/bot.js", "BotCubicJump"),
        ("/cubic-jump/js/main.js", "inicializar"),
        ("/health", '"status": "ok"'),
    ]
    for rota, trecho in rotas:
        url = f"http://127.0.0.1:{PORTA_TESTE}{rota}"
        with urllib.request.urlopen(url, timeout=5) as resp:
            assert resp.status == 200, f"Status {resp.status} em {rota}"
            corpo = resp.read().decode("utf-8")
            assert trecho in corpo, f"Trecho '{trecho}' ausente em {rota}"

    # Verifica imagens binárias essenciais
    imagens = [
        "/cubic-jump/assets/capa.jpg",
        "/cubic-jump/assets/icone-192.png",
        "/cubic-jump/assets/icone-512.png",
        "/cubic-jump/assets/sprites/cubo_vermelho_correr1.png",
        "/cubic-jump/assets/sprites/cubo_amarelo_feliz.png",
        "/cubic-jump/assets/sprites/cubo_verde_pular.png",
        "/cubic-jump/assets/sprites/cubo_azul_agachar.png",
        "/cubic-jump/assets/sprites/pedra.png",
        "/cubic-jump/assets/sprites/fogo_1.png",
        "/cubic-jump/assets/sprites/moeda_1.png",
        "/cubic-jump/assets/sprites/vida_1.png",
    ]
    for img in imagens:
        url = f"http://127.0.0.1:{PORTA_TESTE}{img}"
        with urllib.request.urlopen(url, timeout=5) as resp:
            assert resp.status == 200
            assert len(resp.read()) > 100, f"Imagem vazia: {img}"

    print("  ✅ Rotas HTTP, PWA e sprites pixel art verificados!")


async def testar_multiplayer():
    # --- Teste 1: Fila aleatória + sincronização + chegada + loja + 3 vidas ---
    p1 = await ClienteWSTeste.conectar(PORTA_TESTE)
    p2 = await ClienteWSTeste.conectar(PORTA_TESTE)

    # Ping/Pong de sincronização de relógio
    await p1.enviar({"tipo": "ping_sync", "tCliente": 1234.5})
    pong = await p1.receber()
    assert pong["tipo"] == "pong_sync" and pong["tCliente"] == 1234.5 and isinstance(pong["tServidor"], int), pong

    await p1.enviar({"tipo": "entrar_fila", "apelido": "Daniel", "cor": "vermelho"})
    m1 = await p1.receber()
    assert m1["tipo"] == "fila_aguardando", m1

    await p2.enviar({"tipo": "entrar_fila", "apelido": "Amigo", "cor": "azul"})
    inicio1 = await p1.receber()
    inicio2 = await p2.receber()

    assert inicio1["tipo"] == "partida_encontrada"
    assert inicio2["tipo"] == "partida_encontrada"
    assert inicio1["semente"] == inicio2["semente"], "Sementes devem ser iguais!"
    assert isinstance(inicio1.get("inicioEm"), int) and inicio1["inicioEm"] == inicio2["inicioEm"], "Largada sincronizada!"
    assert {inicio1.get("slot"), inicio2.get("slot")} == {0, 1}, "Slots 2P devem ser 0 e 1!"
    assert inicio1["adversario"]["apelido"] == "Amigo"
    assert inicio2["adversario"]["apelido"] == "Daniel"

    # Movimento em tempo real (com velocidade vx e carimbo tServidor para dead reckoning)
    await p1.enviar({"tipo": "estado_jogador", "x": 512, "y": 400, "vx": 330, "vy": 0, "tServidor": inicio1["tServidor"] + 500, "agachado": True, "vidas": 3})
    adv_msg = await p2.receber()
    assert adv_msg["tipo"] == "estado_adversario"
    assert adv_msg["x"] == 512 and adv_msg["vx"] == 330 and adv_msg["agachado"] is True
    assert adv_msg["tEnvio"] == inicio1["tServidor"] + 500

    # Moedas e vidas compartilhadas: P1 pega moeda 1 -> P2 não consegue pegar a mesma moeda!
    await p1.enviar({"tipo": "coletar_item", "item": "moeda", "id": 1})
    c1 = await p1.receber()
    c2 = await p2.receber()
    assert c1 == {"tipo": "item_coletado", "item": "moeda", "id": 1, "por": "voce"}, c1
    assert c2 == {"tipo": "item_coletado", "item": "moeda", "id": 1, "por": "adversario"}, c2

    await p2.enviar({"tipo": "coletar_item", "item": "moeda", "id": 1})
    c2_dup = await p2.receber()
    assert c2_dup == {"tipo": "item_coletado", "item": "moeda", "id": 1, "por": "adversario"}, c2_dup

    # Vidas (corações) também são compartilhadas: P2 pega vida 1 -> P1 não pode pegar!
    await p2.enviar({"tipo": "coletar_item", "item": "vida", "id": 1})
    v2 = await p2.receber()
    v1 = await p1.receber()
    assert v2 == {"tipo": "item_coletado", "item": "vida", "id": 1, "por": "voce"}, v2
    assert v1 == {"tipo": "item_coletado", "item": "vida", "id": 1, "por": "adversario"}, v1

    await p1.enviar({"tipo": "coletar_item", "item": "vida", "id": 1})
    v1_dup = await p1.receber()
    assert v1_dup == {"tipo": "item_coletado", "item": "vida", "id": 1, "por": "adversario"}, v1_dup

    # Fase 1: P1 cruza a linha de chegada -> ganha 1 ponto!
    await p1.enviar({"tipo": "cheguei_fim", "tempo": 27.4})
    fim1 = await p1.receber()
    fim2 = await p2.receber()
    assert fim1["tipo"] == "fim_fase" and fim1["vencedor"] == "voce" and fim1["placar"]["voce"] == 1
    assert fim2["tipo"] == "fim_fase" and fim2["vencedor"] == "adversario" and fim2["placar"]["adversario"] == 1

    # P2 troca de cor na loja -> P1 é notificado
    await p2.enviar({"tipo": "atualizar_perfil", "apelido": "Amigo", "cor": "amarelo"})
    cor_msg = await p1.receber()
    assert cor_msg["tipo"] == "adversario_cor" and cor_msg["cor"] == "amarelo"

    # P1 clica em "Próxima Fase" -> P2 recebe aviso de que P1 está esperando!
    await p1.enviar({"tipo": "pronto_proxima"})
    esp = await p2.receber()
    assert esp["tipo"] == "adversario_esperando" and esp["esperando"] is True

    # P2 clica em "Próxima Fase" -> Ambos avançam juntos para Fase 2!
    await p2.enviar({"tipo": "pronto_proxima"})
    f2_p1 = await p1.receber()
    f2_p2 = await p2.receber()
    assert f2_p1["tipo"] == "iniciar_fase" and f2_p1["fase"] == 2
    assert f2_p2["tipo"] == "iniciar_fase" and f2_p2["fase"] == 2
    assert f2_p1["adversario"]["cor"] == "amarelo"

    # Na Fase 2, os itens compartilhados são resetados (moeda 1 volta a estar disponível!)
    await p2.enviar({"tipo": "coletar_item", "item": "moeda", "id": 1})
    f2_c2 = await p2.receber()
    f2_c1 = await p1.receber()
    assert f2_c2 == {"tipo": "item_coletado", "item": "moeda", "id": 1, "por": "voce"}, f2_c2
    assert f2_c1 == {"tipo": "item_coletado", "item": "moeda", "id": 1, "por": "adversario"}, f2_c1

    # Fase 2: P1 perde as 3 vidas -> P2 ganha o ponto automaticamente!
    await p1.enviar({"tipo": "perdi_vidas"})
    fim2_p1 = await p1.receber()
    fim2_p2 = await p2.receber()
    assert fim2_p1["motivo"] == "sem_vidas" and fim2_p1["vencedor"] == "adversario"
    assert fim2_p2["motivo"] == "sem_vidas" and fim2_p2["vencedor"] == "voce"
    assert fim2_p2["placar"] == {"voce": 1, "adversario": 1}

    p1.fechar()
    p2.fechar()
    print("  ✅ Fila aleatória, sync 2P, chegada, espera entre fases e regra das 3 vidas OK!")

    # --- Teste 2: Sala privada com código/link de convite ---
    a = await ClienteWSTeste.conectar(PORTA_TESTE)
    b = await ClienteWSTeste.conectar(PORTA_TESTE)

    await a.enviar({"tipo": "criar_sala", "apelido": "Host", "cor": "verde"})
    criada = await a.receber()
    assert criada["tipo"] == "sala_criada"
    codigo = criada["codigo"]
    assert len(codigo) == 5

    await b.enviar({"tipo": "entrar_sala", "codigo": codigo, "apelido": "Convidado", "cor": "vermelho"})
    sa = await a.receber()
    sb = await b.receber()
    assert sa["tipo"] == "partida_encontrada" and sb["tipo"] == "partida_encontrada"
    assert sa["semente"] == sb["semente"]

    a.fechar()
    b.fechar()
    print("  ✅ Sala privada com link de convite OK!")


def main():
    env = os.environ.copy()
    env["HOST"] = "127.0.0.1"
    env["PORT"] = str(PORTA_TESTE)

    proc = subprocess.Popen(
        [sys.executable, os.path.join(RAIZ, "servidor", "servidor.py")],
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )

    try:
        # Aguarda o servidor subir
        for _ in range(30):
            try:
                urllib.request.urlopen(f"http://127.0.0.1:{PORTA_TESTE}/health", timeout=1)
                break
            except Exception:
                time.sleep(0.1)

        print("Iniciando testes automatizados do Arcade Daniel & Cubic Jump...")
        testar_arquivos_http()
        asyncio.run(testar_multiplayer())
        print("\n🎉 TODOS OS TESTES PASSARAM COM SUCESSO!")
    finally:
        proc.terminate()
        proc.wait(timeout=5)


if __name__ == "__main__":
    main()
