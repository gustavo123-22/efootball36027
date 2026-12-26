package org.efootballrevival.runtimeprobe;

import java.util.Locale;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
public final class EditorSearch {
    public static boolean catalogMatches(String str, String str2, int i, int i2, String str3, String str4) {
        if (i >= 0 && i != i2) {
            return false;
        }
        if (str3.isEmpty() || str3.equals(str4)) {
            return matches(str, str2, 0, false, false, false);
        }
        return false;
    }

    public static boolean matches(String str, String str2, int i, boolean z, boolean z2, boolean z3) {
        if ((i == 1 && !z) || ((i == 2 && !z2) || ((i == 3 && !z3) || (i == 4 && (z2 || z3))))) {
            return false;
        }
        String lowerCase = str2.toLowerCase(Locale.ROOT);
        String lowerCase2 = str.trim().toLowerCase(Locale.ROOT);
        if (lowerCase2.isEmpty()) {
            return true;
        }
        for (String str3 : lowerCase2.split("\\s+")) {
            if (!lowerCase.contains(str3)) {
                return false;
            }
        }
        return true;
    }
}
