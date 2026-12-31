#!/usr/bin/env python3
"""
Gerador de Pixel Art do jogo Cubic Jump!
Inspirado nos desenhos originais do Daniel em `imagens iniciais/`.

Usa apenas bibliotecas padrão do Python (sem precisar instalar nada!)
para gerar imagens PNG super nítidas (pixel-perfect).

Dica para o Daniel:
Você pode mudar as cores na lista PALETAS_BAUHAUS ou editar os desenhos
de letras ('.' = transparente) e rodar `python3 scripts/gerar_pixelart.py`
para criar novos gráficos!
"""

import os
import struct
import zlib

# Pasta onde os sprites serão salvos
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PASTA_ASSETS = os.path.join(RAIZ, "public", "cubic-jump", "assets")
PASTA_SPRITES = os.path.join(PASTA_ASSETS, "sprites")


def hex_para_rgba(cor_hex, alpha=255):
    """Converte uma cor hexadecimal (#RRGGBB) em tupla (R, G, B, A)."""
    cor_hex = cor_hex.lstrip("#")
    return (
        int(cor_hex[0:2], 16),
        int(cor_hex[2:4], 16),
        int(cor_hex[4:6], 16),
        alpha,
    )


def salvar_png(caminho, pixels_rgba, escala=1):
    """Salva uma matriz 2D de pixels (R, G, B, A) em um arquivo PNG nítido."""
    altura_orig = len(pixels_rgba)
    largura_orig = len(pixels_rgba[0])
    altura = altura_orig * escala
    largura = largura_orig * escala

    linhas_brutas = bytearray()
    for y in range(altura_orig):
        linha = bytearray([0])  # filtro PNG 0 (None)
        for x in range(largura_orig):
            r, g, b, a = pixels_rgba[y][x]
            pixel = bytes((r, g, b, a))
            linha.extend(pixel * escala)
        for _ in range(escala):
            linhas_brutas.extend(linha)

    def bloco_png(tipo, dados):
        bloco = tipo + dados
        crc = zlib.crc32(bloco) & 0xFFFFFFFF
        return struct.pack(">I", len(dados)) + bloco + struct.pack(">I", crc)

    cabecalho = b"\x89PNG\r\n\x1a\n"
    ihdr = struct.pack(">IIBBBBB", largura, altura, 8, 6, 0, 0, 0)
    idat = zlib.compress(bytes(linhas_brutas), level=9)
    iend = b""

    os.makedirs(os.path.dirname(caminho), exist_ok=True)
    with open(caminho, "wb") as arquivo:
        arquivo.write(cabecalho)
        arquivo.write(bloco_png(b"IHDR", ihdr))
        arquivo.write(bloco_png(b"IDAT", idat))
        arquivo.write(bloco_png(b"IEND", iend))


def desenhar_mapa(linhas, paleta):
    """Transforma um desenho em texto (grade de caracteres) em matriz RGBA."""
    transparente = (0, 0, 0, 0)
    matriz = []
    largura = max(len(l) for l in linhas)
    for linha in linhas:
        linha_pad = linha.ljust(largura, ".")
        matriz.append([paleta.get(ch, transparente) for ch in linha_pad])
    return matriz


