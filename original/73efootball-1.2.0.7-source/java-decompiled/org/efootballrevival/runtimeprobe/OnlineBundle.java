package org.efootballrevival.runtimeprobe;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InterruptedIOException;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ThreadFactory;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import org.efootballrevival.runtimeprobe.DownloadRoutes;
import org.efootballrevival.runtimeprobe.OnlineChannel;
import org.efootballrevival.runtimeprobe.ResourceInstaller;
import org.efootballrevival.runtimeprobe.SegmentedDownload;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
public final class OnlineBundle implements ResourceInstaller.StagedSource {
    static volatile int OBJECT_PARALLELISM = 4;
    static final int PACK_MIN_MISSING = 64;
    private final int attemptsPerMirror;
    private final OnlineChannel.Fetcher fetcher;
    private final Lookup lookup;
    private OldFiles oldFiles;
    private boolean pinRoute;

    /* JADX INFO: Access modifiers changed from: private */
    static final class Agg {
        volatile Throwable cancel;
        long done;
        long lastNs;
        final ResourceInstaller.Progress progress;
        long total;

        Agg(ResourceInstaller.Progress progress, long j) {
            this.progress = progress;
            this.total = j;
        }

        synchronized void add(String str, long j) {
            rethrow();
            this.done = Math.max(0L, this.done + j);
            long nanoTime = System.nanoTime();
            long j2 = this.done;
            long j3 = this.total;
            if (j2 < j3) {
                long j4 = this.lastNs;
                if (j4 != 0 && nanoTime - j4 < 100000000) {
                    return;
                }
            }
            this.lastNs = nanoTime;
            try {
                this.progress.update(str, Math.min(j2, j3), this.total);
            } catch (Error | RuntimeException e) {
                this.cancel = e;
                throw e;
            }
        }

        synchronized void addTotal(long j) {
            this.total += j;
        }

