package org.efootballrevival.runtimeprobe;

import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.system.ErrnoException;
import android.system.Os;
import android.system.OsConstants;
import fi.iki.elonen.NanoHTTPD;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.function.Function;
import org.efootballrevival.runtimeprobe.PersistentResources;
import org.efootballrevival.runtimeprobe.ResourceInstaller;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
public final class EmbeddedResources {
    static final ResourceInstaller.Move MOVE = new ResourceInstaller.Move() { // from class: org.efootballrevival.runtimeprobe.EmbeddedResources.1
        @Override // org.efootballrevival.runtimeprobe.ResourceInstaller.Move
        public void checkNode(File file) throws IOException {
            try {
                if (OsConstants.S_ISLNK(Os.lstat(file.getPath()).st_mode)) {
                    throw new IOException("linked resource path");
                }
            } catch (ErrnoException e) {
                if (e.errno != OsConstants.ENOENT) {
                    throw new IOException("resource path check failed", e);
                }
            }
        }

        @Override // org.efootballrevival.runtimeprobe.ResourceInstaller.Move
        public void checkPath(File file) throws IOException {
            for (File absoluteFile = file.getAbsoluteFile(); absoluteFile != null; absoluteFile = absoluteFile.getParentFile()) {
                checkNode(absoluteFile);
            }
        }

        @Override // org.efootballrevival.runtimeprobe.ResourceInstaller.Move
        public void replace(File file, File file2) throws IOException {
            try {
                Os.rename(file.getAbsolutePath(), file2.getAbsolutePath());
            } catch (ErrnoException e) {
                throw new IOException("资源切换失败", e);
            }
        }
    };
    public static final int PICK_PACK = 14;
    static final String RESTART_TEXT = "资源已更新，需要重新打开 App 才能生效：请从最近任务里划掉 73efootball，再重新打开并进入游戏。存档不受影响。";

    public static final class Need {
        public final long bytes;
        public final long files;
        public final String state;
        public final String text;

        Need(String str, long j, long j2, String str2) {
            this.state = str;
            this.files = j;
            this.bytes = j2;
            this.text = str2;
        }
    }

    public static final class Update {
        public final long bytes;
        public final String currentTag;
        public final long files;
        public final boolean ready;
        public final String tag;

        Update(String str, String str2, long j, long j2, boolean z) {
            this.tag = str;
            this.currentTag = str2;
            this.files = j;
            this.bytes = j2;
            this.ready = z;
        }
    }

    private static long appVersion(Context context) throws IOException {
        try {
            return context.getPackageManager().getPackageInfo(context.getPackageName(), 0).getLongVersionCode();
        } catch (PackageManager.NameNotFoundException e) {
            throw new IOException("application version missing", e);
        }
    }

    public static Update checkUpdate(Context context) throws IOException {
        if (!OnlineUpdate.enabled(context)) {
            return null;
        }
        long appVersion = appVersion(context);
        ResourceInstaller.Plan currentPlan = currentPlan(context, appVersion);
        byte[] newerManifest = OnlineUpdate.newerManifest(context, appVersion, currentPlan.id);
        if (newerManifest == null) {
            return null;
        }
        long[] changed = ResourcePlans.changed(currentPlan, new ResourceInstaller.Plan(new ByteArrayInputStream(newerManifest)));
        return new Update(ResourcePlans.tag(new ByteArrayInputStream(newerManifest)), currentTag(context), changed[0], changed[1], PersistentResources.ready(context.getFilesDir(), currentPlan, appVersion, MOVE));
    }

    static ResourceInstaller.Plan currentPlan(Context context, long j) throws IOException {
        byte[] saved = ResourcePlans.saved(context.getFilesDir(), j);
        return saved != null ? new ResourceInstaller.Plan(new ByteArrayInputStream(saved)) : new ResourceInstaller.Plan(context.getAssets().open("resource-bootstrap/manifest.tsv"));
    }

