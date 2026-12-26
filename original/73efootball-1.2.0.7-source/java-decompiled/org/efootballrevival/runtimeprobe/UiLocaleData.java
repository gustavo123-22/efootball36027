package org.efootballrevival.runtimeprobe;

import java.util.List;
import java.util.Map;
import org.efootballrevival.runtimeprobe.UiStrings;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
final class UiLocaleData {
    static final String[] CODES = {"zh-CN", "en", "id-ID", "pt-BR", "es-ES", "vi-VN", "ms-MY", "hi-IN", "es-MX", "tr-TR", "fa-IR"};
    static final String[] LABELS = {"简体中文", "English", "Bahasa Indonesia", "Português (Brasil)", "Español (España)", "Tiếng Việt", "Bahasa Melayu", "हिन्दी", "Español (México)", "Türkçe", "فارسی"};

    UiLocaleData() {
    }

    static void fill(String str, Map<String, String> map, List<UiStrings.Template> list) {
        str.hashCode();
        switch (str) {
            case "es-ES":
                UiLocaleesES.fill(map, list);
                return;
            case "es-MX":
                UiLocaleesMX.fill(map, list);
                return;
            case "fa-IR":
                UiLocalefaIR.fill(map, list);
                return;
            case "hi-IN":
                UiLocalehiIN.fill(map, list);
                return;
            case "id-ID":
                UiLocaleidID.fill(map, list);
                return;
            case "ms-MY":
                UiLocalemsMY.fill(map, list);
                return;
            case "pt-BR":
                UiLocaleptBR.fill(map, list);
                return;
            case "tr-TR":
                UiLocaletrTR.fill(map, list);
                return;
            case "vi-VN":
                UiLocaleviVN.fill(map, list);
                return;
            default:
                throw new IllegalArgumentException("Unsupported locale: " + str);
        }
    }
}
