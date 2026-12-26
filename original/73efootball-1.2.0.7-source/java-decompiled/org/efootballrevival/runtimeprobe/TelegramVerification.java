package org.efootballrevival.runtimeprobe;

import java.util.Locale;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
public final class TelegramVerification {

    public static final class JoinFlow {
        private boolean left;
        private boolean opened;
        private boolean returned;

        public boolean canConfirm() {
            return this.returned;
        }

        public void opened() {
            this.opened = true;
        }

        public void pause() {
            if (this.opened) {
                this.left = true;
            }
        }

        public void reset() {
            this.returned = false;
            this.left = false;
            this.opened = false;
        }

        public void resume() {
            if (this.opened && this.left) {
                this.returned = true;
            }
        }
    }

    private TelegramVerification() {
    }

    public static boolean needsVerification(boolean z, String str, String str2, String str3) {
        return z && !"zh".equalsIgnoreCase(str) && (str2.isEmpty() || !str2.equals(str3));
    }

    public static String versionKey(String str, long j, String str2, long j2) {
        return String.format(Locale.ROOT, "%s/%d/%s/%d", str, Long.valueOf(j), str2, Long.valueOf(j2));
    }
}