    static String currentTag(Context context) {
        try {
            byte[] saved = ResourcePlans.saved(context.getFilesDir(), appVersion(context));
            return ResourcePlans.tag(saved != null ? new ByteArrayInputStream(saved) : context.getAssets().open("resource-bootstrap/manifest.tsv"));
        } catch (Exception unused) {
            return "";
        }
    }

    private static String displayName(Context context, Uri uri) {
        try {
            Cursor query = context.getContentResolver().query(uri, new String[]{"_display_name"}, null, null, null);
            if (query != null) {
                try {
                    if (query.moveToFirst() && !query.isNull(0)) {
                        String string = query.getString(0);
                        if (query != null) {
                            query.close();
                        }
                        return string;
                    }
                } finally {
                }
            }
            if (query != null) {
                query.close();
            }
        } catch (RuntimeException unused) {
        }
        return uri.toString();
    }

    public static String failureText(Throwable th, String str) {
        String message = th.getMessage();
        while (message == null && th != null) {
            message = th.getMessage();
            th = th.getCause();
        }
        if (message == null) {
            message = "";
        }
        if (message.startsWith("RESTART_REQUIRED")) {
            return RESTART_TEXT;
        }
        if (message.startsWith("RESOURCE_COMPANION_REQUIRED")) {
            return "资源缺失：请先安装离线资源APK，再点击进入游戏。";
        }
        if (message.startsWith("INSUFFICIENT_SPACE")) {
            return "空间不足：请清理存储空间后重试。";
        }
        if (message.startsWith("RESOURCE_DOWNLOAD_FAILED") || message.startsWith("ONLINE_CHANNEL_UNAVAILABLE")) {
            return "资源下载失败：请检查网络后重试，已下载的部分会保留。\n也可以用网盘/QQ 下载资源包，在“关于”页点“导入资源包”。";
        }
        if (message.startsWith("RESOURCES_REQUIRED")) {
            return "资源还没有下载完：请先点「进入游戏」下载资源（或在「关于」页导入资源包），再使用这个功能。";
        }
        if (message.startsWith("RESOURCE_PACK_INVALID")) {
            return "资源包与当前版本不匹配或不完整：请确认下载的是对应版本的资源包，分卷要一次全部选上。已有资源和存档未受影响。";
        }
        if (message.startsWith("RESOURCE_NOT_PUBLISHED")) {
            return "服务器上还没有这个版本的资源，请稍后重试或更新到最新版本。";
        }
        if (message.startsWith("ONLINE_CHANNEL_ROLLBACK")) {
            return "更新服务器返回了旧版本信息，请稍后重试。";
        }
        return "准备未完成，请重试。已有存档保留。\n" + str;
    }

    static String fmtSize(long j) {
        if (j >= 1000000000) {
            return String.format(Locale.ROOT, "%.2f GB", Double.valueOf(j / 1.0E9d));
        }
        return String.format(Locale.ROOT, j >= 100000000 ? "%.0f MB" : "%.1f MB", Double.valueOf(j / 1000000.0d));
    }

    public static String importDoneText(Context context, String str) {
        return "CACHED".equals(str) ? "资源已经完整，无需导入。" : EmbeddedGateway.restartRequired(context) ? "资源包导入完成。资源已更新，需要重新打开 App 才能生效：请从最近任务里划掉 73efootball，再重新打开并进入游戏。存档不受影响。" : "资源包导入完成，可以进入游戏了。导入用的文件现在可以删除。";
    }

