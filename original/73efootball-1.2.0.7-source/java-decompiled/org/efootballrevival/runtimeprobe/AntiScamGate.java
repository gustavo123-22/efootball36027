package org.efootballrevival.runtimeprobe;

import android.app.Activity;
import android.app.Dialog;
import android.content.DialogInterface;
import android.content.res.Resources;
import android.graphics.drawable.ColorDrawable;
import android.net.Uri;
import android.util.AtomicFile;
import android.util.Log;
import android.view.ViewGroup;
import android.view.Window;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import fi.iki.elonen.NanoHTTPD;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import org.efootballrevival.runtimeprobe.AntiScamGate;
import org.efootballrevival.runtimeprobe.AntiScamPolicy;
import org.json.JSONObject;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
final class AntiScamGate {
    private static final String ASSETS = "antiscam/";
    private static final String HOST = "antiscam.local";
    private AntiScamPolicy.PassRecord PassRecord;
    private final Activity activity;
    private boolean closed;
    private Runnable continuation;
    private Dialog dialog;
    private final AtomicFile recordFile;
    private long versionCode;
    private WebView web;
    private AntiScamPolicy.Mode mode = AntiScamPolicy.Mode.NONE;
    private int epoch = 1;
    private String required = "";

    /* JADX INFO: Access modifiers changed from: private */
    final class Bridge {
        private Bridge() {
        }

