package org.efootballrevival.runtimeprobe;

import java.io.DataInput;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
final class ResourceDelta {
    private static final byte[] MAGIC = "EFRD1\n".getBytes(StandardCharsets.US_ASCII);

    private ResourceDelta() {
    }

    /* JADX WARN: Code restructure failed: missing block: B:100:0x013c, code lost:
    
        r0 = th;
     */
    /* JADX WARN: Code restructure failed: missing block: B:101:0x014d, code lost:
    
        r1 = r0;
     */
    /* JADX WARN: Code restructure failed: missing block: B:103:0x014e, code lost:
    
        r13.close();
     */
    /* JADX WARN: Code restructure failed: missing block: B:105:?, code lost:
    
        throw r1;
     */
    /* JADX WARN: Code restructure failed: missing block: B:106:0x0152, code lost:
    
        r0 = move-exception;
     */
    /* JADX WARN: Code restructure failed: missing block: B:108:0x0154, code lost:
    
        r1.addSuppressed(r0);
     */
    /* JADX WARN: Code restructure failed: missing block: B:109:0x0157, code lost:
    
        throw r1;
     */
    /* JADX WARN: Code restructure failed: missing block: B:111:0x014a, code lost:
    
        r0 = th;
     */
    /* JADX WARN: Code restructure failed: missing block: B:112:0x014b, code lost:
    
        r17 = r1;
     */
    /* JADX WARN: Code restructure failed: missing block: B:114:0x0161, code lost:
    
        throw new java.io.IOException("old file size differs from the patch");
     */
    /* JADX WARN: Code restructure failed: missing block: B:116:0x016b, code lost:
    
        throw new java.io.IOException("patch sizes");
     */
    /* JADX WARN: Code restructure failed: missing block: B:117:0x016c, code lost:
    
        r0 = th;
     */
    /* JADX WARN: Code restructure failed: missing block: B:118:0x0171, code lost:
    
        r1 = r0;
     */
    /* JADX WARN: Code restructure failed: missing block: B:120:0x0172, code lost:
    
        r17.close();
     */
    /* JADX WARN: Code restructure failed: missing block: B:122:?, code lost:
    
        throw r1;
     */
    /* JADX WARN: Code restructure failed: missing block: B:123:0x0176, code lost:
    
        r0 = move-exception;
     */
    /* JADX WARN: Code restructure failed: missing block: B:125:0x0178, code lost:
    
        r1.addSuppressed(r0);
     */
    /* JADX WARN: Code restructure failed: missing block: B:126:0x017b, code lost:
    
        throw r1;
     */
    /* JADX WARN: Code restructure failed: missing block: B:15:0x002d, code lost:
    
        r3 = new java.io.DataInputStream(new java.util.zip.InflaterInputStream(r1, new java.util.zip.Inflater(true), 65536));
        r4 = le(r3);
        r7 = le(r3);
        r9 = 0;
     */
    /* JADX WARN: Code restructure failed: missing block: B:17:0x0049, code lost:
    
        if (r4 < 0) goto L88;
     */
    /* JADX WARN: Code restructure failed: missing block: B:19:0x004d, code lost:
    
        if (r7 < 0) goto L88;
     */
    /* JADX WARN: Code restructure failed: missing block: B:21:0x0055, code lost:
    
        if (r22.length() != r4) goto L86;
     */
    /* JADX WARN: Code restructure failed: missing block: B:22:0x0057, code lost:
    
        r2 = org.efootballrevival.runtimeprobe.ResourceInstaller.digest();
        r12 = new byte[1048576];
        r13 = new java.io.RandomAccessFile(r22, "r");
     */
    /* JADX WARN: Code restructure failed: missing block: B:24:0x0068, code lost:
    
        r14 = new java.io.FileOutputStream(r24);
     */
    /* JADX WARN: Code restructure failed: missing block: B:25:0x006f, code lost:
    
        r15 = 0;
     */
    /* JADX WARN: Code restructure failed: missing block: B:26:0x0070, code lost:
    
        r17 = (r15 > r7 ? 1 : (r15 == r7 ? 0 : -1));
     */
    /* JADX WARN: Code restructure failed: missing block: B:28:0x0072, code lost:
    
        if (r17 >= 0) goto L129;
     */
    /* JADX WARN: Code restructure failed: missing block: B:30:0x0074, code lost:
    
        r6 = r3.readUnsignedByte();
     */
    /* JADX WARN: Code restructure failed: missing block: B:31:0x0078, code lost:
    
        if (r6 != 0) goto L44;
     */
    /* JADX WARN: Code restructure failed: missing block: B:32:0x007a, code lost:
    
        r17 = r1;
     */
    /* JADX WARN: Code restructure failed: missing block: B:34:0x007c, code lost:
    
        r0 = le(r3);
        r18 = le(r3);
     */
    /* JADX WARN: Code restructure failed: missing block: B:35:0x0086, code lost:
    
        if (r0 < r9) goto L121;
     */
    /* JADX WARN: Code restructure failed: missing block: B:37:0x008a, code lost:
    
        if (r18 <= r9) goto L122;
     */
    /* JADX WARN: Code restructure failed: missing block: B:39:0x0090, code lost:
    
        if (r0 > (r4 - r18)) goto L123;
     */
    /* JADX WARN: Code restructure failed: missing block: B:41:0x0096, code lost:
    
        if (r18 > (r7 - r15)) goto L125;
     */
    /* JADX WARN: Code restructure failed: missing block: B:42:0x0098, code lost:
    
        r13.seek(r0);
        r0 = r18;
     */
    /* JADX WARN: Code restructure failed: missing block: B:44:0x009f, code lost:
    
        if (r0 <= r9) goto L132;
     */
    /* JADX WARN: Code restructure failed: missing block: B:45:0x00a1, code lost:
    
        r6 = r13.read(r12, 0, (int) java.lang.Math.min(1048576, r0));
     */
    /* JADX WARN: Code restructure failed: missing block: B:46:0x00ac, code lost:
    
        if (r6 < 0) goto L128;
     */
    /* JADX WARN: Code restructure failed: missing block: B:47:0x00ae, code lost:
    
        r14.write(r12, 0, r6);
        r2.update(r12, 0, r6);
        r0 = r0 - r6;
        r9 = 0;
     */
    /* JADX WARN: Code restructure failed: missing block: B:50:0x00c0, code lost:
    
        throw new java.io.IOException("old file shorter than the patch expects");
     */
    /* JADX WARN: Code restructure failed: missing block: B:52:0x00c1, code lost:
    
        r15 = r15 + r18;
        r20 = r4;
        r18 = 0;
     */
    /* JADX WARN: Code restructure failed: missing block: B:54:0x0104, code lost:
    
        r1 = r17;
        r9 = r18;
        r4 = r20;
     */
    /* JADX WARN: Code restructure failed: missing block: B:57:0x00cf, code lost:
    
        throw new java.io.IOException("copy out of range");
     */
    /* JADX WARN: Code restructure failed: missing block: B:61:0x013e, code lost:
    
        r0 = th;
     */
    /* JADX WARN: Code restructure failed: missing block: B:62:0x013f, code lost:
    
        r1 = r0;
     */
    /* JADX WARN: Code restructure failed: missing block: B:64:0x0140, code lost:
    
        r14.close();
     */
    /* JADX WARN: Code restructure failed: missing block: B:66:?, code lost:
    
        throw r1;
     */
    /* JADX WARN: Code restructure failed: missing block: B:67:0x0144, code lost:
    
        r0 = move-exception;
     */
    /* JADX WARN: Code restructure failed: missing block: B:69:0x0146, code lost:
    
        r1.addSuppressed(r0);
     */
    /* JADX WARN: Code restructure failed: missing block: B:70:0x0149, code lost:
    
        throw r1;
     */
    /* JADX WARN: Code restructure failed: missing block: B:71:0x00d0, code lost:
    
        r17 = r1;
     */
    /* JADX WARN: Code restructure failed: missing block: B:72:0x00d3, code lost:
    
        if (r6 != 1) goto L124;
     */
    /* JADX WARN: Code restructure failed: missing block: B:73:0x00d5, code lost:
    
        r9 = le(r3);
        r18 = 0;
     */
    /* JADX WARN: Code restructure failed: missing block: B:74:0x00dd, code lost:
    
        if (r9 <= 0) goto L126;
     */
    /* JADX WARN: Code restructure failed: missing block: B:76:0x00e3, code lost:
    
        if (r9 > (r7 - r15)) goto L127;
     */
    /* JADX WARN: Code restructure failed: missing block: B:77:0x00e5, code lost:
    
        r0 = r9;
     */
    /* JADX WARN: Code restructure failed: missing block: B:79:0x00e8, code lost:
    
        if (r0 <= 0) goto L133;
     */
    /* JADX WARN: Code restructure failed: missing block: B:80:0x00ea, code lost:
    
        r20 = r4;
        r4 = (int) java.lang.Math.min(1048576, r0);
        r3.readFully(r12, 0, r4);
        r14.write(r12, 0, r4);
        r2.update(r12, 0, r4);
        r0 = r0 - r4;
        r4 = r20;
     */
    /* JADX WARN: Code restructure failed: missing block: B:82:0x0101, code lost:
    
        r20 = r4;
        r15 = r15 + r9;
     */
    /* JADX WARN: Code restructure failed: missing block: B:86:0x0114, code lost:
    
        throw new java.io.IOException("literal out of range");
     */
    /* JADX WARN: Code restructure failed: missing block: B:90:0x011c, code lost:
    
        throw new java.io.IOException("bad patch op");
     */
    /* JADX WARN: Code restructure failed: missing block: B:92:0x011d, code lost:
    
        r0 = th;
     */
    /* JADX WARN: Code restructure failed: missing block: B:93:0x011e, code lost:
    
        r17 = r1;
     */
    /* JADX WARN: Code restructure failed: missing block: B:95:0x0121, code lost:
    
        r17 = r1;
        r14.getFD().sync();
     */
    /* JADX WARN: Code restructure failed: missing block: B:96:0x012a, code lost:
    
        r14.close();
     */
    /* JADX WARN: Code restructure failed: missing block: B:97:0x012d, code lost:
    
        r13.close();
        r0 = org.efootballrevival.runtimeprobe.ResourceInstaller.hex(r2.digest());
     */
    /* JADX WARN: Code restructure failed: missing block: B:98:0x0138, code lost:
    
        r17.close();
     */
    /* JADX WARN: Code restructure failed: missing block: B:99:0x013b, code lost:
    
        return r0;
     */
    /* JADX WARN: Multi-variable type inference failed */
    /* JADX WARN: Type inference failed for: r17v0 */
    /* JADX WARN: Type inference failed for: r17v1, types: [java.io.InputStream] */
    /* JADX WARN: Type inference failed for: r17v10 */
    /* JADX WARN: Type inference failed for: r17v11 */
    /* JADX WARN: Type inference failed for: r17v12 */
    /* JADX WARN: Type inference failed for: r17v13 */
    /* JADX WARN: Type inference failed for: r17v14 */
    /* JADX WARN: Type inference failed for: r17v5 */
    /* JADX WARN: Type inference failed for: r17v6 */
    /* JADX WARN: Type inference failed for: r17v7, types: [int] */
    /* JADX WARN: Type inference failed for: r17v8 */
    /*
        Code decompiled incorrectly, please refer to instructions dump.
        To view partially-correct add '--show-bad-code' argument
    */
    static java.lang.String apply(java.io.File r22, java.io.File r23, java.io.File r24) throws java.io.IOException {
        /*
            Method dump skipped, instructions count: 389
            To view this dump add '--comments-level debug' option
        */
        throw new UnsupportedOperationException("Method not decompiled: org.efootballrevival.runtimeprobe.ResourceDelta.apply(java.io.File, java.io.File, java.io.File):java.lang.String");
    }

    private static long le(DataInput dataInput) throws IOException {
        long j = 0;
        for (int i = 0; i < 8; i++) {
            j |= dataInput.readUnsignedByte() << (i * 8);
        }
        return j;
    }

    private static void readFully(InputStream inputStream, byte[] bArr, int i) throws IOException {
        int i2 = 0;
        while (i2 < i) {
            int read = inputStream.read(bArr, i2, i - i2);
            if (read < 0) {
                throw new IOException("truncated patch");
            }
            i2 += read;
        }
    }
}
