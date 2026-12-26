package org.efootballrevival.runtimeprobe;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.InterruptedIOException;
import java.io.RandomAccessFile;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.ThreadFactory;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.function.ToIntFunction;
import org.efootballrevival.runtimeprobe.OnlineChannel;
import org.efootballrevival.runtimeprobe.ResourceInstaller;
import org.efootballrevival.runtimeprobe.SegmentedDownload;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
final class SegmentedDownload {
    static volatile long CHECKPOINT_BYTES = 4194304;
    static volatile long MAX_SEGMENT_BYTES = 33554432;
    static volatile long MIN_SEGMENT_BYTES = 2097152;
    static volatile long PROGRESS_INTERVAL_MS = 100;
    static volatile int SEGMENTS = 4;
    static volatile long SEGMENT_MIN_BYTES = 8388608;

    /* JADX INFO: Access modifiers changed from: private */
    static final class Run {
        final int attempts;
        final long before;
        volatile Throwable cancel;
        final long[] checkpointed;
        IOException failure;
        final OnlineChannel.Fetcher fetcher;
        volatile long lastProgress;
        final long[] mirrorBytes;
        final boolean[] noRange;
        final int[] order;
        final File part;
        final String phase;
        final ResourceInstaller.Progress progress;
        long reported;
        final State state;
        final int[] strikes;
        final long total;
        final List<String> urls;
        final long startedAt = System.nanoTime();
        final Set<OnlineChannel.Fetcher.Response> active = Collections.synchronizedSet(new HashSet());
        final AtomicBoolean aborted = new AtomicBoolean();
        final Object lock = new Object();
        int failureSegment = Integer.MAX_VALUE;

        Run(OnlineChannel.Fetcher fetcher, List<String> list, int[] iArr, boolean[] zArr, File file, State state, int i, ResourceInstaller.Progress progress, String str, long j, long j2) {
            this.fetcher = fetcher;
            this.urls = list;
            this.order = iArr;
            this.part = file;
            this.state = state;
            this.attempts = Math.max(1, i);
            this.progress = progress;
            this.phase = str;
            this.before = j;
            this.total = j2;
            this.noRange = new boolean[list.size()];
            this.strikes = new int[list.size()];
            if (zArr != null) {
                int i2 = 0;
                while (true) {
                    boolean[] zArr2 = this.noRange;
                    if (i2 >= zArr2.length) {
                        break;
                    }
                    zArr2[i2] = zArr[i2];
                    i2++;
                }
            }
            this.checkpointed = (long[]) state.done.clone();
            this.mirrorBytes = new long[list.size()];
        }

        void abort() {
            if (this.aborted.compareAndSet(false, true)) {
                synchronized (this.active) {
                    Iterator<OnlineChannel.Fetcher.Response> it = this.active.iterator();
                    while (it.hasNext()) {
                        it.next().abort();
                    }
                }
            }
        }

        synchronized boolean allNoRange() {
            for (int i : this.order) {
                if (!this.noRange[i]) {
                    return false;
                }
            }
            return true;
        }

        void checkpoint() throws IOException {
            synchronized (this.state) {
                SegmentedDownload.writeSidecar(this.part, this.state);
                long[] jArr = this.state.done;
                long[] jArr2 = this.checkpointed;
                System.arraycopy(jArr, 0, jArr2, 0, jArr2.length);
            }
        }

        /* renamed from: lambda$mirrorsNow$0$org-efootballrevival-runtimeprobe-SegmentedDownload$Run, reason: not valid java name */
        /* synthetic */ int m245x597daaae(Integer num) {
            return this.strikes[num.intValue()];
        }

        synchronized void markNoRange(int i) {
            this.noRange[i] = true;
        }

        synchronized int[] mirrorsNow() {
            int[] iArr;
            ArrayList arrayList = new ArrayList();
            for (int i : this.order) {
                if (!this.noRange[i]) {
                    arrayList.add(Integer.valueOf(i));
                }
            }
            arrayList.sort(Comparator.comparingInt(new ToIntFunction() { // from class: org.efootballrevival.runtimeprobe.SegmentedDownload$Run$$ExternalSyntheticLambda0
                @Override // java.util.function.ToIntFunction
                public final int applyAsInt(Object obj) {
                    return SegmentedDownload.Run.this.m245x597daaae((Integer) obj);
                }
            }));
            int size = arrayList.size();
            iArr = new int[size];
            for (int i2 = 0; i2 < size; i2++) {
                iArr[i2] = ((Integer) arrayList.get(i2)).intValue();
            }
            return iArr;
        }

