#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstring>
#include "efootball36027_shaders.h"
#include "xsdk/gpu.h"
#include "xsdk/kernel.h"
#include "xsdk/log.h"
#include "xsdk/present.h"
#include "xsdk/shader.h"
#include "xsdk/text.h"

// efootball36027 — protótipo jogável 2D (side-view) para Xbox 360 via XSDK.
// Baseado no porting kit: usa o mapeamento de controles proposto em docs/CONTROLS.md.
// NÃO é o eFootball original (UE4) — o kit não contém engine/assets do jogo.
// É um demo autoral jogável para validar XEX, tela, input e loop de partida.

namespace {
constexpr uint32_t kBuffers = 2;
constexpr uint32_t kSwapInterval = 1;
constexpr uint32_t kBeginTimeoutMs = 5000;
constexpr int kWidth = 1280;
constexpr int kHeight = 720;
constexpr float kDt = 1.0f / 60.0f;
constexpr float kPi = 3.14159265358979323846f;
constexpr uint32_t kMaxVertices = 60000;
constexpr float kFieldL = 40.0f, kFieldR = 1240.0f;
constexpr float kFieldTop = 150.0f, kFieldBottom = 640.0f;
constexpr float kGoalL = 40.0f, kGoalR = 1240.0f;
constexpr float kGoalHalfH = 55.0f;
constexpr float kGoalCY = 395.0f;

struct Vec2 { float x, y; };
struct Color { float r, g, b, a; };
struct Vertex { float x, y, r, g, b, a; };
struct PlayerEnt {
    Vec2 p, v;
    float speed;
    int facing;      // -1 / +1
    bool controlled; // jogador humano
    bool isGK;
    float homeX, homeY;
    float cooldown;  // chute/passe
    int team;        // 0 azul (vc), 1 vermelho (CPU)
    bool kickAnim;
    float kickTimer;
};

constexpr Color C(float r, float g, float b, float a = 1.0f) { return {r, g, b, a}; }
constexpr uint32_t kWhite = 0xFFFFFFFF;
constexpr uint32_t kYellow = 0xFFFFE14D;
constexpr uint32_t kMuted = 0xFFB9D2B9;

Vertex gVertices[kMaxVertices];
uint32_t gVertexCount = 0;
volatile uint32_t *gGpuVertices = nullptr;
uint32_t gScreenW = kWidth, gScreenH = kHeight;
XsdkShader gVertexShader{}, gPixelShader{};
bool gTextOpen = false;

PlayerEnt gPlayers[10]; // 5v5: [0..4] azul, [5..9] vermelho
Vec2 gBallP{640, 395}, gBallV{0, 0};
bool gBallOwned = false;
int gOwner = -1; // índice em gPlayers, -1 = bola solta
int gScore0 = 0, gScore1 = 0;
int gClockSec = 0;         // relógio da partida (segundos de jogo, acelerado)
float gClockAcc = 0.0f;
float gMsgTimer = 0.0f;
char gMsg[64] = "";
enum Mode { TITLE, PLAY, PAUSE, GOAL, FULLTIME };
Mode gMode = TITLE;
float gModeTimer = 0.0f;
int gKickoffTeam = 0; // quem sai com a bola após gol/início
float gAnimT = 0.0f;

float clampf(float v, float lo, float hi) { return std::max(lo, std::min(hi, v)); }
float dist(float x1, float y1, float x2, float y2) {
    float dx = x1 - x2, dy = y1 - y2; return std::sqrt(dx * dx + dy * dy);
}

void pushVertex(float x, float y, Color color) {
    if (gVertexCount >= kMaxVertices) return;
    gVertices[gVertexCount++] = {
        x * 2.0f / float(gScreenW) - 1.0f,
        1.0f - y * 2.0f / float(gScreenH),
        color.r, color.g, color.b, color.a};
}
void tri(float x1, float y1, float x2, float y2, float x3, float y3, Color c) {
    if (gVertexCount + 3 > kMaxVertices) return;
    pushVertex(x1, y1, c); pushVertex(x2, y2, c); pushVertex(x3, y3, c);
}
void quad(float x, float y, float w, float h, Color c) {
    tri(x, y, x + w, y, x + w, y + h, c);
    tri(x, y, x + w, y + h, x, y + h, c);
}
void circle(float x, float y, float rx, float ry, Color c, int sides = 14) {
    for (int i = 0; i < sides; ++i) {
        float a0 = 2.0f * kPi * float(i) / float(sides);
        float a1 = 2.0f * kPi * float(i + 1) / float(sides);
        tri(x, y, x + std::cos(a0) * rx, y + std::sin(a0) * ry,
            x + std::cos(a1) * rx, y + std::sin(a1) * ry, c);
    }
}
void ring(float x, float y, float r, float wdt, Color c, int sides = 28) {
    for (int i = 0; i < sides; ++i) {
        float a0 = 2.0f * kPi * float(i) / float(sides);
        float a1 = 2.0f * kPi * float(i + 1) / float(sides);
        float x0 = x + std::cos(a0) * r, y0 = y + std::sin(a0) * r;
        float x1 = x + std::cos(a1) * r, y1 = y + std::sin(a1) * r;
        float nx0 = x + std::cos(a0) * (r + wdt), ny0 = y + std::sin(a0) * (r + wdt);
        float nx1 = x + std::cos(a1) * (r + wdt), ny1 = y + std::sin(a1) * (r + wdt);
        tri(x0, y0, x1, y1, nx1, ny1, c);
        tri(x0, y0, nx1, ny1, nx0, ny0, c);
    }
}
void line(float x1, float y1, float x2, float y2, float width, Color c) {
    float dx = x2 - x1, dy = y2 - y1;
    float d = std::sqrt(dx * dx + dy * dy);
    if (d < 0.001f) return;
    float nx = -dy * width / (2.0f * d), ny = dx * width / (2.0f * d);
    tri(x1 + nx, y1 + ny, x1 - nx, y1 - ny, x2 - nx, y2 - ny, c);
    tri(x1 + nx, y1 + ny, x2 - nx, y2 - ny, x2 + nx, y2 + ny, c);
}
void textAt(float x, float y, int scale, uint32_t argb, const char *value) {
    xsdk_text_draw(x, y, scale, argb, value);
}

void setMsg(const char *m) { std::snprintf(gMsg, sizeof(gMsg), "%s", m); gMsgTimer = 2.2f; }

void placeTeam(int base, int team, float dirSign) {
    // Formação 5v5: GK, 2 DEF, 1 MEI, 1 ATA. dirSign: +1 azul ataca p/ direita.
    float gx = team == 0 ? 110.0f : 1170.0f;
    gPlayers[base + 0] = {{gx, kGoalCY}, {0, 0}, 300.0f, team == 0 ? 1 : -1, false, true, gx, kGoalCY, 0, team, false, 0};
    gPlayers[base + 1] = {{640 + dirSign * -260.0f, 300}, {0, 0}, 255.0f, team == 0 ? 1 : -1, false, false, 640 + dirSign * -260.0f, 300, 0, team, false, 0};
    gPlayers[base + 2] = {{640 + dirSign * -260.0f, 490}, {0, 0}, 255.0f, team == 0 ? 1 : -1, false, false, 640 + dirSign * -260.0f, 490, 0, team, false, 0};
    gPlayers[base + 3] = {{640 + dirSign * -90.0f, 395}, {0, 0}, 265.0f, team == 0 ? 1 : -1, false, false, 640 + dirSign * -90.0f, 395, 0, team, false, 0};
    gPlayers[base + 4] = {{640 + dirSign * 60.0f, 395}, {0, 0}, 275.0f, team == 0 ? 1 : -1, false, false, 640 + dirSign * 60.0f, 395, 0, team, false, 0};
}

void kickoff(int teamWithBall) {
    placeTeam(0, 0, +1.0f);
    placeTeam(5, 1, -1.0f);
    gPlayers[0].controlled = true;
    // O controlado começa como o MEIA azul (índice 3) para saída de bola; GK é CPU.
    gPlayers[0].controlled = false;
    gPlayers[3].controlled = true;
    gBallV = {0, 0};
    gBallOwned = true;
    gOwner = teamWithBall == 0 ? 3 : 8;
    gBallP = gPlayers[gOwner].p;
    gBallP.x += float(gPlayers[gOwner].facing) * 20.0f;
    for (int i = 0; i < 10; ++i) gPlayers[i].kickAnim = false;
}

void resetMatch() {
    gScore0 = gScore1 = 0;
    gClockSec = 0; gClockAcc = 0.0f;
    gKickoffTeam = 0;
    kickoff(0);
    setMsg("APITA O ARBITRO! AZUL SAI COM A BOLA");
}

Vec2 aimPoint(int team) {
    // Onde o time quer atacar / onde o GK se posiciona.
    return team == 0 ? Vec2{kGoalR, kGoalCY} : Vec2{kGoalL, kGoalCY};
}

void shootBall(int idx, float power, float aimY) {
    PlayerEnt &p = gPlayers[idx];
    Vec2 goal = aimPoint(p.team);
    float tx = goal.x, ty = aimY;
    float dx = tx - p.p.x, dy = ty - p.p.y;
    float d = std::sqrt(dx * dx + dy * dy);
    if (d < 1.0f) d = 1.0f;
    gBallV = {dx / d * power, dy / d * power};
    gBallOwned = false; gOwner = -1;
    p.kickAnim = true; p.kickTimer = 0.25f; p.cooldown = 0.6f;
}

void passBall(int idx) {
    PlayerEnt &p = gPlayers[idx];
    // Melhor companheiro à frente (na direção do ataque).
    float dir = p.team == 0 ? 1.0f : -1.0f;
    int best = -1; float bestScore = -1e9f;
    for (int i = 0; i < 10; ++i) {
        if (gPlayers[i].team != p.team || i == idx) continue;
        float ahead = (gPlayers[i].p.x - p.p.x) * dir;
        float dd = dist(p.p.x, p.p.y, gPlayers[i].p.x, gPlayers[i].p.y);
        float score = ahead * 2.0f - dd;
        if (score > bestScore) { bestScore = score; best = i; }
    }
    if (best < 0) return;
    float dx = gPlayers[best].p.x - p.p.x, dy = gPlayers[best].p.y - p.p.y;
    float d = std::sqrt(dx * dx + dy * dy);
    if (d < 1.0f) d = 1.0f;
    float sp = clampf(d * 2.2f, 320.0f, 640.0f);
    gBallV = {dx / d * sp, dy / d * sp};
    gBallOwned = false; gOwner = -1;
    p.kickAnim = true; p.kickTimer = 0.25f; p.cooldown = 0.5f;
}

void onGoal(int team) {
    if (team == 0) gScore0++; else gScore1++;
    gMode = GOAL; gModeTimer = 0.0f;
    gBallOwned = false; gOwner = -1; gBallV = {0, 0};
    setMsg(team == 0 ? "GOOOOL DO AZUL!" : "GOOOOL DO VERMELHO!");
    gKickoffTeam = team == 0 ? 1 : 0;
}

void clampPlayer(PlayerEnt &p) {
    p.p.x = clampf(p.p.x, kFieldL + 14.0f, kFieldR - 14.0f);
    p.p.y = clampf(p.p.y, kFieldTop + 16.0f, kFieldBottom - 16.0f);
}

int controlledIndex() {
    for (int i = 0; i < 10; ++i) if (gPlayers[i].controlled) return i;
    return 3;
}

void updateControlled(const INPUT_GAMEPAD &pad, uint32_t buttons, uint32_t prev) {
    int ci = controlledIndex();
    PlayerEnt &p = gPlayers[ci];
    float ax = pad.thumb_lx / 32767.0f;
    float ay = -pad.thumb_ly / 32767.0f; // thumb_ly sobe = pressionar pra cima
    if (buttons & INPUT_GAMEPAD_DPAD_LEFT) ax = -1.0f;
    if (buttons & INPUT_GAMEPAD_DPAD_RIGHT) ax = 1.0f;
    if (buttons & INPUT_GAMEPAD_DPAD_UP) ay = -1.0f;
    if (buttons & INPUT_GAMEPAD_DPAD_DOWN) ay = 1.0f;
    if (std::fabs(ax) < 0.18f) ax = 0.0f;
    if (std::fabs(ay) < 0.18f) ay = 0.0f;
    float mag = std::sqrt(ax * ax + ay * ay);
    if (mag > 1.0f) { ax /= mag; ay /= mag; }
    bool sprint = (pad.right_trigger > 30) || (buttons & INPUT_GAMEPAD_RIGHT_SHOULDER);
    float sp = p.speed * (sprint ? 1.45f : 1.0f);
    float tx = ax * sp, ty = ay * sp;
    p.v.x += (tx - p.v.x) * 0.25f;
    p.v.y += (ty - p.v.y) * 0.25f;
    if (std::fabs(ax) > 0.1f) p.facing = ax < 0 ? -1 : 1;
    // Trocar jogador controlado: LB (esquerda) troca p/ o companheiro mais perto da bola.
    if ((buttons & INPUT_GAMEPAD_LEFT_SHOULDER) && !(prev & INPUT_GAMEPAD_LEFT_SHOULDER)) {
        int best = ci; float bd = 1e9f;
        for (int i = 0; i < 5; ++i) {
            if (gPlayers[i].isGK) continue;
            float dd = dist(gPlayers[i].p.x, gPlayers[i].p.y, gBallP.x, gBallP.y);
            if (dd < bd) { bd = dd; best = i; }
        }
        if (best != ci) {
            gPlayers[ci].controlled = false;
            gPlayers[best].controlled = true;
        }
    }
    // Ações com a bola (só o dono ou qualquer azul encostando nela)
    if (gBallOwned && gOwner >= 0 && gPlayers[gOwner].team == 0 && gPlayers[gOwner].cooldown <= 0.0f) {
        PlayerEnt &o = gPlayers[gOwner];
        if ((buttons & INPUT_GAMEPAD_A) && !(prev & INPUT_GAMEPAD_A)) {
            passBall(gOwner);
        } else if ((buttons & INPUT_GAMEPAD_B) && !(prev & INPUT_GAMEPAD_B)) {
            float aimY = kGoalCY + (float((gClockSec * 7) % 61) - 30.0f);
            shootBall(gOwner, 780.0f, aimY);
        } else if ((buttons & INPUT_GAMEPAD_X) && !(prev & INPUT_GAMEPAD_X)) {
            // Cruzamento/passe longo para o atacante mais adiantado.
            float dir = 1.0f;
            int best = -1; float bf = -1e9f;
            for (int i = 0; i < 5; ++i) {
                if (i == gOwner) continue;
                float f = (gPlayers[i].p.x - o.p.x) * dir;
                if (f > bf) { bf = f; best = i; }
            }
            if (best >= 0) {
                float dx = gPlayers[best].p.x - o.p.x, dy = gPlayers[best].p.y - 120.0f - o.p.y;
                float d = std::sqrt(dx * dx + dy * dy); if (d < 1) d = 1;
                gBallV = {dx / d * 700.0f, dy / d * 700.0f};
                gBallOwned = false; gOwner = -1;
                o.kickAnim = true; o.kickTimer = 0.25f; o.cooldown = 0.6f;
            }
        } else if ((buttons & INPUT_GAMEPAD_Y) && !(prev & INPUT_GAMEPAD_Y)) {
            // Passe em profundidade: bola à frente do companheiro mais adiantado.
            passBall(gOwner);
        }
    }
    (void)p;
}

void updateCPUPlayer(int idx) {
    PlayerEnt &p = gPlayers[idx];
    Vec2 target;
    float spMul = 0.82f;
    if (p.isGK) {
        // Goleiro acompanha a bola em Y dentro da boca do gol; sai se a bola vier.
        float gx = p.team == 0 ? kGoalL + 26.0f : kGoalR - 26.0f;
        float gy = clampf(gBallP.y, kGoalCY - kGoalHalfH + 8, kGoalCY + kGoalHalfH - 8);
        float dBall = dist(p.p.x, p.p.y, gBallP.x, gBallP.y);
        float tx = gx, ty = gy;
        if (dBall < 130.0f && (!gBallOwned || gOwner < 0)) { tx = gBallP.x; ty = gBallP.y; }
        target = {tx, ty};
        spMul = 1.05f;
        // Defesa: se a bola está vindo rápida em direção ao gol, espalma.
        if (!gBallOwned && p.cooldown <= 0.0f) {
            float toward = p.team == 0 ? gBallV.x : -gBallV.x;
            if (toward > 260.0f && dBall < 70.0f) {
                float ay2 = gBallP.y < kGoalCY ? kGoalCY - 90.0f : kGoalCY + 90.0f;
                shootBall(idx, 520.0f, ay2);
                setMsg("DEFESA DO GOLEIRO!");
            }
        }
    } else if (gBallOwned && gOwner == idx) {
        // Quem tem a bola conduz ao gol e chuta de perto / passa se cercado.
        Vec2 goal = aimPoint(p.team);
        target = {goal.x, clampf(gBallP.y, kGoalCY - 40, kGoalCY + 40)};
        float dGoal = dist(p.p.x, p.p.y, goal.x, goal.y);
        int nearestOpp = -1; float nd = 1e9f;
        for (int i = 0; i < 10; ++i) {
            if (gPlayers[i].team == p.team) continue;
            float dd = dist(p.p.x, p.p.y, gPlayers[i].p.x, gPlayers[i].p.y);
            if (dd < nd) { nd = dd; nearestOpp = i; }
        }
        if (p.cooldown <= 0.0f) {
            if (dGoal < 340.0f) {
                float aimY = kGoalCY + (float(((gClockSec + idx * 13) % 71)) - 35.0f);
                shootBall(idx, 720.0f, aimY);
            } else if (nd < 55.0f) {
                passBall(idx);
            }
        }
        spMul = 0.9f;
    } else if (!gBallOwned) {
        // Bola solta: o mais próximo de cada time vai nela (exceto GK azul controlado por CPU já tratado).
        int myClosest = idx;
        float bd = 1e9f;
        for (int i = 0; i < 10; ++i) {
            if (gPlayers[i].team != p.team || gPlayers[i].isGK) continue;
            float dd = dist(gPlayers[i].p.x, gPlayers[i].p.y, gBallP.x, gBallP.y);
            if (dd < bd) { bd = dd; myClosest = i; }
        }
        if (idx == myClosest) target = {gBallP.x + gBallV.x * 0.25f, gBallP.y + gBallV.y * 0.25f};
        else target = {p.homeX, p.homeY};
    } else {
        // Sem a bola: volta pra casa / marca o dono da bola se for o mais perto.
        int ownerTeam = gPlayers[gOwner].team;
        if (ownerTeam != p.team) {
            int myClosest = idx; float bd = 1e9f;
            for (int i = 0; i < 10; ++i) {
                if (gPlayers[i].team != p.team || gPlayers[i].isGK) continue;
                float dd = dist(gPlayers[i].p.x, gPlayers[i].p.y, gBallP.x, gBallP.y);
                if (dd < bd) { bd = dd; myClosest = i; }
            }
            if (idx == myClosest) target = {gBallP.x, gBallP.y};
            else target = {p.homeX, p.homeY};
        } else {
            target = {p.homeX + (p.team == 0 ? 40.0f : -40.0f), p.homeY};
        }
    }
    float dx = target.x - p.p.x, dy = target.y - p.p.y;
    float d = std::sqrt(dx * dx + dy * dy);
    float sp = p.speed * spMul;
    Vec2 tv{0, 0};
    if (d > 6.0f) {
        float f = clampf(d / 60.0f, 0.25f, 1.0f);
        tv = {dx / d * sp * f, dy / d * sp * f};
    }
    p.v.x += (tv.x - p.v.x) * 0.18f;
    p.v.y += (tv.y - p.v.y) * 0.18f;
    if (std::fabs(p.v.x) > 8.0f) p.facing = p.v.x < 0 ? -1 : 1;
}

void updatePlay(const INPUT_GAMEPAD &pad, uint32_t buttons, uint32_t prev) {
    if ((buttons & INPUT_GAMEPAD_START) && !(prev & INPUT_GAMEPAD_START)) { gMode = PAUSE; return; }
    gClockAcc += kDt * 6.0f; // 1s real = 6s de jogo (partida de ~1 min real por "tempo" exibido)
    while (gClockAcc >= 1.0f) { gClockAcc -= 1.0f; gClockSec++; }
    if (gClockSec >= 540) { // 90 minutos exibidos
        gMode = FULLTIME;
        setMsg(gScore0 > gScore1 ? "FIM DE JOGO - AZUL VENCE!" : (gScore1 > gScore0 ? "FIM DE JOGO - VERMELHO VENCE!" : "FIM DE JOGO - EMPATE!"));
        return;
    }
    updateControlled(pad, buttons, prev);
    for (int i = 0; i < 10; ++i) {
        if (gPlayers[i].controlled) continue;
        updateCPUPlayer(i);
    }
    for (int i = 0; i < 10; ++i) {
        PlayerEnt &p = gPlayers[i];
        if (p.cooldown > 0) p.cooldown -= kDt;
        if (p.kickTimer > 0) { p.kickTimer -= kDt; if (p.kickTimer <= 0) p.kickAnim = false; }
        p.p.x += p.v.x * kDt;
        p.p.y += p.v.y * kDt;
        clampPlayer(p);
    }
    // Bola
    if (gBallOwned && gOwner >= 0) {
        PlayerEnt &o = gPlayers[gOwner];
        gBallP = {o.p.x + float(o.facing) * 22.0f, o.p.y + 10.0f};
        gBallV = {0, 0};
    } else {
        gBallP.x += gBallV.x * kDt;
        gBallP.y += gBallV.y * kDt;
        gBallV.x *= 0.992f; gBallV.y *= 0.992f;
        if (std::fabs(gBallV.x) < 4.0f) gBallV.x = 0;
        if (std::fabs(gBallV.y) < 4.0f) gBallV.y = 0;
        // Paredes laterais (fundo/linha de fundo fora do gol = tiro de meta simplificado)
        if (gBallP.y < kFieldTop + 8) { gBallP.y = kFieldTop + 8; gBallV.y = -gBallV.y * 0.7f; }
        if (gBallP.y > kFieldBottom - 8) { gBallP.y = kFieldBottom - 8; gBallV.y = -gBallV.y * 0.7f; }
        bool inMouth = std::fabs(gBallP.y - kGoalCY) < kGoalHalfH;
        if (gBallP.x <= kGoalL + 6 && inMouth) { onGoal(1); return; }
        if (gBallP.x >= kGoalR - 6 && inMouth) { onGoal(0); return; }
        if (gBallP.x < kFieldL + 6) { gBallP.x = kFieldL + 6; gBallV.x = -gBallV.x * 0.6f; }
        if (gBallP.x > kFieldR - 6) { gBallP.x = kFieldR - 6; gBallV.x = -gBallV.x * 0.6f; }
        // Posse: jogador encosta na bola (exceto quem acabou de chutar, via cooldown)
        for (int i = 0; i < 10; ++i) {
            if (gPlayers[i].cooldown > 0.15f) continue;
            float dd = dist(gPlayers[i].p.x, gPlayers[i].p.y + 6, gBallP.x, gBallP.y);
            float bspeed = std::sqrt(gBallV.x * gBallV.x + gBallV.y * gBallV.y);
            float trap = gPlayers[i].isGK ? 26.0f : 20.0f;
            if (dd < trap && bspeed < 520.0f) {
                gBallOwned = true; gOwner = i;
                gBallV = {0, 0};
                break;
            }
        }
    }
}

Color teamColor(int team, bool gk) {
    if (gk) return team == 0 ? C(1.0f, 0.85f, 0.2f) : C(0.2f, 0.9f, 0.3f);
    return team == 0 ? C(0.15f, 0.4f, 1.0f) : C(1.0f, 0.2f, 0.2f);
}

void drawPlayer(const PlayerEnt &p, int idx) {
    float x = p.p.x, y = p.p.y;
    bool isCtrl = p.controlled;
    // Sombra
    circle(x, y + 26, 20, 7, C(0, 0, 0, 0.35f), 12);
    // Setinha do controlado
    if (isCtrl) {
        float bob = std::sin(gAnimT * 6.0f) * 4.0f;
        float ax = x - 10, ay = y - 52 + bob, bx = x + 10, by = y - 52 + bob, cx = x, cy = y - 38 + bob;
        tri(ax, ay, bx, by, cx, cy, C(1, 0.9f, 0.2f));
    }
    Color col = teamColor(p.team, p.isGK);
    float run = std::sin(gAnimT * 10.0f + float(idx) * 1.7f) * clampf(std::sqrt(p.v.x * p.v.x + p.v.y * p.v.y) / 260.0f, 0.0f, 1.0f);
    // Pernas
    line(x - 4, y + 10, x - 4 + run * 10.0f, y + 26, 6, C(0.08f, 0.08f, 0.1f));
    line(x + 4, y + 10, x + 4 - run * 10.0f, y + 26, 6, C(0.08f, 0.08f, 0.1f));
    // Corpo (camisa)
    quad(x - 13, y - 16, 26, 28, col);
    // Cabeça
    circle(x, y - 24, 9, 9, C(0.95f, 0.8f, 0.62f), 12);
    // Braços
    line(x - 12, y - 10, x - 18 + run * 6.0f, y + 8, 5, col);
    line(x + 12, y - 10, x + 18 - run * 6.0f, y + 8, 5, col);
    // Chute: perna estendida
    if (p.kickAnim) {
        line(x + float(p.facing) * 8, y + 12, x + float(p.facing) * 30, y + 18, 6, C(0.08f, 0.08f, 0.1f));
    }
    // Número/faixa do GK
    if (p.isGK) quad(x - 13, y - 16, 26, 6, C(0, 0, 0, 0.35f));
}

void drawWorld() {
    gVertexCount = 0;
    // Fundo estádio
    quad(0, 0, 1280, 720, C(0.05f, 0.07f, 0.12f));
    // Arquibancada simples
    for (int i = 0; i < 6; ++i) {
        float yy = 18.0f + float(i) * 16.0f;
        quad(30, yy, 1220, 8, i % 2 ? C(0.16f, 0.2f, 0.3f) : C(0.2f, 0.25f, 0.38f));
    }
    // Pontinhos de torcida
    for (int i = 0; i < 120; ++i) {
        float tx = 40.0f + float((i * 173) % 1200);
        float ty = 24.0f + float((i * 97) % 85);
        Color tc = (i % 3 == 0) ? C(0.2f, 0.45f, 1.0f) : ((i % 3 == 1) ? C(0.9f, 0.9f, 0.9f) : C(1.0f, 0.35f, 0.3f));
        quad(tx, ty, 4, 4, tc);
    }
    // Gramado com faixas verticais
    quad(kFieldL, kFieldTop, kFieldR - kFieldL, kFieldBottom - kFieldTop, C(0.1f, 0.55f, 0.18f));
    for (int i = 0; i < 8; ++i) {
        if (i % 2 == 0) continue;
        float fx = kFieldL + float(i) * ((kFieldR - kFieldL) / 8.0f);
        quad(fx, kFieldTop, (kFieldR - kFieldL) / 8.0f, kFieldBottom - kFieldTop, C(0.12f, 0.62f, 0.2f));
    }
    Color lineC = C(0.95f, 0.95f, 0.95f);
    // Bordas
    line(kFieldL, kFieldTop, kFieldR, kFieldTop, 4, lineC);
    line(kFieldL, kFieldBottom, kFieldR, kFieldBottom, 4, lineC);
    line(kFieldL, kFieldTop, kFieldL, kFieldBottom, 4, lineC);
    line(kFieldR, kFieldTop, kFieldR, kFieldBottom, 4, lineC);
    // Meio-campo
    line(640, kFieldTop, 640, kFieldBottom, 4, lineC);
    ring(640, kGoalCY, 62, 4, lineC, 36);
    circle(640, kGoalCY, 5, 5, lineC, 10);
    // Áreas
    float ay0 = kGoalCY - 130, ay1 = kGoalCY + 130;
    line(kFieldL, ay0, kFieldL + 150, ay0, 4, lineC);
    line(kFieldL + 150, ay0, kFieldL + 150, ay1, 4, lineC);
    line(kFieldL + 150, ay1, kFieldL, ay1, 4, lineC);
    line(kFieldR, ay0, kFieldR - 150, ay0, 4, lineC);
    line(kFieldR - 150, ay0, kFieldR - 150, ay1, 4, lineC);
    line(kFieldR - 150, ay1, kFieldR, ay1, 4, lineC);
    // Gols
    Color net = C(0.9f, 0.9f, 0.9f, 0.9f);
    quad(kGoalL - 26, kGoalCY - kGoalHalfH, 26, kGoalHalfH * 2, C(0.85f, 0.85f, 0.85f, 0.35f));
    quad(kGoalR, kGoalCY - kGoalHalfH, 26, kGoalHalfH * 2, C(0.85f, 0.85f, 0.85f, 0.35f));
    line(kGoalL - 26, kGoalCY - kGoalHalfH, kGoalL - 26, kGoalCY + kGoalHalfH, 4, net);
    line(kGoalL - 26, kGoalCY - kGoalHalfH, kGoalL, kGoalCY - kGoalHalfH, 4, net);
    line(kGoalL - 26, kGoalCY + kGoalHalfH, kGoalL, kGoalCY + kGoalHalfH, 4, net);
    line(kGoalR + 26, kGoalCY - kGoalHalfH, kGoalR + 26, kGoalCY + kGoalHalfH, 4, net);
    line(kGoalR, kGoalCY - kGoalHalfH, kGoalR + 26, kGoalCY - kGoalHalfH, 4, net);
    line(kGoalR, kGoalCY + kGoalHalfH, kGoalR + 26, kGoalCY + kGoalHalfH, 4, net);
    // Jogadores (goleiros primeiro, depois os demais)
    for (int pass = 0; pass < 2; ++pass) {
        for (int i = 0; i < 10; ++i) {
            bool gk = gPlayers[i].isGK;
            if (pass == 0 && !gk) continue;
            if (pass == 1 && gk) continue;
            drawPlayer(gPlayers[i], i);
        }
    }
    // Bola
    circle(gBallP.x, gBallP.y + 6, 11, 7, C(0, 0, 0, 0.3f), 12);
    circle(gBallP.x, gBallP.y, 10, 10, C(0.97f, 0.97f, 0.97f), 14);
    circle(gBallP.x, gBallP.y, 4, 4, C(0.1f, 0.1f, 0.1f), 8);
}

void drawHUD() {
    char buf[128];
    int mins = gClockSec / 60, secs = gClockSec % 60;
    std::snprintf(buf, sizeof(buf), "AZUL %d  x  %d VERMELHO     %02d:%02d", gScore0, gScore1, mins, secs);
    // Placar central no topo
    quad(430, 118, 420, 26, C(0, 0, 0, 0.55f));
    textAt(468, 122, 2, kWhite, buf);
    if (gMode == PLAY) {
        const char *hint = "A passe | B chute | X cruzamento | Y enfiada | RT correr | START pausa";
        textAt(300, 652, 2, kMuted, hint);
        if (gBallOwned && gOwner >= 0 && gPlayers[gOwner].team == 0) {
            textAt(520, 672, 2, kYellow, "COM A BOLA: A/B/X/Y");
        }
    }
    if (gMsgTimer > 0 && gMsg[0]) {
        textAt(390, 60, 3, kYellow, gMsg);
    }
    if (gMode == PAUSE) {
        quad(340, 240, 600, 180, C(0, 0, 0, 0.75f));
        textAt(500, 270, 4, kWhite, "PAUSADO");
        textAt(430, 330, 2, kWhite, "START continuar | BACK sair para o titulo");
    } else if (gMode == GOAL) {
        textAt(430, 300, 5, kYellow, gMsg);
    } else if (gMode == FULLTIME) {
        quad(290, 220, 700, 220, C(0, 0, 0, 0.8f));
        textAt(380, 250, 4, kWhite, "FIM DE JOGO");
        std::snprintf(buf, sizeof(buf), "AZUL %d x %d VERMELHO", gScore0, gScore1);
        textAt(470, 320, 3, kYellow, buf);
        textAt(380, 380, 2, kWhite, "A nova partida | B titulo");
    }
}

void drawTitle() {
    gVertexCount = 0;
    quad(0, 0, 1280, 720, C(0.04f, 0.1f, 0.07f));
    // Gramado decorativo
    quad(0, 430, 1280, 290, C(0.1f, 0.5f, 0.16f));
    line(0, 430, 1280, 430, 5, C(0.95f, 0.95f, 0.95f));
    ring(640, 560, 110, 5, C(0.95f, 0.95f, 0.95f), 40);
    // Bola central
    circle(640, 470, 26, 26, C(0.97f, 0.97f, 0.97f), 20);
    circle(640, 470, 10, 10, C(0.1f, 0.1f, 0.1f), 12);
}

void drawTitleText() {
    textAt(270, 70, 6, kWhite, "eFootball 360");
    textAt(430, 150, 3, kYellow, "PROTOTIPO JOGAVEL 5v5");
    textAt(340, 200, 2, kMuted, "Demo autoral em XSDK - nao e o jogo original UE4");
    textAt(420, 560, 3, kWhite, "PRESSIONE A PARA JOGAR");
    textAt(330, 610, 2, kMuted, "Analogico move | A passe | B chute | X cruzamento | Y enfiada");
    textAt(360, 640, 2, kMuted, "RT corre | START pausa | BACK sai | LB troca jogador");
}

void stepMode(const INPUT_GAMEPAD &pad, uint32_t buttons, uint32_t prev) {
    (void)pad;
    bool aPressed = (buttons & INPUT_GAMEPAD_A) && !(prev & INPUT_GAMEPAD_A);
    bool bPressed = (buttons & INPUT_GAMEPAD_B) && !(prev & INPUT_GAMEPAD_B);
    bool startPressed = (buttons & INPUT_GAMEPAD_START) && !(prev & INPUT_GAMEPAD_START);
    if (gMsgTimer > 0) gMsgTimer -= kDt;
    gAnimT += kDt;
    switch (gMode) {
        case TITLE:
            if (aPressed) { resetMatch(); gMode = PLAY; }
            break;
        case PLAY:
            updatePlay(pad, buttons, prev);
            break;
        case PAUSE:
            if (startPressed) gMode = PLAY;
            else if (buttons & INPUT_GAMEPAD_BACK) gMode = TITLE;
            break;
        case GOAL:
            gModeTimer += kDt;
            if (gModeTimer >= 2.4f) { kickoff(gKickoffTeam); gMode = PLAY; }
            break;
        case FULLTIME:
            if (aPressed) { resetMatch(); gMode = PLAY; }
            else if (bPressed) gMode = TITLE;
            break;
    }
}

} // namespace

