package org.efootballrevival.runtimeprobe;

import android.app.Activity;
import android.content.res.AssetFileDescriptor;
import fi.iki.elonen.NanoHTTPD;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.RandomAccessFile;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
final class CardArtPack {
    private static final int MAX_BYTES = 3145728;
    private static final Map<String, Pack> packs = new HashMap();

    private static final class Pack {
        File file;
        Map<String, long[]> index;

        private Pack() {
        }
    }

    private CardArtPack() {
    }

    private static synchronized Pack load(Activity activity, String str) {
        File file;
        InputStream inputStream;
        synchronized (CardArtPack.class) {
            Map<String, Pack> map = packs;
            Pack pack = map.get(str);
            if (pack != null) {
                return pack;
            }
            Pack pack2 = new Pack();
            map.put(str, pack2);
            try {
                File externalFilesDir = activity.getExternalFilesDir(null);
                File[] fileArr = new File[2];
                if (externalFilesDir == null) {
                    file = null;
                } else {
                    file = new File(externalFilesDir, str + "-pack");
                }
                fileArr[0] = file;
                fileArr[1] = new File(activity.getFilesDir(), "efr/" + str);
                int i = 0;
                while (true) {
                    if (i >= 2) {
                        inputStream = null;
                        break;
                    }
                    File file2 = fileArr[i];
                    if (file2 != null) {
                        File file3 = new File(file2, "pack.bin");
                        File file4 = new File(file2, "index.json");
                        if (file3.isFile() && file4.isFile()) {
                            inputStream = new FileInputStream(file4);
                            pack2.file = file3;
                            break;
                        }
                    }
                    i++;
                }
                if (inputStream == null) {
                    inputStream = activity.getAssets().open(str + "/index.json");
                }
                JSONObject jSONObject = new JSONObject(new String(readAll(inputStream), StandardCharsets.UTF_8));
                HashMap hashMap = new HashMap();
                Iterator<String> keys = jSONObject.keys();
                while (keys.hasNext()) {
                    String next = keys.next();
                    JSONArray optJSONArray = jSONObject.optJSONArray(next);
                    if (optJSONArray != null && optJSONArray.length() == 2 && next.matches("[0-9]{1,20}")) {
                        long optLong = optJSONArray.optLong(0, -1L);
                        long optLong2 = optJSONArray.optLong(1, -1L);
                        if (optLong >= 0 && optLong2 > 0 && optLong2 <= 3145728) {
                            hashMap.put(next, new long[]{optLong, optLong2});
                        }
                    }
                }
                pack2.index = hashMap;
            } catch (Exception unused) {
                pack2.index = null;
                pack2.file = null;
                packs.remove(str);
            }
            return pack2;
        }
    }

    static byte[] read(Activity activity, String str, String str2) {
        Pack load = load(activity, str);
        Map<String, long[]> map = load.index;
        long[] jArr = map == null ? null : map.get(str2);
        if (jArr == null) {
            return null;
        }
        int i = (int) jArr[1];
        byte[] bArr = new byte[i];
        try {
            int i2 = 0;
            if (load.file != null) {
                RandomAccessFile randomAccessFile = new RandomAccessFile(load.file, "r");
                try {
                    if (jArr[0] + jArr[1] > randomAccessFile.length()) {
                        randomAccessFile.close();
                        return null;
                    }
                    randomAccessFile.seek(jArr[0]);
                    randomAccessFile.readFully(bArr);
                    randomAccessFile.close();
                } catch (Throwable th) {
                    try {
                        randomAccessFile.close();
                    } catch (Throwable th2) {
                        th.addSuppressed(th2);
                    }
                    throw th;
                }
            } else {
                AssetFileDescriptor openFd = activity.getAssets().openFd(str + "/pack.bin");
                try {
                    FileInputStream fileInputStream = new FileInputStream(openFd.getFileDescriptor());
                    try {
                        if (jArr[0] + jArr[1] > openFd.getLength()) {
                            fileInputStream.close();
                            if (openFd != null) {
                                openFd.close();
                            }
                            return null;
                        }
                        fileInputStream.getChannel().position(openFd.getStartOffset() + jArr[0]);
                        while (i2 < i) {
                            int read = fileInputStream.read(bArr, i2, i - i2);
                            if (read < 0) {
                                fileInputStream.close();
                                if (openFd != null) {
                                    openFd.close();
                                }
                                return null;
                            }
                            i2 += read;
                        }
                        fileInputStream.close();
                        if (openFd != null) {
                            openFd.close();
                        }
                    } finally {
                    }
                } catch (Throwable th3) {
                    if (openFd != null) {
                        try {
                            openFd.close();
                        } catch (Throwable th4) {
                            th3.addSuppressed(th4);
                        }
                    }
                    throw th3;
                }
            }
            return bArr;
        } catch (IOException | RuntimeException unused) {
            return null;
        }
    }

    private static byte[] readAll(InputStream inputStream) throws IOException {
        try {
            ByteArrayOutputStream byteArrayOutputStream = new ByteArrayOutputStream();
            try {
                byte[] bArr = new byte[NanoHTTPD.HTTPSession.BUFSIZE];
                while (true) {
                    int read = inputStream.read(bArr);
                    if (read <= 0) {
                        break;
                    }
                    byteArrayOutputStream.write(bArr, 0, read);
                }
                byte[] byteArray = byteArrayOutputStream.toByteArray();
                byteArrayOutputStream.close();
                if (inputStream != null) {
                    inputStream.close();
                }
                return byteArray;
            } finally {
            }
        } catch (Throwable th) {
            if (inputStream != null) {
                try {
                    inputStream.close();
                } catch (Throwable th2) {
                    th.addSuppressed(th2);
                }
            }
            throw th;
        }
    }

    static synchronized void reset() {
        synchronized (CardArtPack.class) {
            packs.clear();
        }
    }
}
