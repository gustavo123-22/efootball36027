package org.efootballrevival.runtimeprobe;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashMap;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.ThreadFactory;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.Function;
import org.efootballrevival.runtimeprobe.DownloadRoutes;
import org.efootballrevival.runtimeprobe.OnlineChannel;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
final class DownloadRoutes {
    static volatile long FAILURE_TTL_MS = 300000;
    static volatile int PROBE_BYTES = 524288;
    static volatile long PROBE_TIMEOUT_MS = 3000;
    static volatile long RANK_MIN_BYTES = 8388608;
    private static final Map<String, Stat> STATS = new ConcurrentHashMap();
    private static volatile File store;

    /* JADX INFO: Access modifiers changed from: private */
    static final class Probe {
        volatile long bytes;
        volatile boolean cancelled;
        volatile boolean done;
        volatile long elapsedMs;
        volatile String error = "";
        final AtomicReference<OnlineChannel.Fetcher.Response> open = new AtomicReference<>();
        volatile boolean rangeOk;
        final String url;

        Probe(String str) {
            this.url = str;
        }
    }

    static final class Ranking {
        final boolean[] failed;
        final int[] order;
        final boolean[] rangeOk;

        Ranking(int[] iArr, boolean[] zArr, boolean[] zArr2) {
            this.order = iArr;
            this.rangeOk = zArr;
            this.failed = zArr2;
        }
    }

    static final class Stat {
        volatile long bytesPerSec;
        volatile int failures;
        final String host;
        volatile String lastError = "";
        volatile long measuredAt;
        volatile boolean ok;
        volatile int probes;
        volatile boolean rangeOk;

        Stat(String str) {
            this.host = str;
        }

        boolean failedNow() {
            return !this.ok && System.currentTimeMillis() - this.measuredAt < DownloadRoutes.FAILURE_TTL_MS;
        }
    }

    DownloadRoutes() {
    }

    static void attach(File file) {
        store = file == null ? null : new File(file, "download-routes.json");
    }

    private static String clip(String str) {
        String replace = str == null ? "" : str.replace('\n', ' ').replace('\r', ' ');
        return replace.length() > 160 ? replace.substring(0, 160) : replace;
    }

    static String host(String str) {
        try {
            String authority = URI.create(str).getAuthority();
            return authority == null ? str : authority.toLowerCase(Locale.ROOT);
        } catch (IllegalArgumentException unused) {
            return str;
        }
    }

    static String json() {
        ArrayList arrayList = new ArrayList(STATS.values());
        arrayList.sort(Comparator.comparing(new Function() { // from class: org.efootballrevival.runtimeprobe.DownloadRoutes$$ExternalSyntheticLambda1
            @Override // java.util.function.Function
            public final Object apply(Object obj) {
                String str;
                str = ((DownloadRoutes.Stat) obj).host;
                return str;
            }
        }));
        StringBuilder sb = new StringBuilder("{\"hosts\":[");
        for (int i = 0; i < arrayList.size(); i++) {
            Stat stat = (Stat) arrayList.get(i);
            if (i > 0) {
                sb.append(',');
            }
            sb.append("{\"host\":");
            sb.append(quote(stat.host));
            sb.append(",\"kibPerSec\":");
            sb.append(stat.bytesPerSec / 1024);
            sb.append(",\"ok\":");
            sb.append(stat.ok);
            sb.append(",\"rangeOk\":");
            sb.append(stat.rangeOk);
            sb.append(",\"probes\":");
            sb.append(stat.probes);
            sb.append(",\"failures\":");
            sb.append(stat.failures);
            sb.append(",\"measuredAt\":");
            sb.append(stat.measuredAt);
            sb.append(",\"lastError\":");
            sb.append(quote(stat.lastError));
            sb.append('}');
        }
        sb.append("]}");
        return sb.toString();
    }

    static /* synthetic */ Thread lambda$measure$1(Runnable runnable) {
        Thread thread = new Thread(runnable, "route-probe");
        thread.setDaemon(true);
        return thread;
    }

    static /* synthetic */ int lambda$rank$0(boolean z, long[] jArr, Integer num, Integer num2) {
        if (!z || (num.intValue() != 0 && num2.intValue() != 0)) {
            return Long.compare(jArr[num2.intValue()], jArr[num.intValue()]);
        }
        if (num.intValue() == 0) {
            return num2.intValue() == 0 ? 0 : -1;
        }
        return 1;
    }

