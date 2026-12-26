package org.efootballrevival.runtimeprobe;

import java.util.concurrent.CancellationException;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
public final class FaceTextureCodec {
    private static final int[][] MOD = {new int[]{2, 8}, new int[]{5, 17}, new int[]{9, 29}, new int[]{13, 42}, new int[]{18, 60}, new int[]{24, 80}, new int[]{33, 106}, new int[]{47, 183}};
    private static final int[][] ALPHA = {new int[]{-3, -6, -9, -15, 2, 5, 8, 14}, new int[]{-3, -7, -10, -13, 2, 6, 9, 12}, new int[]{-2, -5, -8, -13, 1, 4, 7, 12}, new int[]{-2, -4, -6, -13, 1, 3, 5, 12}, new int[]{-3, -6, -8, -12, 2, 5, 7, 11}, new int[]{-3, -7, -9, -11, 2, 6, 8, 10}, new int[]{-4, -7, -8, -11, 3, 6, 7, 10}, new int[]{-3, -5, -8, -11, 2, 4, 7, 10}, new int[]{-2, -6, -8, -10, 1, 5, 7, 9}, new int[]{-2, -5, -8, -10, 1, 4, 7, 9}, new int[]{-2, -4, -8, -10, 1, 3, 7, 9}, new int[]{-2, -5, -7, -10, 1, 4, 6, 9}, new int[]{-3, -4, -7, -10, 2, 3, 6, 9}, new int[]{-1, -2, -3, -10, 0, 1, 2, 9}, new int[]{-4, -6, -8, -9, 3, 5, 7, 8}, new int[]{-3, -5, -7, -9, 2, 4, 6, 8}};

    private static final class Fit {
        int b;
        int bits;
        long error;
        int g;
        int r;
        int table;

        private Fit() {
            this.error = Long.MAX_VALUE;
        }
    }

    private FaceTextureCodec() {
    }

    private static long alpha(int[] iArr) {
        int i;
        int i2;
        char c;
        int i3 = 255;
        boolean z = true;
        int i4 = 0;
        int i5 = 0;
        while (true) {
            i = 16;
            i2 = 3;
            if (i4 >= 16) {
                break;
            }
            int i6 = iArr[(i4 * 4) + 3];
            i3 = Math.min(i3, i6);
            i5 = Math.max(i5, i6);
            z &= i6 == 0 || i6 == 255;
            i4++;
        }
        char c2 = '8';
        if (i3 == i5) {
            return i3 << 56;
        }
        char c3 = 7;
        if (z) {
            long j = 0;
            for (int i7 = 0; i7 < 16; i7++) {
                j |= (iArr[(i7 * 4) + 3] == 0 ? 3 : 7) << (45 - (i7 * 3));
            }
            return (-9155818042444218368L) | j;
        }
        int max = Math.max(1, ((i5 - i3) + 28) / 29);
        long j2 = Long.MAX_VALUE;
        int i8 = 0;
        long j3 = 0;
        while (i8 < i) {
            int i9 = 0;
            while (i9 < 4) {
                int min = i9 != i2 ? Math.min(15, max + i9) : 15;
                int[] iArr2 = ALPHA[i8];
                int clamp = clamp(Math.round(((i3 + i5) - ((iArr2[i2] + iArr2[c3]) * min)) / 2.0f));
                int i10 = 0;
                while (i10 < 2) {
                    int i11 = 0;
                    int i12 = 0;
                    long j4 = 0;
                    long j5 = 0;
                    while (i12 < i) {
                        int i13 = max;
                        int i14 = i3;
                        int i15 = Integer.MAX_VALUE;
                        int i16 = 0;
                        for (int i17 = 0; i17 < 8; i17++) {
                            int clamp2 = iArr[(i12 * 4) + 3] - clamp(clamp + (ALPHA[i8][i17] * min));
                            int i18 = clamp2 * clamp2;
                            if (i18 < i15) {
                                i15 = i18;
                                i16 = i17;
                            }
                        }
                        j4 += i15;
                        j5 |= i16 << (45 - (i12 * 3));
                        i11 += iArr[(i12 * 4) + 3] - (ALPHA[i8][i16] * min);
                        i12++;
                        i2 = 3;
                        max = i13;
                        i3 = i14;
                        i = 16;
                    }
                    int i19 = max;
                    int i20 = i3;
                    int i21 = i2;
                    if (j4 < j2) {
                        c = '8';
                        j3 = (clamp << 56) | (((min * 16) + i8) << 48) | j5;
                        j2 = j4;
                    } else {
                        c = '8';
                    }
                    clamp = clamp(Math.round(i11 / 16.0f));
                    i10++;
                    c2 = c;
                    i2 = i21;
                    max = i19;
                    i3 = i20;
                    i = 16;
                }
                i9++;
                i3 = i3;
                c3 = 7;
                i = 16;
            }
            i8++;
            i3 = i3;
            c3 = 7;
            i = 16;
        }
        return j3;
    }