        void rethrow() {
            Throwable th = this.cancel;
            if (th instanceof RuntimeException) {
                throw ((RuntimeException) th);
            }
            if (th instanceof Error) {
                throw ((Error) th);
            }
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    interface ItemTask {
        void run(ResourceInstaller.Item item) throws IOException;
    }

    public interface Lookup {
        OnlineChannel.Bundle bundle() throws IOException;
    }

    public interface OldFiles {
        File find(String str, String str2) throws IOException;
    }

    private static final class Plan {
        final OnlineChannel.FileDelta delta;
        final File old;

        Plan(OnlineChannel.FileDelta fileDelta, File file) {
            this.delta = fileDelta;
            this.old = file;
        }
    }

    private static final class Sub implements ResourceInstaller.Progress {
        final Agg agg;
        long last;

        Sub(Agg agg) {
            this.agg = agg;
        }

        void discard() {
            long j = this.last;
            this.last = 0L;
            if (j != 0) {
                this.agg.add("download", -j);
            }
        }

        @Override // org.efootballrevival.runtimeprobe.ResourceInstaller.Progress
        public void update(String str, long j, long j2) {
            long j3 = j - this.last;
            this.last = j;
            if (j3 != 0) {
                this.agg.add(str, j3);
            }
        }
    }

    public OnlineBundle(Lookup lookup, OnlineChannel.Fetcher fetcher, int i) {
        this.lookup = lookup;
        this.fetcher = fetcher;
        this.attemptsPerMirror = Math.max(1, i);
    }

    private static void delete(File file) throws IOException {
        if (file.exists() && !file.delete()) {
            throw new IOException("cannot remove bad download");
        }
    }

    private static void download(OnlineChannel.Fetcher fetcher, String str, File file, long j, String str2, long j2, long j3, ResourceInstaller.Progress progress, String str3) throws IOException {
        SegmentedDownload.collapseToPrefix(file, j, str2);
        long length = file.isFile() ? file.length() : 0L;
        if (length > j) {
            delete(file);
            length = 0;
        }
        if (length < j || j == 0) {
            OnlineChannel.Fetcher.Response open = fetcher.open(str, length);
            if (length > 0) {
                try {
                    if (!open.partial) {
                        length = 0;
                    }
                } finally {
                }
            }
            FileOutputStream fileOutputStream = new FileOutputStream(file, length > 0);
            try {
                byte[] bArr = new byte[1048576];
                while (true) {
                    int read = open.body.read(bArr);
                    if (read != -1) {
                        length += read;
                        if (length > j) {
                            fileOutputStream.close();
                            delete(file);
                            throw new IOException("download larger than expected");
                        }
                        fileOutputStream.write(bArr, 0, read);
                        progress.update(str3, j2 + length, j3);
                    } else {
                        fileOutputStream.getFD().sync();
                        fileOutputStream.close();
                        if (open != null) {
                            open.close();
                        }
                    }
                }
            } finally {
            }
        }
        if (file.length() != j) {
            throw new IOException("download incomplete " + file.length() + "/" + j);
        }
        MessageDigest digest = ResourceInstaller.digest();
        FileInputStream fileInputStream = new FileInputStream(file);
        try {
            byte[] bArr2 = new byte[1048576];
            while (true) {
                int read2 = fileInputStream.read(bArr2);
                if (read2 == -1) {
                    break;
                } else {
                    digest.update(bArr2, 0, read2);
                }
            }
            fileInputStream.close();
            if (ResourceInstaller.hex(digest.digest()).equals(str2)) {
                return;
            }
            delete(file);
            throw new IOException("download hash mismatch");
        } finally {
        }
    }

    static int fetchFile(OnlineChannel.Fetcher fetcher, List<String> list, int i, int i2, File file, long j, String str, long j2, long j3, ResourceInstaller.Progress progress, String str2) throws IOException {
        return fetchFile(fetcher, list, i, i2, file, j, str, j2, j3, progress, str2, "download");
    }

    static int fetchFile(OnlineChannel.Fetcher fetcher, List<String> list, int i, int i2, File file, long j, String str, long j2, long j3, ResourceInstaller.Progress progress, String str2, String str3) throws IOException {
        return fetchFile(fetcher, list, i, i2, file, j, str, j2, j3, progress, str2, str3, false);
    }

    static int fetchFile(OnlineChannel.Fetcher fetcher, List<String> list, int i, int i2, File file, long j, String str, long j2, long j3, ResourceInstaller.Progress progress, String str2, String str3, boolean z) throws IOException {
        int[] iArr;
        boolean[] zArr;
        int i3;
        int i4;
        int i5;
        if (list.isEmpty()) {
            throw new IOException(str2);
        }
        int size = list.size();
        int[] iArr2 = new int[size];
        for (int i6 = 0; i6 < size; i6++) {
            iArr2[i6] = (i + i6) % list.size();
        }
        IOException iOException = null;
        if (list.size() <= 1 || j < DownloadRoutes.RANK_MIN_BYTES) {
            iArr = iArr2;
            zArr = null;
        } else {
            DownloadRoutes.Ranking rank = DownloadRoutes.rank(fetcher, list, j, z);
            int[] iArr3 = rank.order;
            int size2 = list.size();
            zArr = new boolean[size2];
            for (int i7 = 0; i7 < size2; i7++) {
                zArr[i7] = (rank.failed[i7] || rank.rangeOk[i7]) ? false : true;
            }
            iArr = iArr3;
        }
        if (SegmentedDownload.workersFor(j) > 1) {
            try {
                return SegmentedDownload.download(fetcher, list, iArr, zArr, i2, file, j, str, j2, j3, progress, str3);
            } catch (SegmentedDownload.Unsupported | IOException e) {
                iOException = e;
            }
        }
        int i8 = 0;
        while (i8 < list.size()) {
            int i9 = iArr[i8];
            int i10 = i2;
            int i11 = 0;
            int i12 = 1;
            while (i11 < Math.max(i12, i10)) {
                try {
                    i4 = i8;
                    i5 = i12;
                    i3 = i11;
                } catch (IOException e2) {
                    e = e2;
                    i3 = i11;
                    i4 = i8;
                    i5 = i12;
                }
                try {
                    download(fetcher, list.get(i9), file, j, str, j2, j3, progress, str3);
                    return i9;
                } catch (IOException e3) {
                    e = e3;
                    iOException = e;
                    i11 = i3 + 1;
                    i10 = i2;
                    i12 = i5;
                    i8 = i4;
                }
            }
            int i13 = i8;
            if (list.size() > i12 && j >= DownloadRoutes.RANK_MIN_BYTES) {
                DownloadRoutes.recordFailure(list.get(i9), String.valueOf(iOException == null ? "" : iOException.getMessage()));
            }
            i8 = i13 + 1;
        }
        throw new IOException(str2, iOException);
    }

    /* JADX WARN: Type inference failed for: r8v11, types: [int] */
    /* JADX WARN: Type inference failed for: r8v3 */
    /* JADX WARN: Type inference failed for: r8v4 */
    /* JADX WARN: Type inference failed for: r8v5 */
    /* JADX WARN: Type inference failed for: r8v6 */
    /* JADX WARN: Type inference failed for: r8v9 */
    private void fetchItem(OnlineChannel.Bundle bundle, ResourceInstaller.Item item, Plan plan, File file, ResourceInstaller.Move move, Agg agg, AtomicInteger atomicInteger) throws IOException {
        File file2;
        File file3;
        Sub sub;
        ?? r8;
        File resolve = ResourceInstaller.resolve(file, item.path, move);
        File resolve2 = ResourceInstaller.resolve(file, item.path + ".download", move);
        File parentFile = resolve.getParentFile();
        if (!parentFile.isDirectory() && !parentFile.mkdirs() && !parentFile.isDirectory()) {
            throw new IOException("create stage directory failed");
        }
        Sub sub2 = new Sub(agg);
        if (plan != null) {
            File resolve3 = ResourceInstaller.resolve(file, item.path + ".delta", move);
            try {
            } catch (IOException unused) {
                r8 = resolve;
                file3 = resolve2;
                sub = sub2;
            }
            try {
                try {
                    sub = sub2;
                } catch (IOException unused2) {
                    sub = sub2;
                }
                try {
                    atomicInteger.set(fetchFile(this.fetcher, bundle.urlsFor(plan.delta.patchSha256), atomicInteger.get(), this.attemptsPerMirror, resolve3, plan.delta.patchBytes, plan.delta.patchSha256, 0L, plan.delta.patchBytes, sub, "RESOURCE_DOWNLOAD_FAILED delta " + item.path, "download", this.pinRoute));
                    file3 = resolve2;
                    try {
                        String apply = ResourceDelta.apply(plan.old, resolve3, file3);
                        r8 = (file3.length() > item.bytes ? 1 : (file3.length() == item.bytes ? 0 : -1));
                        try {
                            if (r8 != 0 || !apply.equals(item.hash)) {
                                delete(file3);
                                throw new IOException("delta result differs from manifest");
                            }
                            delete(resolve3);
                            move.replace(file3, resolve);
                            return;
                        } catch (IOException unused3) {
                            delete(file3);
                            delete(resolve3);
                            sub.discard();
                            agg.addTotal(item.bytes - plan.delta.patchBytes);
                            file2 = r8;
                            atomicInteger.set(fetchFile(this.fetcher, bundle.urlsFor(item.hash), atomicInteger.get(), this.attemptsPerMirror, file3, item.bytes, item.hash, 0L, item.bytes, sub, "RESOURCE_DOWNLOAD_FAILED " + item.path, "download", this.pinRoute));
                            move.replace(file3, file2);
                        }
                    } catch (IOException unused4) {
                        r8 = resolve;
                    }
                } catch (IOException unused5) {
                    r8 = resolve;
                    file3 = resolve2;
                    delete(file3);
                    delete(resolve3);
                    sub.discard();
                    agg.addTotal(item.bytes - plan.delta.patchBytes);
                    file2 = r8;
                    atomicInteger.set(fetchFile(this.fetcher, bundle.urlsFor(item.hash), atomicInteger.get(), this.attemptsPerMirror, file3, item.bytes, item.hash, 0L, item.bytes, sub, "RESOURCE_DOWNLOAD_FAILED " + item.path, "download", this.pinRoute));
                    move.replace(file3, file2);
                }
            } catch (IOException unused6) {
                r8 = resolve;
                file3 = resolve2;
                sub = sub2;
                delete(file3);
                delete(resolve3);
                sub.discard();
                agg.addTotal(item.bytes - plan.delta.patchBytes);
                file2 = r8;
                atomicInteger.set(fetchFile(this.fetcher, bundle.urlsFor(item.hash), atomicInteger.get(), this.attemptsPerMirror, file3, item.bytes, item.hash, 0L, item.bytes, sub, "RESOURCE_DOWNLOAD_FAILED " + item.path, "download", this.pinRoute));
                move.replace(file3, file2);
            }
        } else {
            file2 = resolve;
            file3 = resolve2;
            sub = sub2;
        }
        atomicInteger.set(fetchFile(this.fetcher, bundle.urlsFor(item.hash), atomicInteger.get(), this.attemptsPerMirror, file3, item.bytes, item.hash, 0L, item.bytes, sub, "RESOURCE_DOWNLOAD_FAILED " + item.path, "download", this.pinRoute));
        move.replace(file3, file2);
    }

    /* JADX WARN: Code restructure failed: missing block: B:69:0x021a, code lost:
    
        throw new java.io.IOException("pack entry larger than manifest: " + r9.path);
     */
    /* JADX WARN: Code restructure failed: missing block: B:81:0x024d, code lost:
    
        delete(r11);
     */
    /* JADX WARN: Code restructure failed: missing block: B:82:0x0268, code lost:
    
        throw new java.io.IOException("RESOURCE_DOWNLOAD_FAILED pack entry differs from manifest: " + r9.path);
     */
    /*
        Code decompiled incorrectly, please refer to instructions dump.
        To view partially-correct add '--show-bad-code' argument
    */
    private void fillFromPack(org.efootballrevival.runtimeprobe.OnlineChannel.Bundle r35, java.io.File r36, java.util.List<org.efootballrevival.runtimeprobe.ResourceInstaller.Item> r37, org.efootballrevival.runtimeprobe.ResourceInstaller.Move r38, org.efootballrevival.runtimeprobe.ResourceInstaller.Progress r39) throws java.io.IOException {
        /*
            Method dump skipped, instructions count: 745
            To view this dump add '--comments-level debug' option
        */
        throw new UnsupportedOperationException("Method not decompiled: org.efootballrevival.runtimeprobe.OnlineBundle.fillFromPack(org.efootballrevival.runtimeprobe.OnlineChannel$Bundle, java.io.File, java.util.List, org.efootballrevival.runtimeprobe.ResourceInstaller$Move, org.efootballrevival.runtimeprobe.ResourceInstaller$Progress):void");
    }

    private void fillObjects(OnlineChannel.Bundle bundle, final File file, List<ResourceInstaller.Item> list, final ResourceInstaller.Move move, ResourceInstaller.Progress progress) throws IOException {
        int i;
        Iterator<ResourceInstaller.Item> it;
        long j;
        OnlineChannel.Bundle bundle2 = bundle;
        final HashMap hashMap = new HashMap();
        int i2 = 0;
        if (this.oldFiles != null) {
            Iterator<ResourceInstaller.Item> it2 = list.iterator();
            i = 0;
            while (it2.hasNext()) {
                if (bundle2.fileDeltas.containsKey(it2.next().hash)) {
                    i++;
                }
            }
        } else {
            i = 0;
        }
        Iterator<ResourceInstaller.Item> it3 = list.iterator();
        long j2 = 0;
        long j3 = -1;
        String str = null;
        while (it3.hasNext()) {
            ResourceInstaller.Item next = it3.next();
            if (i <= 0 || !bundle2.fileDeltas.containsKey(next.hash)) {
                it = it3;
                j = j3;
            } else {
                it = it3;
                j = j3;
                progress.update("compare", i2, i);
                i2++;
            }
            Plan planDelta = planDelta(bundle2, next);
            if (planDelta != null) {
                hashMap.put(next.path, planDelta);
            }
            j3 = planDelta != null ? planDelta.delta.patchBytes : next.bytes;
            j2 += j3;
            if (j3 > j) {
                str = planDelta != null ? planDelta.delta.patchSha256 : next.hash;
            } else {
                j3 = j;
            }
            it3 = it;
        }
        long j4 = j3;
        if (i > 0) {
            long j5 = i;
            progress.update("compare", j5, j5);
        }
        if (str != null && bundle2.objectUrls.size() > 1 && j2 >= DownloadRoutes.RANK_MIN_BYTES) {
            progress.update("connect", 0L, 1L);
            bundle2 = bundle2.withTemplateOrder(DownloadRoutes.rank(this.fetcher, bundle2.urlsFor(str), j4, this.pinRoute).order);
        }
        final OnlineChannel.Bundle bundle3 = bundle2;
        final Agg agg = new Agg(progress, j2);
        final AtomicInteger atomicInteger = new AtomicInteger();
        ArrayList arrayList = new ArrayList();
        ArrayList arrayList2 = new ArrayList();
        for (ResourceInstaller.Item item : list) {
            (item.bytes >= SegmentedDownload.SEGMENT_MIN_BYTES ? arrayList2 : arrayList).add(item);
        }
        runItems(arrayList, Math.max(1, OBJECT_PARALLELISM), new ItemTask() { // from class: org.efootballrevival.runtimeprobe.OnlineBundle$$ExternalSyntheticLambda4
            @Override // org.efootballrevival.runtimeprobe.OnlineBundle.ItemTask
            public final void run(ResourceInstaller.Item item2) {
                OnlineBundle.this.m232xcaca0a73(bundle3, hashMap, file, move, agg, atomicInteger, item2);
            }
        });
        runItems(arrayList2, 1, new ItemTask() { // from class: org.efootballrevival.runtimeprobe.OnlineBundle$$ExternalSyntheticLambda5
            @Override // org.efootballrevival.runtimeprobe.OnlineBundle.ItemTask
            public final void run(ResourceInstaller.Item item2) {
                OnlineBundle.this.m233x494ac52(bundle3, hashMap, file, move, agg, atomicInteger, item2);
            }
        });
    }

    public static OldFiles installedFiles(final File file) {
        final ConcurrentHashMap concurrentHashMap = new ConcurrentHashMap();
        return new OldFiles() { // from class: org.efootballrevival.runtimeprobe.OnlineBundle$$ExternalSyntheticLambda1
            @Override // org.efootballrevival.runtimeprobe.OnlineBundle.OldFiles
            public final File find(String str, String str2) {
                return OnlineBundle.lambda$installedFiles$4(file, concurrentHashMap, str, str2);
            }
        };
    }

    static /* synthetic */ InputStream lambda$fillFromPack$5(File file) throws IOException {
        return new FileInputStream(file);
    }

    static /* synthetic */ File lambda$installedFiles$4(File file, Map map, String str, String str2) throws IOException {
        if (str.indexOf("..") < 0 && !str.startsWith("/") && str.indexOf(92) < 0) {
            ArrayList<File> arrayList = new ArrayList();
            arrayList.add(new File(file, str));
            File[] listFiles = new File(file, ".resource-bootstrap/library").listFiles();
            if (listFiles != null) {
                for (File file2 : listFiles) {
                    arrayList.add(new File(file2, str));
                }
            }
            for (File file3 : arrayList) {
                if (file3.isFile()) {
                    String str3 = file3.getCanonicalPath() + '|' + file3.length() + '|' + file3.lastModified();
                    String str4 = (String) map.get(str3);
                    if (str4 == null) {
                        MessageDigest digest = ResourceInstaller.digest();
                        FileInputStream fileInputStream = new FileInputStream(file3);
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
                            str4 = ResourceInstaller.hex(digest.digest());
                            map.put(str3, str4);
                        } catch (Throwable th) {
                            try {
                                fileInputStream.close();
                            } catch (Throwable th2) {
                                th.addSuppressed(th2);
                            }
                            throw th;
                        }
                    }
                    if (str4.equals(str2)) {
                        return file3;
                    }
                }
            }
        }
        return null;
    }

