package org.efootballrevival.runtimeprobe;

import fi.iki.elonen.NanoHTTPD;
import java.io.Closeable;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.FilenameFilter;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStreamWriter;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Map;
import java.util.UUID;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
final class CardDesignerResponses implements Closeable {
    private final File cache;
    private boolean closed;
    private final Map<String, File> pending = new HashMap();

    CardDesignerResponses(File file) {
        this.cache = file;
        File[] listFiles = file.listFiles(new FilenameFilter() { // from class: org.efootballrevival.runtimeprobe.CardDesignerResponses$$ExternalSyntheticLambda0
            @Override // java.io.FilenameFilter
            public final boolean accept(File file2, String str) {
                return CardDesignerResponses.lambda$new$0(file2, str);
            }
        });
        if (listFiles != null) {
            for (File file2 : listFiles) {
                if (file2.lastModified() < System.currentTimeMillis() - 240000) {
                    file2.delete();
                }
            }
        }
    }

    static /* synthetic */ boolean lambda$new$0(File file, String str) {
        return str.startsWith("diy-response-") && str.endsWith(".json");
    }

    @Override // java.io.Closeable, java.lang.AutoCloseable
    public synchronized void close() {
        this.closed = true;
        Iterator<File> it = this.pending.values().iterator();
        while (it.hasNext()) {
            it.next().delete();
        }
        this.pending.clear();
    }

    synchronized void discard(String str) {
        File remove = this.pending.remove(str);
        if (remove != null) {
            remove.delete();
        }
    }

    synchronized String put(String str) throws IOException {
        String uuid;
        if (this.closed) {
            throw new IOException("Editor closed");
        }
        long currentTimeMillis = System.currentTimeMillis() - 240000;
        Iterator<File> it = this.pending.values().iterator();
        while (it.hasNext()) {
            File next = it.next();
            if (next.lastModified() < currentTimeMillis) {
                next.delete();
                it.remove();
            }
        }
        if (this.pending.size() >= 16) {
            throw new IOException("Too many unread editor responses");
        }
        File createTempFile = File.createTempFile("diy-response-", ".json", this.cache);
        try {
            OutputStreamWriter outputStreamWriter = new OutputStreamWriter(new FileOutputStream(createTempFile), StandardCharsets.UTF_8);
            try {
                char[] cArr = new char[NanoHTTPD.HTTPSession.BUFSIZE];
                int i = 0;
                while (i < str.length()) {
                    int min = Math.min(NanoHTTPD.HTTPSession.BUFSIZE, str.length() - i);
                    int i2 = i + min;
                    str.getChars(i, i2, cArr, 0);
                    outputStreamWriter.write(cArr, 0, min);
                    i = i2;
                }
                outputStreamWriter.close();
                uuid = UUID.randomUUID().toString();
                this.pending.put(uuid, createTempFile);
            } catch (Throwable th) {
                try {
                    outputStreamWriter.close();
                } catch (Throwable th2) {
                    th.addSuppressed(th2);
                }
                throw th;
            }
        } catch (IOException | RuntimeException e) {
            createTempFile.delete();
            throw e;
        }
        return uuid;
    }

    synchronized InputStream take(String str) throws IOException {
        final File remove;
        remove = this.pending.remove(str);
        if (remove == null) {
            throw new FileNotFoundException("Response expired");
        }
        try {
        } catch (IOException e) {
            remove.delete();
            throw e;
        }
        return new FilterInputStream(new FileInputStream(remove)) { // from class: org.efootballrevival.runtimeprobe.CardDesignerResponses.1
            @Override // java.io.FilterInputStream, java.io.InputStream, java.io.Closeable, java.lang.AutoCloseable
            public void close() throws IOException {
                try {
                    super.close();
                } finally {
                    remove.delete();
                }
            }
        };
    }
}