        synchronized void noteFailure(int i, IOException iOException) {
            if (i < this.failureSegment) {
                this.failureSegment = i;
                this.failure = iOException;
            }
        }

        /* JADX WARN: Removed duplicated region for block: B:31:0x0046 A[Catch: all -> 0x004f, TryCatch #3 {, blocks: (B:4:0x0003, B:7:0x000d, B:10:0x000f, B:12:0x0015, B:14:0x0023, B:16:0x0025, B:17:0x0029, B:23:0x0031, B:24:0x003d, B:29:0x0042, B:31:0x0046, B:32:0x0048, B:33:0x004b, B:37:0x004e, B:19:0x002a, B:20:0x0030), top: B:3:0x0003, inners: #2 }] */
        /*
            Code decompiled incorrectly, please refer to instructions dump.
            To view partially-correct add '--show-bad-code' argument
        */
        void report(boolean r10) {
            /*
                r9 = this;
                java.lang.Object r0 = r9.lock
                monitor-enter(r0)
                java.util.concurrent.atomic.AtomicBoolean r1 = r9.aborted     // Catch: java.lang.Throwable -> L4f
                boolean r1 = r1.get()     // Catch: java.lang.Throwable -> L4f
                if (r1 == 0) goto Lf
                if (r10 != 0) goto Lf
                monitor-exit(r0)     // Catch: java.lang.Throwable -> L4f
                return
            Lf:
                long r1 = java.lang.System.nanoTime()     // Catch: java.lang.Throwable -> L4f
                if (r10 != 0) goto L25
                long r3 = r9.lastProgress     // Catch: java.lang.Throwable -> L4f
                long r3 = r1 - r3
                long r5 = org.efootballrevival.runtimeprobe.SegmentedDownload.PROGRESS_INTERVAL_MS     // Catch: java.lang.Throwable -> L4f
                r7 = 1000000(0xf4240, double:4.940656E-318)
                long r5 = r5 * r7
                int r10 = (r3 > r5 ? 1 : (r3 == r5 ? 0 : -1))
                if (r10 >= 0) goto L25
                monitor-exit(r0)     // Catch: java.lang.Throwable -> L4f
                return
            L25:
                r9.lastProgress = r1     // Catch: java.lang.Throwable -> L4f
                org.efootballrevival.runtimeprobe.SegmentedDownload$State r10 = r9.state     // Catch: java.lang.Throwable -> L4f
                monitor-enter(r10)     // Catch: java.lang.Throwable -> L4f
                org.efootballrevival.runtimeprobe.SegmentedDownload$State r1 = r9.state     // Catch: java.lang.Throwable -> L4c
                long r1 = r1.total()     // Catch: java.lang.Throwable -> L4c
                monitor-exit(r10)     // Catch: java.lang.Throwable -> L4c
                org.efootballrevival.runtimeprobe.ResourceInstaller$Progress r3 = r9.progress     // Catch: java.lang.Error -> L3f java.lang.RuntimeException -> L41 java.lang.Throwable -> L4f
                java.lang.String r4 = r9.phase     // Catch: java.lang.Error -> L3f java.lang.RuntimeException -> L41 java.lang.Throwable -> L4f
                long r5 = r9.before     // Catch: java.lang.Error -> L3f java.lang.RuntimeException -> L41 java.lang.Throwable -> L4f
                long r5 = r5 + r1
                long r7 = r9.total     // Catch: java.lang.Error -> L3f java.lang.RuntimeException -> L41 java.lang.Throwable -> L4f
                r3.update(r4, r5, r7)     // Catch: java.lang.Error -> L3f java.lang.RuntimeException -> L41 java.lang.Throwable -> L4f
                monitor-exit(r0)     // Catch: java.lang.Throwable -> L4f
                return
            L3f:
                r10 = move-exception
                goto L42
            L41:
                r10 = move-exception
            L42:
                java.lang.Throwable r1 = r9.cancel     // Catch: java.lang.Throwable -> L4f
                if (r1 != 0) goto L48
                r9.cancel = r10     // Catch: java.lang.Throwable -> L4f
            L48:
                r9.abort()     // Catch: java.lang.Throwable -> L4f
                throw r10     // Catch: java.lang.Throwable -> L4f
            L4c:
                r1 = move-exception
                monitor-exit(r10)     // Catch: java.lang.Throwable -> L4c
                throw r1     // Catch: java.lang.Throwable -> L4f
            L4f:
                r10 = move-exception
                monitor-exit(r0)     // Catch: java.lang.Throwable -> L4f
                throw r10
            */
            throw new UnsupportedOperationException("Method not decompiled: org.efootballrevival.runtimeprobe.SegmentedDownload.Run.report(boolean):void");
        }

