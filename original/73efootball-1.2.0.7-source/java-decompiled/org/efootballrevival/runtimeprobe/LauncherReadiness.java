package org.efootballrevival.runtimeprobe;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
final class LauncherReadiness {
    private State state = State.WAITING;

    private enum State {
        WAITING,
        READY,
        FALLBACK,
        CLOSED
    }

    LauncherReadiness() {
    }

    synchronized void close() {
        this.state = State.CLOSED;
    }

    synchronized boolean fail(boolean z) {
        if (this.state != State.WAITING && (this.state != State.READY || z)) {
            return false;
        }
        this.state = State.FALLBACK;
        return true;
    }

    synchronized boolean ready() {
        if (this.state != State.WAITING) {
            return false;
        }
        this.state = State.READY;
        return true;
    }
}
