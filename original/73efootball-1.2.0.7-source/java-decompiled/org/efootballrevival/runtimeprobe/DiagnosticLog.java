package org.efootballrevival.runtimeprobe;

import android.app.ActivityManager;
import android.app.ApplicationExitInfo;
import android.content.Context;
import android.content.pm.PackageInfo;
import android.os.Build;
import android.os.Process;
import android.util.AtomicFile;
import fi.iki.elonen.NanoHTTPD;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.PrintWriter;
import java.io.StringWriter;
import java.lang.Thread;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Arrays;
import java.util.Date;
import java.util.HashMap;
import java.util.Locale;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ThreadFactory;
import java.util.concurrent.TimeUnit;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
final class DiagnosticLog {
    private static final String FILE = "diagnostics/events.log";
    private static final int MAX_BYTES = 262144;
    private static Context app;

    static final class Tombstone {
        private final byte[] b;
        private final int end;
        private int p;

        private Tombstone(byte[] bArr, int i, int i2) {
            this.b = bArr;
            this.p = i;
            this.end = i2;
        }

        private int[] bytes() {
            int varint = (int) varint();
            int i = this.p;
            int i2 = i + varint;
            this.p = i2;
            if (varint < 0 || i2 > this.end) {
                throw new IllegalStateException("length");
            }
            return new int[]{i, i2};
        }

        private void skip(int i) {
            int i2;
            if (i == 0) {
                varint();
                return;
            }
            if (i == 1) {
                i2 = this.p + 8;
            } else if (i == 2) {
                bytes();
                return;
            } else {
                if (i != 5) {
                    throw new IllegalStateException("wire " + i);
                }
                i2 = this.p + 4;
            }
            this.p = i2;
        }

        private String str(int[] iArr) {
            byte[] bArr = this.b;
            int i = iArr[0];
            return new String(bArr, i, iArr[1] - i, StandardCharsets.UTF_8);
        }