        synchronized void strike(int i) {
            int[] iArr = this.strikes;
            iArr[i] = iArr[i] + 1;
        }
    }

    private static final class State {
        final long bytes;
        final long[] done;
        final long segSize;
        final String sha256;

        State(long j, String str, long j2, long[] jArr) {
            this.bytes = j;
            this.sha256 = str;
            this.segSize = j2;
            this.done = jArr;
        }

        int count() {
            return this.done.length;
        }

        String encode() {
            StringBuilder sb = new StringBuilder("EFSEG1 ");
            sb.append(this.bytes);
            sb.append(' ');
            sb.append(this.sha256);
            sb.append(' ');
            sb.append(this.segSize);
            sb.append('\n');
            int i = 0;
            while (i < this.done.length) {
                sb.append(i == 0 ? "" : " ");
                sb.append(this.done[i]);
                i++;
            }
            sb.append('\n');
            return sb.toString();
        }

        long length(int i) {
            long j = this.segSize;
            return Math.min(j, this.bytes - (i * j));
        }

        long start(int i) {
            return i * this.segSize;
        }

        long total() {
            long j = 0;
            for (long j2 : this.done) {
                j += j2;
            }
            return j;
        }
    }

    static final class Unsupported extends IOException {
        Unsupported(String str) {
            super(str);
        }
    }

    SegmentedDownload() {
    }

    static void collapseToPrefix(File file, long j, String str) throws IOException {
        if (sidecar(file).exists()) {
            State readSidecar = readSidecar(file, j, str);
            long j2 = 0;
            if (readSidecar != null) {
                for (int i = 0; i < readSidecar.count(); i++) {
                    j2 += readSidecar.done[i];
                    if (readSidecar.done[i] < readSidecar.length(i)) {
                        break;
                    }
                }
            }
            deleteSidecar(file);
            if (!file.isFile() || file.length() <= j2) {
                return;
            }
            RandomAccessFile randomAccessFile = new RandomAccessFile(file, "rw");
            try {
                randomAccessFile.setLength(j2);
                randomAccessFile.close();
            } catch (Throwable th) {
                try {
                    randomAccessFile.close();
                } catch (Throwable th2) {
                    th.addSuppressed(th2);
                }
                throw th;
            }
        }
    }

    static void deleteSidecar(File file) {
        File sidecar = sidecar(file);
        sidecar.delete();
        new File(sidecar.getPath() + ".tmp").delete();
    }

