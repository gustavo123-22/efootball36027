package org.efootballrevival.runtimeprobe;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.widget.Toast;
import fi.iki.elonen.NanoHTTPD;
import java.io.File;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
final class DiagnosticExport {
    private static final int REQUEST = 13;
    private static final String STATE = "diagnostic-export-file";
    private final Activity activity;
    private boolean busy;
    private File pending;

    DiagnosticExport(Activity activity, Bundle bundle) {
        this.activity = activity;
        String string = bundle != null ? bundle.getString(STATE, "") : "";
        if (string.matches("73efootball-diagnostics-[0-9]+\\.txt")) {
            File file = new File(activity.getCacheDir(), string);
            if (file.isFile()) {
                this.pending = file;
                this.busy = true;
            }
        }
    }

    private void message(String str) {
        Toast.makeText(this.activity, UiStrings.t(str), 1).show();
    }

    /* renamed from: lambda$onActivityResult$3$org-efootballrevival-runtimeprobe-DiagnosticExport, reason: not valid java name */
    /* synthetic */ void m43xd0cb9e42(String str) {
        this.busy = false;
        message(str);
    }

    /* JADX WARN: Code restructure failed: missing block: B:51:0x0087, code lost:
    
        if (r8 == null) goto L46;
     */
    /* renamed from: lambda$onActivityResult$4$org-efootballrevival-runtimeprobe-DiagnosticExport, reason: not valid java name */
    /*
        Code decompiled incorrectly, please refer to instructions dump.
        To view partially-correct add '--show-bad-code' argument
    */
    /* synthetic */ void m44xfea438a1(java.io.File r8, android.content.Intent r9) {
        /*
            r7 = this;
            if (r8 == 0) goto L71
            boolean r0 = r8.isFile()     // Catch: java.lang.Throwable -> L79 java.lang.Exception -> L7b
            if (r0 == 0) goto L71
            java.io.FileInputStream r0 = new java.io.FileInputStream     // Catch: java.lang.Throwable -> L79 java.lang.Exception -> L7b
            r0.<init>(r8)     // Catch: java.lang.Throwable -> L79 java.lang.Exception -> L7b
            android.app.Activity r1 = r7.activity     // Catch: java.lang.Throwable -> L67
            android.content.ContentResolver r1 = r1.getContentResolver()     // Catch: java.lang.Throwable -> L67
            android.net.Uri r9 = r9.getData()     // Catch: java.lang.Throwable -> L67
            java.lang.String r2 = "wt"
            java.io.OutputStream r9 = r1.openOutputStream(r9, r2)     // Catch: java.lang.Throwable -> L67
            if (r9 == 0) goto L54
            r1 = 8192(0x2000, float:1.148E-41)
            byte[] r1 = new byte[r1]     // Catch: java.lang.Throwable -> L52
            r2 = 0
        L25:
            int r4 = r0.read(r1)     // Catch: java.lang.Throwable -> L52
            r5 = -1
            if (r4 == r5) goto L42
            long r5 = (long) r4     // Catch: java.lang.Throwable -> L52
            long r2 = r2 + r5
            r5 = 2097152(0x200000, double:1.036131E-317)
            int r5 = (r2 > r5 ? 1 : (r2 == r5 ? 0 : -1))
            if (r5 > 0) goto L3a
            r5 = 0
            r9.write(r1, r5, r4)     // Catch: java.lang.Throwable -> L52
            goto L25
        L3a:
            java.io.IOException r1 = new java.io.IOException     // Catch: java.lang.Throwable -> L52
            java.lang.String r2 = "Diagnostic limit exceeded"
            r1.<init>(r2)     // Catch: java.lang.Throwable -> L52
            throw r1     // Catch: java.lang.Throwable -> L52
        L42:
            if (r9 == 0) goto L47
            r9.close()     // Catch: java.lang.Throwable -> L67
        L47:
            r0.close()     // Catch: java.lang.Throwable -> L79 java.lang.Exception -> L7b
            java.lang.String r9 = "错误日志已导出，请发送给开发者，并附上出错时间、截图和操作步骤。"
            if (r8 == 0) goto L8a
        L4e:
            r8.delete()
            goto L8a
        L52:
            r1 = move-exception
            goto L5c
        L54:
            java.io.IOException r1 = new java.io.IOException     // Catch: java.lang.Throwable -> L52
            java.lang.String r2 = "Document is not writable"
            r1.<init>(r2)     // Catch: java.lang.Throwable -> L52
            throw r1     // Catch: java.lang.Throwable -> L52
        L5c:
            if (r9 == 0) goto L66
            r9.close()     // Catch: java.lang.Throwable -> L62
            goto L66
        L62:
            r9 = move-exception
            r1.addSuppressed(r9)     // Catch: java.lang.Throwable -> L67
        L66:
            throw r1     // Catch: java.lang.Throwable -> L67
        L67:
            r9 = move-exception
            r0.close()     // Catch: java.lang.Throwable -> L6c
            goto L70
        L6c:
            r0 = move-exception
            r9.addSuppressed(r0)     // Catch: java.lang.Throwable -> L79 java.lang.Exception -> L7b
        L70:
            throw r9     // Catch: java.lang.Throwable -> L79 java.lang.Exception -> L7b
        L71:
            java.io.IOException r9 = new java.io.IOException     // Catch: java.lang.Throwable -> L79 java.lang.Exception -> L7b
            java.lang.String r0 = "Diagnostic cache expired"
            r9.<init>(r0)     // Catch: java.lang.Throwable -> L79 java.lang.Exception -> L7b
            throw r9     // Catch: java.lang.Throwable -> L79 java.lang.Exception -> L7b
        L79:
            r9 = move-exception
            goto L95
        L7b:
            r9 = move-exception
            android.app.Activity r0 = r7.activity     // Catch: java.lang.Throwable -> L79
            java.lang.String r1 = "export"
            java.lang.String r2 = "document write failed"
            org.efootballrevival.runtimeprobe.DiagnosticLog.record(r0, r1, r2, r9)     // Catch: java.lang.Throwable -> L79
            java.lang.String r9 = "错误日志保存失败，请重新导出并选择其他位置。"
            if (r8 == 0) goto L8a
            goto L4e
        L8a:
            android.app.Activity r8 = r7.activity
            org.efootballrevival.runtimeprobe.DiagnosticExport$$ExternalSyntheticLambda1 r0 = new org.efootballrevival.runtimeprobe.DiagnosticExport$$ExternalSyntheticLambda1
            r0.<init>()
            r8.runOnUiThread(r0)
            return
        L95:
            if (r8 == 0) goto L9a
            r8.delete()
        L9a:
            throw r9
        */
        throw new UnsupportedOperationException("Method not decompiled: org.efootballrevival.runtimeprobe.DiagnosticExport.m44xfea438a1(java.io.File, android.content.Intent):void");
    }

