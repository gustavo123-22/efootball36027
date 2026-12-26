# eFootball 36027 — Xbox 360

**Status: protótipo jogável 2D autoral compilável em XEX. Não é o eFootball original (UE4).**

Este repositório reúne o porting kit enviado (`original/73efootball-1.2.0.7-source/`, APK descompilado: Java + assets web) e um protótipo jogável em C++ para Xbox 360 via XSDK (`src/main.cpp`), com partida 5v5 vista de lado, placar, relógio, gols, pausa e controles mapeados conforme `docs/CONTROLS.md`.

## O que o kit original contém (e o que falta)

- Contém: Java descompilado do launcher Android, assets web (Master League, card designer), runtime Python/Chaquopy protegido, manifesto Android.
- Não contém: projeto `.uproject`, engine UE4, arquivos `.pak`, assets do jogo 3D, nem binário nativo do jogo. Por isso **não existe port fiel do eFootball a partir deste ZIP sozinho** — o protótipo em `src/` é uma demo autoral nova, escrita do zero para o Xbox 360, para validar tela, input e loop de partida no console.

Detalhes em `docs/PORTING_STATUS.md`.

## Como jogar (protótipo)

| Controle | Ação |
|---|---|
| Analógico esquerdo / D-pad | Mover jogador controlado |
| A | Passe curto (com a bola) / confirmar |
| B | Chute ao gol (com a bola) / voltar |
| X | Cruzamento / passe longo |
| Y | Passe em profundidade |
| LB | Trocar jogador controlado (mais perto da bola) |
| RT / RB | Correr (sprint) |
| START | Pausar / continuar |
| BACK | Sair para o título (na pausa) / sair (no título) |

- Você é o time **azul** (ataca para a direita). O vermelho é CPU (5v5: goleiro, 2 defensores, meia, atacante).
- Relógio acelerado: 1s real = 6s de jogo; fim aos 90:00 exibidos.
- Ao fazer gol, a bola volta ao meio-campo com o time que sofreu o gol.

## Estrutura

- `original/73efootball-1.2.0.7-source/` — conteúdo extraído do ZIP enviado, sem alterações.
- `src/main.cpp` — protótipo jogável (XSDK: GPU, shaders, texto, `XamInputGetState`).
- `src/efootball.vert` / `src/efootball.frag` — shaders de vértice/pixel.
- `src/input_xbox360.h` — abstração de controle do kit original (referência XDK/XInput).
- `docs/CONTROLS.md` — mapa de controles proposto.
- `docs/PORTING_STATUS.md` — análise de gaps do port fiel.
- `.github/workflows/build-xex.yml` — compila o XEX no GitHub Actions com a toolchain XSDK (o XDK oficial proprietário não roda em runners hospedados).

## Compilação

Automática: push na `main` ou `workflow_dispatch` no GitHub Actions gera o artefato `efootball36027-XEX` (`efootball36027.xex`).

Manual (Linux com XSDK):

```sh
cmake -S . -B build-xbox360 -G Ninja \
  -DCMAKE_TOOLCHAIN_FILE="$XSDK/cmake/xsdk.cmake" \
  -DXSDK_TOOLCHAIN="$XSDK_GCC_PREFIX" \
  -DCMAKE_BUILD_TYPE=Release
cmake --build build-xbox360
# XEX em build-xbox360/efootball36027.xex
```

Com o **XDK oficial** (Windows), crie um projeto Xbox 360 XEX e adicione `src/main.cpp` + shaders; os settings exatos dependem da versão do XDK instalada.

## Teste no console

Copie `efootball36027.xex` para o seu Xbox 360 (RGH/JTAG, via Aurora/XeXMenu/USB ou FTP) e execute. Não foi testado em console físico ainda — foi compilado e validado como executável XEX; resultado no hardware real (input, performance, texto) precisa da sua confirmação.

## Pacote para teste

O ZIP `efootball36027-test.zip` (release) contém o `.xex` na raiz da pasta do jogo, pronto para copiar para o console, junto deste README e do código-fonte organizado.