    static int download(OnlineChannel.Fetcher fetcher, List<String> list, int[] iArr, boolean[] zArr, int i, File file, long j, String str, long j2, long j3, ResourceInstaller.Progress progress, String str2) throws IOException {
        long j4;
        State state;
        int workersFor = workersFor(j);
        if (workersFor < 2) {
            throw new Unsupported("file too small for segments");
        }
        boolean z = false;
        for (int i2 : iArr) {
            if (zArr == null || !zArr[i2]) {
                z = true;
            }
        }
        if (!z) {
            throw new Unsupported("no mirror honours Range");
        }
        State readSidecar = readSidecar(file, j, str);
        if (readSidecar == null && sidecar(file).exists()) {
            deleteSidecar(file);
            file.delete();
        }
        if (file.isFile() && file.length() > j) {
            file.delete();
            deleteSidecar(file);
            readSidecar = null;
        }
        if (readSidecar == null) {
            long segmentSize = segmentSize(j, workersFor);
            int i3 = (int) (((j + segmentSize) - 1) / segmentSize);
            j4 = 0;
            State state2 = new State(j, str, segmentSize, new long[i3]);
            long length = file.isFile() ? file.length() : 0L;
            for (int i4 = 0; i4 < i3; i4++) {
                state2.done[i4] = Math.max(0L, Math.min(state2.length(i4), length - state2.start(i4)));
            }
            state = state2;
        } else {
            j4 = 0;
            state = readSidecar;
        }
        int max = Math.max(1, Math.min(workersFor, state.count()));
        long j5 = j4;
        State state3 = state;
        final Run run = new Run(fetcher, list, iArr, zArr, file, state, i, progress, str2, j2, j3);
        File parentFile = file.getParentFile();
        if (parentFile != null && !parentFile.isDirectory()) {
            parentFile.mkdirs();
        }
        run.checkpoint();
        RandomAccessFile randomAccessFile = new RandomAccessFile(file, "rw");
        try {
            if (randomAccessFile.length() < j) {
                randomAccessFile.setLength(j);
            }
            randomAccessFile.close();
            final ArrayDeque arrayDeque = new ArrayDeque();
            int i5 = 0;
            while (i5 < state3.count()) {
                State state4 = state3;
                if (state4.done[i5] < state4.length(i5)) {
                    arrayDeque.add(Integer.valueOf(i5));
                }
                i5++;
                state3 = state4;
            }
            State state5 = state3;
            ExecutorService newFixedThreadPool = Executors.newFixedThreadPool(max, new ThreadFactory() { // from class: org.efootballrevival.runtimeprobe.SegmentedDownload$$ExternalSyntheticLambda0
                @Override // java.util.concurrent.ThreadFactory
                public final Thread newThread(Runnable runnable) {
                    return SegmentedDownload.lambda$download$0(runnable);
                }
            });
            long nanoTime = System.nanoTime();
            state5.total();
            ArrayList arrayList = new ArrayList();
            try {
                run.report(true);
                for (int i6 = 0; i6 < max; i6++) {
                    arrayList.add(newFixedThreadPool.submit(new Runnable() { // from class: org.efootballrevival.runtimeprobe.SegmentedDownload$$ExternalSyntheticLambda1
                        @Override // java.lang.Runnable
                        public final void run() {
                            SegmentedDownload.worker(SegmentedDownload.Run.this, arrayDeque);
                        }
                    }));
                }
                Iterator it = arrayList.iterator();
                while (it.hasNext()) {
                    try {
                        ((Future) it.next()).get();
                    } catch (InterruptedException unused) {
                        run.abort();
                        Thread.currentThread().interrupt();
                        throw new InterruptedIOException("download interrupted");
                    } catch (ExecutionException e) {
                        Throwable cause = e.getCause();
                        if (run.cancel == null && !(cause instanceof IOException)) {
                            run.cancel = cause;
                        }
                        run.abort();
                    }
                }
                run.abort();
                newFixedThreadPool.shutdownNow();
                try {
                    newFixedThreadPool.awaitTermination(5L, TimeUnit.SECONDS);
                } catch (InterruptedException unused2) {
                    Thread.currentThread().interrupt();
                }
                try {
                    run.checkpoint();
                } catch (IOException unused3) {
                }
                Throwable th = run.cancel;
                if (th instanceof RuntimeException) {
                    throw ((RuntimeException) th);
                }
                if (th instanceof Error) {
                    throw ((Error) th);
                }
                if (th != null) {
                    throw new IOException("download worker failed", th);
                }
                long j6 = state5.total();
                if (j6 < j) {
                    IOException iOException = run.failure;
                    boolean z2 = iOException instanceof Unsupported;
                    if (z2 || (iOException == null && run.allNoRange())) {
                        collapseToPrefix(file, j, str);
                        if (z2) {
                            throw iOException;
                        }
                        throw new Unsupported("Range not supported");
                    }
                    if (iOException != null) {
                        throw iOException;
                    }
                    throw new IOException("download incomplete " + j6 + "/" + j);
                }
                long max2 = Math.max(1L, (System.nanoTime() - nanoTime) / 1000000);
                for (int i7 = 0; i7 < list.size(); i7++) {
                    if (run.mirrorBytes[i7] > j5) {
                        DownloadRoutes.recordTransfer(list.get(i7), run.mirrorBytes[i7], max2);
                    }
                }
                randomAccessFile = new RandomAccessFile(file, "rw");
                try {
                    randomAccessFile.getFD().sync();
                    if (randomAccessFile.length() != j) {
                        throw new IOException("download incomplete " + randomAccessFile.length() + "/" + j);
                    }
                    randomAccessFile.close();
                    MessageDigest digest = ResourceInstaller.digest();
                    FileInputStream fileInputStream = new FileInputStream(file);
                    try {
                        byte[] bArr = new byte[1048576];
                        while (true) {
                            int read = fileInputStream.read(bArr);
                            if (read == -1) {
                                break;
                            }
                            digest.update(bArr, 0, read);
                        }
                        fileInputStream.close();
                        if (!ResourceInstaller.hex(digest.digest()).equals(str)) {
                            file.delete();
                            deleteSidecar(file);
                            throw new IOException("download hash mismatch");
                        }
                        deleteSidecar(file);
                        run.report(true);
                        if (iArr.length > 0) {
                            return iArr[0];
                        }
                        return 0;
                    } finally {
                    }
                } finally {
                }
            } finally {
            }
        } finally {
        }
    }

