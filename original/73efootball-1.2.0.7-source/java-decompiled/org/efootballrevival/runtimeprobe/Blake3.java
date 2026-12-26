package org.efootballrevival.runtimeprobe;

import fi.iki.elonen.NanoHTTPD;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
public final class Blake3 {
    private static final int[] IV = {1779033703, -1150833019, 1013904242, -1521486534, 1359893119, -1694144372, 528734635, 1541459225};
    private static final int[] PERM = {2, 6, 3, 10, 7, 0, 4, 13, 1, 11, 12, 5, 9, 14, 15, 8};

    private static final class Output {
        final long counter;
        final int[] cv;
        final int flags;
        final int size;
        final int[] words;

        Output(int[] iArr, int[] iArr2, long j, int i, int i2) {
            this.cv = iArr;
            this.words = iArr2;
            this.counter = j;
            this.size = i;
            this.flags = i2;
        }

        int[] value() {
            int[] iArr = new int[8];
            System.arraycopy(Blake3.compress(this.cv, this.words, this.counter, this.size, this.flags), 0, iArr, 0, 8);
            return iArr;
        }
    }

    private Blake3() {
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static int[] compress(int[] iArr, int[] iArr2, long j, int i, int i2) {
        int[] iArr3 = new int[16];
        char c = 0;
        System.arraycopy(iArr, 0, iArr3, 0, 8);
        char c2 = 4;
        System.arraycopy(IV, 0, iArr3, 8, 4);
        iArr3[12] = (int) j;
        iArr3[13] = (int) (j >>> 32);
        iArr3[14] = i;
        iArr3[15] = i2;
        int[] iArr4 = iArr2;
        int[] iArr5 = new int[16];
        int[] iArr6 = new int[16];
        int i3 = 0;
        while (i3 < 7) {
            int i4 = i3;
            g(iArr3, 0, 4, 8, 12, iArr4[c], iArr4[1]);
            g(iArr3, 1, 5, 9, 13, iArr4[2], iArr4[3]);
            g(iArr3, 2, 6, 10, 14, iArr4[c2], iArr4[5]);
            g(iArr3, 3, 7, 11, 15, iArr4[6], iArr4[7]);
            g(iArr3, 0, 5, 10, 15, iArr4[8], iArr4[9]);
            g(iArr3, 1, 6, 11, 12, iArr4[10], iArr4[11]);
            g(iArr3, 2, 7, 8, 13, iArr4[12], iArr4[13]);
            g(iArr3, 3, 4, 9, 14, iArr4[14], iArr4[15]);
            if (i4 < 6) {
                for (int i5 = 0; i5 < 16; i5++) {
                    iArr5[i5] = iArr4[PERM[i5]];
                }
                iArr4 = iArr5;
                iArr5 = iArr6;
                iArr6 = iArr4;
            }
            i3 = i4 + 1;
            c = 0;
            c2 = 4;
        }
        for (int i6 = 0; i6 < 8; i6++) {
            int i7 = i6 + 8;
            iArr3[i6] = iArr3[i6] ^ iArr3[i7];
            iArr3[i7] = iArr3[i7] ^ iArr[i6];
        }
        return iArr3;
    }

    public static byte[] digest(byte[] bArr) {
        if (bArr == null) {
            throw new NullPointerException("input");
        }
        int max = (int) Math.max(1L, (bArr.length + 1023) / 1024);
        int[][] iArr = new int[32][];
        Output output = null;
        int i = 0;
        for (int i2 = 0; i2 < max; i2++) {
            int i3 = i2 * NanoHTTPD.HTTPSession.MAX_HEADER_SIZE;
            int min = Math.min(NanoHTTPD.HTTPSession.MAX_HEADER_SIZE, bArr.length - i3);
            int[] iArr2 = IV;
            int i4 = 64;
            int max2 = Math.max(1, (min + 63) / 64);
            int[] iArr3 = iArr2;
            int i5 = 0;
            while (i5 < max2) {
                int i6 = i5 * 64;
                int min2 = Math.min(i4, min - i6);
                int[] iArr4 = new int[16];
                for (int i7 = 0; i7 < min2; i7++) {
                    int i8 = i7 >>> 2;
                    iArr4[i8] = iArr4[i8] | ((bArr[(i3 + i6) + i7] & 255) << ((i7 & 3) * 8));
                }
                output = new Output(iArr3, iArr4, i2, min2, (i5 == 0 ? 1 : 0) | (i5 == max2 + (-1) ? 2 : 0));
                iArr3 = output.value();
                i5++;
                i4 = 64;
            }
            if (i2 < max - 1) {
                for (int i9 = i2 + 1; (i9 & 1) == 0; i9 >>>= 1) {
                    i--;
                    iArr3 = parent(iArr[i], iArr3).value();
                }
                iArr[i] = iArr3;
                i++;
            }
        }
        while (i > 0) {
            i--;
            output = parent(iArr[i], output.value());
        }
        int[] compress = compress(output.cv, output.words, 0L, output.size, output.flags | 8);
        byte[] bArr2 = new byte[32];
        for (int i10 = 0; i10 < 32; i10++) {
            bArr2[i10] = (byte) (compress[i10 >>> 2] >>> ((i10 & 3) * 8));
        }
        return bArr2;
    }

    public static String digestHex(byte[] bArr) {
        byte[] digest = digest(bArr);
        char[] cArr = new char[64];
        for (int i = 0; i < digest.length; i++) {
            int i2 = i * 2;
            cArr[i2] = "0123456789abcdef".charAt((digest[i] & 255) >>> 4);
            cArr[i2 + 1] = "0123456789abcdef".charAt(digest[i] & 15);
        }
        return new String(cArr);
    }

    private static void g(int[] iArr, int i, int i2, int i3, int i4, int i5, int i6) {
        int i7 = iArr[i] + iArr[i2] + i5;
        iArr[i] = i7;
        int rotateRight = Integer.rotateRight(iArr[i4] ^ i7, 16);
        iArr[i4] = rotateRight;
        int i8 = iArr[i3] + rotateRight;
        iArr[i3] = i8;
        int rotateRight2 = Integer.rotateRight(iArr[i2] ^ i8, 12);
        iArr[i2] = rotateRight2;
        int i9 = iArr[i] + rotateRight2 + i6;
        iArr[i] = i9;
        int rotateRight3 = Integer.rotateRight(iArr[i4] ^ i9, 8);
        iArr[i4] = rotateRight3;
        int i10 = iArr[i3] + rotateRight3;
        iArr[i3] = i10;
        iArr[i2] = Integer.rotateRight(iArr[i2] ^ i10, 7);
    }

    private static Output parent(int[] iArr, int[] iArr2) {
        int[] iArr3 = new int[16];
        System.arraycopy(iArr, 0, iArr3, 0, 8);
        System.arraycopy(iArr2, 0, iArr3, 8, 8);
        return new Output(IV, iArr3, 0L, 64, 4);
    }
}