    public static String importPack(final Context context, List<Uri> list, ResourceInstaller.Progress progress) throws IOException {
        if (list.isEmpty()) {
            throw new IOException("RESOURCE_PACK_INVALID no file selected");
        }
        ResourceInstaller.Plan currentPlan = currentPlan(context, appVersion(context));
        ArrayList arrayList = new ArrayList();
        for (final Uri uri : list) {
            arrayList.add(new ResourceInstaller.Source() { // from class: org.efootballrevival.runtimeprobe.EmbeddedResources$$ExternalSyntheticLambda5
                @Override // org.efootballrevival.runtimeprobe.ResourceInstaller.Source
                public final InputStream open() {
                    return EmbeddedResources.lambda$importPack$3(context, uri);
                }
            });
        }
        try {
            String prepare = PersistentResources.prepare(context.getFilesDir(), currentPlan, appVersion(context), false, ResourceInstaller.concat(arrayList), MOVE, new EmbeddedResources$$ExternalSyntheticLambda2(), 67108864L, progress, priorManifests(context));
            CardArtPack.reset();
            return prepare;
        } catch (IOException e) {
            String message = e.getMessage() == null ? "" : e.getMessage();
            if (message.startsWith("INSUFFICIENT_SPACE") || message.contains("already running")) {
                throw e;
            }
            throw new IOException("RESOURCE_PACK_INVALID", e);
        }
    }

    public static String inspect(Context context) throws IOException {
        return need(context).text;
    }

    private static String install(final Context context, final ResourceInstaller.Plan plan, long j, boolean z, boolean z2, final boolean z3, ResourceInstaller.Progress progress) throws IOException {
        String prepare = PersistentResources.prepare(context.getFilesDir(), plan, j, z, z2 ? OnlineUpdate.resources(context, plan.id) : new ResourceInstaller.Source() { // from class: org.efootballrevival.runtimeprobe.EmbeddedResources$$ExternalSyntheticLambda1
            @Override // org.efootballrevival.runtimeprobe.ResourceInstaller.Source
            public final InputStream open() {
                return EmbeddedResources.lambda$install$1(z3, context);
            }
        }, MOVE, new EmbeddedResources$$ExternalSyntheticLambda2(), 67108864L, progress, priorManifests(context));
        if (!"CACHED".equals(prepare)) {
            context.getSharedPreferences("resource-import", 0).edit().putString("manifest", plan.id).putLong("completed", System.currentTimeMillis()).apply();
        }
        if (z3) {
            final Context applicationContext = context.getApplicationContext();
            ResourceImportReceipt.schedule(prepare, new Runnable() { // from class: org.efootballrevival.runtimeprobe.EmbeddedResources$$ExternalSyntheticLambda3
                @Override // java.lang.Runnable
                public final void run() {
                    applicationContext.getContentResolver().call(Uri.parse("content://com.efootball.revival.resources.files"), "import_complete", plan.id, (Bundle) null);
                }
            });
        }
        return prepare;
    }

    static /* synthetic */ InputStream lambda$importPack$3(Context context, Uri uri) throws IOException {
        InputStream openInputStream = context.getContentResolver().openInputStream(uri);
        if (openInputStream != null) {
            return openInputStream;
        }
        throw new IOException("resource pack part unreadable");
    }

    static /* synthetic */ InputStream lambda$install$1(boolean z, Context context) throws IOException {
        if (!z) {
            return context.getAssets().open("resource-bootstrap/resources.zip");
        }
        try {
            InputStream openInputStream = context.getContentResolver().openInputStream(Uri.parse("content://com.efootball.revival.resources.files/resources"));
            if (openInputStream != null) {
                return openInputStream;
            }
            throw new IOException("resource provider returned no stream");
        } catch (IOException | SecurityException e) {
            throw new IOException("RESOURCE_COMPANION_REQUIRED", e);
        }
    }