    private static void fetchSegment(Run run, RandomAccessFile randomAccessFile, int i, int i2, byte[] bArr) throws IOException {
        long start;
        long start2;
        long j;
        long j2;
        State state = run.state;
        synchronized (state) {
            start = state.start(i) + state.done[i];
            start2 = (state.start(i) + state.length(i)) - 1;
        }
        if (start > start2) {
            return;
        }
        OnlineChannel.Fetcher.Response open = run.fetcher.open(run.urls.get(i2), start, start2);
        try {
            run.active.add(open);
            try {
                if (run.aborted.get()) {
                    throw new IOException("aborted");
                }
                if (!open.partial) {
                    throw new Unsupported("server ignored Range");
                }
                long j3 = start;
                long j4 = 0;
                while (true) {
                    if (j3 > start2) {
                        j = start;
                        j2 = start2;
                        break;
                    }
                    j = start;
                    j2 = start2;
                    int read = open.body.read(bArr, 0, (int) Math.min(bArr.length, (start2 - j3) + 1));
                    if (read == -1) {
                        break;
                    }
                    randomAccessFile.seek(j3);
                    randomAccessFile.write(bArr, 0, read);
                    long j5 = read;
                    j3 += j5;
                    j4 += j5;
                    synchronized (state) {
                        long[] jArr = state.done;
                        jArr[i] = jArr[i] + j5;
                    }
                    synchronized (run) {
                        long[] jArr2 = run.mirrorBytes;
                        jArr2[i2] = jArr2[i2] + j5;
                    }
                    if (j4 >= CHECKPOINT_BYTES) {
                        randomAccessFile.getFD().sync();
                        run.checkpoint();
                        j4 = 0;
                    }
                    run.report(false);
                    if (run.aborted.get()) {
                        throw new IOException("aborted");
                    }
                    start = j;
                    start2 = j2;
                }
                if (j3 > start2) {
                    randomAccessFile.getFD().sync();
                    if (open != null) {
                        open.close();
                        return;
                    }
                    return;
                }
                throw new IOException("short segment " + i + " (" + (j3 - j) + " of " + ((j2 - j) + 1) + ")");
            } finally {
                run.active.remove(open);
            }
        } finally {
        }
    }

    static /* synthetic */ Thread lambda$download$0(Runnable runnable) {
        Thread thread = new Thread(runnable, "segment-download");
        thread.setDaemon(true);
        return thread;
    }

