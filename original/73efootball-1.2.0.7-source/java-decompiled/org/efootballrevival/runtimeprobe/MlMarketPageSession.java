package org.efootballrevival.runtimeprobe;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
public final class MlMarketPageSession {
    private String active = "";
    private String dismissed = "";
    private long generation;

    public synchronized boolean accepts(long j) {
        boolean z;
        if (this.generation == j && !this.active.isEmpty()) {
            z = this.active.equals(this.dismissed) ? false : true;
        }
        return z;
    }

    public synchronized void dismiss() {
        this.dismissed = this.active;
        this.generation++;
    }

    public synchronized long ticket() {
        return this.generation;
    }

    public synchronized boolean update(boolean z, String str) {
        if (!z || str == null) {
            str = "";
        }
        if (this.active.equals(str)) {
            return false;
        }
        this.active = str;
        this.generation++;
        return true;
    }
}