    static /* synthetic */ byte[] lambda$priorManifests$0(Context context, String str) throws IOException {
        byte[] bArr;
        InputStream open;
        try {
            open = context.getAssets().open("resource-bootstrap/prior/" + str + ".tsv");
            try {
                bArr = readLimited(open);
                if (open != null) {
                    try {
                        open.close();
                    } catch (IOException unused) {
                    }
                }
            } finally {
            }
        } catch (IOException unused2) {
            bArr = null;
        }
        if (bArr != null && ResourceInstaller.hex(sha(bArr)).equals(str)) {
            return bArr;
        }
        File file = new File(context.getFilesDir(), ".resource-bootstrap/current-plan.tsv");
        if (file.isFile() && file.length() <= 8388608) {
            byte[] readAllBytes = Files.readAllBytes(file.toPath());
            if (ResourceInstaller.hex(sha(readAllBytes)).equals(str)) {
                return readAllBytes;
            }
        }
        try {
            open = context.getAssets().open("resource-bootstrap/manifest.tsv");
            try {
                byte[] readLimited = readLimited(open);
                if (readLimited != null) {
                    if (ResourceInstaller.hex(sha(readLimited)).equals(str)) {
                        if (open != null) {
                            open.close();
                        }
                        return readLimited;
                    }
                }
                if (open != null) {
                    open.close();
                }
            } finally {
                if (open != null) {
                    try {
                        open.close();
                    } catch (Throwable th) {
                        th.addSuppressed(th);
                    }
                }
            }
        } catch (IOException unused3) {
        }
        return null;
    }

    public static Need need(Context context) throws IOException {
        String str;
        long appVersion = appVersion(context);
        ResourceInstaller.Plan currentPlan = currentPlan(context, appVersion);
        File filesDir = context.getFilesDir();
        ResourceInstaller.Move move = MOVE;
        if (PersistentResources.ready(filesDir, currentPlan, appVersion, move)) {
            return new Need("ready", 0L, 0L, "资源完整 · 已保存安装记录\n直接进入，无需重复校验。");
        }
        if (PersistentResources.saved(filesDir, currentPlan, move)) {
            return new Need("adapt", 0L, 0L, "资源已保存 · 进入游戏时适配新版\n无需重新下载资源包。");
        }
        long[] pending = PersistentResources.pending(filesDir, currentPlan, appVersion, priorManifests(context), move);
        if (pending != null) {
            long j = pending[0];
            if (j == 0) {
                return new Need("refresh", 0L, 0L, "资源已就绪 · 进入游戏时适配新版\n无需重新下载资源包。");
            }
            return new Need("update", j, pending[1], "资源需更新 · " + pending[0] + " 个文件，约 " + fmtSize(pending[1]) + "\n点「更新资源」或「进入游戏」都会先下载这部分，存档不受影响。");
        }
        int count = PersistentResources.count(filesDir, currentPlan, appVersion, move);
        if (count == currentPlan.fileCount()) {
            return new Need("adapt", 0L, 0L, "资源已就绪 · 首次确认后保存安装记录。");
        }
        long fileCount = currentPlan.fileCount() - count;
        long j2 = currentPlan.totalBytes();
        StringBuilder sb = new StringBuilder("资源待准备 · 当前版本已就绪 ");
        sb.append(count);
        sb.append("/");
        sb.append(currentPlan.fileCount());
        sb.append(" 项\n");
        if (OnlineUpdate.enabled(context)) {
            str = "进入游戏时会自动下载缺失资源（最多约 " + String.format(Locale.ROOT, "%.2f GB", Double.valueOf(currentPlan.totalBytes() / 1.0E9d)) + "，建议使用 Wi-Fi）。";
        } else {
            str = "进入游戏会尝试复用旧资源；缺失时请安装离线资源包。";
        }
        sb.append(str);
        return new Need("missing", fileCount, j2, sb.toString());
    }

    public static Intent packPicker() {
        Intent intent = new Intent("android.intent.action.OPEN_DOCUMENT");
        intent.addCategory("android.intent.category.OPENABLE");
        intent.setType("*/*");
        intent.putExtra("android.intent.extra.ALLOW_MULTIPLE", true);
        return intent;
    }