# ==============================================================================
# PALETA DE CORES BAUHAUS DOS 4 PERSONAGENS
# ==============================================================================
PALETAS_BAUHAUS = {
    "vermelho": {
        "O": hex_para_rgba("#5C110B"),  # Contorno e rosto (olhos e boca)
        "B": hex_para_rgba("#D93829"),  # Corpo principal (Vermelho Bauhaus)
        "H": hex_para_rgba("#F26859"),  # Brilho 3D (topo e esquerda)
        "S": hex_para_rgba("#A32116"),  # Sombra 3D (direita e baixo)
        "W": hex_para_rgba("#FFF5E6"),  # Brilho branco / flash
    },
    "amarelo": {
        "O": hex_para_rgba("#664700"),  # Contorno e rosto
        "B": hex_para_rgba("#F0B917"),  # Corpo principal (Amarelo Bauhaus)
        "H": hex_para_rgba("#FFDC66"),  # Brilho 3D
        "S": hex_para_rgba("#C28A06"),  # Sombra 3D
        "W": hex_para_rgba("#FFFDF0"),  # Brilho branco
    },
    "verde": {
        "O": hex_para_rgba("#12401B"),  # Contorno e rosto
        "B": hex_para_rgba("#3E9B4F"),  # Corpo principal (Verde Bauhaus)
        "H": hex_para_rgba("#6DC97D"),  # Brilho 3D
        "S": hex_para_rgba("#246E32"),  # Sombra 3D
        "W": hex_para_rgba("#F2FFF5"),  # Brilho branco
    },
    "azul": {
        "O": hex_para_rgba("#0A2445"),  # Contorno e rosto
        "B": hex_para_rgba("#1D5EA8"),  # Corpo principal (Azul Bauhaus)
        "H": hex_para_rgba("#4E92DE"),  # Brilho 3D
        "S": hex_para_rgba("#113C70"),  # Sombra 3D
        "W": hex_para_rgba("#F0F7FF"),  # Brilho branco
    },
}

# ==============================================================================
# SPRITES DOS CUBOS PERSONAGENS (olhos horizontais `- -` acima da boca `_`)
# ==============================================================================
CUBO_CORRER_1 = [
    "................",
    "..OOOOOOOOOOOO..",
    ".OHHHHHHHHHHSSO.",
    ".OHBBBBBBBBBSSO.",
    ".OHBBBBBBBBBSSO.",
    ".OHBOOBBBOOBSSO.",
    ".OHBBBBBBBBBSSO.",
    ".OHBBBBBBBBBSSO.",
    ".OHBBBBBBBBBSSO.",
    ".OHBBBOOOOBBSSO.",
    ".OHBBBBBBBBBSSO.",
    ".OHBBBBBBBBBSSO.",
    ".OSSSSSSSSSSSSO.",
    "..OOOOOOOOOOOO..",
    "...OO......OO...",
    "................",
]

CUBO_CORRER_2 = [
    "..OOOOOOOOOOOO..",
    ".OHHHHHHHHHHSSO.",
    ".OHBBBBBBBBBSSO.",
    ".OHBBBBBBBBBSSO.",
    ".OHBOOBBBOOBSSO.",
    ".OHBBBBBBBBBSSO.",
    ".OHBBBBBBBBBSSO.",
    ".OHBBBBBBBBBSSO.",
    ".OHBBBOOOOBBSSO.",
    ".OHBBBBBBBBBSSO.",
    ".OHBBBBBBBBBSSO.",
    ".OSSSSSSSSSSSSO.",
    "..OOOOOOOOOOOO..",
    ".....OO..OO.....",
    "................",
    "................",
]

CUBO_PULAR = [
    "...OOOOOOOOOO...",
    "..OHHHHHHHHHSO..",
    "..OHBBBBBBBBSO..",
    "..OHBOOBBBOOSO..",
    "..OHBBBBBBBBSO..",
    "..OHBBBBBBBBSO..",
    "..OHBBBBBBBBSO..",
    "..OHBBBOOOOBSO..",
    "..OHBBBBBBBBSO..",
    "..OHBBBBBBBBSO..",
    "..OHBBBBBBBBSO..",
    "..OSSSSSSSSSSO..",
    "...OOOOOOOOOO...",
    "....W......W....",
    "...W........W...",
    "................",
]

CUBO_AGACHAR = [
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    ".OOOOOOOOOOOOOO.",
    "OHHHHHHHHHHHHHSO",
    "OHBBBBBBBBBBBBBO",
    "OHBBOOOBBBOOOBSO",
    "OHBBBBBBBBBBBBBO",
    "OHBBBBOOOOOOBBSO",
    "OHBBBBBBBBBBBBBO",
    "OSSSSSSSSSSSSSSO",
    ".OOOOOOOOOOOOOO.",
    "................",
]

