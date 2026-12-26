package org.efootballrevival.runtimeprobe;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
final class GatewayReleaseCheck {
    static final int FSYNC_LIMIT = 256;
    static final String HASHED = "custom-resources/legends-v10/dt870_mobile_and.cpk";
    static final String LEGENDS_PREFIX = "custom-resources/legends-v10/";
    static final String RECORD = "installed-files.tsv";
    private static final String RECORD_HEADER = "EFR-GATEWAY-FILES-1";
    static final String SAVE = "outputs/efootball/local-club.sqlite3";

    static final class Entry {
        final long bytes;
        final String path;
        final String sha256;

        Entry(String str, long j, String str2) {
            this.path = str;
            this.bytes = j;
            this.sha256 = str2;
        }
    }

    static final class SyncResult {
        int copied;
        long copiedBytes;
        int hashed;
        int skipped;

        SyncResult() {
        }

        public String toString() {
            return "kept=" + this.skipped + " verified=" + this.hashed + " copied=" + this.copied + " bytes=" + this.copiedBytes;
        }
    }

    private GatewayReleaseCheck() {
    }

    private static File inside(File file, String str, String str2) throws IOException {
        File file2 = new File(file, str);
        if (file2.getCanonicalPath().startsWith(file.getPath() + File.separator)) {
            return file2;
        }
        throw new IOException(str2);
    }

    /* JADX WARN: Removed duplicated region for block: B:22:0x0078  */
    /*
        Code decompiled incorrectly, please refer to instructions dump.
        To view partially-correct add '--show-bad-code' argument
    */
    private static boolean install(java.io.File r9, java.io.File r10, boolean r11) throws java.io.IOException {
        /*
            Method dump skipped, instructions count: 244
            To view this dump add '--comments-level debug' option
        */
        throw new UnsupportedOperationException("Method not decompiled: org.efootballrevival.runtimeprobe.GatewayReleaseCheck.install(java.io.File, java.io.File, boolean):boolean");
    }

    private static Map<String, String[]> readRecord(File file) {
        HashMap hashMap = new HashMap();
        File file2 = new File(file, RECORD);
        if (file2.isFile() && file2.length() <= 8388608) {
            try {
                String[] split = new String(Files.readAllBytes(file2.toPath()), StandardCharsets.UTF_8).split("\n");
                if (!split[0].equals(RECORD_HEADER)) {
                    return hashMap;
                }
                for (int i = 1; i < split.length; i++) {
                    String[] split2 = split[i].split("\t", 4);
                    if (split2.length == 4) {
                        hashMap.put(split2[3], split2);
                    }
                }
            } catch (IOException | RuntimeException unused) {
                hashMap.clear();
            }
        }
        return hashMap;
    }

    static String recopyReason(File file, List<Entry> list, String str, String str2, File file2) throws IOException {
        if (!str2.equals(str)) {
            return "marker differs";
        }
        for (Entry entry : list) {
            if (entry.path.startsWith(LEGENDS_PREFIX) && entry.bytes >= 0) {
                File file3 = new File(file, entry.path);
                if (!file3.isFile()) {
                    return "missing " + entry.path;
                }
                if (file3.length() != entry.bytes) {
                    return "size differs " + entry.path;
                }
                if (entry.path.equals(HASHED) && !sameContent(file3, entry, file2)) {
                    return "content differs " + entry.path;
                }
            }
        }
        return null;
    }

    static void requireDownloadedLegends(File file, List<Entry> list) throws IOException {
        for (Entry entry : list) {
            if (entry.path.equals(HASHED)) {
                File file2 = new File(file, entry.path);
                if (!file2.isFile()) {
                    throw new IOException("RESOURCES_REQUIRED gateway file missing: " + file2.getName());
                }
                if (entry.bytes >= 0 && file2.length() != entry.bytes) {
                    throw new IOException("RESOURCES_REQUIRED downloaded gateway file outdated: " + file2.getName());
                }
                if (entry.sha256 != null && !entry.sha256.equalsIgnoreCase(sha256(file2))) {
                    throw new IOException("RESOURCES_REQUIRED downloaded gateway file outdated: " + file2.getName());
                }
            }
        }
    }