    /* JADX WARN: Can't fix incorrect switch cases order, some code will duplicate */
    /* JADX WARN: Code restructure failed: missing block: B:22:0x003f, code lost:
    
        if (r3.equals("connect") == false) goto L8;
     */
    /*
        Code decompiled incorrectly, please refer to instructions dump.
        To view partially-correct add '--show-bad-code' argument
    */
    public static java.lang.String phaseLabel(java.lang.String r3) {
        /*
            java.lang.String r0 = "pack "
            boolean r0 = r3.startsWith(r0)
            r1 = 5
            if (r0 == 0) goto L21
            java.lang.StringBuilder r0 = new java.lang.StringBuilder
            java.lang.String r2 = "下载资源包 · 第 "
            r0.<init>(r2)
            java.lang.String r3 = r3.substring(r1)
            r0.append(r3)
            java.lang.String r3 = " 卷"
            r0.append(r3)
            java.lang.String r3 = r0.toString()
            return r3
        L21:
            r3.hashCode()
            int r0 = r3.hashCode()
            r2 = -1
            switch(r0) {
                case -1305289599: goto L6e;
                case -819951495: goto L63;
                case -189118908: goto L58;
                case 94627080: goto L4d;
                case 950484197: goto L42;
                case 951351530: goto L39;
                case 1427818632: goto L2e;
                default: goto L2c;
            }
        L2c:
            r1 = r2
            goto L78
        L2e:
            java.lang.String r0 = "download"
            boolean r3 = r3.equals(r0)
            if (r3 != 0) goto L37
            goto L2c
        L37:
            r1 = 6
            goto L78
        L39:
            java.lang.String r0 = "connect"
            boolean r3 = r3.equals(r0)
            if (r3 != 0) goto L78
            goto L2c
        L42:
            java.lang.String r0 = "compare"
            boolean r3 = r3.equals(r0)
            if (r3 != 0) goto L4b
            goto L2c
        L4b:
            r1 = 4
            goto L78
        L4d:
            java.lang.String r0 = "check"
            boolean r3 = r3.equals(r0)
            if (r3 != 0) goto L56
            goto L2c
        L56:
            r1 = 3
            goto L78
        L58:
            java.lang.String r0 = "gateway"
            boolean r3 = r3.equals(r0)
            if (r3 != 0) goto L61
            goto L2c
        L61:
            r1 = 2
            goto L78
        L63:
            java.lang.String r0 = "verify"
            boolean r3 = r3.equals(r0)
            if (r3 != 0) goto L6c
            goto L2c
        L6c:
            r1 = 1
            goto L78
        L6e:
            java.lang.String r0 = "extract"
            boolean r3 = r3.equals(r0)
            if (r3 != 0) goto L77
            goto L2c
        L77:
            r1 = 0
        L78:
            switch(r1) {
                case 0: goto L90;
                case 1: goto L8d;
                case 2: goto L8a;
                case 3: goto L87;
                case 4: goto L84;
                case 5: goto L81;
                case 6: goto L7e;
                default: goto L7b;
            }
        L7b:
            java.lang.String r3 = "完成资源准备"
            return r3
        L7e:
            java.lang.String r3 = "下载资源"
            return r3
        L81:
            java.lang.String r3 = "连接更新服务器"
            return r3
        L84:
            java.lang.String r3 = "比对已有文件"
            return r3
        L87:
            java.lang.String r3 = "检查本地资源"
            return r3
        L8a:
            java.lang.String r3 = "整理本地服务文件"
            return r3
        L8d:
            java.lang.String r3 = "校验资源"
            return r3
        L90:
            java.lang.String r3 = "导入资源"
            return r3
        */
        throw new UnsupportedOperationException("Method not decompiled: org.efootballrevival.runtimeprobe.EmbeddedResources.phaseLabel(java.lang.String):java.lang.String");
    }

