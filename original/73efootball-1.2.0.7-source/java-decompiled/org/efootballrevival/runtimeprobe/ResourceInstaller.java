package org.efootballrevival.runtimeprobe;

import fi.iki.elonen.NanoHTTPD;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.RandomAccessFile;
import java.nio.channels.FileLock;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
public final class ResourceInstaller {

    private static final class Guarded implements Move {
        private final Set<String> dirs = ConcurrentHashMap.newKeySet();
        private final Move inner;

        Guarded(Move move) {
            this.inner = move;
        }

        @Override // org.efootballrevival.runtimeprobe.ResourceInstaller.Move
        public void checkNode(File file) throws IOException {
            this.inner.checkNode(file);
        }

        @Override // org.efootballrevival.runtimeprobe.ResourceInstaller.Move
        public void checkPath(File file) throws IOException {
            File absoluteFile = file.getAbsoluteFile();
            ArrayList arrayList = new ArrayList();
            for (File parentFile = absoluteFile.getParentFile(); parentFile != null && !this.dirs.contains(parentFile.getPath()); parentFile = parentFile.getParentFile()) {
                arrayList.add(parentFile);
            }
            for (int size = arrayList.size() - 1; size >= 0; size--) {
                File file2 = (File) arrayList.get(size);
                this.inner.checkNode(file2);
                if (file2.isDirectory()) {
                    this.dirs.add(file2.getPath());
                }
            }
            this.inner.checkNode(absoluteFile);
        }

        @Override // org.efootballrevival.runtimeprobe.ResourceInstaller.Move
        public void replace(File file, File file2) throws IOException {
            this.inner.replace(file, file2);
        }
    }

    public static final class Item {
        public final long bytes;
        public final String hash;
        public final String path;

        Item(String str, long j, String str2) {
            this.path = str;
            this.bytes = j;
            this.hash = str2;
        }
    }

    public interface Move {
        default void checkNode(File file) throws IOException {
            checkPath(file);
        }

        void checkPath(File file) throws IOException;

        void replace(File file, File file2) throws IOException;
    }

    public static final class Plan {
        final String id;
        final LinkedHashMap<String, Item> items = new LinkedHashMap<>();
        final Set<String> optional = new HashSet();
        final byte[] raw;
        long total;