    static /* synthetic */ Thread lambda$runItems$2(Runnable runnable) {
        Thread thread = new Thread(runnable, "object-download");
        thread.setDaemon(true);
        return thread;
    }

    static /* synthetic */ void lambda$runItems$3(AtomicBoolean atomicBoolean, AtomicInteger atomicInteger, List list, ItemTask itemTask, IOException[] iOExceptionArr, int[] iArr, Throwable[] thArr) {
        int andIncrement;
        while (!atomicBoolean.get() && (andIncrement = atomicInteger.getAndIncrement()) < list.size()) {
            try {
                itemTask.run((ResourceInstaller.Item) list.get(andIncrement));
            } catch (IOException e) {
                synchronized (iOExceptionArr) {
                    if (andIncrement < iArr[0]) {
                        iOExceptionArr[0] = e;
                        iArr[0] = andIncrement;
                    }
                    atomicBoolean.set(true);
                }
            } catch (Throwable th) {
                synchronized (iOExceptionArr) {
                    if (thArr[0] == null) {
                        thArr[0] = th;
                    }
                    atomicBoolean.set(true);
                }
            }
        }
    }

    private Plan planDelta(OnlineChannel.Bundle bundle, ResourceInstaller.Item item) {
        List<OnlineChannel.FileDelta> list = bundle.fileDeltas.get(item.hash);
        if (this.oldFiles == null || list == null) {
            return null;
        }
        OnlineChannel.FileDelta fileDelta = null;
        File file = null;
        for (OnlineChannel.FileDelta fileDelta2 : list) {
            if (fileDelta2.patchBytes < item.bytes && (fileDelta == null || fileDelta2.patchBytes < fileDelta.patchBytes)) {
                try {
                    File find = this.oldFiles.find(item.path, fileDelta2.oldSha256);
                    if (find != null) {
                        fileDelta = fileDelta2;
                        file = find;
                    }
                } catch (IOException unused) {
                }
            }
        }
        if (fileDelta == null) {
            return null;
        }
        return new Plan(fileDelta, file);
    }

