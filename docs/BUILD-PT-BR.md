# Compilação — efootball36027

## Via GitHub Actions (recomendado)
O workflow `.github/workflows/build-xex.yml` compila a toolchain XSDK e o jogo
em runner Ubuntu, gerando o artefato `efootball36027-XEX` com `efootball36027.xex`.
Dispare em Actions → "Build Xbox 360 XEX (xsdk)" → Run workflow, ou faça push na main.

## Local (Linux)
Requer clone de https://github.com/xenosworks/xsdk, toolchain compilada e glslangValidator:
  XSDK_ROOT=/caminho/xsdk XSDK_TOOLCHAIN=/caminho/xsdk-gcc ./scripts/build_xbox360.sh

## XDK oficial (Windows)
Crie um projeto Xbox 360 XEX no XDK, adicione src/main.cpp e os shaders
src/efootball.vert / src/efootball.frag, e compile. Ajuste Title ID/versão nas propriedades.
