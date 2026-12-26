package org.efootballrevival.runtimeprobe;

import java.io.BufferedInputStream;
import java.io.DataInputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.RandomAccessFile;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import org.efootballrevival.runtimeprobe.ResourceInstaller;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
public final class ApkDelta {

    public static final class Header {
        public final long newBytes;
        public final String newSha256;
        public final long oldBytes;

        Header(long j, long j2, String str) {
            this.oldBytes = j;
            this.newBytes = j2;
            this.newSha256 = str;
        }
    }

    private ApkDelta() {
    }

    public static Header apply(File file, InputStream inputStream, OutputStream outputStream, ResourceInstaller.Progress progress) throws IOException {
        long readLong;
        DataInputStream dataInputStream = new DataInputStream(new BufferedInputStream(inputStream, 65536));
        Header readHeader = readHeader(dataInputStream);
        MessageDigest digest = ResourceInstaller.digest();
        byte[] bArr = new byte[1048576];
        RandomAccessFile randomAccessFile = new RandomAccessFile(file, "r");
        try {
            if (randomAccessFile.length() != readHeader.oldBytes) {
                throw new IOException("APK_PATCH_BASE_MISMATCH installed " + randomAccessFile.length() + " expected " + readHeader.oldBytes);
            }
            long j = 0;
            long j2 = 0;
            while (true) {
                int read = dataInputStream.read();
                if (read == 69) {
                    randomAccessFile.close();
                    if (j2 == readHeader.newBytes && ResourceInstaller.hex(digest.digest()).equals(readHeader.newSha256)) {
                        return readHeader;
                    }
                    throw new IOException("APK_PATCH_RESULT_MISMATCH");
                }
                if (read == 67) {
                    long readLong2 = dataInputStream.readLong();
                    readLong = dataInputStream.readLong();
                    if (readLong2 < j || readLong < j || readLong2 + readLong > randomAccessFile.length()) {
                        break;
                    }
                    randomAccessFile.seek(readLong2);
                    long j3 = readLong;
                    while (j3 > j) {
                        int read2 = randomAccessFile.read(bArr, 0, (int) Math.min(1048576, j3));
                        if (read2 < 0) {
                            throw new IOException("APK_PATCH_BASE_MISMATCH short read");
                        }
                        outputStream.write(bArr, 0, read2);
                        digest.update(bArr, 0, read2);
                        j3 -= read2;
                        j = 0;
                    }
                } else {
                    if (read != 68) {
                        throw new IOException("APK_PATCH_INVALID op " + read);
                    }
                    readLong = dataInputStream.readLong();
                    if (readLong < 0) {
                        throw new IOException("APK_PATCH_INVALID data length");
                    }
                    long j4 = readLong;
                    for (long j5 = 0; j4 > j5; j5 = 0) {
                        int read3 = dataInputStream.read(bArr, 0, (int) Math.min(1048576, j4));
                        if (read3 < 0) {
                            throw new IOException("APK_PATCH_INVALID truncated");
                        }
                        outputStream.write(bArr, 0, read3);
                        digest.update(bArr, 0, read3);
                        j4 -= read3;
                    }
                }
                j2 += readLong;
                if (j2 > readHeader.newBytes) {
                    throw new IOException("APK_PATCH_INVALID oversize");
                }
                progress.update("rebuild", j2, readHeader.newBytes);
                j = 0;
            }
            throw new IOException("APK_PATCH_INVALID copy range");
        } catch (Throwable th) {
            try {
                randomAccessFile.close();
                throw th;
            } catch (Throwable th2) {
                th.addSuppressed(th2);
                throw th;
            }
        }
    }

    private static long field(String str, String str2) throws IOException {
        try {
            return Long.parseLong(raw(str, str2).trim());
        } catch (NumberFormatException unused) {
            throw new IOException("APK_PATCH_INVALID " + str2);
        }
    }

    private static String raw(String str, String str2) throws IOException {
        int indexOf = str.indexOf("\"" + str2 + "\"");
        if (indexOf < 0) {
            throw new IOException("APK_PATCH_INVALID missing " + str2);
        }
        int indexOf2 = str.indexOf(58, indexOf);
        int i = indexOf2;
        while (i < str.length() && str.charAt(i) != ',' && str.charAt(i) != '}') {
            i++;
        }
        return str.substring(indexOf2 + 1, i);
    }

    static Header readHeader(DataInputStream dataInputStream) throws IOException {
        byte[] bArr = new byte[10];
        dataInputStream.readFully(bArr);
        if (!new String(bArr, StandardCharsets.US_ASCII).equals("EFRDELTA1\n")) {
            throw new IOException("APK_PATCH_INVALID magic");
        }
        int readInt = dataInputStream.readInt();
        if (readInt <= 0 || readInt > 65536) {
            throw new IOException("APK_PATCH_INVALID header");
        }
        byte[] bArr2 = new byte[readInt];
        dataInputStream.readFully(bArr2);
        String str = new String(bArr2, StandardCharsets.UTF_8);
        return new Header(field(str, "oldBytes"), field(str, "newBytes"), text(str, "newSha256"));
    }

    private static String text(String str, String str2) throws IOException {
        String trim = raw(str, str2).trim();
        if (trim.length() == 66 && trim.charAt(0) == '\"' && trim.substring(1, 65).matches("[0-9a-f]{64}")) {
            return trim.substring(1, 65);
        }
        throw new IOException("APK_PATCH_INVALID " + str2);
    }
}