int main() {
    xsdk_log_write("eFootball36027: prototipo jogavel 5v5 - start");
    NTSTATUS status = xsdk_gpu_open();
    if (!NT_SUCCESS(status)) { xsdk_log_write("eFootball36027: gpu open failed 0x%08X", (unsigned)status); return 1; }
    status = xsdk_shader_load(&gVertexShader, efootball_vert.container, efootball_vert.container_bytes);
    if (NT_SUCCESS(status)) status = xsdk_shader_load(&gPixelShader, efootball_frag.container, efootball_frag.container_bytes);
    const XsdkVertexElement layout[] = {
        {.usage=XSDK_USAGE_POSITION,.usage_index=0,.format=XSDK_VERTEX_FLOAT2,.stream=0,.offset_bytes=0,
         .components={0,0,0,0},.per_instance=false},
        {.usage=XSDK_USAGE_COLOR,.usage_index=0,.format=XSDK_VERTEX_FLOAT4,.stream=0,.offset_bytes=8,
         .components={0,0,0,0},.per_instance=false}
    };
    const uint32_t strides[] = {sizeof(Vertex)};
    if (NT_SUCCESS(status)) status = xsdk_shader_set_vertex_layout(&gVertexShader, layout, 2, strides);
    if (!NT_SUCCESS(status)) {
        xsdk_log_write("eFootball36027: shader setup failed 0x%08X", (unsigned)status);
        xsdk_shader_free(&gPixelShader); xsdk_shader_free(&gVertexShader); xsdk_gpu_close(); return 2;
    }
    gGpuVertices = xsdk_gpu_alloc(sizeof(Vertex) * kMaxVertices);
    if (!gGpuVertices) {
        xsdk_log_write("eFootball36027: vertex allocation failed");
        xsdk_shader_free(&gPixelShader); xsdk_shader_free(&gVertexShader); xsdk_gpu_close(); return 3;
    }
    status = xsdk_present_open(XSDK_DISPLAY_720P, kBuffers, kSwapInterval, &gScreenW, &gScreenH);
    if (!NT_SUCCESS(status)) {
        xsdk_log_write("eFootball36027: display open failed 0x%08X", (unsigned)status);
        xsdk_gpu_free(gGpuVertices); xsdk_shader_free(&gPixelShader); xsdk_gpu_close(); return 4;
    }
    status = xsdk_text_open();
    if (NT_SUCCESS(status)) gTextOpen = true;
    else xsdk_log_write("eFootball36027: built-in font unavailable 0x%08X", (unsigned)status);

    resetMatch();
    gMode = TITLE;
    uint32_t previousButtons = 0;
    bool running = true;
    while (running) {
        INPUT_STATE input{};
        if (XamInputGetState(0, 0, &input) != ERROR_SUCCESS) input = {};
        const uint32_t buttons = input.gamepad.buttons;
        if (buttons & INPUT_GAMEPAD_BACK) {
            if (gMode == TITLE) running = false;
        }
        if (running) stepMode(input.gamepad, buttons, previousButtons);
        previousButtons = buttons;
        if (!running) break;

        if (gMode == TITLE) drawTitle();
        else drawWorld();
        const uint32_t bytes = gVertexCount * sizeof(Vertex);
        if (bytes > 0) {
            std::memcpy((void *)gGpuVertices, gVertices, bytes);
            xsdk_gpu_invalidate(xsdk_gpu_address(gGpuVertices), bytes);
        }
        uint32_t address = 0;
        status = xsdk_present_begin(&address, kBeginTimeoutMs);
        if (!NT_SUCCESS(status)) { xsdk_log_write("eFootball36027: present begin failed 0x%08X", (unsigned)status); break; }
        xsdk_gpu_set_target(gScreenW, gScreenH);
        xsdk_gpu_set_shaders(&gVertexShader, &gPixelShader);
        xsdk_gpu_set_vertices(0, xsdk_gpu_address(gGpuVertices), bytes);
        xsdk_gpu_draw(XSDK_PRIMITIVE_TRIANGLE_LIST, gVertexCount);
        if (gTextOpen) {
            if (gMode == TITLE) drawTitleText();
            else drawHUD();
        }
        xsdk_gpu_resolve(address, gScreenW, gScreenH, 0xFF0B1A12u);
        xsdk_present_end();
    }
    if (gTextOpen) xsdk_text_close();
    xsdk_present_close();
    xsdk_gpu_free(gGpuVertices);
    xsdk_shader_free(&gPixelShader); xsdk_shader_free(&gVertexShader);
    status = xsdk_gpu_close();
    if (!NT_SUCCESS(status)) xsdk_log_write("eFootball36027: gpu close status 0x%08X", (unsigned)status);
    xsdk_log_write("eFootball36027: title exited");
    return 0;
}