    /* renamed from: lambda$start$0$org-efootballrevival-runtimeprobe-DiagnosticExport, reason: not valid java name */
    /* synthetic */ void m45x30897108(File file) {
        if (this.activity.isFinishing() || this.activity.isDestroyed()) {
            file.delete();
            this.busy = false;
            return;
        }
        this.pending = file;
        Intent intent = new Intent("android.intent.action.CREATE_DOCUMENT");
        intent.setType(NanoHTTPD.MIME_PLAINTEXT);
        intent.addCategory("android.intent.category.OPENABLE");
        intent.putExtra("android.intent.extra.TITLE", file.getName());
        try {
            this.activity.startActivityForResult(intent, REQUEST);
        } catch (RuntimeException e) {
            file.delete();
            this.pending = null;
            this.busy = false;
            DiagnosticLog.record(this.activity, "export", "document picker failed", e);
            message("请启用系统文件管理器后重试。");
        }
    }

    /* renamed from: lambda$start$1$org-efootballrevival-runtimeprobe-DiagnosticExport, reason: not valid java name */
    /* synthetic */ void m46x5e620b67() {
        this.busy = false;
        message("错误日志整理失败，请检查剩余空间后重试。");
    }

    /* renamed from: lambda$start$2$org-efootballrevival-runtimeprobe-DiagnosticExport, reason: not valid java name */
    /* synthetic */ void m47x8c3aa5c6() {
        try {
            final File export = DiagnosticLog.export(this.activity);
            this.activity.runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.DiagnosticExport$$ExternalSyntheticLambda3
                @Override // java.lang.Runnable
                public final void run() {
                    DiagnosticExport.this.m45x30897108(export);
                }
            });
        } catch (Exception e) {
            DiagnosticLog.record(this.activity, "export", "collection failed", e);
            this.activity.runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.DiagnosticExport$$ExternalSyntheticLambda4
                @Override // java.lang.Runnable
                public final void run() {
                    DiagnosticExport.this.m46x5e620b67();
                }
            });
        }
    }

    boolean onActivityResult(int i, int i2, final Intent intent) {
        if (i != REQUEST) {
            return false;
        }
        final File file = this.pending;
        this.pending = null;
        if (i2 == -1 && intent != null && intent.getData() != null) {
            new Thread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.DiagnosticExport$$ExternalSyntheticLambda2
                @Override // java.lang.Runnable
                public final void run() {
                    DiagnosticExport.this.m44xfea438a1(file, intent);
                }
            }, "diagnostic-save").start();
            return true;
        }
        if (file != null) {
            file.delete();
        }
        this.busy = false;
        message("已取消错误日志导出。");
        return true;
    }

    void saveState(Bundle bundle) {
        File file = this.pending;
        if (file != null) {
            bundle.putString(STATE, file.getName());
        }
    }

    void start() {
        if (this.busy) {
            message("正在导出，请先完成当前操作。");
            return;
        }
        this.busy = true;
        message("正在整理错误日志…");
        new Thread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.DiagnosticExport$$ExternalSyntheticLambda0
            @Override // java.lang.Runnable
            public final void run() {
                DiagnosticExport.this.m47x8c3aa5c6();
            }
        }, "diagnostic-export").start();
    }
}
