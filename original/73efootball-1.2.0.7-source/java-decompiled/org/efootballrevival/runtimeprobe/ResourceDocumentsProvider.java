package org.efootballrevival.runtimeprobe;

import android.database.Cursor;
import android.database.MatrixCursor;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import android.provider.DocumentsContract;
import android.provider.DocumentsProvider;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.Map;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
public final class ResourceDocumentsProvider extends DocumentsProvider {
    private final Map<String, File> roots = new LinkedHashMap();
    private static final String[] ROOT_COLUMNS = {"root_id", "document_id", "title", "flags", "mime_types", "available_bytes"};
    private static final String[] DOC_COLUMNS = {"document_id", "_display_name", "mime_type", "flags", "_size", "last_modified"};

    private void add(MatrixCursor matrixCursor, String str, String str2, File file) {
        boolean z = file == null || file.isDirectory();
        int i = file == null ? 0 : z ? 8 : 2;
        if (file != null && str.indexOf(47) >= 0) {
            i |= 68;
        }
        MatrixCursor.RowBuilder newRow = matrixCursor.newRow();
        for (String str3 : matrixCursor.getColumnNames()) {
            if ("document_id".equals(str3)) {
                newRow.add(str);
            } else if ("_display_name".equals(str3)) {
                newRow.add(str2);
            } else if ("mime_type".equals(str3)) {
                newRow.add(z ? "vnd.android.document/directory" : "application/octet-stream");
            } else if ("flags".equals(str3)) {
                newRow.add(Integer.valueOf(i));
            } else if ("_size".equals(str3)) {
                newRow.add(Long.valueOf(file != null ? file.length() : 0L));
            } else if ("last_modified".equals(str3)) {
                newRow.add(Long.valueOf(file != null ? file.lastModified() : 0L));
            } else {
                newRow.add(null);
            }
        }
    }

    private static String canonicalId(String str) {
        return (str == null || !str.startsWith("root/")) ? str : str.substring(5);
    }

    private File existing(String str) throws FileNotFoundException {
        File resolve = resolve(str);
        if (resolve.exists()) {
            return resolve;
        }
        throw new FileNotFoundException("document does not exist: " + str);
    }

    private void notifyChildren(String str) {
        getContext().getContentResolver().notifyChange(DocumentsContract.buildChildDocumentsUri(getContext().getPackageName() + ".documents", str), null);
    }

    private File resolve(String str) throws FileNotFoundException {
        try {
            String canonicalId = canonicalId(str);
            if (canonicalId == null || canonicalId.equals("root")) {
                throw new IOException("virtual root");
            }
            int indexOf = canonicalId.indexOf(47);
            String substring = indexOf < 0 ? canonicalId : canonicalId.substring(0, indexOf);
            File filesDir = substring.equals("files") ? getContext().getFilesDir() : this.roots.get(substring);
            if (filesDir == null) {
                throw new IOException("unknown root");
            }
            File file = indexOf < 0 ? filesDir : new File(filesDir, canonicalId.substring(indexOf + 1));
            String canonicalPath = filesDir.getCanonicalPath();
            String canonicalPath2 = file.getCanonicalPath();
            if (!canonicalPath2.equals(canonicalPath)) {
                if (!canonicalPath2.startsWith(canonicalPath + File.separator)) {
                    throw new IOException("invalid document path");
                }
            }
            return file;
        } catch (IOException unused) {
            throw new FileNotFoundException("invalid document id");
        }
    }

    private void validateName(String str) throws FileNotFoundException {
        if (str == null || str.isEmpty() || str.contains("/") || str.indexOf(0) >= 0 || str.equals(".") || str.equals("..")) {
            throw new FileNotFoundException("invalid name");
        }
    }