    private static void measure(final OnlineChannel.Fetcher fetcher, List<Probe> list, final long j) {
        ExecutorService newFixedThreadPool = Executors.newFixedThreadPool(list.size(), new ThreadFactory() { // from class: org.efootballrevival.runtimeprobe.DownloadRoutes$$ExternalSyntheticLambda3
            @Override // java.util.concurrent.ThreadFactory
            public final Thread newThread(Runnable runnable) {
                return DownloadRoutes.lambda$measure$1(runnable);
            }
        });
        try {
            ArrayList<Future> arrayList = new ArrayList();
            for (final Probe probe : list) {
                arrayList.add(newFixedThreadPool.submit(new Runnable() { // from class: org.efootballrevival.runtimeprobe.DownloadRoutes$$ExternalSyntheticLambda4
                    @Override // java.lang.Runnable
                    public final void run() {
                        DownloadRoutes.runProbe(OnlineChannel.Fetcher.this, probe, j);
                    }
                }));
            }
            long nanoTime = System.nanoTime() + (PROBE_TIMEOUT_MS * 1000000);
            for (Future future : arrayList) {
                long nanoTime2 = nanoTime - System.nanoTime();
                if (nanoTime2 > 0) {
                    try {
                        future.get(nanoTime2, TimeUnit.NANOSECONDS);
                    } catch (InterruptedException unused) {
                        Thread.currentThread().interrupt();
                    } catch (ExecutionException | TimeoutException unused2) {
                    }
                }
            }
            for (Probe probe2 : list) {
                if (!probe2.done) {
                    probe2.cancelled = true;
                    if (probe2.error.isEmpty()) {
                        probe2.error = "timeout";
                    }
                    OnlineChannel.Fetcher.Response response = probe2.open.get();
                    if (response != null) {
                        response.abort();
                    }
                    if (probe2.elapsedMs == 0 && probe2.bytes > 0) {
                        probe2.elapsedMs = PROBE_TIMEOUT_MS;
                    }
                }
            }
        } finally {
            newFixedThreadPool.shutdownNow();
        }
    }

    private static String quote(String str) {
        StringBuilder sb = new StringBuilder("\"");
        for (char c : str.toCharArray()) {
            if (c == '\"' || c == '\\') {
                sb.append('\\');
                sb.append(c);
            } else if (c < ' ') {
                sb.append(' ');
            } else {
                sb.append(c);
            }
        }
        sb.append('\"');
        return sb.toString();
    }

    static Ranking rank(OnlineChannel.Fetcher fetcher, List<String> list, long j, boolean z) {
        long j2;
        int i;
        int size = list.size();
        boolean[] zArr = new boolean[size];
        boolean[] zArr2 = new boolean[size];
        ArrayList<Probe> arrayList = new ArrayList();
        HashMap hashMap = new HashMap();
        Iterator<String> it = list.iterator();
        while (true) {
            j2 = 0;
            i = 0;
            if (!it.hasNext()) {
                break;
            }
            String next = it.next();
            String host = host(next);
            Stat stat = stat(host);
            if (stat.measuredAt != 0 && (stat.ok || stat.failedNow())) {
                i = 1;
            }
            if (i == 0 && !hashMap.containsKey(host)) {
                Probe probe = new Probe(next);
                hashMap.put(host, probe);
                arrayList.add(probe);
            }
        }
        if (!arrayList.isEmpty()) {
            measure(fetcher, arrayList, j);
        }
        for (Probe probe2 : arrayList) {
            Stat stat2 = stat(host(probe2.url));
            synchronized (stat2) {
                stat2.probes++;
                stat2.measuredAt = System.currentTimeMillis();
                if (probe2.bytes > j2) {
                    stat2.ok = true;
                    stat2.bytesPerSec = (probe2.bytes * 1000) / Math.max(1L, probe2.elapsedMs);
                    stat2.rangeOk = probe2.rangeOk;
                    stat2.lastError = "";
                    j2 = 0;
                } else {
                    stat2.ok = false;
                    stat2.failures++;
                    j2 = 0;
                    stat2.bytesPerSec = 0L;
                    stat2.rangeOk = false;
                    stat2.lastError = clip(probe2.error);
                }
            }
        }
        if (!arrayList.isEmpty()) {
            save();
        }
        Integer[] numArr = new Integer[size];
        final long[] jArr = new long[size];
        for (int i2 = 0; i2 < size; i2++) {
            numArr[i2] = Integer.valueOf(i2);
            Stat stat3 = stat(host(list.get(i2)));
            zArr2[i2] = !stat3.ok;
            zArr[i2] = stat3.ok && stat3.rangeOk;
            jArr[i2] = stat3.ok ? stat3.bytesPerSec : -1L;
        }
        final boolean z2 = z && size > 0 && !zArr2[0];
        Arrays.sort(numArr, new Comparator() { // from class: org.efootballrevival.runtimeprobe.DownloadRoutes$$ExternalSyntheticLambda2
            @Override // java.util.Comparator
            public final int compare(Object obj, Object obj2) {
                return DownloadRoutes.lambda$rank$0(z2, jArr, (Integer) obj, (Integer) obj2);
            }
        });
        int[] iArr = new int[size];
        while (i < size) {
            iArr[i] = numArr[i].intValue();
            i++;
        }
        return new Ranking(iArr, zArr, zArr2);
    }

