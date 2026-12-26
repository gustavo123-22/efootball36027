package org.efootballrevival.runtimeprobe;

import android.content.Context;
import android.util.AtomicFile;
import fi.iki.elonen.NanoHTTPD;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Iterator;
import java.util.Locale;
import org.json.JSONObject;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
public final class FaceConversionAssets {
    private static final String ASSET = "face-conversion/";
    private static final String SHA = "e42a3930db0cc7e62f0858b97b529dce9f8752e77483261502f866b918b927cd";

    private FaceConversionAssets() {
    }

    public static boolean available(Context context) {
        try {
            InputStream open = context.getAssets().open("face-conversion/manifest.json");
            try {
                boolean z = open.read() != -1;
                if (open != null) {
                    open.close();
                }
                return z;
            } finally {
            }
        } catch (IOException unused) {
            return false;
        }
    }

    private static String digest(File file) throws Exception {
        MessageDigest messageDigest = MessageDigest.getInstance("SHA-256");
        byte[] bArr = new byte[65536];
        FileInputStream fileInputStream = new FileInputStream(file);
        while (true) {
            try {
                int read = fileInputStream.read(bArr);
                if (read == -1) {
                    fileInputStream.close();
                    return hex(messageDigest.digest());
                }
                messageDigest.update(bArr, 0, read);
            } catch (Throwable th) {
                try {
                    fileInputStream.close();
                } catch (Throwable th2) {
                    th.addSuppressed(th2);
                }
                throw th;
            }
        }
    }

    public static synchronized void ensure(Context context) throws Exception {
        JSONObject jSONObject;
        File file;
        boolean z;
        synchronized (FaceConversionAssets.class) {
            InputStream open = context.getAssets().open("face-conversion/manifest.json");
            try {
                ByteArrayOutputStream byteArrayOutputStream = new ByteArrayOutputStream();
                try {
                    byte[] bArr = new byte[NanoHTTPD.HTTPSession.BUFSIZE];
                    do {
                        int read = open.read(bArr);
                        if (read != -1) {
                            byteArrayOutputStream.write(bArr, 0, read);
                        } else {
                            byte[] byteArray = byteArrayOutputStream.toByteArray();
                            byteArrayOutputStream.close();
                            if (open != null) {
                                open.close();
                            }
                            if (!SHA.equals(hex(MessageDigest.getInstance("SHA-256").digest(byteArray)))) {
                                throw new IOException("Face template manifest digest");
                            }
                            JSONObject jSONObject2 = new JSONObject(new String(byteArray, StandardCharsets.UTF_8)).getJSONObject("files");
                            File file2 = new File(context.getFilesDir().getCanonicalFile(), "embedded-gateway/face-template");
                            if (!file2.isDirectory() && !file2.mkdirs()) {
                                throw new IOException("Face template directory");
                            }
                            if (!file2.getCanonicalPath().equals(file2.getAbsolutePath())) {
                                throw new IOException("Face template link");
                            }
                            Iterator<String> keys = jSONObject2.keys();
                            long j = 0;
                            long j2 = 0;
                            while (keys.hasNext()) {
                                String next = keys.next();
                                if (!next.matches("packages/[A-Za-z0-9_]+\\.uasset|arrays/[A-Za-z0-9_]+\\.bin|native\\.json|registry\\.json|donor\\.uasset")) {
                                    throw new IOException("Face template path");
                                }
                                JSONObject jSONObject3 = jSONObject2.getJSONObject(next);
                                long j3 = jSONObject3.getLong("bytes");
                                j2 += j3;
                                if (j3 <= j || j3 > 33554432 || j2 > 67108864) {
                                    throw new IOException("Face template size");
                                }
                                File file3 = new File(file2, next);
                                if (!file3.getCanonicalPath().equals(file3.getAbsolutePath())) {
                                    throw new IOException("Face template file link");
                                }
                                if (file3.isFile() && file3.length() == j3 && jSONObject3.getString("sha256").equals(digest(file3))) {
                                    jSONObject = jSONObject2;
                                    file = file2;
                                    z = false;
                                } else {
                                    if (!file3.getParentFile().isDirectory() && !file3.getParentFile().mkdirs()) {
                                        throw new IOException("Face template subdirectory");
                                    }
                                    AtomicFile atomicFile = new AtomicFile(file3);
                                    FileOutputStream startWrite = atomicFile.startWrite();
                                    try {
                                        open = context.getAssets().open(ASSET + next);
                                        try {
                                            MessageDigest messageDigest = MessageDigest.getInstance("SHA-256");
                                            byte[] bArr2 = new byte[65536];
                                            long j4 = 0;
                                            while (true) {
                                                int read2 = open.read(bArr2);
                                                jSONObject = jSONObject2;
                                                if (read2 != -1) {
                                                    File file4 = file2;
                                                    j4 += read2;
                                                    if (j4 > j3) {
                                                        throw new IOException("Face template grew");
                                                    }
                                                    startWrite.write(bArr2, 0, read2);
                                                    messageDigest.update(bArr2, 0, read2);
                                                    file2 = file4;
                                                    jSONObject2 = jSONObject;
                                                } else {
                                                    file = file2;
                                                    z = false;
                                                    if (j4 != j3 || !jSONObject3.getString("sha256").equals(hex(messageDigest.digest()))) {
                                                        throw new IOException("Face template file digest");
                                                    }
                                                    atomicFile.finishWrite(startWrite);
                                                    if (open != null) {
                                                        open.close();
                                                    }
                                                }
                                            }
                                        } catch (Throwable th) {
                                            if (open != null) {
                                                try {
                                                    open.close();
                                                    throw th;
                                                } catch (Throwable th2) {
                                                    th.addSuppressed(th2);
                                                    throw th;
                                                }
                                            }
                                        }
                                    } catch (Exception e) {
                                        atomicFile.failWrite(startWrite);
                                        throw e;
                                    }
                                }
                                file2 = file;
                                jSONObject2 = jSONObject;
                                j = 0;
                            }
                            File file5 = new File(file2, "manifest.json");
                            if (!file5.getCanonicalPath().equals(file5.getAbsolutePath())) {
                                throw new IOException("Face template manifest link");
                            }
                            AtomicFile atomicFile2 = new AtomicFile(file5);
                            FileOutputStream startWrite2 = atomicFile2.startWrite();
                            try {
                                startWrite2.write(byteArray);
                                atomicFile2.finishWrite(startWrite2);
                            } catch (Exception e2) {
                                atomicFile2.failWrite(startWrite2);
                                throw e2;
                            }
                        }
                    } while (byteArrayOutputStream.size() <= 65536);
                    throw new IOException("Face template manifest size");
                } finally {
                }
            } finally {
                if (open == null) {
                    throw th;
                }
                try {
                    open.close();
                    throw th;
                } catch (Throwable th3) {
                    th.addSuppressed(th3);
                }
            }
        }
    }

    private static String hex(byte[] bArr) {
        StringBuilder sb = new StringBuilder();
        for (byte b : bArr) {
            sb.append(String.format(Locale.ROOT, "%02x", Integer.valueOf(b & 255)));
        }
        return sb.toString();
    }
}