    /* JADX WARN: Code restructure failed: missing block: B:22:0x0051, code lost:
    
        if (r0.createNewFile() != false) goto L18;
     */
    @Override // android.provider.DocumentsProvider
    /*
        Code decompiled incorrectly, please refer to instructions dump.
        To view partially-correct add '--show-bad-code' argument
    */
    public java.lang.String createDocument(java.lang.String r3, java.lang.String r4, java.lang.String r5) throws java.io.FileNotFoundException {
        /*
            r2 = this;
            java.lang.String r3 = canonicalId(r3)
            r2.validateName(r5)
            java.io.File r0 = r2.existing(r3)
            boolean r0 = r0.isDirectory()
            if (r0 == 0) goto L6a
            java.lang.StringBuilder r0 = new java.lang.StringBuilder
            r0.<init>()
            r0.append(r3)
            java.lang.String r1 = "/"
            r0.append(r1)
            r0.append(r5)
            java.lang.String r5 = r0.toString()
            java.io.File r0 = r2.resolve(r5)
            java.lang.String r1 = "vnd.android.document/directory"
            boolean r4 = r1.equals(r4)     // Catch: java.io.IOException -> L5f
            boolean r1 = r0.exists()     // Catch: java.io.IOException -> L5f
            if (r1 == 0) goto L44
            boolean r0 = r0.isDirectory()     // Catch: java.io.IOException -> L5f
            if (r0 != r4) goto L3c
            goto L53
        L3c:
            java.io.IOException r3 = new java.io.IOException     // Catch: java.io.IOException -> L5f
            java.lang.String r4 = "existing document type mismatch"
            r3.<init>(r4)     // Catch: java.io.IOException -> L5f
            throw r3     // Catch: java.io.IOException -> L5f
        L44:
            if (r4 == 0) goto L4d
            boolean r4 = r0.mkdir()     // Catch: java.io.IOException -> L5f
            if (r4 == 0) goto L57
            goto L53
        L4d:
            boolean r4 = r0.createNewFile()     // Catch: java.io.IOException -> L5f
            if (r4 == 0) goto L57
        L53:
            r2.notifyChildren(r3)     // Catch: java.io.IOException -> L5f
            return r5
        L57:
            java.io.IOException r3 = new java.io.IOException     // Catch: java.io.IOException -> L5f
            java.lang.String r4 = "create failed"
            r3.<init>(r4)     // Catch: java.io.IOException -> L5f
            throw r3     // Catch: java.io.IOException -> L5f
        L5f:
            r3 = move-exception
            java.io.FileNotFoundException r4 = new java.io.FileNotFoundException
            java.lang.String r3 = r3.toString()
            r4.<init>(r3)
            throw r4
        L6a:
            java.io.FileNotFoundException r3 = new java.io.FileNotFoundException
            java.lang.String r4 = "parent is not a directory"
            r3.<init>(r4)
            throw r3
        */
        throw new UnsupportedOperationException("Method not decompiled: org.efootballrevival.runtimeprobe.ResourceDocumentsProvider.createDocument(java.lang.String, java.lang.String, java.lang.String):java.lang.String");
    }

    @Override // android.provider.DocumentsProvider
    public void deleteDocument(String str) throws FileNotFoundException {
        String canonicalId = canonicalId(str);
        if (canonicalId.indexOf(47) < 0 || !existing(canonicalId).delete()) {
            throw new FileNotFoundException("delete failed (directory must be empty)");
        }
        notifyChildren(canonicalId.substring(0, canonicalId.lastIndexOf(47)));
    }

    @Override // android.provider.DocumentsProvider
    public boolean isChildDocument(String str, String str2) {
        String canonicalId = canonicalId(str);
        String canonicalId2 = canonicalId(str2);
        try {
            if (canonicalId.equals("root")) {
                existing(canonicalId2);
                return true;
            }
            return existing(canonicalId2).getCanonicalPath().startsWith(existing(canonicalId).getCanonicalPath() + File.separator);
        } catch (IOException unused) {
            return false;
        }
    }

    @Override // android.content.ContentProvider
    public boolean onCreate() {
        File externalFilesDir = getContext().getExternalFilesDir(null);
        if (externalFilesDir != null) {
            this.roots.put("android_data", externalFilesDir.getParentFile());
        }
        File obbDir = getContext().getObbDir();
        if (obbDir != null) {
            this.roots.put("android_obb", obbDir);
        }
        this.roots.put("data", getContext().getDataDir());
        this.roots.put("user_de_data", getContext().createDeviceProtectedStorageContext().getFilesDir().getParentFile());
        return true;
    }

