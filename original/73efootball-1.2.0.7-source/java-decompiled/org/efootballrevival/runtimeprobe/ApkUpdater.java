package org.efootballrevival.runtimeprobe;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageInstaller;
import android.net.Uri;
import android.os.Build;
import android.util.Log;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.lang.ref.WeakReference;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import org.efootballrevival.runtimeprobe.OnlineChannel;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
final class ApkUpdater {
    static final String ABORTED_TEXT = "安装被取消了：系统安装界面在点「安装/更新」之前关闭了（点了取消、返回，或点到了窗口外面）。\n新版本已经准备好，点首页「App 有新版本」就能直接再装，不用重新下载。\n小米/红米/POCO：如果每次都被取消，请到 设置 → 应用设置 → 安装未知应用/纯净模式，关闭「纯净模式」或「安装验证」后再试。";
    static final String ACTION = "org.efootballrevival.APK_INSTALL_STATUS";
    static final String BLOCKED_TEXT = "系统拦截了这次安装（可能是手机管家、纯净模式或家长控制）。请在手机设置里允许 73efootball 安装应用后重试，或下载完整安装包用文件管理器打开安装。";
    private static final String DIR = "apk-update";
    private static BroadcastReceiver activeReceiver;
    private static Intent waitingConfirm;
    private static final Object LOCK = new Object();
    private static WeakReference<Activity> front = new WeakReference<>(null);
    private static int activeSession = -1;

    interface Listener {
        void message(String str, boolean z);
    }

    private ApkUpdater() {
    }

    private static void abandonEarlier(Context context, PackageInstaller packageInstaller) {
        BroadcastReceiver broadcastReceiver;
        synchronized (LOCK) {
            broadcastReceiver = activeReceiver;
            activeReceiver = null;
            activeSession = -1;
            waitingConfirm = null;
        }
        if (broadcastReceiver != null) {
            try {
                context.unregisterReceiver(broadcastReceiver);
            } catch (RuntimeException unused) {
            }
        }
        Iterator<PackageInstaller.SessionInfo> it = packageInstaller.getMySessions().iterator();
        while (it.hasNext()) {
            try {
                packageInstaller.abandonSession(it.next().getSessionId());
            } catch (RuntimeException e) {
                Log.w("V9_UPDATE", "could not abandon old install session", e);
            }
        }
    }

    static void activityPaused(Activity activity) {
        synchronized (LOCK) {
            if (front.get() == activity) {
                front = new WeakReference<>(null);
            }
        }
    }

    static void activityResumed(Activity activity) {
        Intent intent;
        synchronized (LOCK) {
            front = new WeakReference<>(activity);
            intent = waitingConfirm;
            waitingConfirm = null;
        }
        if (intent != null) {
            startConfirm(activity, intent);
        }
    }

    static boolean canInstall(Context context) {
        return context.getPackageManager().canRequestPackageInstalls();
    }

    static void cleanup(Context context, OnlineChannel.App app, List<OnlineChannel.Delta> list) {
        ArrayList arrayList = new ArrayList();
        if (app != null && !app.sha256.isEmpty()) {
            arrayList.add(app.sha256);
        }
        if (list != null) {
            Iterator<OnlineChannel.Delta> it = list.iterator();
            while (it.hasNext()) {
                arrayList.add(it.next().sha256);
            }
        }
        File[] listFiles = new File(context.getCacheDir(), DIR).listFiles();
        if (listFiles != null) {
            for (File file : listFiles) {
                Iterator it2 = arrayList.iterator();
                boolean z = false;
                while (it2.hasNext()) {
                    if (file.getName().contains((String) it2.next())) {
                        z = true;
                    }
                }
                if (!z) {
                    file.delete();
                }
            }
        }
    }

    static List<OnlineChannel.Delta> deltas(Context context) {
        try {
            List<OnlineChannel.Delta> deltasFrom = OnlineUpdate.channel(context).deltasFrom(context.getPackageManager().getPackageInfo(context.getPackageName(), 0).getLongVersionCode());
            ArrayList arrayList = new ArrayList();
            for (OnlineChannel.Delta delta : deltasFrom) {
                if (delta.sha256.equals(deltasFrom.get(0).sha256)) {
                    arrayList.add(delta);
                }
            }
            return arrayList;
        } catch (Exception unused) {
            return new ArrayList();
        }
    }