CUBO_DANO = [
    "................",
    "..OOOOOOOOOOOO..",
    ".OWWWWWWWWWWWWO.",
    ".OWBBBBBBBBBBWO.",
    ".OWBOBOBBBOBOWO.",
    ".OWBBOBBBBBOBWO.",
    ".OWBOBOBBBOBOWO.",
    ".OWBBBBBBBBBBWO.",
    ".OWBBBOOBOOBBWO.",
    ".OWBBOBBOOBOBWO.",
    ".OWBBBBBBBBBBWO.",
    ".OSSSSSSSSSSSSO.",
    "..OOOOOOOOOOOO..",
    "................",
    "................",
    "................",
]

CUBO_FELIZ = [
    "................",
    "..OOOOOOOOOOOO..",
    ".OHHHHHHHHHHSSO.",
    ".OHBBBBBBBBBSSO.",
    ".OHBBOBBBBOBSSO.",
    ".OHBOBOBBOBOSSO.",
    ".OHBBBBBBBBBSSO.",
    ".OHBBBBBBBBBSSO.",
    ".OHBBOOBBBOOBSO.",
    ".OHBBBOOOOBBSSO.",
    ".OHBBBBBBBBBSSO.",
    ".OSSSSSSSSSSSSO.",
    "..OOOOOOOOOOOO..",
    "..W..........W..",
    "................",
    "................",
]

# ==============================================================================
# PEDRA (QUADRADO) — Inspirada em pedra.jpeg (corpo grafite + base clara)
# ==============================================================================
PALETA_PEDRA = {
    "O": hex_para_rgba("#1E2229"),  # Contorno escuro
    "D": hex_para_rgba("#4A515E"),  # Pedra escura (sombra)
    "M": hex_para_rgba("#6B7382"),  # Pedra principal
    "L": hex_para_rgba("#9AA3B2"),  # Brilho / topo
    "B": hex_para_rgba("#D8DCE3"),  # Faixa clara na base (como no desenho!)
    "C": hex_para_rgba("#B7BFC9"),  # Sombra da faixa clara
}

SPRITE_PEDRA = [
    "OOOOOOOOOOOOOOOO",
    "OLLLLLLLLLLLLLLO",
    "OLMMMMMMMMMMMDOO",
    "OLMMMDMMMMMMMDOO",
    "OLMMMDMMMLMMMDOO",
    "OLMMMMMMMMLMMDOO",
    "OLMMMMMMMMMMMDOO",
    "OLMMMLMMMMDMMDOO",
    "OLMMMMMMMDMMMDOO",
    "OLDDDDDDDDDDDDOO",
    "OOOOOOOOOOOOOOOO",
    "OBBBBBBBBBBBBBCO",
    "OBBBBBBBBBBBBBCO",
    "OBCCCCCCCCCCCCCO",
    "OCCCCCCCCCCCCCCO",
    "OOOOOOOOOOOOOOOO",
]

# ==============================================================================
# FOGO (TRIÂNGULO FLAMEJANTE) — Inspirado em Sem título5.jpeg + cores de chama
# ==============================================================================
PALETA_FOGO = {
    "O": hex_para_rgba("#6B150E"),  # Contorno quente
    "R": hex_para_rgba("#E03A24"),  # Vermelho chama externa
    "A": hex_para_rgba("#F77F1E"),  # Laranja chama média
    "Y": hex_para_rgba("#FFD633"),  # Amarelo núcleo
    "W": hex_para_rgba("#FFF7B2"),  # Miolo super brilhante
}

SPRITE_FOGO_1 = [
    ".......O........",
    ".......O........",
    "......ORO.......",
    "......ORO.......",
    ".....ORARO......",
    ".....ORARO......",
    "....ORAYARO.....",
    "....ORAYARO.....",
    "...ORAYWYARO....",
    "...ORAYWYARO....",
    "..ORAYWWWYARO...",
    "..ORAYWWWYARO...",
    ".ORAYWWWWWYARO..",
    ".ORAAYYYYYAARO..",
    "ORRRRRRRRRRRRRO.",
    "OOOOOOOOOOOOOOO.",
]

SPRITE_FOGO_2 = [
    "........O.......",
    ".......OR.......",
    "......ORAO......",
    ".....ORARO......",
    ".....ORAYO......",
    "....ORAYARO.....",
    "....ORAYARO.....",
    "...ORAYWYARO....",
    "...ORAYWWYAO....",
    "..ORAYWWWYARO...",
    "..ORAYWWWYARO...",
    ".ORAYWWWWWYARO..",
    ".ORAYYYYYYYARO..",
    ".ORAAAAAAAAAAO..",
    "ORRRRRRRRRRRRRO.",
    "OOOOOOOOOOOOOOO.",
]

