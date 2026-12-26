package org.efootballrevival.runtimeprobe;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.FileVisitResult;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.SimpleFileVisitor;
import java.nio.file.attribute.BasicFileAttributes;
import org.efootballrevival.runtimeprobe.ResourceInstaller;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
final class ResourcePlans {
    static final String CURRENT = ".resource-bootstrap/current-plan.tsv";
    static final String CURRENT_APP = ".resource-bootstrap/current-plan.app";
    static final String LIBRARY = ".resource-bootstrap/library";

    private ResourcePlans() {
    }

    static long[] changed(ResourceInstaller.Plan plan, ResourceInstaller.Plan plan2) {
        long j = 0;
        long j2 = 0;
        for (ResourceInstaller.Item item : plan2.items.values()) {
            ResourceInstaller.Item item2 = plan.items.get(item.path);
            if (item2 == null || !item2.hash.equals(item.hash)) {
                j++;
                j2 += item.bytes;
            }
        }
        return new long[]{j, j2};
    }

    static void forget(File file) {
        new File(file, CURRENT_APP).delete();
        new File(file, CURRENT).delete();
    }

    static int prune(File file, String str) {
        File[] listFiles = new File(file, LIBRARY).listFiles();
        if (listFiles == null) {
            return 0;
        }
        int i = 0;
        for (File file2 : listFiles) {
            if (file2.getName().matches("[0-9a-f]{64}") && !file2.getName().equals(str)) {
                try {
                    if (!Files.isSymbolicLink(file2.toPath())) {
                        Files.walkFileTree(file2.toPath(), new SimpleFileVisitor<Path>() { // from class: org.efootballrevival.runtimeprobe.ResourcePlans.1
                            @Override // java.nio.file.SimpleFileVisitor, java.nio.file.FileVisitor
                            public FileVisitResult postVisitDirectory(Path path, IOException iOException) throws IOException {
                                Files.delete(path);
                                return FileVisitResult.CONTINUE;
                            }

                            @Override // java.nio.file.SimpleFileVisitor, java.nio.file.FileVisitor
                            public FileVisitResult visitFile(Path path, BasicFileAttributes basicFileAttributes) throws IOException {
                                Files.delete(path);
                                return FileVisitResult.CONTINUE;
                            }
                        });
                        i++;
                    }
                } catch (IOException unused) {
                }
            }
        }
        return i;
    }

    static void save(File file, byte[] bArr, long j, ResourceInstaller.Move move) throws IOException {
        write(file, CURRENT, bArr, move);
        write(file, CURRENT_APP, Long.toString(j).getBytes(StandardCharsets.UTF_8), move);
    }

    static byte[] saved(File file, long j) {
        try {
            File file2 = new File(file, CURRENT_APP);
            File file3 = new File(file, CURRENT);
            if (!file2.isFile() || !file3.isFile() || file3.length() > 8388608 || !new String(Files.readAllBytes(file2.toPath()), StandardCharsets.UTF_8).trim().equals(Long.toString(j))) {
                return null;
            }
            byte[] readAllBytes = Files.readAllBytes(file3.toPath());
            new ResourceInstaller.Plan(new ByteArrayInputStream(readAllBytes));
            return readAllBytes;
        } catch (IOException | RuntimeException unused) {
        }
        return null;
    }

    static String tag(InputStream inputStream) {
        try {
            try {
                StringBuilder sb = new StringBuilder();
                int i = 0;
                while (true) {
                    int read = inputStream.read();
                    if (read == -1 || read == 10 || i >= 200) {
                        break;
                    }
                    sb.append((char) read);
                    i++;
                }
                String trim = sb.toString().trim();
                if (!trim.startsWith("EFR-RESOURCES-1\t")) {
                    if (inputStream != null) {
                        inputStream.close();
                    }
                    return "";
                }
                String trim2 = trim.substring(16).trim();
                if (!trim2.matches("[0-9A-Za-z._-]{1,40}")) {
                    trim2 = "";
                }
                if (inputStream != null) {
                    inputStream.close();
                }
                return trim2;
            } catch (IOException | RuntimeException unused) {
                return "";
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

    private static void write(File file, String str, byte[] bArr, ResourceInstaller.Move move) throws IOException {
        File resolve = ResourceInstaller.resolve(file, str, move);
        File resolve2 = ResourceInstaller.resolve(file, str + ".part", move);
        File parentFile = resolve.getParentFile();
        if (!parentFile.isDirectory() && !parentFile.mkdirs()) {
            throw new IOException("create resource state directory failed");
        }
        FileOutputStream fileOutputStream = new FileOutputStream(resolve2);
        try {
            fileOutputStream.write(bArr);
            fileOutputStream.getFD().sync();
            fileOutputStream.close();
            move.replace(resolve2, resolve);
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
