#pragma once
#include <xtl.h>
#include <xinput.h>

struct PadState360 {
    bool connected;
    WORD buttons;
    BYTE leftTrigger;
    BYTE rightTrigger;
    SHORT lx, ly, rx, ry;
};

inline PadState360 ReadPad360(DWORD userIndex = 0) {
    PadState360 out = {};
    XINPUT_STATE state;
    ZeroMemory(&state, sizeof(state));
    if (XInputGetState(userIndex, &state) != ERROR_SUCCESS) {
        out.connected = false;
        return out;
    }
    out.connected = true;
    out.buttons = state.Gamepad.wButtons;
    out.leftTrigger = state.Gamepad.bLeftTrigger;
    out.rightTrigger = state.Gamepad.bRightTrigger;
    out.lx = state.Gamepad.sThumbLX;
    out.ly = state.Gamepad.sThumbLY;
    out.rx = state.Gamepad.sThumbRX;
    out.ry = state.Gamepad.sThumbRY;
    return out;
}