    static String failureText(Exception exc, OnlineChannel.App app) {
        String message = exc.getMessage() == null ? "" : exc.getMessage();
        return message.startsWith("INSUFFICIENT_SPACE") ? "手机空间不足：生成新版本需要约 2 GB 临时空间。清理空间后再试，或改为下载完整安装包。" : message.startsWith("APK_PATCH_DOWNLOAD_FAILED") ? "更新包下载失败，请检查网络后重试，已下载的部分会保留。也可以改为下载完整安装包。" : "更新包无法用于当前安装的版本，可以改为下载完整安装包。";
    }

    static String host(String str) {
        String replaceFirst = str.replaceFirst("^https?://", "");
        int indexOf = replaceFirst.indexOf(47);
        return indexOf < 0 ? replaceFirst : replaceFirst.substring(0, indexOf);
    }

    static boolean install(Activity activity, File file, final Listener listener) throws IOException {
        FileInputStream fileInputStream;
        if (!canInstall(activity)) {
            return false;
        }
        PackageInstaller packageInstaller = activity.getPackageManager().getPackageInstaller();
        final Context applicationContext = activity.getApplicationContext();
        abandonEarlier(applicationContext, packageInstaller);
        PackageInstaller.SessionParams sessionParams = new PackageInstaller.SessionParams(1);
        sessionParams.setAppPackageName(activity.getPackageName());
        sessionParams.setSize(file.length());
        final int createSession = packageInstaller.createSession(sessionParams);
        final boolean[] zArr = {false};
        BroadcastReceiver broadcastReceiver = new BroadcastReceiver() { // from class: org.efootballrevival.runtimeprobe.ApkUpdater.1
            @Override // android.content.BroadcastReceiver
            public void onReceive(Context context, Intent intent) {
                Activity activity2;
                if (intent.getIntExtra("android.content.pm.extra.SESSION_ID", -1) != createSession) {
                    return;
                }
                int intExtra = intent.getIntExtra("android.content.pm.extra.STATUS", 1);
                if (intExtra == -1) {
                    Intent intent2 = (Intent) intent.getParcelableExtra("android.intent.extra.INTENT");
                    if (intent2 != null) {
                        boolean[] zArr2 = zArr;
                        if (zArr2[0]) {
                            return;
                        }
                        zArr2[0] = true;
                        synchronized (ApkUpdater.LOCK) {
                            activity2 = (Activity) ApkUpdater.front.get();
                            if (activity2 == null) {
                                Intent unused = ApkUpdater.waitingConfirm = intent2;
                            }
                        }
                        if (activity2 != null) {
                            ApkUpdater.startConfirm(activity2, intent2);
                            return;
                        }
                        return;
                    }
                    return;
                }
                synchronized (ApkUpdater.LOCK) {
                    if (ApkUpdater.activeSession == createSession) {
                        int unused2 = ApkUpdater.activeSession = -1;
                        BroadcastReceiver unused3 = ApkUpdater.activeReceiver = null;
                        Intent unused4 = ApkUpdater.waitingConfirm = null;
                    }
                }
                try {
                    applicationContext.unregisterReceiver(this);
                } catch (RuntimeException unused5) {
                }
                String statusText = ApkUpdater.statusText(intExtra, intent.getStringExtra("android.content.pm.extra.STATUS_MESSAGE"));
                Log.i("V9_UPDATE", "install session " + createSession + " status " + intExtra + " " + intent.getStringExtra("android.content.pm.extra.STATUS_MESSAGE"));
                Listener listener2 = listener;
                if (statusText == null) {
                    statusText = "更新已安装。";
                }
                listener2.message(statusText, true);
            }
        };
        IntentFilter intentFilter = new IntentFilter(ACTION);
        if (Build.VERSION.SDK_INT >= 33) {
            applicationContext.registerReceiver(broadcastReceiver, intentFilter, 4);
        } else {
            applicationContext.registerReceiver(broadcastReceiver, intentFilter);
        }
        synchronized (LOCK) {
            activeSession = createSession;
            activeReceiver = broadcastReceiver;
            waitingConfirm = null;
        }
        try {
            PackageInstaller.Session openSession = packageInstaller.openSession(createSession);
            try {
                FileInputStream fileInputStream2 = new FileInputStream(file);
                try {
                    fileInputStream = fileInputStream2;
                    try {
                        OutputStream openWrite = openSession.openWrite("base.apk", 0L, file.length());
                        try {
                            byte[] bArr = new byte[1048576];
                            while (true) {
                                int read = fileInputStream.read(bArr);
                                if (read == -1) {
                                    break;
                                }
                                openWrite.write(bArr, 0, read);
                            }
                            openSession.fsync(openWrite);
                            if (openWrite != null) {
                                openWrite.close();
                            }
                            fileInputStream.close();
                            openSession.commit(PendingIntent.getBroadcast(applicationContext, createSession, new Intent(ACTION).setPackage(activity.getPackageName()), (Build.VERSION.SDK_INT >= 31 ? 33554432 : 0) | 134217728).getIntentSender());
                            if (openSession != null) {
                                openSession.close();
                            }
                            return true;
                        } finally {
                        }
                    } catch (Throwable th) {
                        th = th;
                        Throwable th2 = th;
                        try {
                            fileInputStream.close();
                            throw th2;
                        } catch (Throwable th3) {
                            th2.addSuppressed(th3);
                            throw th2;
                        }
                    }
                } catch (Throwable th4) {
                    th = th4;
                    fileInputStream = fileInputStream2;
                }
            } finally {
            }
        } catch (IOException | RuntimeException e) {
            synchronized (LOCK) {
                if (activeSession == createSession) {
                    activeSession = -1;
                    activeReceiver = null;
                }
            }
            try {
                applicationContext.unregisterReceiver(broadcastReceiver);
            } catch (RuntimeException unused) {
            }
            packageInstaller.abandonSession(createSession);
            if (e instanceof IOException) {
                throw ((IOException) e);
            }
            throw new IOException(e);
        }
    }