    private static int clamp(int i) {
        return Math.max(0, Math.min(255, i));
    }

    public static byte[] encode(byte[] bArr, int i, int i2, boolean z) {
        if (i < 1 || i2 < 1 || i > 4096 || i2 > 4096 || bArr == null || i * i2 * 4 != bArr.length) {
            throw new IllegalArgumentException("RGBA dimensions/length");
        }
        int i3 = 4;
        int i4 = (i + 3) / 4;
        int i5 = (i2 + 3) / 4;
        int i6 = z ? 16 : 8;
        byte[] bArr2 = new byte[i4 * i5 * i6];
        int[] iArr = new int[64];
        int i7 = 0;
        while (i7 < i5) {
            if (Thread.currentThread().isInterrupted()) {
                throw new CancellationException("Texture conversion cancelled");
            }
            int i8 = 0;
            while (i8 < i4) {
                int i9 = 0;
                while (i9 < i3) {
                    int i10 = 0;
                    while (i10 < i3) {
                        int min = ((Math.min(i2 - 1, (i7 * 4) + i10) * i) + Math.min(i - 1, (i8 * 4) + i9)) * i3;
                        int i11 = ((i9 * 4) + i10) * i3;
                        int i12 = 0;
                        while (i12 < i3) {
                            iArr[i11 + i12] = bArr[min + i12] & 255;
                            i12++;
                            i3 = 4;
                        }
                        i10++;
                        i3 = 4;
                    }
                    i9++;
                    i3 = 4;
                }
                int i13 = ((i7 * i4) + i8) * i6;
                if (z) {
                    store(bArr2, i13, alpha(iArr));
                    i13 += 8;
                }
                store(bArr2, i13, rgb(iArr));
                i8++;
                i3 = 4;
            }
            i7++;
            i3 = 4;
        }
        return bArr2;
    }