        static String summary(byte[] bArr) {
            String str;
            char c;
            int[] iArr;
            int i;
            String str2;
            long j;
            byte[] bArr2 = bArr;
            StringBuilder sb = new StringBuilder();
            try {
                Tombstone tombstone = new Tombstone(bArr2, 0, bArr2.length);
                HashMap hashMap = new HashMap();
                String str3 = "?";
                String str4 = "";
                boolean z = false;
                String str5 = "?";
                String str6 = "";
                long j2 = -1;
                long j3 = 0;
                while (tombstone.p < tombstone.end) {
                    long varint = tombstone.varint();
                    String str7 = str4;
                    int i2 = (int) (varint >>> 3);
                    String str8 = str3;
                    int i3 = (int) (varint & 7);
                    if (i2 == 6 && i3 == 0) {
                        j2 = tombstone.varint();
                        str2 = str7;
                        str3 = str8;
                    } else {
                        if (i2 == 10 && i3 == 2) {
                            int[] bytes = tombstone.bytes();
                            Tombstone tombstone2 = new Tombstone(bArr2, bytes[0], bytes[1]);
                            while (tombstone2.p < tombstone2.end) {
                                long varint2 = tombstone2.varint();
                                String str9 = str7;
                                int i4 = (int) (varint2 >>> 3);
                                int i5 = (int) (varint2 & 7);
                                if (i4 == 2 && i5 == 2) {
                                    str8 = tombstone2.str(tombstone2.bytes());
                                } else if (i4 == 4 && i5 == 2) {
                                    str5 = tombstone2.str(tombstone2.bytes());
                                } else {
                                    if (i4 == 8 && i5 == 0) {
                                        z = tombstone2.varint() != 0;
                                    } else if (i4 == 9 && i5 == 0) {
                                        j3 = tombstone2.varint();
                                    } else {
                                        tombstone2.skip(i5);
                                    }
                                    str7 = str9;
                                }
                                str7 = str9;
                            }
                            str2 = str7;
                        } else {
                            str2 = str7;
                            if (i2 == 14 && i3 == 2) {
                                str6 = tombstone.str(tombstone.bytes());
                            } else {
                                if (i2 == 16 && i3 == 2) {
                                    int[] bytes2 = tombstone.bytes();
                                    Tombstone tombstone3 = new Tombstone(bArr2, bytes2[0], bytes2[1]);
                                    int[] iArr2 = null;
                                    long j4 = -1;
                                    while (tombstone3.p < tombstone3.end) {
                                        long varint3 = tombstone3.varint();
                                        long j5 = j2;
                                        int i6 = (int) (varint3 >>> 3);
                                        int i7 = (int) (varint3 & 7);
                                        if (i6 == 1 && i7 == 0) {
                                            j4 = tombstone3.varint();
                                        } else if (i6 == 2 && i7 == 2) {
                                            iArr2 = tombstone3.bytes();
                                        } else {
                                            tombstone3.skip(i7);
                                        }
                                        j2 = j5;
                                    }
                                    j = j2;
                                    if (iArr2 != null) {
                                        hashMap.put(Long.valueOf(j4), iArr2);
                                    }
                                } else {
                                    j = j2;
                                    tombstone.skip(i3);
                                }
                                str3 = str8;
                                j2 = j;
                            }
                        }
                        str3 = str8;
                    }
                    bArr2 = bArr;
                    str4 = str2;
                }
                long j6 = j2;
                str = str4;
                sb.append("  native crash: ");
                sb.append(str3);
                c = ' ';
                sb.append(' ');
                sb.append(str5);
                if (z) {
                    sb.append(" fault=0x");
                    sb.append(Long.toHexString(j3));
                }
                sb.append(" tid=");
                sb.append(j6);
                sb.append('\n');
                if (!str6.isEmpty()) {
                    sb.append("  abort: ");
                    sb.append(DiagnosticLog.clean(str6));
                    sb.append('\n');
                }
                iArr = (int[]) hashMap.get(Long.valueOf(j6));
            } catch (Throwable th) {
                th = th;
            }
            if (iArr == null) {
                sb.append("  (crashing thread not recorded)\n");
                return sb.toString();
            }
            byte[] bArr3 = bArr;
            Tombstone tombstone4 = new Tombstone(bArr3, iArr[0], iArr[1]);
            StringBuilder sb2 = new StringBuilder();
            String str10 = str;
            int i8 = 0;
            while (tombstone4.p < tombstone4.end) {
                long varint4 = tombstone4.varint();
                int i9 = (int) (varint4 >>> 3);
                int i10 = (int) (varint4 & 7);
                if (i9 == 2 && i10 == 2) {
                    str10 = tombstone4.str(tombstone4.bytes());
                } else if (i9 == 3 && i10 == 2) {
                    int[] bytes3 = tombstone4.bytes();
                    Tombstone tombstone5 = new Tombstone(bArr3, bytes3[0], bytes3[1]);
                    long j7 = 0;
                    String str11 = str;
                    while (tombstone5.p < tombstone5.end) {
                        long varint5 = tombstone5.varint();
                        StringBuilder sb3 = sb;
                        int i11 = (int) (varint5 >>> 3);
                        int i12 = (int) (varint5 & 7);
                        if (i11 == 1) {
                            i = 2;
                            if (i12 == 2) {
                                try {
                                    str11 = tombstone5.str(tombstone5.bytes());
                                    sb = sb3;
                                    c = ' ';
                                } catch (Throwable th2) {
                                    th = th2;
                                    sb = sb3;
                                    sb.append("  native stack: unreadable (");
                                    sb.append(DiagnosticLog.clean(String.valueOf(th)));
                                    sb.append(")\n");
                                    return sb.toString();
                                }
                            }
                        } else {
                            i = 2;
                        }
                        if (i11 == i && i12 == 0) {
                            j7 = tombstone5.varint();
                        } else {
                            tombstone5.skip(i12);
                        }
                        sb = sb3;
                        c = ' ';
                    }
                    sb2.append(c);
                    sb2.append(str11);
                    sb2.append("=");
                    sb2.append(Long.toHexString(j7));
                    sb = sb;
                } else {
                    StringBuilder sb4 = sb;
                    if (i9 != 4) {
                        sb = sb4;
                    } else if (i10 == 2) {
                        int[] bytes4 = tombstone4.bytes();
                        int i13 = i8 + 1;
                        if (i8 >= 48) {
                            i8 = i13;
                            sb = sb4;
                        } else {
                            Tombstone tombstone6 = new Tombstone(bArr3, bytes4[0], bytes4[1]);
                            long j8 = 0;
                            long j9 = 0;
                            String str12 = str;
                            String str13 = str12;
                            String str14 = str13;
                            while (tombstone6.p < tombstone6.end) {
                                long varint6 = tombstone6.varint();
                                int i14 = (int) (varint6 >>> 3);
                                int i15 = (int) (varint6 & 7);
                                if (i14 == 1 && i15 == 0) {
                                    j8 = tombstone6.varint();
                                } else {
                                    if (i14 == 4 && i15 == 2) {
                                        str13 = tombstone6.str(tombstone6.bytes());
                                    }
                                    if (i14 == 5 && i15 == 0) {
                                        j9 = tombstone6.varint();
                                    } else {
                                        if (i14 == 6 && i15 == 2) {
                                            str12 = tombstone6.str(tombstone6.bytes());
                                        }
                                        if (i14 == 8 && i15 == 2) {
                                            str14 = tombstone6.str(tombstone6.bytes());
                                        } else {
                                            tombstone6.skip(i15);
                                        }
                                    }
                                }
                            }
                            int lastIndexOf = str12.lastIndexOf(47);
                            Locale locale = Locale.ROOT;
                            Object[] objArr = new Object[3];
                            objArr[0] = Integer.valueOf(i13 - 1);
                            objArr[1] = Long.valueOf(j8);
                            if (lastIndexOf >= 0) {
                                str12 = str12.substring(lastIndexOf + 1);
                            }
                            objArr[2] = str12;
                            sb = sb4;
                            sb.append(String.format(locale, "  #%02d pc %08x %s", objArr));
                            if (!str13.isEmpty()) {
                                sb.append(" (");
                                sb.append(DiagnosticLog.clean(str13));
                                sb.append('+');
                                sb.append(j9);
                                sb.append(')');
                            }
                            if (i13 == 1 && !str14.isEmpty()) {
                                sb.append(" BuildId ");
                                sb.append(str14);
                            }
                            sb.append('\n');
                            i8 = i13;
                            c = ' ';
                            bArr3 = bArr;
                        }
                    } else {
                        sb = sb4;
                    }
                    tombstone4.skip(i10);
                    c = ' ';
                    bArr3 = bArr;
                }
                c = ' ';
                bArr3 = bArr;
            }
            sb.insert(0, "  crashing thread: " + DiagnosticLog.clean(str10) + "\n  registers:" + ((Object) sb2) + "\n");
            return sb.toString();
        }