    public static List<Uri> pickedParts(Context context, Intent intent) {
        ArrayList<Uri> arrayList = new ArrayList();
        if (intent == null) {
            return arrayList;
        }
        ClipData clipData = intent.getClipData();
        if (clipData != null) {
            for (int i = 0; i < clipData.getItemCount(); i++) {
                arrayList.add(clipData.getItemAt(i).getUri());
            }
        } else if (intent.getData() != null) {
            arrayList.add(intent.getData());
        }
        final HashMap hashMap = new HashMap();
        for (Uri uri : arrayList) {
            hashMap.put(uri, displayName(context, uri));
        }
        arrayList.sort(Comparator.comparing(new Function() { // from class: org.efootballrevival.runtimeprobe.EmbeddedResources$$ExternalSyntheticLambda4
            @Override // java.util.function.Function
            public final Object apply(Object obj) {
                return (String) hashMap.get((Uri) obj);
            }
        }));
        return arrayList;
    }

    public static long planBytes(Context context) {
        try {
            return currentPlan(context, appVersion(context)).totalBytes();
        } catch (IOException unused) {
            return 0L;
        }
    }

    public static String planId(Context context) throws IOException {
        return currentPlan(context, appVersion(context)).id;
    }

    public static String prepare(Context context, ResourceInstaller.Progress progress) throws IOException {
        return prepare(context, progress, false);
    }

    public static String prepare(Context context, ResourceInstaller.Progress progress, boolean z) throws IOException {
        return prepare(context, progress, z, false);
    }

    /* JADX WARN: Removed duplicated region for block: B:26:0x0085  */
    /* JADX WARN: Removed duplicated region for block: B:44:0x00d9  */
    /*
        Code decompiled incorrectly, please refer to instructions dump.
        To view partially-correct add '--show-bad-code' argument
    */
    public static java.lang.String prepare(android.content.Context r19, org.efootballrevival.runtimeprobe.ResourceInstaller.Progress r20, boolean r21, boolean r22) throws java.io.IOException {
        /*
            Method dump skipped, instructions count: 246
            To view this dump add '--comments-level debug' option
        */
        throw new UnsupportedOperationException("Method not decompiled: org.efootballrevival.runtimeprobe.EmbeddedResources.prepare(android.content.Context, org.efootballrevival.runtimeprobe.ResourceInstaller$Progress, boolean, boolean):java.lang.String");
    }

    static PersistentResources.ManifestLookup priorManifests(final Context context) {
        return new PersistentResources.ManifestLookup() { // from class: org.efootballrevival.runtimeprobe.EmbeddedResources$$ExternalSyntheticLambda0
            @Override // org.efootballrevival.runtimeprobe.PersistentResources.ManifestLookup
            public final byte[] find(String str) {
                return EmbeddedResources.lambda$priorManifests$0(context, str);
            }
        };
    }

    private static byte[] readLimited(InputStream inputStream) throws IOException {
        ByteArrayOutputStream byteArrayOutputStream = new ByteArrayOutputStream();
        byte[] bArr = new byte[NanoHTTPD.HTTPSession.BUFSIZE];
        while (true) {
            int read = inputStream.read(bArr);
            if (read == -1) {
                return byteArrayOutputStream.toByteArray();
            }
            if (byteArrayOutputStream.size() + read > 8388608) {
                return null;
            }
            byteArrayOutputStream.write(bArr, 0, read);
        }
    }

    public static boolean ready(Context context) {
        try {
            long appVersion = appVersion(context);
            return PersistentResources.ready(context.getFilesDir(), currentPlan(context, appVersion), appVersion, MOVE);
        } catch (IOException unused) {
            return false;
        }
    }

    private static byte[] sha(byte[] bArr) {
        return ResourceInstaller.digest().digest(bArr);
    }

    public static String versionLabel(Context context) {
        try {
            String str = "73efootball  /  " + context.getPackageManager().getPackageInfo(context.getPackageName(), 0).versionName;
            String currentTag = currentTag(context);
            if (currentTag.isEmpty()) {
                return str;
            }
            return str + " · " + UiStrings.t("资源") + " " + currentTag;
        } catch (Exception unused) {
            return "73efootball";
        }
    }
}
