package org.efootballrevival.runtimeprobe;

import java.util.ArrayList;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
public final class UiStrings {
    private static final State ENGLISH;
    private static final List<Template> TEMPLATES;
    private static final Map<String, String> WORDS;
    private static volatile State state;

    private static final class State {
        final String language;
        final List<Template> templates;
        final Map<String, String> words;

        State(String str, Map<String, String> map, List<Template> list) {
            this.language = str;
            this.words = map;
            this.templates = list;
        }
    }

    static final class Template {
        final String output;
        final Pattern pattern;
        final boolean raw;

        Template(String str, String str2, boolean z) {
            this.pattern = Pattern.compile(str, 32);
            this.output = str2;
            this.raw = z;
        }
    }

    static {
        LinkedHashMap linkedHashMap = new LinkedHashMap();
        WORDS = linkedHashMap;
        ArrayList arrayList = new ArrayList();
        TEMPLATES = arrayList;
        state = new State("zh-CN", linkedHashMap, arrayList);
        ENGLISH = new State("en", linkedHashMap, arrayList);
        UiStringsData.fill(linkedHashMap);
        UiStringsData.templates(arrayList);
    }

    private UiStrings() {
    }

    private static boolean containsCjk(String str) {
        for (int i = 0; i < str.length(); i++) {
            char charAt = str.charAt(i);
            if (charAt >= 13312 && charAt <= 40959) {
                return true;
            }
        }
        return false;
    }

    public static String f(String str, Object... objArr) {
        return String.format(Locale.ROOT, t(str), objArr);
    }

    public static boolean isEnglish() {
        return "en".equals(state.language);
    }

    public static boolean isRtl() {
        return "fa-IR".equals(state.language);
    }

    public static String[] labels(String[] strArr) {
        String[] strArr2 = (String[]) strArr.clone();
        for (int i = 0; i < strArr2.length; i++) {
            strArr2[i] = t(strArr2[i]);
        }
        return strArr2;
    }

    public static String language() {
        return state.language;
    }

    public static String[] languageCodes() {
        return (String[]) UiLocaleData.CODES.clone();
    }

    public static String[] languageLabels() {
        return (String[]) UiLocaleData.LABELS.clone();
    }

    public static synchronized void setLanguage(String str) {
        synchronized (UiStrings.class) {
            if (!supports(str)) {
                str = "zh-CN";
            }
            if (str.equals(state.language)) {
                return;
            }
            if (!str.equals("en") && !str.equals("zh-CN")) {
                LinkedHashMap linkedHashMap = new LinkedHashMap();
                ArrayList arrayList = new ArrayList();
                UiLocaleData.fill(str, linkedHashMap, arrayList);
                state = new State(str, linkedHashMap, arrayList);
                return;
            }
            state = new State(str, WORDS, TEMPLATES);
        }
    }

    public static boolean supports(String str) {
        for (String str2 : UiLocaleData.CODES) {
            if (str2.equals(str)) {
                return true;
            }
        }
        return false;
    }

    public static String t(String str) {
        State state2 = state;
        return "zh-CN".equals(state2.language) ? str : translate(str, 0, state2);
    }

    private static String translate(String str, int i, State state2) {
        int i2;
        String translate;
        String str2;
        Template next;
        Matcher matcher;
        if (str != null && !str.isEmpty() && i <= 6) {
            String str3 = state2.words.get(str);
            if (str3 != null) {
                return str3;
            }
            Iterator<Template> it = state2.templates.iterator();
            do {
                i2 = 0;
                if (it.hasNext()) {
                    next = it.next();
                    matcher = next.pattern.matcher(str);
                } else {
                    if (!"en".equals(state2.language) && containsCjk(str) && (str2 = ENGLISH.words.get(str)) != null) {
                        return str2;
                    }
                    String[] strArr = {"\n", "  →  ", " / ", " · ", "、"};
                    for (int i3 = 0; i3 < 5; i3++) {
                        String str4 = strArr[i3];
                        if (str.contains(str4)) {
                            String[] split = str.split(Pattern.quote(str4), -1);
                            StringBuilder sb = new StringBuilder();
                            while (i2 < split.length) {
                                if (i2 > 0) {
                                    sb.append(str4.equals("、") ? ", " : str4);
                                }
                                sb.append(translate(split[i2], i + 1, state2));
                                i2++;
                            }
                            return sb.toString();
                        }
                    }
                    if (!"en".equals(state2.language) && containsCjk(str) && (translate = translate(str, i + 1, ENGLISH)) != null) {
                        return translate;
                    }
                }
            } while (!matcher.matches());
            int groupCount = matcher.groupCount();
            Object[] objArr = new Object[groupCount];
            while (i2 < groupCount) {
                objArr[i2] = next.raw ? matcher.group(i2 + 1) : translate(matcher.group(i2 + 1), i + 1, state2);
                i2++;
            }
            return String.format(Locale.ROOT, next.output, objArr);
        }
        return str;
    }
}