        private long varint() {
            long j = 0;
            for (int i = 0; i < 64; i += 7) {
                byte[] bArr = this.b;
                int i2 = this.p;
                this.p = i2 + 1;
                j |= (r3 & 127) << i;
                if ((bArr[i2] & 255) < 128) {
                    return j;
                }
            }
            throw new IllegalStateException("varint");
        }
    }

    private DiagnosticLog() {
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static String clean(String str) {
        return str == null ? "" : redact(str.substring(0, Math.min(str.length(), NanoHTTPD.HTTPSession.BUFSIZE))).replace('\n', ' ').replace('\r', ' ').trim();
    }

    static synchronized File export(Context context) throws IOException {
        File file;
        synchronized (DiagnosticLog.class) {
            File file2 = new File(context.getNoBackupFilesDir(), FILE);
            StringBuilder sb = new StringBuilder();
            sb.append("73efootball diagnostic report\n");
            sb.append("generatedAt: ");
            sb.append(new Date());
            sb.append('\n');
            sb.append("package: ");
            sb.append(context.getPackageName());
            sb.append('\n');
            int i = 0;
            try {
                PackageInfo packageInfo = context.getPackageManager().getPackageInfo(context.getPackageName(), 0);
                sb.append("version: ");
                sb.append(packageInfo.versionName);
                sb.append(" (");
                sb.append(packageInfo.versionCode);
                sb.append(")\n");
            } catch (Exception unused) {
                sb.append("version: unavailable\n");
            }
            sb.append("device: ");
            sb.append(Build.MANUFACTURER);
            sb.append(' ');
            sb.append(Build.MODEL);
            sb.append("; Android ");
            sb.append(Build.VERSION.RELEASE);
            sb.append(" / API ");
            sb.append(Build.VERSION.SDK_INT);
            sb.append('\n');
            sb.append("freeAppStorageBytes: ");
            sb.append(context.getFilesDir().getUsableSpace());
            sb.append('\n');
            sb.append("ABI: ");
            sb.append(Arrays.toString(Build.SUPPORTED_ABIS));
            sb.append('\n');
            if (Build.VERSION.SDK_INT >= 30) {
                try {
                    for (ApplicationExitInfo applicationExitInfo : ((ActivityManager) context.getSystemService("activity")).getHistoricalProcessExitReasons(context.getPackageName(), 0, 5)) {
                        sb.append("processExit: time=");
                        sb.append(applicationExitInfo.getTimestamp());
                        sb.append(" reason=");
                        sb.append(applicationExitInfo.getReason());
                        sb.append(" status=");
                        sb.append(applicationExitInfo.getStatus());
                        sb.append(" description=");
                        sb.append(clean(applicationExitInfo.getDescription()));
                        sb.append('\n');
                        if (applicationExitInfo.getReason() == 5 && i < 2) {
                            try {
                                InputStream traceInputStream = applicationExitInfo.getTraceInputStream();
                                if (traceInputStream != null) {
                                    try {
                                        sb.append(Tombstone.summary(readAll(traceInputStream, 16777216)));
                                        i++;
                                    } catch (Throwable th) {
                                        if (traceInputStream != null) {
                                            try {
                                                traceInputStream.close();
                                            } catch (Throwable th2) {
                                                th.addSuppressed(th2);
                                            }
                                        }
                                        throw th;
                                    }
                                }
                                if (traceInputStream != null) {
                                    traceInputStream.close();
                                }
                            } catch (Throwable th3) {
                                sb.append("  native stack: unavailable (");
                                sb.append(clean(String.valueOf(th3)));
                                sb.append(")\n");
                            }
                        }
                    }
                } catch (Exception unused2) {
                    sb.append("processExit: unavailable\n");
                }
            } else {
                sb.append("processExit: requires Android 11+\n");
            }
            sb.append("\nDownload routes measured in this process (E403):\n");
            sb.append(DownloadRoutes.report());
            sb.append("\nRecent app events (newest entries are at the end):\n");
            if (file2.isFile()) {
                FileInputStream fileInputStream = new FileInputStream(file2);
                try {
                    sb.append(new String(read(fileInputStream), StandardCharsets.UTF_8));
                    fileInputStream.close();
                } finally {
                }
            } else {
                sb.append("(none)\n");
            }
            sb.append("\nRecent current-process logcat (Android restricts access; may be unavailable):\n");
            sb.append(logcat());
            sb.append("\nAttach this file with a screenshot, bug time and steps to reproduce. No saves or DIY artwork are included.\n");
            file = new File(context.getCacheDir(), "73efootball-diagnostics-" + System.currentTimeMillis() + ".txt");
            try {
                FileOutputStream fileOutputStream = new FileOutputStream(file);
                try {
                    fileOutputStream.write(redact(sb.toString()).getBytes(StandardCharsets.UTF_8));
                    fileOutputStream.close();
                } catch (Throwable th4) {
                    try {
                        fileOutputStream.close();
                    } catch (Throwable th5) {
                        th4.addSuppressed(th5);
                    }
                    throw th4;
                }
            } catch (IOException e) {
                file.delete();
                throw e;
            }
        }
        return file;
    }

    static synchronized void install(Context context) {
        synchronized (DiagnosticLog.class) {
            if (app != null) {
                return;
            }
            app = context.getApplicationContext();
            final Thread.UncaughtExceptionHandler defaultUncaughtExceptionHandler = Thread.getDefaultUncaughtExceptionHandler();
            Thread.setDefaultUncaughtExceptionHandler(new Thread.UncaughtExceptionHandler() { // from class: org.efootballrevival.runtimeprobe.DiagnosticLog$$ExternalSyntheticLambda2
                @Override // java.lang.Thread.UncaughtExceptionHandler
                public final void uncaughtException(Thread thread, Throwable th) {
                    DiagnosticLog.lambda$install$0(defaultUncaughtExceptionHandler, thread, th);
                }
            });
            record(app, "process", "diagnostics started; pid=" + Process.myPid(), null);
            Thread thread = new Thread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.DiagnosticLog$$ExternalSyntheticLambda3
                @Override // java.lang.Runnable
                public final void run() {
                    DiagnosticLog.lambda$install$1();
                }
            }, "diagnostic-capture");
            thread.setDaemon(true);
            thread.start();
        }
    }

    /* JADX WARN: Code restructure failed: missing block: B:11:0x001e, code lost:
    
        if (r5 != null) goto L7;
     */
    /* JADX WARN: Code restructure failed: missing block: B:4:0x001b, code lost:
    
        if (r5 != null) goto L7;
     */
    /* JADX WARN: Code restructure failed: missing block: B:5:0x0024, code lost:
    
        android.os.Process.killProcess(android.os.Process.myPid());
        java.lang.System.exit(10);
     */
    /* JADX WARN: Code restructure failed: missing block: B:6:0x002e, code lost:
    
        return;
     */
    /* JADX WARN: Code restructure failed: missing block: B:8:0x0020, code lost:
    
        r5.uncaughtException(r6, r7);
     */
    /* JADX WARN: Code restructure failed: missing block: B:9:?, code lost:
    
        return;
     */
    /*
        Code decompiled incorrectly, please refer to instructions dump.
        To view partially-correct add '--show-bad-code' argument
    */
    static /* synthetic */ void lambda$install$0(java.lang.Thread.UncaughtExceptionHandler r5, java.lang.Thread r6, java.lang.Throwable r7) {
        /*
            java.lang.String r0 = "thread="
            r1 = 10
            android.content.Context r2 = org.efootballrevival.runtimeprobe.DiagnosticLog.app     // Catch: java.lang.Throwable -> L1e
            java.lang.String r3 = "uncaught"
            java.lang.StringBuilder r4 = new java.lang.StringBuilder     // Catch: java.lang.Throwable -> L1e
            r4.<init>(r0)     // Catch: java.lang.Throwable -> L1e
            java.lang.String r0 = r6.getName()     // Catch: java.lang.Throwable -> L1e
            r4.append(r0)     // Catch: java.lang.Throwable -> L1e
            java.lang.String r0 = r4.toString()     // Catch: java.lang.Throwable -> L1e
            record(r2, r3, r0, r7)     // Catch: java.lang.Throwable -> L1e
            if (r5 == 0) goto L24
            goto L20
        L1e:
            if (r5 == 0) goto L24
        L20:
            r5.uncaughtException(r6, r7)
            goto L2e
        L24:
            int r5 = android.os.Process.myPid()
            android.os.Process.killProcess(r5)
            java.lang.System.exit(r1)
        L2e:
            return
        */
        throw new UnsupportedOperationException("Method not decompiled: org.efootballrevival.runtimeprobe.DiagnosticLog.lambda$install$0(java.lang.Thread$UncaughtExceptionHandler, java.lang.Thread, java.lang.Throwable):void");
    }

    /* JADX WARN: Multi-variable type inference failed */
    /* JADX WARN: Removed duplicated region for block: B:33:0x007f  */
    /*
        Code decompiled incorrectly, please refer to instructions dump.
        To view partially-correct add '--show-bad-code' argument
    */
    static /* synthetic */ void lambda$install$1() {
        /*
            java.lang.String r0 = "logcat"
            java.lang.String r1 = "--pid="
            r2 = 0
            java.lang.ProcessBuilder r3 = new java.lang.ProcessBuilder     // Catch: java.lang.Throwable -> L68 java.lang.Exception -> L6a
            r4 = 5
            java.lang.String[] r4 = new java.lang.String[r4]     // Catch: java.lang.Throwable -> L68 java.lang.Exception -> L6a
            r5 = 0
            r4[r5] = r0     // Catch: java.lang.Throwable -> L68 java.lang.Exception -> L6a
            java.lang.StringBuilder r5 = new java.lang.StringBuilder     // Catch: java.lang.Throwable -> L68 java.lang.Exception -> L6a
            r5.<init>(r1)     // Catch: java.lang.Throwable -> L68 java.lang.Exception -> L6a
            int r1 = android.os.Process.myPid()     // Catch: java.lang.Throwable -> L68 java.lang.Exception -> L6a
            r5.append(r1)     // Catch: java.lang.Throwable -> L68 java.lang.Exception -> L6a
            java.lang.String r1 = r5.toString()     // Catch: java.lang.Throwable -> L68 java.lang.Exception -> L6a
            r5 = 1
            r4[r5] = r1     // Catch: java.lang.Throwable -> L68 java.lang.Exception -> L6a
            java.lang.String r1 = "-v"
            r6 = 2
            r4[r6] = r1     // Catch: java.lang.Throwable -> L68 java.lang.Exception -> L6a
            java.lang.String r1 = "threadtime"
            r6 = 3
            r4[r6] = r1     // Catch: java.lang.Throwable -> L68 java.lang.Exception -> L6a
            java.lang.String r1 = "*:W"
            r6 = 4
            r4[r6] = r1     // Catch: java.lang.Throwable -> L68 java.lang.Exception -> L6a
            r3.<init>(r4)     // Catch: java.lang.Throwable -> L68 java.lang.Exception -> L6a
            java.lang.ProcessBuilder r1 = r3.redirectErrorStream(r5)     // Catch: java.lang.Throwable -> L68 java.lang.Exception -> L6a
            java.lang.Process r1 = r1.start()     // Catch: java.lang.Throwable -> L68 java.lang.Exception -> L6a
            java.io.BufferedReader r3 = new java.io.BufferedReader     // Catch: java.lang.Exception -> L66 java.lang.Throwable -> L7b
            java.io.InputStreamReader r4 = new java.io.InputStreamReader     // Catch: java.lang.Exception -> L66 java.lang.Throwable -> L7b
            java.io.InputStream r5 = r1.getInputStream()     // Catch: java.lang.Exception -> L66 java.lang.Throwable -> L7b
            java.nio.charset.Charset r6 = java.nio.charset.StandardCharsets.UTF_8     // Catch: java.lang.Exception -> L66 java.lang.Throwable -> L7b
            r4.<init>(r5, r6)     // Catch: java.lang.Exception -> L66 java.lang.Throwable -> L7b
            r3.<init>(r4)     // Catch: java.lang.Exception -> L66 java.lang.Throwable -> L7b
        L4a:
            java.lang.String r4 = r3.readLine()     // Catch: java.lang.Throwable -> L5c
            if (r4 == 0) goto L56
            android.content.Context r5 = org.efootballrevival.runtimeprobe.DiagnosticLog.app     // Catch: java.lang.Throwable -> L5c
            record(r5, r0, r4, r2)     // Catch: java.lang.Throwable -> L5c
            goto L4a
        L56:
            r3.close()     // Catch: java.lang.Exception -> L66 java.lang.Throwable -> L7b
            if (r1 == 0) goto L7a
            goto L77
        L5c:
            r2 = move-exception
            r3.close()     // Catch: java.lang.Throwable -> L61
            goto L65
        L61:
            r3 = move-exception
            r2.addSuppressed(r3)     // Catch: java.lang.Exception -> L66 java.lang.Throwable -> L7b
        L65:
            throw r2     // Catch: java.lang.Exception -> L66 java.lang.Throwable -> L7b
        L66:
            r2 = move-exception
            goto L6e
        L68:
            r0 = move-exception
            goto L7d
        L6a:
            r1 = move-exception
            r7 = r2
            r2 = r1
            r1 = r7
        L6e:
            android.content.Context r3 = org.efootballrevival.runtimeprobe.DiagnosticLog.app     // Catch: java.lang.Throwable -> L7b
            java.lang.String r4 = "persistent capture unavailable"
            record(r3, r0, r4, r2)     // Catch: java.lang.Throwable -> L7b
            if (r1 == 0) goto L7a
        L77:
            r1.destroy()
        L7a:
            return
        L7b:
            r0 = move-exception
            r2 = r1
        L7d:
            if (r2 == 0) goto L82
            r2.destroy()
        L82:
            throw r0
        */
        throw new UnsupportedOperationException("Method not decompiled: org.efootballrevival.runtimeprobe.DiagnosticLog.lambda$install$1():void");
    }

    static /* synthetic */ Thread lambda$logcat$2(Runnable runnable) {
        Thread thread = new Thread(runnable, "diagnostic-logcat");
        thread.setDaemon(true);
        return thread;
    }

    static /* synthetic */ byte[] lambda$logcat$3(Process process) throws Exception {
        InputStream inputStream = process.getInputStream();
        try {
            byte[] read = read(inputStream);
            if (inputStream != null) {
                inputStream.close();
            }
            return read;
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

    private static String logcat() {
        ExecutorService newSingleThreadExecutor = Executors.newSingleThreadExecutor(new ThreadFactory() { // from class: org.efootballrevival.runtimeprobe.DiagnosticLog$$ExternalSyntheticLambda0
            @Override // java.util.concurrent.ThreadFactory
            public final Thread newThread(Runnable runnable) {
                return DiagnosticLog.lambda$logcat$2(runnable);
            }
        });
        final Process process = null;
        try {
            try {
                process = new ProcessBuilder("logcat", "-d", "-t", "1200", "--pid=" + Process.myPid(), "-v", "threadtime").redirectErrorStream(true).start();
                String str = new String((byte[]) newSingleThreadExecutor.submit(new Callable() { // from class: org.efootballrevival.runtimeprobe.DiagnosticLog$$ExternalSyntheticLambda1
                    @Override // java.util.concurrent.Callable
                    public final Object call() {
                        return DiagnosticLog.lambda$logcat$3(process);
                    }
                }).get(3L, TimeUnit.SECONDS), StandardCharsets.UTF_8);
                if (str.isEmpty()) {
                    str = "(no accessible log entries)\n";
                }
                if (process != null) {
                    process.destroy();
                }
                newSingleThreadExecutor.shutdownNow();
                return str;
            } catch (Exception e) {
                String str2 = "(logcat unavailable: " + e.getClass().getSimpleName() + ")\n";
                if (process != null) {
                    process.destroy();
                }
                newSingleThreadExecutor.shutdownNow();
                return str2;
            }
        } catch (Throwable th) {
            if (process != null) {
                process.destroy();
            }
            newSingleThreadExecutor.shutdownNow();
            throw th;
        }
    }

    private static byte[] read(InputStream inputStream) throws IOException {
        int read;
        ByteArrayOutputStream byteArrayOutputStream = new ByteArrayOutputStream();
        byte[] bArr = new byte[NanoHTTPD.HTTPSession.BUFSIZE];
        while (byteArrayOutputStream.size() < 524288 && (read = inputStream.read(bArr, 0, Math.min(NanoHTTPD.HTTPSession.BUFSIZE, 524288 - byteArrayOutputStream.size()))) > 0) {
            byteArrayOutputStream.write(bArr, 0, read);
        }
        return byteArrayOutputStream.toByteArray();
    }

    private static byte[] readAll(InputStream inputStream, int i) throws IOException {
        int read;
        ByteArrayOutputStream byteArrayOutputStream = new ByteArrayOutputStream();
        byte[] bArr = new byte[65536];
        while (byteArrayOutputStream.size() < i && (read = inputStream.read(bArr, 0, Math.min(65536, i - byteArrayOutputStream.size()))) > 0) {
            byteArrayOutputStream.write(bArr, 0, read);
        }
        return byteArrayOutputStream.toByteArray();
    }

    static synchronized void record(Context context, String str, String str2, Throwable th) {
        synchronized (DiagnosticLog.class) {
            try {
                File file = new File(context.getNoBackupFilesDir(), FILE);
                File parentFile = file.getParentFile();
                if (parentFile != null) {
                    parentFile.mkdirs();
                }
                StringBuilder sb = new StringBuilder(new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSSXXX", Locale.ROOT).format(new Date()));
                sb.append(" ");
                sb.append(clean(str));
                sb.append(" ");
                sb.append(clean(str2));
                if (th != null) {
                    StringWriter stringWriter = new StringWriter();
                    th.printStackTrace(new PrintWriter(stringWriter));
                    sb.append('\n');
                    sb.append(redact(stringWriter.toString().substring(0, Math.min(stringWriter.toString().length(), 32768))));
                }
                sb.append('\n');
                FileOutputStream fileOutputStream = new FileOutputStream(file, true);
                try {
                    fileOutputStream.write(sb.toString().getBytes(StandardCharsets.UTF_8));
                    fileOutputStream.close();
                    trim(file);
                } finally {
                }
            } catch (Exception unused) {
            }
        }
    }

    static void record(String str, String str2, Throwable th) {
        Context context = app;
        if (context != null) {
            record(context, str, str2, th);
        }
    }

    static String redact(String str) {
        return str.replaceAll("(?i)(bearer\\s+)[^\\s,;]+", "$1[redacted]").replaceAll("(?i)((?:password|passwd|token|secret|authorization|cookie|api[_-]?key)[\\\"']?\\s*[:=]\\s*[\\\"']?)[^\\s,;\\\"'}]+", "$1[redacted]").replaceAll("(?<![A-Za-z0-9._%+-])[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,253}\\.[A-Za-z]{2,63}", "[email]");
    }

    private static void trim(File file) throws IOException {
        if (file.length() <= 262144) {
            return;
        }
        FileInputStream fileInputStream = new FileInputStream(file);
        try {
            byte[] read = read(fileInputStream);
            fileInputStream.close();
            int max = Math.max(0, read.length - 262144);
            while (max < read.length && read[max] != 10) {
                max++;
            }
            AtomicFile atomicFile = new AtomicFile(file);
            FileOutputStream startWrite = atomicFile.startWrite();
            try {
                startWrite.write(read, Math.min(max + 1, read.length), Math.max(0, (read.length - max) - 1));
                atomicFile.finishWrite(startWrite);
            } catch (IOException e) {
                atomicFile.failWrite(startWrite);
                throw e;
            }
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