SPRITE_FOGO_3 = [
    "......O.........",
    "......RO........",
    ".....ORAO.......",
    ".....ORARO......",
    ".....OYARO......",
    "....ORAYARO.....",
    "...ORAYWYARO....",
    "...ORAYWYARO....",
    "..ORAYWWWYARO...",
    "..ORAYWWWYARO...",
    "..ORAYWWWWYARO..",
    ".ORAYWWWWWYARO..",
    ".ORAAYYYYYAARO..",
    ".ORRAAAAAAAARRO.",
    "ORRRRRRRRRRRRRO.",
    "OOOOOOOOOOOOOOO.",
]

# ==============================================================================
# MOEDA ($) — Inspirada em moeda.jpeg (aro dourado + símbolo $ na posição certa)
# ==============================================================================
PALETA_MOEDA = {
    "O": hex_para_rgba("#7A4F00"),  # Contorno dourado escuro
    "D": hex_para_rgba("#C98E0C"),  # Ouro sombra / aro interno
    "G": hex_para_rgba("#F2BC1B"),  # Ouro principal
    "L": hex_para_rgba("#FFE566"),  # Ouro brilho
    "W": hex_para_rgba("#FFFDF0"),  # Reflexo branco
}

SPRITE_MOEDA_1 = [
    ".....OOOOOO.....",
    "...OOLLLLLLOO...",
    "..OLGGGGGGGGDO..",
    ".OLGDDDDDDDDGDO.",
    ".OLGDGGOGGGDGDO.",
    "OLGDGGOOOGGDGDO.",
    "OLGDGOOGGGGDGDO.",
    "OLGDGGGOOOGDGDO.",
    "OLGDGGGGGOOGGDO.",
    "OLGDGGOOOGGDGDO.",
    ".OLGDGGOGGGDGDO.",
    ".OLGDDDDDDDDGDO.",
    "..ODGGGGGGGGDO..",
    "...OODDDDDDOO...",
    ".....OOOOOO.....",
    "................",
]

SPRITE_MOEDA_2 = [
    ".....OOOOOO.....",
    "...OOLLLLLLOO...",
    "..OWWGGGGGGGDO..",
    ".OWWGDDDDDDDGDO.",
    ".OLGDGGOGGGDGDO.",
    "OLGDGGOOOGGDGDO.",
    "OLGDGOOGGGGDGDO.",
    "OLGDGGGOOOGDGDO.",
    "OLGDGGGGGOOGGDO.",
    "OLGDGGOOOGGDGDO.",
    ".OLGDGGOGGGDGDO.",
    ".OLGDDDDDDDDGDO.",
    "..ODGGGGGGGLDO..",
    "...OODDDDDDOO...",
    ".....OOOOOO.....",
    "................",
]

SPRITE_MOEDA_3 = [
    "......OOOO......",
    ".....OLLLLOO....",
    "....OLGGGGDO....",
    "....OLGDDGDO....",
    "...OLGDGGDGDO...",
    "...OLGDOGDGDO...",
    "...OLGDOGDGDO...",
    "...OLGDOGDGDO...",
    "...OLGDOGDGDO...",
    "...OLGDOGDGDO...",
    "...OLGDGGDGDO...",
    "....OLGDDGDO....",
    "....ODGGGGDO....",
    ".....ODDDDO.....",
    "......OOOO......",
    "................",
]

SPRITE_MOEDA_4 = [
    ".......OO.......",
    "......OLLO......",
    "......OLGO......",
    "......OLGO......",
    "......OLGO......",
    "......OLGO......",
    "......OWGO......",
    "......OWGO......",
    "......OLGO......",
    "......OLGO......",
    "......OLGO......",
    "......OLGO......",
    "......ODDO......",
    "......ODDO......",
    ".......OO.......",
    "................",
]