    /* JADX WARN: Multi-variable type inference failed */
    /* JADX WARN: Type inference failed for: r1v1 */
    /* JADX WARN: Type inference failed for: r1v12, types: [java.util.concurrent.Future] */
    /* JADX WARN: Type inference failed for: r1v14 */
    private static void runItems(final List<ResourceInstaller.Item> list, int i, final ItemTask itemTask) throws IOException {
        if (list.isEmpty()) {
            return;
        }
        r1 = 1;
        if (i <= 1 || list.size() == 1) {
            Iterator<ResourceInstaller.Item> it = list.iterator();
            while (it.hasNext()) {
                itemTask.run(it.next());
            }
            return;
        }
        final AtomicInteger atomicInteger = new AtomicInteger();
        final Throwable[] thArr = new Throwable[1];
        final IOException[] iOExceptionArr = new IOException[1];
        final int[] iArr = {Integer.MAX_VALUE};
        final AtomicBoolean atomicBoolean = new AtomicBoolean();
        int min = Math.min(i, list.size());
        ExecutorService newFixedThreadPool = Executors.newFixedThreadPool(min, new ThreadFactory() { // from class: org.efootballrevival.runtimeprobe.OnlineBundle$$ExternalSyntheticLambda2
            @Override // java.util.concurrent.ThreadFactory
            public final Thread newThread(Runnable runnable) {
                return OnlineBundle.lambda$runItems$2(runnable);
            }
        });
        try {
            ArrayList<??> arrayList = new ArrayList();
            int i2 = 0;
            while (i2 < min) {
                int i3 = i2;
                int i4 = min;
                ArrayList arrayList2 = arrayList;
                try {
                    arrayList2.add(newFixedThreadPool.submit(new Runnable() { // from class: org.efootballrevival.runtimeprobe.OnlineBundle$$ExternalSyntheticLambda3
                        @Override // java.lang.Runnable
                        public final void run() {
                            OnlineBundle.lambda$runItems$3(atomicBoolean, atomicInteger, list, itemTask, iOExceptionArr, iArr, thArr);
                        }
                    }));
                    i2 = i3 + 1;
                    arrayList = arrayList2;
                    min = i4;
                } catch (Throwable th) {
                    th = th;
                    r1 = 1;
                    atomicBoolean.set(r1);
                    newFixedThreadPool.shutdownNow();
                    throw th;
                }
            }
            for (boolean z : arrayList) {
                try {
                    try {
                        z.get();
                    } catch (InterruptedException unused) {
                        z = 1;
                        atomicBoolean.set(true);
                        Thread.currentThread().interrupt();
                        throw new InterruptedIOException("download interrupted");
                    }
                } catch (ExecutionException unused2) {
                    atomicBoolean.set(true);
                }
            }
            atomicBoolean.set(true);
            newFixedThreadPool.shutdownNow();
            Throwable th2 = thArr[0];
            if (th2 instanceof RuntimeException) {
                throw ((RuntimeException) th2);
            }
            if (th2 instanceof Error) {
                throw ((Error) th2);
            }
            IOException iOException = iOExceptionArr[0];
            if (iOException != null) {
                throw iOException;
            }
        } catch (Throwable th3) {
            th = th3;
        }
    }