    static void recordFailure(String str, String str2) {
        Stat stat = stat(host(str));
        synchronized (stat) {
            stat.ok = false;
            stat.failures++;
            stat.measuredAt = System.currentTimeMillis();
            stat.lastError = clip(str2);
        }
        save();
    }

    static void recordTransfer(String str, long j, long j2) {
        if (j <= 0 || j2 <= 0) {
            return;
        }
        Stat stat = stat(host(str));
        synchronized (stat) {
            long j3 = (j * 1000) / j2;
            if (stat.bytesPerSec != 0) {
                j3 = (stat.bytesPerSec + j3) / 2;
            }
            stat.bytesPerSec = j3;
            stat.ok = true;
        }
    }

    static String report() {
        ArrayList<Stat> arrayList = new ArrayList(STATS.values());
        arrayList.sort(Comparator.comparing(new Function() { // from class: org.efootballrevival.runtimeprobe.DownloadRoutes$$ExternalSyntheticLambda5
            @Override // java.util.function.Function
            public final Object apply(Object obj) {
                String str;
                str = ((DownloadRoutes.Stat) obj).host;
                return str;
            }
        }));
        StringBuilder sb = new StringBuilder();
        if (arrayList.isEmpty()) {
            return "(no route measurements in this process)\n";
        }
        for (Stat stat : arrayList) {
            sb.append(stat.host);
            sb.append(": ");
            sb.append(stat.ok ? (stat.bytesPerSec / 1024) + " KiB/s" : "failed");
            sb.append(", range=");
            sb.append(stat.rangeOk);
            sb.append(", probes=");
            sb.append(stat.probes);
            sb.append(", failures=");
            sb.append(stat.failures);
            sb.append(stat.lastError.isEmpty() ? "" : ", last=" + stat.lastError);
            sb.append('\n');
        }
        return sb.toString();
    }

    static void reset() {
        STATS.clear();
    }

    /* JADX INFO: Access modifiers changed from: private */
    /* JADX WARN: Code restructure failed: missing block: B:35:0x00aa, code lost:
    
        if (r21.bytes > 0) goto L49;
     */
    /* JADX WARN: Code restructure failed: missing block: B:36:0x00d7, code lost:
    
        r21.elapsedMs = java.lang.Math.max(1L, (java.lang.System.nanoTime() - r2) / 1000000);
     */
    /* JADX WARN: Code restructure failed: missing block: B:60:0x00d5, code lost:
    
        if (r21.bytes > 0) goto L49;
     */
    /*
        Code decompiled incorrectly, please refer to instructions dump.
        To view partially-correct add '--show-bad-code' argument
    */
    public static void runProbe(org.efootballrevival.runtimeprobe.OnlineChannel.Fetcher r20, org.efootballrevival.runtimeprobe.DownloadRoutes.Probe r21, long r22) {
        /*
            Method dump skipped, instructions count: 264
            To view this dump add '--comments-level debug' option
        */
        throw new UnsupportedOperationException("Method not decompiled: org.efootballrevival.runtimeprobe.DownloadRoutes.runProbe(org.efootballrevival.runtimeprobe.OnlineChannel$Fetcher, org.efootballrevival.runtimeprobe.DownloadRoutes$Probe, long):void");
    }

    private static synchronized void save() {
        synchronized (DownloadRoutes.class) {
            File file = store;
            if (file == null) {
                return;
            }
            try {
                File file2 = new File(file.getPath() + ".tmp");
                FileOutputStream fileOutputStream = new FileOutputStream(file2);
                try {
                    fileOutputStream.write(json().getBytes(StandardCharsets.UTF_8));
                    fileOutputStream.close();
                    if (!file2.renameTo(file)) {
                        file.delete();
                        file2.renameTo(file);
                    }
                } catch (Throwable th) {
                    try {
                        fileOutputStream.close();
                    } catch (Throwable th2) {
                        th.addSuppressed(th2);
                    }
                    throw th;
                }
            } catch (IOException unused) {
            }
        }
    }

    static Stat stat(String str) {
        return STATS.computeIfAbsent(str, new Function() { // from class: org.efootballrevival.runtimeprobe.DownloadRoutes$$ExternalSyntheticLambda0
            @Override // java.util.function.Function
            public final Object apply(Object obj) {
                return new DownloadRoutes.Stat((String) obj);
            }
        });
    }
}