# ==============================================================================
# CORAÇÃO / VIDA — Inspirado em vida.jpeg (coração vermelho na posição certa)
# ==============================================================================
PALETA_VIDA = {
    "O": hex_para_rgba("#6E1010"),  # Contorno
    "R": hex_para_rgba("#E02B2B"),  # Vermelho vivo
    "S": hex_para_rgba("#A81818"),  # Sombra
    "L": hex_para_rgba("#FF6B6B"),  # Brilho
    "W": hex_para_rgba("#FFF0F0"),  # Reflexo
}

SPRITE_VIDA_1 = [
    "................",
    "..OOOO....OOOO..",
    ".OLLLLOO.OLLLLOO",
    "OLWWLRRROLRRRRSO",
    "OLWLRRRRRRRRRRSO",
    "OLRRRRRRRRRRRRSO",
    ".ORRRRRRRRRRRSO.",
    "..ORRRRRRRRRSO..",
    "...ORRRRRRRSO...",
    "....ORRRRRSO....",
    ".....ORRRSO.....",
    "......ORSO......",
    ".......OO.......",
    "................",
    "................",
    "................",
]

SPRITE_VIDA_2 = [
    "..OOOO....OOOO..",
    ".OLLLLOOOOLLLLOO",
    "OLWWLRRROLRRRRSO",
    "OLWLRRRRRRRRRRSO",
    "OLRRRRRRRRRRRRSO",
    "OLRRRRRRRRRRRRSO",
    ".ORRRRRRRRRRRSO.",
    "..ORRRRRRRRRSO..",
    "...ORRRRRRRSO...",
    "....ORRRRRSO....",
    ".....ORRRSO.....",
    "......ORSO......",
    ".......OO.......",
    "................",
    "................",
    "................",
]