        @JavascriptInterface
        public String ack() {
            if (AntiScamGate.this.mode != AntiScamPolicy.Mode.SIMPLE || AntiScamGate.this.dialog == null || AntiScamGate.this.PassRecord == null) {
                return "mismatch";
            }
            final AntiScamPolicy.PassRecord afterSimple = AntiScamPolicy.afterSimple(AntiScamGate.this.PassRecord, AntiScamGate.this.versionCode);
            if (!AntiScamGate.this.writeRecord(afterSimple)) {
                Log.w("ANTISCAM", "upgrade acknowledgement not saved");
            }
            AntiScamGate.this.activity.runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.AntiScamGate$Bridge$$ExternalSyntheticLambda1
                @Override // java.lang.Runnable
                public final void run() {
                    AntiScamGate.Bridge.this.m1x50acb4ff(afterSimple);
                }
            });
            return "ok";
        }

        @JavascriptInterface
        public String info() {
            try {
                return new JSONObject().put("mode", AntiScamGate.this.mode.name().toLowerCase(Locale.ROOT)).put("lang", AntiScamGate.this.isChinese() ? "zh" : "en").toString();
            } catch (Exception unused) {
                return "{}";
            }
        }

        /* renamed from: lambda$ack$1$org-efootballrevival-runtimeprobe-AntiScamGate$Bridge, reason: not valid java name */
        /* synthetic */ void m1x50acb4ff(AntiScamPolicy.PassRecord passRecord) {
            AntiScamGate.this.finish(passRecord);
        }

        /* renamed from: lambda$submit$0$org-efootballrevival-runtimeprobe-AntiScamGate$Bridge, reason: not valid java name */
        /* synthetic */ void m2xc4f0e627(AntiScamPolicy.PassRecord passRecord) {
            AntiScamGate.this.finish(passRecord);
        }

        @JavascriptInterface
        public String submit(String str) {
            if (AntiScamGate.this.mode != AntiScamPolicy.Mode.FULL || AntiScamGate.this.dialog == null || !AntiScamPolicy.answerMatches(str, AntiScamGate.this.required)) {
                return "mismatch";
            }
            final AntiScamPolicy.PassRecord afterFull = AntiScamPolicy.afterFull(AntiScamGate.this.epoch, System.currentTimeMillis(), AntiScamGate.this.versionCode);
            if (!AntiScamGate.this.writeRecord(afterFull)) {
                return "save-failed";
            }
            AntiScamGate.this.activity.runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.AntiScamGate$Bridge$$ExternalSyntheticLambda0
                @Override // java.lang.Runnable
                public final void run() {
                    AntiScamGate.Bridge.this.m2xc4f0e627(afterFull);
                }
            });
            return "ok";
        }
    }

    AntiScamGate(Activity activity) {
        this.versionCode = -1L;
        this.activity = activity;
        this.recordFile = new AtomicFile(new File(activity.getNoBackupFilesDir(), "anti-scam.rec"));
        try {
            this.versionCode = activity.getPackageManager().getPackageInfo(activity.getPackageName(), 0).versionCode;
        } catch (Exception unused) {
        }
    }

    private static WebResourceResponse deny() {
        return new WebResourceResponse(NanoHTTPD.MIME_PLAINTEXT, "UTF-8", 404, "Not found", null, new ByteArrayInputStream(new byte[0]));
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void finish(AntiScamPolicy.PassRecord passRecord) {
        this.PassRecord = passRecord;
        Runnable runnable = this.continuation;
        this.continuation = null;
        Dialog dialog = this.dialog;
        this.dialog = null;
        this.web = null;
        if (dialog != null) {
            dialog.dismiss();
        }
        if (runnable == null || this.closed || this.activity.isFinishing()) {
            return;
        }
        runnable.run();
    }

    /* JADX INFO: Access modifiers changed from: private */
    public boolean isChinese() {
        return true;
    }

    private String pick(JSONObject jSONObject, String str) throws Exception {
        return jSONObject.getJSONObject(str).getString(isChinese() ? "zh" : "en");
    }

    private static byte[] readAll(InputStream inputStream) throws IOException {
        try {
            ByteArrayOutputStream byteArrayOutputStream = new ByteArrayOutputStream();
            byte[] bArr = new byte[NanoHTTPD.HTTPSession.BUFSIZE];
            do {
                int read = inputStream.read(bArr);
                if (read == -1) {
                    byte[] byteArray = byteArrayOutputStream.toByteArray();
                    if (inputStream != null) {
                        inputStream.close();
                    }
                    return byteArray;
                }
                byteArrayOutputStream.write(bArr, 0, read);
            } while (byteArrayOutputStream.size() <= 4194304);
            throw new IOException("asset too large");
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

    private String readAsset(String str) throws IOException {
        return new String(readAll(this.activity.getAssets().open(ASSETS + str)), StandardCharsets.UTF_8);
    }

    private AntiScamPolicy.PassRecord readRecord() {
        try {
            FileInputStream openRead = this.recordFile.openRead();
            try {
                ByteArrayOutputStream byteArrayOutputStream = new ByteArrayOutputStream();
                byte[] bArr = new byte[512];
                do {
                    int read = openRead.read(bArr);
                    if (read == -1) {
                        AntiScamPolicy.PassRecord parse = AntiScamPolicy.parse(byteArrayOutputStream.toByteArray());
                        if (openRead != null) {
                            openRead.close();
                        }
                        return parse;
                    }
                    byteArrayOutputStream.write(bArr, 0, read);
                } while (byteArrayOutputStream.size() <= 4096);
                if (openRead != null) {
                    openRead.close();
                }
                return null;
            } finally {
            }
        } catch (Exception unused) {
            return null;
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    public WebResourceResponse serve(Uri uri) {
        String path = uri.getPath();
        if (!HOST.equals(uri.getHost()) || path == null || path.length() < 2 || path.contains("..")) {
            return deny();
        }
        try {
            return new WebResourceResponse(path.endsWith(".html") ? NanoHTTPD.MIME_HTML : path.endsWith(".css") ? "text/css" : path.endsWith(".js") ? "application/javascript" : path.endsWith(".json") ? "application/json" : path.endsWith(".svg") ? "image/svg+xml" : path.endsWith(".png") ? "image/png" : path.endsWith(".mp3") ? "audio/mpeg" : path.endsWith(".webp") ? "image/webp" : path.endsWith(".jpg") ? "image/jpeg" : "application/octet-stream", "UTF-8", new ByteArrayInputStream(readAll(this.activity.getAssets().open(ASSETS + path.substring(1)))));
        } catch (IOException unused) {
            return deny();
        }
    }

    private void show() {
        final Dialog dialog = new Dialog(this.activity, android.R.style.Theme.Material.NoActionBar);
        dialog.requestWindowFeature(1);
        dialog.setCancelable(false);
        dialog.setCanceledOnTouchOutside(false);
        WebView webView = new WebView(this.activity);
        webView.setBackgroundColor(0);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        webView.setWebViewClient(new WebViewClient() { // from class: org.efootballrevival.runtimeprobe.AntiScamGate.1
            @Override // android.webkit.WebViewClient
            public WebResourceResponse shouldInterceptRequest(WebView webView2, WebResourceRequest webResourceRequest) {
                return AntiScamGate.this.serve(webResourceRequest.getUrl());
            }

            @Override // android.webkit.WebViewClient
            public boolean shouldOverrideUrlLoading(WebView webView2, WebResourceRequest webResourceRequest) {
                return true;
            }
        });
        webView.addJavascriptInterface(new Bridge(), "AntiScam");
        dialog.setContentView(webView, new ViewGroup.LayoutParams(-1, -1));
        Window window = dialog.getWindow();
        if (window != null) {
            window.setLayout(-1, -1);
            window.setBackgroundDrawable(new ColorDrawable(-234288622));
        }
        this.dialog = dialog;
        this.web = webView;
        dialog.setOnDismissListener(new DialogInterface.OnDismissListener() { // from class: org.efootballrevival.runtimeprobe.AntiScamGate$$ExternalSyntheticLambda0
            @Override // android.content.DialogInterface.OnDismissListener
            public final void onDismiss(DialogInterface dialogInterface) {
                AntiScamGate.this.m0lambda$show$0$orgefootballrevivalruntimeprobeAntiScamGate(dialog, dialogInterface);
            }
        });
        webView.loadUrl("https://antiscam.local/index.html");
        dialog.show();
    }

    /* JADX INFO: Access modifiers changed from: private */
    public boolean writeRecord(AntiScamPolicy.PassRecord passRecord) {
        FileOutputStream fileOutputStream = null;
        try {
            fileOutputStream = this.recordFile.startWrite();
            fileOutputStream.write(AntiScamPolicy.serialize(passRecord).getBytes(StandardCharsets.UTF_8));
            this.recordFile.finishWrite(fileOutputStream);
            return true;
        } catch (Exception unused) {
            if (fileOutputStream == null) {
                return false;
            }
            this.recordFile.failWrite(fileOutputStream);
            return false;
        }
    }

    void destroy() {
        this.closed = true;
        this.continuation = null;
        Dialog dialog = this.dialog;
        this.dialog = null;
        this.web = null;
        if (dialog != null) {
            dialog.dismiss();
        }
    }

    /* renamed from: lambda$show$0$org-efootballrevival-runtimeprobe-AntiScamGate, reason: not valid java name */
    /* synthetic */ void m0lambda$show$0$orgefootballrevivalruntimeprobeAntiScamGate(Dialog dialog, DialogInterface dialogInterface) {
        if (this.dialog == dialog) {
            this.dialog = null;
            this.web = null;
        }
    }

    void request(Runnable runnable) {
        if (this.closed || this.activity.isFinishing() || this.dialog != null) {
            return;
        }
        if (!AntiScamPolicy.applies(Resources.getSystem().getConfiguration().getLocales().get(0).getLanguage())) {
            runnable.run();
            return;
        }
        try {
            JSONObject jSONObject = new JSONObject(readAsset("content.json"));
            this.epoch = jSONObject.getInt("epoch");
            this.required = pick(jSONObject.getJSONObject("confirm"), "phrase");
            AntiScamPolicy.PassRecord readRecord = readRecord();
            this.PassRecord = readRecord;
            AntiScamPolicy.Mode decide = AntiScamPolicy.decide(readRecord, this.epoch, this.versionCode);
            this.mode = decide;
            if (decide == AntiScamPolicy.Mode.NONE) {
                runnable.run();
            } else {
                this.continuation = runnable;
                show();
            }
        } catch (Exception e) {
            Log.e("ANTISCAM", "content.json unreadable; popup skipped", e);
            runnable.run();
        }
    }
}