    @Override // android.provider.DocumentsProvider
    public ParcelFileDescriptor openDocument(String str, String str2, CancellationSignal cancellationSignal) throws FileNotFoundException {
        File existing = existing(str);
        if (existing.isDirectory()) {
            throw new FileNotFoundException("document is a directory");
        }
        return ParcelFileDescriptor.open(existing, ParcelFileDescriptor.parseMode(str2));
    }

    @Override // android.provider.DocumentsProvider
    public Cursor queryChildDocuments(String str, String[] strArr, String str2) throws FileNotFoundException {
        String canonicalId = canonicalId(str);
        if (strArr == null) {
            strArr = DOC_COLUMNS;
        }
        MatrixCursor matrixCursor = new MatrixCursor(strArr);
        if (canonicalId.equals("root")) {
            for (Map.Entry<String, File> entry : this.roots.entrySet()) {
                add(matrixCursor, entry.getKey(), entry.getKey(), entry.getValue());
            }
        } else {
            File existing = existing(canonicalId);
            if (!existing.isDirectory()) {
                throw new FileNotFoundException("not a directory");
            }
            File[] listFiles = existing.listFiles();
            if (listFiles == null) {
                throw new FileNotFoundException("directory cannot be listed");
            }
            for (File file : listFiles) {
                add(matrixCursor, canonicalId + "/" + file.getName(), file.getName(), file);
            }
        }
        matrixCursor.setNotificationUri(getContext().getContentResolver(), DocumentsContract.buildChildDocumentsUri(getContext().getPackageName() + ".documents", canonicalId));
        return matrixCursor;
    }

    @Override // android.provider.DocumentsProvider
    public Cursor queryDocument(String str, String[] strArr) throws FileNotFoundException {
        String canonicalId = canonicalId(str);
        if (strArr == null) {
            strArr = DOC_COLUMNS;
        }
        MatrixCursor matrixCursor = new MatrixCursor(strArr);
        if (canonicalId.equals("root")) {
            add(matrixCursor, canonicalId, "73efootball", null);
        } else {
            File existing = existing(canonicalId);
            add(matrixCursor, canonicalId, this.roots.containsKey(canonicalId) ? canonicalId : existing.getName(), existing);
        }
        return matrixCursor;
    }

    @Override // android.provider.DocumentsProvider
    public Cursor queryRoots(String[] strArr) {
        if (strArr == null) {
            strArr = ROOT_COLUMNS;
        }
        MatrixCursor matrixCursor = new MatrixCursor(strArr);
        MatrixCursor.RowBuilder newRow = matrixCursor.newRow();
        for (String str : matrixCursor.getColumnNames()) {
            if ("root_id".equals(str)) {
                newRow.add("revival-files");
            } else if ("document_id".equals(str)) {
                newRow.add("root");
            } else if ("title".equals(str)) {
                newRow.add("73efootball 资源");
            } else if ("flags".equals(str)) {
                newRow.add(16);
            } else if ("mime_types".equals(str)) {
                newRow.add("*/*");
            } else if ("available_bytes".equals(str)) {
                newRow.add(Long.valueOf(getContext().getFilesDir().getFreeSpace()));
            } else {
                newRow.add(null);
            }
        }
        return matrixCursor;
    }

    @Override // android.provider.DocumentsProvider
    public String renameDocument(String str, String str2) throws FileNotFoundException {
        String canonicalId = canonicalId(str);
        validateName(str2);
        int lastIndexOf = canonicalId.lastIndexOf(47);
        if (lastIndexOf < 0) {
            throw new FileNotFoundException("root cannot be renamed");
        }
        String substring = canonicalId.substring(0, lastIndexOf);
        File existing = existing(canonicalId);
        String str3 = substring + "/" + str2;
        File resolve = resolve(str3);
        if (resolve.exists() || !existing.renameTo(resolve)) {
            throw new FileNotFoundException("rename failed");
        }
        notifyChildren(substring);
        return str3;
    }
}