def gerar_icone_pwa(tamanho):
    """
    Gera o ícone do Cubic Jump (usado no Arcade Daniel e no Webapp do celular):
    Fundo creme Bauhaus com cantos geométricos coloridos, cubo vermelho saltando
    com rastro azul/amarelo e uma moeda dourada!
    """
    grade = 32
    creme = hex_para_rgba("#F5EFE0")
    escuro = hex_para_rgba("#1A1F2C")
    vermelho = hex_para_rgba("#D93829")
    vermelho_h = hex_para_rgba("#F26859")
    vermelho_s = hex_para_rgba("#A32116")
    vermelho_o = hex_para_rgba("#5C110B")
    azul = hex_para_rgba("#1D5EA8")
    amarelo = hex_para_rgba("#F0B917")
    amarelo_h = hex_para_rgba("#FFE566")
    verde = hex_para_rgba("#3E9B4F")
    ouro_o = hex_para_rgba("#7A4F00")

    img = [[creme for _ in range(grade)] for _ in range(grade)]

    # Moldura Bauhaus nas bordas
    for x in range(grade):
        img[0][x] = escuro
        img[grade - 1][x] = escuro
        img[x][0] = escuro
        img[x][grade - 1] = escuro

    # Faixas geométricas Bauhaus no fundo (chão verde + bloco azul + linha amarela)
    for y in range(25, 31):
        for x in range(1, 31):
            img[y][x] = verde if y > 26 else escuro
    for y in range(1, 8):
        for x in range(1, 10):
            img[y][x] = azul
    for y in range(21, 25):
        for x in range(1, 9):
            img[y][x] = amarelo

    # Rastro de salto (arco diagonal atrás do cubo)
    for i in range(6):
        rx = 5 + i
        ry = 20 - i
        if 1 <= rx < 31 and 1 <= ry < 31:
            img[ry][rx] = azul
            if ry + 1 < 25:
                img[ry + 1][rx] = amarelo

    # Cubo vermelho saltando no centro-esquerda (12x12)
    cx, cy = 9, 10
    for dy in range(12):
        for dx in range(12):
            px, py = cx + dx, cy + dy
            if dx in (0, 11) or dy in (0, 11):
                cor = vermelho_o
            elif dx == 1 or dy == 1:
                cor = vermelho_h
            elif dx == 10 or dy == 10:
                cor = vermelho_s
            else:
                cor = vermelho
            img[py][px] = cor

    # Rosto do cubo vermelho (olhos `- -` e boca `_`)
    for dx in (3, 4, 7, 8):
        img[cy + 4][cx + dx] = vermelho_o
    for dx in (4, 5, 6, 7):
        img[cy + 8][cx + dx] = vermelho_o

    # Moeda dourada no topo direito (7x7)
    mx, my = 22, 5
    mapa_moeda_mini = [
        "..OOO..",
        ".OLLLO.",
        "OLGOGDO",
        "OLGOODO",
        "OLGOGDO",
        ".ODGDO.",
        "..OOO..",
    ]
    pal_m = {
        "O": ouro_o,
        "L": amarelo_h,
        "G": amarelo,
        "D": hex_para_rgba("#C98E0C"),
    }
    for dy, linha in enumerate(mapa_moeda_mini):
        for dx, ch in enumerate(linha):
            if ch in pal_m:
                img[my + dy][mx + dx] = pal_m[ch]

    # Pequeno triângulo de fogo no canto inferior direito sobre o chão
    for h in range(5):
        for dx in range(-h, h + 1):
            fx = 25 + dx
            fy = 20 + h
            if h == 0 or abs(dx) == h:
                img[fy][fx] = vermelho
            elif h <= 2:
                img[fy][fx] = hex_para_rgba("#F77F1E")
            else:
                img[fy][fx] = amarelo_h

    escala = max(1, tamanho // grade)
    return img, escala


def main():
    print("Gerando sprites em pixel art do Cubic Jump...")
    os.makedirs(PASTA_SPRITES, exist_ok=True)

    # 1. Personagens nas 4 cores Bauhaus e 6 estados
    estados = {
        "correr1": CUBO_CORRER_1,
        "correr2": CUBO_CORRER_2,
        "pular": CUBO_PULAR,
        "agachar": CUBO_AGACHAR,
        "dano": CUBO_DANO,
        "feliz": CUBO_FELIZ,
    }
    for cor, paleta in PALETAS_BAUHAUS.items():
        for estado, mapa in estados.items():
            caminho = os.path.join(PASTA_SPRITES, f"cubo_{cor}_{estado}.png")
            salvar_png(caminho, desenhar_mapa(mapa, paleta), escala=4)

    # 2. Pedra
    salvar_png(
        os.path.join(PASTA_SPRITES, "pedra.png"),
        desenhar_mapa(SPRITE_PEDRA, PALETA_PEDRA),
        escala=4,
    )

    # 3. Fogo (3 frames animados)
    for i, mapa in enumerate([SPRITE_FOGO_1, SPRITE_FOGO_2, SPRITE_FOGO_3], start=1):
        salvar_png(
            os.path.join(PASTA_SPRITES, f"fogo_{i}.png"),
            desenhar_mapa(mapa, PALETA_FOGO),
            escala=4,
        )

    # 4. Moeda (4 frames girando/brilhando)
    for i, mapa in enumerate(
        [SPRITE_MOEDA_1, SPRITE_MOEDA_2, SPRITE_MOEDA_3, SPRITE_MOEDA_4], start=1
    ):
        salvar_png(
            os.path.join(PASTA_SPRITES, f"moeda_{i}.png"),
            desenhar_mapa(mapa, PALETA_MOEDA),
            escala=4,
        )

    # 5. Coração / Vida (2 frames pulsando)
    for i, mapa in enumerate([SPRITE_VIDA_1, SPRITE_VIDA_2], start=1):
        salvar_png(
            os.path.join(PASTA_SPRITES, f"vida_{i}.png"),
            desenhar_mapa(mapa, PALETA_VIDA),
            escala=4,
        )

    # 6. Ícones PWA & Portal Arcade (192x192, 512x512 e favicon 64x64)
    for tamanho, nome in [
        (64, "favicon.png"),
        (192, "icone-192.png"),
        (512, "icone-512.png"),
    ]:
        img, escala = gerar_icone_pwa(tamanho)
        salvar_png(os.path.join(PASTA_ASSETS, nome), img, escala=escala)

    print("Pronto! Sprites gerados em:", PASTA_SPRITES)


if __name__ == "__main__":
    main()