    private static Fit fit(int[] iArr, int i, int i2) {
        int i3;
        int i4;
        int i5;
        int i6 = 8;
        int[] iArr2 = new int[8];
        int i7 = 0;
        int i8 = 0;
        int i9 = 0;
        int i10 = 0;
        int i11 = 0;
        while (true) {
            i3 = 4;
            if (i7 >= 4) {
                break;
            }
            for (int i12 = 0; i12 < 4; i12++) {
                if ((i == 0 ? i7 / 2 : i12 / 2) == i2) {
                    int i13 = (i7 * 4) + i12;
                    iArr2[i11] = i13;
                    int i14 = i13 * 4;
                    i8 += iArr[i14];
                    i9 += iArr[i14 + 1];
                    i10 += iArr[i14 + 2];
                    i11++;
                }
            }
            i7++;
        }
        Fit fit = new Fit();
        int i15 = 0;
        while (i15 < i6) {
            int quantize = quantize((i8 + 4) / i6);
            int quantize2 = quantize((i9 + 4) / i6);
            int quantize3 = quantize((i10 + 4) / i6);
            int i16 = 0;
            while (true) {
                if (i16 >= 3) {
                    i4 = i8;
                    i5 = i9;
                    break;
                }
                long j = 0;
                int i17 = 0;
                int i18 = 0;
                int i19 = 0;
                int i20 = 0;
                int i21 = 0;
                while (i17 < i6) {
                    int i22 = iArr2[i17];
                    int i23 = Integer.MAX_VALUE;
                    int i24 = 0;
                    int i25 = 0;
                    int i26 = 0;
                    while (i24 < i3) {
                        int i27 = MOD[i15][i24 & 1] * (i24 < 2 ? 1 : -1);
                        int i28 = i22 * 4;
                        int clamp = iArr[i28] - clamp((quantize * 17) + i27);
                        int clamp2 = iArr[i28 + 1] - clamp((quantize2 * 17) + i27);
                        int clamp3 = iArr[i28 + 2] - clamp((quantize3 * 17) + i27);
                        int i29 = (clamp * clamp) + (clamp2 * clamp2) + (clamp3 * clamp3);
                        if (i29 < i23) {
                            i25 = i24;
                            i23 = i29;
                            i26 = i27;
                        }
                        i24++;
                        i3 = 4;
                    }
                    j += i23;
                    i18 = ((i25 & 1) << i22) | i18 | ((i25 >>> 1) << (i22 + 16));
                    int i30 = i22 * 4;
                    i19 += iArr[i30] - i26;
                    i20 += iArr[i30 + 1] - i26;
                    i21 += iArr[i30 + 2] - i26;
                    i17++;
                    i6 = 8;
                    i3 = 4;
                }
                int i31 = i18;
                int i32 = i19;
                int i33 = i20;
                int i34 = i21;
                i4 = i8;
                i5 = i9;
                if (j < fit.error) {
                    fit.error = j;
                    fit.r = quantize;
                    fit.g = quantize2;
                    fit.b = quantize3;
                    fit.table = i15;
                    fit.bits = i31;
                }
                int quantize4 = quantize(Math.round(i32 / 8.0f));
                int quantize5 = quantize(Math.round(i33 / 8.0f));
                int quantize6 = quantize(Math.round(i34 / 8.0f));
                if (quantize != quantize4 || quantize2 != quantize5 || quantize3 != quantize6) {
                    i16++;
                    quantize3 = quantize6;
                    quantize2 = quantize5;
                    quantize = quantize4;
                    i8 = i4;
                    i9 = i5;
                    i6 = 8;
                    i3 = 4;
                }
            }
            i15++;
            i8 = i4;
            i9 = i5;
            i6 = 8;
            i3 = 4;
        }
        return fit;
    }

    private static int quantize(int i) {
        return Math.max(0, Math.min(15, (i + 8) / 17));
    }

    private static long rgb(int[] iArr) {
        long j = Long.MAX_VALUE;
        long j2 = 0;
        for (int i = 0; i < 2; i++) {
            Fit fit = fit(iArr, i, 0);
            Fit fit2 = fit(iArr, i, 1);
            if (fit.error + fit2.error < j) {
                j = fit.error + fit2.error;
                j2 = ((((((((fit.b * 16) + fit2.b) << 8) | ((((fit.r * 16) + fit2.r) << 24) | (((fit.g * 16) + fit2.g) << 16))) | (fit.table << 5)) | (fit2.table << 2)) | i) << 32) | ((fit.bits | fit2.bits) & 4294967295L);
            }
        }
        return j2;
    }

    private static void store(byte[] bArr, int i, long j) {
        for (int i2 = 7; i2 >= 0; i2--) {
            bArr[i + i2] = (byte) j;
            j >>>= 8;
        }
    }
}
