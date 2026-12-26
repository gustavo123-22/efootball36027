package org.efootballrevival.runtimeprobe;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.text.Normalizer;
import java.util.HashMap;
import java.util.Locale;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
public final class AntiScamPolicy {
    private static final int MAX_BYTES = 1024;
    private static final String SALT = "73efootball-antiscam-v1";

    public enum Mode {
        NONE,
        SIMPLE,
        FULL
    }

    public static final class PassRecord {
        public final int epoch;
        public final long fullAt;
        public final long fullCode;
        public final long noticeCode;

        public PassRecord(int i, long j, long j2, long j3) {
            this.epoch = i;
            this.fullAt = j;
            this.fullCode = j2;
            this.noticeCode = j3;
        }
    }

    private AntiScamPolicy() {
    }

    public static PassRecord afterFull(int i, long j, long j2) {
        long max = Math.max(j2, 0L);
        return new PassRecord(i, j, max, max);
    }

    public static PassRecord afterSimple(PassRecord passRecord, long j) {
        return new PassRecord(passRecord.epoch, passRecord.fullAt, passRecord.fullCode, Math.max(passRecord.noticeCode, j));
    }

    public static boolean answerMatches(String str, String str2) {
        if (str == null || str2 == null) {
            return false;
        }
        String canon = canon(str);
        String canon2 = canon(str2);
        return !canon2.isEmpty() && canon.equals(canon2);
    }

    public static boolean applies(String str) {
        return "zh".equalsIgnoreCase(str);
    }

    private static String canon(String str) {
        return Normalizer.normalize(str, Normalizer.Form.NFKC).toLowerCase(Locale.ROOT).replaceAll("[\\s\\u200b\\u200c\\u200d\\ufeff]+", "").replaceAll("[。.!！,，;；]+$", "");
    }

    public static Mode decide(PassRecord passRecord, int i, long j) {
        if (passRecord == null || passRecord.epoch < i) {
            return Mode.FULL;
        }
        if (j >= 0 && j > passRecord.noticeCode) {
            return Mode.SIMPLE;
        }
        return Mode.NONE;
    }

    public static PassRecord parse(byte[] bArr) {
        if (bArr == null || bArr.length == 0 || bArr.length > 1024) {
            return null;
        }
        try {
            String[] split = new String(bArr, StandardCharsets.UTF_8).split("\n");
            if (split.length >= 6 && "v1".equals(split[0])) {
                HashMap hashMap = new HashMap();
                for (int i = 1; i < split.length; i++) {
                    int indexOf = split[i].indexOf(61);
                    if (indexOf <= 0) {
                        if (!split[i].isEmpty()) {
                            return null;
                        }
                    } else if (hashMap.put(split[i].substring(0, indexOf), split[i].substring(indexOf + 1)) != null) {
                        return null;
                    }
                }
                long parseLong = Long.parseLong((String) hashMap.get("epoch"));
                long parseLong2 = Long.parseLong((String) hashMap.get("fullAt"));
                long parseLong3 = Long.parseLong((String) hashMap.get("fullCode"));
                long parseLong4 = Long.parseLong((String) hashMap.get("noticeCode"));
                if (parseLong >= 0 && parseLong <= 2147483647L && parseLong2 >= 0 && parseLong3 >= 0 && parseLong4 >= parseLong3) {
                    PassRecord passRecord = new PassRecord((int) parseLong, parseLong2, parseLong3, parseLong4);
                    if (sig(passRecord).equals(hashMap.get("sig"))) {
                        return passRecord;
                    }
                    return null;
                }
                return null;
            }
            return null;
        } catch (RuntimeException unused) {
            return null;
        }
    }

    public static String serialize(PassRecord passRecord) {
        return ("v1\nepoch=" + passRecord.epoch + "\nfullAt=" + passRecord.fullAt + "\nfullCode=" + passRecord.fullCode + "\nnoticeCode=" + passRecord.noticeCode + "\n") + "sig=" + sig(passRecord) + "\n";
    }

    private static String sig(PassRecord passRecord) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(("73efootball-antiscam-v1|" + passRecord.epoch + "|" + passRecord.fullAt + "|" + passRecord.fullCode + "|" + passRecord.noticeCode).getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            int length = digest.length;
            for (int i = 0; i < length; i++) {
                sb.append(String.format(Locale.ROOT, "%02x", Byte.valueOf(digest[i])));
            }
            return sb.toString();
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