    static void openInstallSettings(Activity activity) {
        activity.startActivity(new Intent("android.settings.MANAGE_UNKNOWN_APP_SOURCES", Uri.parse("package:" + activity.getPackageName())));
    }

    static List<String> orderedUrls(List<OnlineChannel.Delta> list, String str) {
        ArrayList arrayList = new ArrayList();
        ArrayList arrayList2 = new ArrayList();
        for (OnlineChannel.Delta delta : list) {
            ((str.isEmpty() || !host(delta.url).equals(str)) ? arrayList2 : arrayList).add(delta.url);
        }
        arrayList.addAll(arrayList2);
        return arrayList;
    }

    /* JADX WARN: Removed duplicated region for block: B:61:0x01a2  */
    /*
        Code decompiled incorrectly, please refer to instructions dump.
        To view partially-correct add '--show-bad-code' argument
    */
    static java.io.File prepare(android.content.Context r24, org.efootballrevival.runtimeprobe.OnlineChannel.App r25, java.util.List<org.efootballrevival.runtimeprobe.OnlineChannel.Delta> r26, org.efootballrevival.runtimeprobe.ResourceInstaller.Progress r27) throws java.io.IOException {
        /*
            Method dump skipped, instructions count: 472
            To view this dump add '--comments-level debug' option
        */
        throw new UnsupportedOperationException("Method not decompiled: org.efootballrevival.runtimeprobe.ApkUpdater.prepare(android.content.Context, org.efootballrevival.runtimeprobe.OnlineChannel$App, java.util.List, org.efootballrevival.runtimeprobe.ResourceInstaller$Progress):java.io.File");
    }

    static File ready(Context context, OnlineChannel.App app) {
        if (app == null || app.sha256.isEmpty()) {
            return null;
        }
        File file = new File(context.getCacheDir(), DIR);
        File file2 = new File(file, "update-" + app.sha256 + ".apk");
        File file3 = new File(file, "update-" + app.sha256 + ".ok");
        if (!file2.isFile() || !file3.isFile()) {
            return null;
        }
        if (app.bytes <= 0 || file2.length() == app.bytes) {
            return file2;
        }
        return null;
    }

    static List<String> routeHosts(List<OnlineChannel.Delta> list) {
        ArrayList arrayList = new ArrayList();
        if (list != null) {
            Iterator<OnlineChannel.Delta> it = list.iterator();
            while (it.hasNext()) {
                String host = host(it.next().url);
                if (!arrayList.contains(host)) {
                    arrayList.add(host);
                }
            }
        }
        return arrayList;
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static void startConfirm(Activity activity, Intent intent) {
        try {
            activity.startActivity(intent);
        } catch (RuntimeException e) {
            Log.w("V9_UPDATE", "confirmation start failed; retrying when the app is in front", e);
            synchronized (LOCK) {
                waitingConfirm = intent;
            }
        }
    }

    static String statusText(int i, String str) {
        if (i == 0) {
            return null;
        }
        if (i == 3) {
            return ABORTED_TEXT;
        }
        if (i == 6) {
            return "手机空间不足，系统无法完成安装。清理空间后，点首页「App 有新版本」重试，不用重新下载。";
        }
        if (i == 2) {
            return BLOCKED_TEXT;
        }
        StringBuilder sb = new StringBuilder("安装没有完成：");
        if (str == null) {
            str = "";
        }
        sb.append(str);
        sb.append("\n可以稍后在更新提示里重试，或下载完整安装包。");
        return sb.toString();
    }
}