    private static State readSidecar(File file, long j, String str) {
        File sidecar = sidecar(file);
        if (sidecar.isFile() && sidecar.length() <= 1048576) {
            try {
                BufferedReader bufferedReader = new BufferedReader(new InputStreamReader(new FileInputStream(sidecar), StandardCharsets.UTF_8));
                try {
                    String[] split = bufferedReader.readLine().split(" ");
                    if (split.length == 4) {
                        if (split[0].equals("EFSEG1") && Long.parseLong(split[1]) == j && split[2].equals(str)) {
                            long parseLong = Long.parseLong(split[3]);
                            if (parseLong <= 0) {
                                bufferedReader.close();
                                return null;
                            }
                            int i = (int) (((j + parseLong) - 1) / parseLong);
                            String[] split2 = bufferedReader.readLine().trim().split(" ");
                            if (split2.length != i) {
                                bufferedReader.close();
                                return null;
                            }
                            long[] jArr = new long[i];
                            State state = new State(j, str, parseLong, jArr);
                            for (int i2 = 0; i2 < i; i2++) {
                                long parseLong2 = Long.parseLong(split2[i2]);
                                jArr[i2] = parseLong2;
                                if (parseLong2 < 0 || parseLong2 > state.length(i2)) {
                                    bufferedReader.close();
                                    return null;
                                }
                            }
                            bufferedReader.close();
                            return state;
                        }
                    }
                    bufferedReader.close();
                    return null;
                } finally {
                }
            } catch (IOException | RuntimeException unused) {
            }
        }
        return null;
    }

    private static void segment(Run run, RandomAccessFile randomAccessFile, int i, byte[] bArr) throws IOException {
        long j;
        long j2;
        State state = run.state;
        IOException e = null;
        for (int i2 : run.mirrorsNow()) {
            int i3 = 0;
            while (i3 < run.attempts) {
                if (run.aborted.get()) {
                    throw new IOException("aborted");
                }
                synchronized (state) {
                    j = state.done[i];
                }
                try {
                    fetchSegment(run, randomAccessFile, i, i2, bArr);
                    if (state.done[i] >= state.length(i)) {
                        return;
                    }
                } catch (Unsupported e2) {
                    e = e2;
                    run.markNoRange(i2);
                } catch (IOException e3) {
                    e = e3;
                }
                synchronized (state) {
                    j2 = state.done[i];
                }
                if (j2 <= j) {
                    i3++;
                }
            }
            if (state.done[i] >= state.length(i)) {
                return;
            }
            if (!(e instanceof Unsupported) && !run.aborted.get()) {
                run.strike(i2);
                DownloadRoutes.recordFailure(run.urls.get(i2), String.valueOf(e == null ? "" : e.getMessage()));
            }
        }
        if (run.allNoRange()) {
            throw new Unsupported("Range not supported by any mirror");
        }
        if (e != null) {
            throw e;
        }
        throw new IOException("segment " + i + " failed");
    }

    static long segmentSize(long j, int i) {
        long j2 = i * 2;
        return Math.min(MAX_SEGMENT_BYTES, Math.max(MIN_SEGMENT_BYTES, ((j + j2) - 1) / j2));
    }

    static File sidecar(File file) {
        return new File(file.getPath() + ".seg");
    }