    @Override // org.efootballrevival.runtimeprobe.ResourceInstaller.StagedSource
    public void fill(File file, List<ResourceInstaller.Item> list, ResourceInstaller.Move move, ResourceInstaller.Progress progress) throws IOException {
        if (list.isEmpty()) {
            return;
        }
        progress.update("connect", 0L, 1L);
        OnlineChannel.Bundle bundle = this.lookup.bundle();
        if (!bundle.pack.isEmpty() && list.size() > PACK_MIN_MISSING) {
            fillFromPack(bundle, file, list, move, progress);
            return;
        }
        try {
            fillObjects(bundle, file, list, move, progress);
        } catch (IOException e) {
            if (bundle.pack.isEmpty()) {
                throw e;
            }
            fillFromPack(bundle, file, list, move, progress);
        }
    }

    /* renamed from: lambda$fillObjects$0$org-efootballrevival-runtimeprobe-OnlineBundle, reason: not valid java name */
    /* synthetic */ void m232xcaca0a73(OnlineChannel.Bundle bundle, Map map, File file, ResourceInstaller.Move move, Agg agg, AtomicInteger atomicInteger, ResourceInstaller.Item item) throws IOException {
        fetchItem(bundle, item, (Plan) map.get(item.path), file, move, agg, atomicInteger);
    }

    /* renamed from: lambda$fillObjects$1$org-efootballrevival-runtimeprobe-OnlineBundle, reason: not valid java name */
    /* synthetic */ void m233x494ac52(OnlineChannel.Bundle bundle, Map map, File file, ResourceInstaller.Move move, Agg agg, AtomicInteger atomicInteger, ResourceInstaller.Item item) throws IOException {
        fetchItem(bundle, item, (Plan) map.get(item.path), file, move, agg, atomicInteger);
    }

    @Override // org.efootballrevival.runtimeprobe.ResourceInstaller.Source
    public InputStream open() throws IOException {
        throw new IOException("online bundle has no archive stream");
    }

    public OnlineBundle withOldFiles(OldFiles oldFiles) {
        this.oldFiles = oldFiles;
        return this;
    }

    public OnlineBundle withPinnedRoute(boolean z) {
        this.pinRoute = z;
        return this;
    }
}
