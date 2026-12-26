package org.efootballrevival.runtimeprobe;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
public final class MlMarketTrigger {
    private MlMarketTrigger() {
    }

    public static String command(String str) {
        if (str == null) {
            return "";
        }
        String str2 = str.split("[?#]", 2)[0];
        String substring = str2.substring(str2.lastIndexOf(47) + 1);
        if (substring.endsWith(".php")) {
            substring = substring.substring(0, substring.length() - 4);
        }
        return substring.startsWith("gate_") ? substring.substring(5) : substring;
    }

    public static boolean opensMarket(String str) {
        String command = command(str);
        return "CMD_GET_ML_EVENT_MARKET_STANDARD_PLAYERLIST".equals(command) || "CMD_GET_ML_EVENT_MARKET_FREE_PLAYERLIST".equals(command) || "CMD_GET_ML_EVENT_MARKET_STANDARD_COACHLIST".equals(command);
    }
}
