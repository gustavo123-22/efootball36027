package org.efootballrevival.runtimeprobe;

import fi.iki.elonen.NanoHTTPD;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Locale;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
final class CardDesignerAssets {
    static final String PREFIX = "/assets/diy-local/";
    private final Decoder decoder;
    private final File root;

    interface Decoder {
        byte[] decode(String str) throws IOException;
    }

    CardDesignerAssets(File file, Decoder decoder) {
        this.root = new File(file, "image-blobs");
        this.decoder = decoder;
    }

    private static MessageDigest algorithm() {
        try {
            return MessageDigest.getInstance("SHA-256");
        } catch (NoSuchAlgorithmException e) {
            throw new AssertionError(e);
        }
    }

    private static String digest(byte[] bArr) {
        return hex(algorithm().digest(bArr));
    }

    private static String hex(byte[] bArr) {
        StringBuilder sb = new StringBuilder();
        for (byte b : bArr) {
            sb.append(String.format(Locale.ROOT, "%02x", Integer.valueOf(b & 255)));
        }
        return sb.toString();
    }

    private static String unescape(String str) throws IOException {
        int i;
        StringBuilder sb = new StringBuilder();
        int i2 = 0;
        while (i2 < str.length()) {
            char charAt = str.charAt(i2);
            if (charAt != '\\') {
                sb.append(charAt);
            } else {
                i2++;
                if (i2 == str.length()) {
                    throw new IOException("图片转义错误");
                }
                char charAt2 = str.charAt(i2);
                if (charAt2 == '/' || charAt2 == '\\' || charAt2 == '\"') {
                    sb.append(charAt2);
                } else {
                    if (charAt2 != 'u' || (i = i2 + 4) >= str.length()) {
                        throw new IOException("图片转义错误");
                    }
                    try {
                        sb.append((char) Integer.parseInt(str.substring(i2 + 1, i2 + 5), 16));
                        i2 = i;
                    } catch (NumberFormatException e) {
                        throw new IOException(e);
                    }
                }
            }
            i2++;
        }
        return sb.toString();
    }

    /* JADX WARN: Code restructure failed: missing block: B:22:0x0070, code lost:
    
        if (r9 == false) goto L80;
     */
    /* JADX WARN: Code restructure failed: missing block: B:23:0x0072, code lost:
    
        r4 = r4.toString();
     */
    /* JADX WARN: Code restructure failed: missing block: B:24:0x0078, code lost:
    
        if (r3 != 58) goto L45;
     */
    /* JADX WARN: Code restructure failed: missing block: B:26:0x0080, code lost:
    
        if ("asset".equals(r2) != false) goto L40;
     */
    /* JADX WARN: Code restructure failed: missing block: B:28:0x0088, code lost:
    
        if ("src".equals(r2) != false) goto L40;
     */
    /* JADX WARN: Code restructure failed: missing block: B:30:0x0090, code lost:
    
        if ("screenshot".equals(r2) == false) goto L45;
     */
    /* JADX WARN: Code restructure failed: missing block: B:32:0x0098, code lost:
    
        if (r4.startsWith("data:image/") != false) goto L44;
     */
    /* JADX WARN: Code restructure failed: missing block: B:34:0x00a0, code lost:
    
        if (r4.startsWith("data:image\\/") == false) goto L45;
     */
    /* JADX WARN: Code restructure failed: missing block: B:35:0x00a2, code lost:
    
        r2 = store(unescape(r4));
     */
    /* JADX WARN: Code restructure failed: missing block: B:36:0x00ac, code lost:
    
        r1.write(34);
        r1.write(r2);
        r1.write(34);
        r2 = r4;
        r3 = 34;
     */
    /* JADX WARN: Code restructure failed: missing block: B:39:0x00ab, code lost:
    
        r2 = r4;
     */
    /* JADX WARN: Code restructure failed: missing block: B:42:0x00c0, code lost:
    
        throw new java.io.IOException("工程字符串不完整");
     */
    /*
        Code decompiled incorrectly, please refer to instructions dump.
        To view partially-correct add '--show-bad-code' argument
    */
    java.io.File compact(java.io.InputStream r13, java.io.File r14) throws java.io.IOException {
        /*
            Method dump skipped, instructions count: 227
            To view this dump add '--comments-level debug' option
        */
        throw new UnsupportedOperationException("Method not decompiled: org.efootballrevival.runtimeprobe.CardDesignerAssets.compact(java.io.InputStream, java.io.File):java.io.File");
    }

    InputStream open(String str) throws IOException {
        if (str.matches("[a-f0-9]{64}\\.(png|jpg|webp|gif)")) {
            return new FileInputStream(new File(this.root, str));
        }
        throw new IOException("素材路径错误");
    }

    synchronized String store(String str) throws IOException {
        String str2;
        String str3;
        int indexOf = str.indexOf(44);
        if (indexOf < 0 || indexOf > 40 || str.length() > 12582912) {
            throw new IOException("单张图片过大或格式错误");
        }
        String substring = str.substring(0, indexOf);
        if (substring.equals("data:image/png;base64")) {
            str2 = "png";
        } else if (substring.equals("data:image/jpeg;base64")) {
            str2 = "jpg";
        } else if (substring.equals("data:image/webp;base64")) {
            str2 = "webp";
        } else {
            if (!substring.equals("data:image/gif;base64")) {
                throw new IOException("图片格式不受支持");
            }
            str2 = "gif";
        }
        byte[] decode = this.decoder.decode(str.substring(indexOf + 1));
        if (decode.length == 0 || decode.length > 8388608) {
            throw new IOException("单张图片超过8MB");
        }
        str3 = digest(decode) + "." + str2;
        if (!this.root.isDirectory() && !this.root.mkdirs()) {
            throw new IOException("素材目录创建失败");
        }
        File file = new File(this.root, str3);
        if (file.exists()) {
            FileInputStream fileInputStream = new FileInputStream(file);
            try {
                MessageDigest algorithm = algorithm();
                byte[] bArr = new byte[NanoHTTPD.HTTPSession.BUFSIZE];
                while (true) {
                    int read = fileInputStream.read(bArr);
                    if (read == -1) {
                        break;
                    }
                    algorithm.update(bArr, 0, read);
                }
                if (!hex(algorithm.digest()).equals(str3.substring(0, 64))) {
                    throw new IOException("已有素材校验失败，原工程保留");
                }
                fileInputStream.close();
            } finally {
            }
        } else {
            File createTempFile = File.createTempFile("image-", ".tmp", this.root);
            try {
                FileOutputStream fileOutputStream = new FileOutputStream(createTempFile);
                try {
                    fileOutputStream.write(decode);
                    fileOutputStream.getFD().sync();
                    fileOutputStream.close();
                    if (!createTempFile.renameTo(file)) {
                        throw new IOException("素材保存失败");
                    }
                } finally {
                }
            } finally {
                createTempFile.delete();
            }
        }
        return PREFIX + str3;
    }
}