    static void requireInstalledLegends(File file, List<Entry> list) throws IOException {
        for (Entry entry : list) {
            if (entry.path.equals(HASHED) && entry.sha256 != null && !entry.sha256.equalsIgnoreCase(sha256(new File(file, entry.path)))) {
                throw new IOException("asset content differs after copy: " + entry.path);
            }
        }
    }

    private static void row(StringBuilder sb, Entry entry, File file) {
        sb.append(entry.sha256.toLowerCase(Locale.ROOT));
        sb.append('\t');
        sb.append(entry.bytes);
        sb.append('\t');
        sb.append(file.lastModified());
        sb.append('\t');
        sb.append(entry.path);
        sb.append('\n');
    }

    private static boolean sameContent(File file, Entry entry, File file2) throws IOException {
        if (entry.sha256 != null) {
            return entry.sha256.equalsIgnoreCase(sha256(file));
        }
        if (file2 == null) {
            return true;
        }
        File file3 = new File(file2, entry.path);
        if (file3.isFile() && file3.length() == file.length()) {
            return sha256(file).equals(sha256(file3));
        }
        return true;
    }

    static String sha256(File file) throws IOException {
        try {
            FileInputStream fileInputStream = new FileInputStream(file);
            try {
                MessageDigest messageDigest = MessageDigest.getInstance("SHA-256");
                byte[] bArr = new byte[65536];
                while (true) {
                    int read = fileInputStream.read(bArr);
                    if (read == -1) {
                        String hex = ResourceInstaller.hex(messageDigest.digest());
                        fileInputStream.close();
                        return hex;
                    }
                    messageDigest.update(bArr, 0, read);
                }
            } finally {
            }
        } catch (NoSuchAlgorithmException e) {
            throw new IOException(e);
        }
    }

    private static boolean sidecar(File file) {
        String name = file.getName();
        if (name.endsWith(".sqlite3") || name.endsWith(".db")) {
            if (!new File(file.getPath() + "-wal").exists()) {
                if (new File(file.getPath() + "-journal").exists()) {
                }
            }
            return true;
        }
        return false;
    }

    /* JADX WARN: Removed duplicated region for block: B:39:0x0107  */
    /* JADX WARN: Removed duplicated region for block: B:43:0x0118  */
    /*
        Code decompiled incorrectly, please refer to instructions dump.
        To view partially-correct add '--show-bad-code' argument
    */
    static org.efootballrevival.runtimeprobe.GatewayReleaseCheck.SyncResult sync(java.io.File r21, java.util.List<org.efootballrevival.runtimeprobe.GatewayReleaseCheck.Entry> r22, java.io.File r23, boolean r24, org.efootballrevival.runtimeprobe.ResourceInstaller.Progress r25) throws java.io.IOException {
        /*
            Method dump skipped, instructions count: 472
            To view this dump add '--comments-level debug' option
        */
        throw new UnsupportedOperationException("Method not decompiled: org.efootballrevival.runtimeprobe.GatewayReleaseCheck.sync(java.io.File, java.util.List, java.io.File, boolean, org.efootballrevival.runtimeprobe.ResourceInstaller$Progress):org.efootballrevival.runtimeprobe.GatewayReleaseCheck$SyncResult");
    }

    private static void writeRecord(File file, StringBuilder sb) {
        File file2 = new File(file, "installed-files.tsv.part");
        File file3 = new File(file, RECORD);
        try {
            FileOutputStream fileOutputStream = new FileOutputStream(file2);
            try {
                fileOutputStream.write(sb.toString().getBytes(StandardCharsets.UTF_8));
                fileOutputStream.getFD().sync();
                fileOutputStream.close();
                Files.move(file2.toPath(), file3.toPath(), StandardCopyOption.ATOMIC_MOVE);
            } finally {
            }
        } catch (IOException unused) {
            file2.delete();
            file3.delete();
        }
    }
}