    /* JADX INFO: Access modifiers changed from: private */
    /* JADX WARN: Removed duplicated region for block: B:50:0x005e  */
    /*
        Code decompiled incorrectly, please refer to instructions dump.
        To view partially-correct add '--show-bad-code' argument
    */
    public static void worker(org.efootballrevival.runtimeprobe.SegmentedDownload.Run r4, java.util.Deque<java.lang.Integer> r5) {
        /*
            java.io.RandomAccessFile r0 = new java.io.RandomAccessFile     // Catch: java.lang.Error -> L57 java.lang.RuntimeException -> L59 java.io.IOException -> L64
            java.io.File r1 = r4.part     // Catch: java.lang.Error -> L57 java.lang.RuntimeException -> L59 java.io.IOException -> L64
            java.lang.String r2 = "rw"
            r0.<init>(r1, r2)     // Catch: java.lang.Error -> L57 java.lang.RuntimeException -> L59 java.io.IOException -> L64
            r1 = 262144(0x40000, float:3.67342E-40)
            byte[] r1 = new byte[r1]     // Catch: java.lang.Throwable -> L4d
        Ld:
            java.util.concurrent.atomic.AtomicBoolean r2 = r4.aborted     // Catch: java.lang.Throwable -> L4d
            boolean r2 = r2.get()     // Catch: java.lang.Throwable -> L4d
            if (r2 != 0) goto L49
            monitor-enter(r5)     // Catch: java.lang.Throwable -> L4d
            java.lang.Object r2 = r5.poll()     // Catch: java.lang.Throwable -> L46
            java.lang.Integer r2 = (java.lang.Integer) r2     // Catch: java.lang.Throwable -> L46
            monitor-exit(r5)     // Catch: java.lang.Throwable -> L46
            if (r2 != 0) goto L23
            r0.close()     // Catch: java.lang.Error -> L57 java.lang.RuntimeException -> L59 java.io.IOException -> L64
            return
        L23:
            int r3 = r2.intValue()     // Catch: java.io.IOException -> L2b java.lang.Throwable -> L4d
            segment(r4, r0, r3, r1)     // Catch: java.io.IOException -> L2b java.lang.Throwable -> L4d
            goto Ld
        L2b:
            r5 = move-exception
            java.util.concurrent.atomic.AtomicBoolean r1 = r4.aborted     // Catch: java.lang.Throwable -> L4d
            boolean r1 = r1.get()     // Catch: java.lang.Throwable -> L4d
            if (r1 == 0) goto L38
            boolean r1 = r5 instanceof org.efootballrevival.runtimeprobe.SegmentedDownload.Unsupported     // Catch: java.lang.Throwable -> L4d
            if (r1 == 0) goto L3f
        L38:
            int r1 = r2.intValue()     // Catch: java.lang.Throwable -> L4d
            r4.noteFailure(r1, r5)     // Catch: java.lang.Throwable -> L4d
        L3f:
            r4.abort()     // Catch: java.lang.Throwable -> L4d
            r0.close()     // Catch: java.lang.Error -> L57 java.lang.RuntimeException -> L59 java.io.IOException -> L64
            return
        L46:
            r1 = move-exception
            monitor-exit(r5)     // Catch: java.lang.Throwable -> L46
            throw r1     // Catch: java.lang.Throwable -> L4d
        L49:
            r0.close()     // Catch: java.lang.Error -> L57 java.lang.RuntimeException -> L59 java.io.IOException -> L64
            goto L6c
        L4d:
            r5 = move-exception
            r0.close()     // Catch: java.lang.Throwable -> L52
            goto L56
        L52:
            r0 = move-exception
            r5.addSuppressed(r0)     // Catch: java.lang.Error -> L57 java.lang.RuntimeException -> L59 java.io.IOException -> L64
        L56:
            throw r5     // Catch: java.lang.Error -> L57 java.lang.RuntimeException -> L59 java.io.IOException -> L64
        L57:
            r5 = move-exception
            goto L5a
        L59:
            r5 = move-exception
        L5a:
            java.lang.Throwable r0 = r4.cancel
            if (r0 != 0) goto L60
            r4.cancel = r5
        L60:
            r4.abort()
            goto L6c
        L64:
            r5 = move-exception
            r0 = 0
            r4.noteFailure(r0, r5)
            r4.abort()
        L6c:
            return
        */
        throw new UnsupportedOperationException("Method not decompiled: org.efootballrevival.runtimeprobe.SegmentedDownload.worker(org.efootballrevival.runtimeprobe.SegmentedDownload$Run, java.util.Deque):void");
    }

    static int workersFor(long j) {
        if (j < SEGMENT_MIN_BYTES) {
            return 1;
        }
        return (int) Math.max(1L, Math.min(SEGMENTS, j / MIN_SEGMENT_BYTES));
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static void writeSidecar(File file, State state) throws IOException {
        File sidecar = sidecar(file);
        File file2 = new File(sidecar.getPath() + ".tmp");
        FileOutputStream fileOutputStream = new FileOutputStream(file2);
        try {
            fileOutputStream.write(state.encode().getBytes(StandardCharsets.UTF_8));
            fileOutputStream.close();
            if (file2.renameTo(sidecar)) {
                return;
            }
            sidecar.delete();
            if (!file2.renameTo(sidecar)) {
                throw new IOException("cannot write segment progress");
            }
        } catch (Throwable th) {
            try {
                fileOutputStream.close();
            } catch (Throwable th2) {
                th.addSuppressed(th2);
            }
            throw th;
        }
    }
}
