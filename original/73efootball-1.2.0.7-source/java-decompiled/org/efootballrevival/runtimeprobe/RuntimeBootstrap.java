package org.efootballrevival.runtimeprobe;

import com.chaquo.python.internal.Common;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.attribute.BasicFileAttributes;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
final class RuntimeBootstrap {

    interface Source {
        InputStream open() throws IOException;
    }

    RuntimeBootstrap() {
    }

    private static void check(File file, File file2) throws IOException {
        Path path = file.toPath();
        Path normalize = file2.toPath().toAbsolutePath().normalize();
        if (!normalize.startsWith(path) || normalize.equals(path)) {
            throw new IOException("runtime upgrade path outside app files: " + file2);
        }
        for (Path path2 = normalize; !path2.equals(path); path2 = path2.getParent()) {
            if (Files.exists(path2, LinkOption.NOFOLLOW_LINKS)) {
                BasicFileAttributes readAttributes = Files.readAttributes(path2, (Class<BasicFileAttributes>) BasicFileAttributes.class, LinkOption.NOFOLLOW_LINKS);
                if (readAttributes.isSymbolicLink() || readAttributes.isOther()) {
                    throw new IOException("linked runtime upgrade path: " + path2);
                }
            }
        }
        if (!file2.getCanonicalFile().toPath().equals(normalize)) {
            throw new IOException("linked runtime upgrade path: " + file2);
        }
        if (Files.exists(file2.toPath(), LinkOption.NOFOLLOW_LINKS) && !file2.isFile() && !file2.isDirectory()) {
            throw new IOException("invalid runtime upgrade path");
        }
    }

    private static void copy(InputStream inputStream, File file) throws IOException {
        FileOutputStream fileOutputStream = new FileOutputStream(file);
        try {
            byte[] bArr = new byte[65536];
            while (true) {
                int read = inputStream.read(bArr);
                if (read == -1) {
                    fileOutputStream.getFD().sync();
                    fileOutputStream.close();
                    return;
                }
                fileOutputStream.write(bArr, 0, read);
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

    private static String hash(File file) throws IOException {
        try {
            MessageDigest messageDigest = MessageDigest.getInstance("SHA-256");
            FileInputStream fileInputStream = new FileInputStream(file);
            try {
                byte[] bArr = new byte[65536];
                while (true) {
                    int read = fileInputStream.read(bArr);
                    if (read == -1) {
                        break;
                    }
                    messageDigest.update(bArr, 0, read);
                }
                fileInputStream.close();
                StringBuilder sb = new StringBuilder();
                for (byte b : messageDigest.digest()) {
                    sb.append(String.format("%02x", Integer.valueOf(b & 255)));
                }
                return sb.toString();
            } finally {
            }
        } catch (NoSuchAlgorithmException e) {
            throw new IOException(e);
        }
    }

    static synchronized void prepare(File file, Source source) throws IOException {
        synchronized (RuntimeBootstrap.class) {
            File canonicalFile = file.getCanonicalFile();
            if (!canonicalFile.isDirectory()) {
                throw new IOException("runtime files root is not a directory");
            }
            File file2 = new File(canonicalFile, Common.ASSET_DIR);
            check(canonicalFile, file2);
            if (!file2.isDirectory() && !file2.mkdirs()) {
                throw new IOException("runtime directory failed");
            }
            File file3 = new File(file2, "bootstrap.imy");
            check(canonicalFile, file3);
            File createTempFile = File.createTempFile("bootstrap-upgrade-", ".tmp", file2);
            try {
                InputStream open = source.open();
                try {
                    copy(open, createTempFile);
                    if (open != null) {
                        open.close();
                    }
                    String hash = hash(createTempFile);
                    if (file3.isFile()) {
                        String hash2 = hash(file3);
                        if (hash2.equals(hash)) {
                            return;
                        }
                        File file4 = new File(canonicalFile, "runtime-upgrade-backups");
                        check(canonicalFile, file4);
                        if (!file4.isDirectory() && !file4.mkdirs()) {
                            throw new IOException("runtime backup directory failed");
                        }
                        File file5 = new File(file4, "bootstrap-" + hash2 + ".imy");
                        check(canonicalFile, file5);
                        if (!file5.exists()) {
                            createTempFile = File.createTempFile("bootstrap-backup-", ".tmp", file4);
                            try {
                                FileInputStream fileInputStream = new FileInputStream(file3);
                                try {
                                    copy(fileInputStream, createTempFile);
                                    fileInputStream.close();
                                    if (!hash(createTempFile).equals(hash2)) {
                                        throw new IOException("runtime changed during backup");
                                    }
                                    Files.move(createTempFile.toPath(), file5.toPath(), StandardCopyOption.ATOMIC_MOVE);
                                } finally {
                                }
                            } finally {
                                Files.deleteIfExists(createTempFile.toPath());
                            }
                        }
                        if (!hash(file5).equals(hash2) || !hash(file3).equals(hash2)) {
                            throw new IOException("runtime backup verification failed");
                        }
                    } else if (file3.exists()) {
                        throw new IOException("runtime bootstrap is not a file");
                    }
                    Files.move(createTempFile.toPath(), file3.toPath(), StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
                    if (!hash(file3).equals(hash)) {
                        throw new IOException("runtime upgrade verification failed");
                    }
                } finally {
                }
            } catch (Throwable th) {
                throw th;
            }
        }
    }
}