        public Plan(InputStream inputStream) throws IOException {
            MessageDigest digest = ResourceInstaller.digest();
            try {
                ByteArrayOutputStream byteArrayOutputStream = new ByteArrayOutputStream();
                try {
                    byte[] bArr = new byte[NanoHTTPD.HTTPSession.BUFSIZE];
                    while (true) {
                        int read = inputStream.read(bArr);
                        if (read == -1) {
                            byte[] byteArray = byteArrayOutputStream.toByteArray();
                            byteArrayOutputStream.close();
                            if (inputStream != null) {
                                inputStream.close();
                            }
                            this.raw = byteArray;
                            this.id = ResourceInstaller.hex(digest.digest(byteArray));
                            String[] split = new String(byteArray, "UTF-8").split("\\r?\\n");
                            if (split.length < 2 || !split[0].startsWith("EFR-RESOURCES-1\t") || split[0].length() <= 16) {
                                throw new IOException("invalid resource manifest header");
                            }
                            for (int i = 1; i < split.length; i++) {
                                if (!split[i].isEmpty()) {
                                    String[] split2 = split[i].split("\t", -1);
                                    if (split2.length != 3) {
                                        throw new IOException("invalid manifest row");
                                    }
                                    String str = split2[2];
                                    ResourceInstaller.validate(str, false);
                                    try {
                                        long parseLong = Long.parseLong(split2[0]);
                                        if (parseLong < 0 || !split2[1].matches("[0-9a-f]{64}")) {
                                            throw new IOException("invalid size/hash");
                                        }
                                        if (this.items.put(str, new Item(str, parseLong, split2[1])) != null) {
                                            throw new IOException("duplicate manifest path");
                                        }
                                        try {
                                            this.total = Math.addExact(this.total, parseLong);
                                            if (this.items.size() > 20000) {
                                                throw new IOException("too many resource files");
                                            }
                                        } catch (ArithmeticException e) {
                                            throw new IOException("manifest size overflow", e);
                                        }
                                    } catch (NumberFormatException e2) {
                                        throw new IOException("invalid size", e2);
                                    }
                                }
                            }
                            if (this.items.isEmpty()) {
                                throw new IOException("empty resource manifest");
                            }
                            for (String str2 : this.items.keySet()) {
                                for (int lastIndexOf = str2.lastIndexOf(47); lastIndexOf > 0; lastIndexOf = str2.lastIndexOf(47, lastIndexOf - 1)) {
                                    if (this.items.containsKey(str2.substring(0, lastIndexOf))) {
                                        throw new IOException("file/directory collision");
                                    }
                                }
                            }
                            return;
                        }
                        if (byteArrayOutputStream.size() + read > 8388608) {
                            throw new IOException("manifest too large");
                        }
                        byteArrayOutputStream.write(bArr, 0, read);
                    }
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

        private Plan(Plan plan, Set<String> set) {
            this.id = plan.id;
            this.raw = plan.raw;
            for (Item item : plan.items.values()) {
                if (set.contains(item.path)) {
                    this.optional.add(item.path);
                } else {
                    this.items.put(item.path, item);
                    this.total += item.bytes;
                }
            }
        }

        public int fileCount() {
            return this.items.size();
        }

        public long totalBytes() {
            return this.total;
        }

        Plan without(Set<String> set) {
            return set.isEmpty() ? this : new Plan(this, set);
        }
    }

    public interface Progress {
        void update(String str, long j, long j2);
    }

    public interface Source {
        InputStream open() throws IOException;
    }

    public interface Space {
        long available(File file);
    }

    public interface StagedSource extends Source {
        void fill(File file, List<Item> list, Move move, Progress progress) throws IOException;
    }

    public static Source concat(final List<Source> list) {
        return new Source() { // from class: org.efootballrevival.runtimeprobe.ResourceInstaller$$ExternalSyntheticLambda0
            @Override // org.efootballrevival.runtimeprobe.ResourceInstaller.Source
            public final InputStream open() {
                return ResourceInstaller.lambda$concat$0(list);
            }
        };
    }

    static MessageDigest digest() {
        try {
            return MessageDigest.getInstance("SHA-256");
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    static Move guarded(Move move) {
        return move instanceof Guarded ? move : new Guarded(move);
    }

    static String hex(byte[] bArr) {
        char[] cArr = new char[bArr.length * 2];
        for (int i = 0; i < bArr.length; i++) {
            int i2 = i * 2;
            cArr[i2] = Character.forDigit((bArr[i] >> 4) & 15, 16);
            cArr[i2 + 1] = Character.forDigit(bArr[i] & 15, 16);
        }
        return new String(cArr);
    }

    public static String install(File file, Plan plan, Source source, Move move, Space space, long j, Progress progress) throws IOException {
        Move guarded = guarded(move);
        File canonicalFile = file.getCanonicalFile();
        guarded.checkPath(canonicalFile);
        mkdir(canonicalFile);
        File resolve = resolve(canonicalFile, ".resource-bootstrap", guarded);
        mkdir(resolve);
        RandomAccessFile randomAccessFile = new RandomAccessFile(resolve(canonicalFile, ".resource-bootstrap/install.lock", guarded), "rw");
        try {
            FileLock tryLock = randomAccessFile.getChannel().tryLock();
            try {
                if (tryLock == null) {
                    throw new IOException("resource installation already running");
                }
                String locked = locked(canonicalFile, resolve, plan, source, guarded, space, j, progress);
                if (tryLock != null) {
                    tryLock.close();
                }
                randomAccessFile.close();
                return locked;
            } finally {
            }
        } finally {
        }
    }

    static /* synthetic */ InputStream lambda$concat$0(final List list) throws IOException {
        if (list.isEmpty()) {
            throw new IOException("no resource pack parts");
        }
        return new InputStream() { // from class: org.efootballrevival.runtimeprobe.ResourceInstaller.1
            InputStream current;
            int next = 0;

            private boolean advance() throws IOException {
                InputStream inputStream = this.current;
                if (inputStream != null) {
                    inputStream.close();
                    this.current = null;
                }
                if (this.next >= list.size()) {
                    return false;
                }
                List list2 = list;
                int i = this.next;
                this.next = i + 1;
                InputStream open = ((Source) list2.get(i)).open();
                this.current = open;
                if (open != null) {
                    return true;
                }
                throw new IOException("resource pack part unreadable");
            }

            @Override // java.io.InputStream, java.io.Closeable, java.lang.AutoCloseable
            public void close() throws IOException {
                InputStream inputStream = this.current;
                if (inputStream != null) {
                    inputStream.close();
                }
                this.current = null;
                this.next = list.size();
            }

            @Override // java.io.InputStream
            public int read() throws IOException {
                byte[] bArr = new byte[1];
                if (read(bArr, 0, 1) == -1) {
                    return -1;
                }
                return bArr[0] & 255;
            }

            @Override // java.io.InputStream
            public int read(byte[] bArr, int i, int i2) throws IOException {
                if (i2 == 0) {
                    return 0;
                }
                while (true) {
                    if (this.current == null && !advance()) {
                        return -1;
                    }
                    int read = this.current.read(bArr, i, i2);
                    if (read > 0) {
                        return read;
                    }
                    if (read == -1 && !advance()) {
                        return -1;
                    }
                }
            }
        };
    }

    /* JADX WARN: Code restructure failed: missing block: B:156:0x02f9, code lost:
    
        throw new java.io.IOException("unexpected/duplicate ZIP path: " + r14);
     */
    /*
        Code decompiled incorrectly, please refer to instructions dump.
        To view partially-correct add '--show-bad-code' argument
    */
    private static java.lang.String locked(java.io.File r28, java.io.File r29, org.efootballrevival.runtimeprobe.ResourceInstaller.Plan r30, org.efootballrevival.runtimeprobe.ResourceInstaller.Source r31, org.efootballrevival.runtimeprobe.ResourceInstaller.Move r32, org.efootballrevival.runtimeprobe.ResourceInstaller.Space r33, long r34, org.efootballrevival.runtimeprobe.ResourceInstaller.Progress r36) throws java.io.IOException {
        /*
            Method dump skipped, instructions count: 957
            To view this dump add '--comments-level debug' option
        */
        throw new UnsupportedOperationException("Method not decompiled: org.efootballrevival.runtimeprobe.ResourceInstaller.locked(java.io.File, java.io.File, org.efootballrevival.runtimeprobe.ResourceInstaller$Plan, org.efootballrevival.runtimeprobe.ResourceInstaller$Source, org.efootballrevival.runtimeprobe.ResourceInstaller$Move, org.efootballrevival.runtimeprobe.ResourceInstaller$Space, long, org.efootballrevival.runtimeprobe.ResourceInstaller$Progress):java.lang.String");
    }

    private static void mkdir(File file) throws IOException {
        if (file.isDirectory() || file.mkdirs()) {
            return;
        }
        throw new IOException("create directory failed: " + file);
    }

    static File resolve(File file, String str, Move move) throws IOException {
        File file2 = new File(file, str);
        move.checkPath(file2);
        String canonicalPath = file2.getCanonicalPath();
        if (!file2.getAbsolutePath().equals(canonicalPath)) {
            throw new IOException("linked resource path");
        }
        if (canonicalPath.startsWith(file.getAbsolutePath() + File.separator)) {
            return file2;
        }
        throw new IOException("resource escapes root");
    }

    private static boolean valid(File file, Item item) throws IOException {
        if (!file.isFile() || file.length() != item.bytes) {
            return false;
        }
        MessageDigest digest = digest();
        FileInputStream fileInputStream = new FileInputStream(file);
        try {
            byte[] bArr = new byte[1048576];
            while (true) {
                int read = fileInputStream.read(bArr);
                if (read == -1) {
                    fileInputStream.close();
                    return hex(digest.digest()).equals(item.hash);
                }
                digest.update(bArr, 0, read);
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

    /* JADX INFO: Access modifiers changed from: private */
    public static void validate(String str, boolean z) throws IOException {
        if (z && str.endsWith("/")) {
            str = str.substring(0, str.length() - 1);
        }
        if (str.indexOf(92) >= 0 || str.indexOf(58) >= 0 || str.startsWith("/") || str.indexOf(0) >= 0) {
            throw new IOException("invalid resource path");
        }
        String[] split = str.split("/", -1);
        if (split.length < (z ? 1 : 2) || !(split[0].equals("assetpacks") || split[0].equals("Download") || split[0].equals("efr"))) {
            throw new IOException("resource path outside allowlist");
        }
        for (String str2 : split) {
            if (str2.isEmpty() || str2.equals(".") || str2.equals("..")) {
                throw new IOException("invalid resource component");
            }
        }
    }

    public static int verifiedCount(File file, Plan plan, Move move, boolean z, Progress progress) throws IOException {
        Move guarded = guarded(move);
        File canonicalFile = file.getCanonicalFile();
        int i = 0;
        long j = 0;
        for (Item item : plan.items.values()) {
            File resolve = resolve(canonicalFile, item.path, guarded);
            if (z) {
                if (!valid(resolve, item)) {
                    j += item.bytes;
                    progress.update("verify", j, plan.total);
                }
                i++;
                j += item.bytes;
                progress.update("verify", j, plan.total);
            } else {
                if (resolve.isFile()) {
                    if (resolve.length() != item.bytes) {
                    }
                    i++;
                }
                j += item.bytes;
                progress.update("verify", j, plan.total);
            }
        }
        return i;
    }

    private static void writeMarker(File file, String str, Move move) throws IOException {
        File file2 = new File(file.getParentFile(), "ready.part");
        move.checkPath(file2);
        move.checkPath(file);
        if (!file2.getAbsolutePath().equals(file2.getCanonicalPath())) {
            throw new IOException("linked marker");
        }
        FileOutputStream fileOutputStream = new FileOutputStream(file2);
        try {
            fileOutputStream.write(str.getBytes("UTF-8"));
            fileOutputStream.getFD().sync();
            fileOutputStream.close();
            move.replace(file2, file);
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
