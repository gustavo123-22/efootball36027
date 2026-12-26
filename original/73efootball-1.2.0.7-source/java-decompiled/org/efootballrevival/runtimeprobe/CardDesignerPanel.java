package org.efootballrevival.runtimeprobe;

import android.app.Activity;
import android.app.Dialog;
import android.content.ClipData;
import android.content.DialogInterface;
import android.content.Intent;
import android.net.Uri;
import android.util.AtomicFile;
import android.util.Base64;
import android.util.Log;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.LinearLayout;
import android.widget.Toast;
import fi.iki.elonen.NanoHTTPD;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadFactory;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import org.efootballrevival.runtimeprobe.CardDesignerAssets;
import org.efootballrevival.runtimeprobe.CardDesignerPanel;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
public final class CardDesignerPanel {
    private static final String ASSETS = "card-designer/";
    private static final String HOST = "card-designer.local";
    private static final int LIMIT = 40000000;
    private static final int PICK_IMAGE = 16901;
    private static final int SAVE_PROJECT = 16902;
    private static CardDesignerPanel active;
    private final Activity activity;
    private Set<Integer> boosterIds;
    private ValueCallback<Uri[]> chooser;
    private volatile boolean closed;
    private boolean coachOnOpen;
    private Dialog dialog;
    private JSONObject displayWords;
    private boolean exportAllOnOpen;
    private boolean facesOnOpen;
    private final File folder;
    private final CardDesignerAssets imageAssets;
    private volatile boolean legacyBackupRequired;
    private volatile byte[] pendingDownload;
    private final CardDesignerResponses responses;
    private JSONObject suiteCatalog;
    private WebView web;
    private int safeTopPx = 0;
    private final ExecutorService requests = new ThreadPoolExecutor(1, 1, 0, TimeUnit.MILLISECONDS, new ArrayBlockingQueue(16), new ThreadFactory() { // from class: org.efootballrevival.runtimeprobe.CardDesignerPanel$$ExternalSyntheticLambda7
        @Override // java.util.concurrent.ThreadFactory
        public final Thread newThread(Runnable runnable) {
            return CardDesignerPanel.lambda$new$0(runnable);
        }
    });

    /* JADX INFO: Access modifiers changed from: private */
    final class Bridge {
        private Bridge() {
        }

        @JavascriptInterface
        public int assetStorageVersion() {
            return 1;
        }

        @JavascriptInterface
        public void closePanel() {
            CardDesignerPanel.this.activity.runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.CardDesignerPanel$Bridge$$ExternalSyntheticLambda0
                @Override // java.lang.Runnable
                public final void run() {
                    CardDesignerPanel.Bridge.this.m17x72ce410c();
                }
            });
        }

        @JavascriptInterface
        public void discardResponse(String str) {
            CardDesignerPanel.this.responses.discard(str);
        }

        @JavascriptInterface
        public void download(String str, String str2, String str3) {
            if (str == null || str.length() > CardDesignerPanel.LIMIT || str2 == null || str2.length() > 105 || str2.indexOf(47) >= 0 || str2.indexOf(92) >= 0) {
                return;
            }
            if (str2.endsWith(".json") || str2.endsWith(".efcard")) {
                if ((str2.endsWith(".efcard") ? "application/octet-stream" : "application/json").equals(str3)) {
                    CardDesignerPanel.this.download(str.getBytes(StandardCharsets.UTF_8), str2, str3);
                }
            }
        }

        @JavascriptInterface
        public void downloadZip(String str, String str2) {
            if (str2 != null) {
                try {
                    if (str2.length() <= 105 && str2.indexOf(47) < 0 && str2.indexOf(92) < 0 && str2.endsWith(".zip")) {
                        if (str == null || str.length() > 53333336) {
                            throw new IOException("ZIP超过40MB");
                        }
                        byte[] decode = Base64.decode(str, 2);
                        if (decode.length > CardDesignerPanel.LIMIT || decode.length < 22 || decode[0] != 80 || decode[1] != 75 || decode[2] != 3 || decode[3] != 4) {
                            throw new IOException("ZIP格式或容量错误");
                        }
                        CardDesignerPanel.this.download(decode, str2, "application/zip");
                        return;
                    }
                } catch (Exception e) {
                    String message = e.getMessage() == null ? "ZIP导出失败" : e.getMessage();
                    CardDesignerPanel.this.toast(message);
                    CardDesignerPanel.this.downloadResult(false, message);
                    return;
                }
            }
            throw new IOException("ZIP文件名错误");
        }

        @JavascriptInterface
        public int faceGlbVersion() {
            return FaceConversionAssets.available(CardDesignerPanel.this.activity) ? 1 : 0;
        }

        @JavascriptInterface
        public void finishClose() {
            CardDesignerPanel.this.activity.runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.CardDesignerPanel$Bridge$$ExternalSyntheticLambda1
                @Override // java.lang.Runnable
                public final void run() {
                    CardDesignerPanel.Bridge.this.m18x3897de2e();
                }
            });
        }

        @JavascriptInterface
        public String generationProgress(String str) {
            if (str == null || !str.matches("[0-9a-fA-F-]{36}")) {
                return "{}";
            }
            try {
                File file = new File(CardDesignerPanel.this.folder, "generation-progress.json");
                if (!file.isFile()) {
                    return "{}";
                }
                JSONObject jSONObject = new JSONObject(new String(CardDesignerPanel.read(new FileInputStream(file), 16384), StandardCharsets.UTF_8));
                return str.equals(jSONObject.optString("uuid")) ? jSONObject.toString() : "{}";
            } catch (Exception unused) {
                return "{}";
            }
        }

        /* renamed from: lambda$closePanel$1$org-efootballrevival-runtimeprobe-CardDesignerPanel$Bridge, reason: not valid java name */
        /* synthetic */ void m17x72ce410c() {
            CardDesignerPanel.this.close();
        }

        /* renamed from: lambda$finishClose$0$org-efootballrevival-runtimeprobe-CardDesignerPanel$Bridge, reason: not valid java name */
        /* synthetic */ void m18x3897de2e() {
            if (CardDesignerPanel.this.closed || CardDesignerPanel.this.dialog == null) {
                return;
            }
            CardDesignerPanel.this.dialog.dismiss();
        }

        /* renamed from: lambda$requestAsync$2$org-efootballrevival-runtimeprobe-CardDesignerPanel$Bridge, reason: not valid java name */
        /* synthetic */ void m19xfbf3fd0a(String str, String str2) {
            if (!CardDesignerPanel.this.closed && CardDesignerPanel.this.web != null) {
                CardDesignerPanel.this.web.evaluateJavascript(str, null);
            } else if (str2 != null) {
                CardDesignerPanel.this.responses.discard(str2);
            }
        }

        /* renamed from: lambda$requestAsync$3$org-efootballrevival-runtimeprobe-CardDesignerPanel$Bridge, reason: not valid java name */
        /* synthetic */ void m20x1f7c869(String str, String str2, String str3, String str4) {
            final String str5;
            String request = request(str, str2, str3);
            final String str6 = null;
            if (request.length() > 65536) {
                try {
                    str6 = CardDesignerPanel.this.responses.put(request);
                } catch (IOException unused) {
                    request = "{\"error\":\"响应读取失败，请重试；已保存作品保持不变\"}";
                }
            }
            if (str6 == null) {
                str5 = "window.CardDesignerTransport&&window.CardDesignerTransport.deliver(" + JSONObject.quote(str4) + "," + JSONObject.quote(request) + ")";
            } else {
                str5 = "window.CardDesignerTransport&&window.CardDesignerTransport.deliverUrl(" + JSONObject.quote(str4) + "," + JSONObject.quote(str6) + ")";
            }
            CardDesignerPanel.this.activity.runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.CardDesignerPanel$Bridge$$ExternalSyntheticLambda4
                @Override // java.lang.Runnable
                public final void run() {
                    CardDesignerPanel.Bridge.this.m19xfbf3fd0a(str5, str6);
                }
            });
        }

        /* renamed from: lambda$requestAsync$4$org-efootballrevival-runtimeprobe-CardDesignerPanel$Bridge, reason: not valid java name */
        /* synthetic */ void m21x7fb93c8(String str) {
            if (CardDesignerPanel.this.closed || CardDesignerPanel.this.web == null) {
                return;
            }
            CardDesignerPanel.this.web.evaluateJavascript("window.CardDesignerTransport&&window.CardDesignerTransport.deliver(" + JSONObject.quote(str) + "," + JSONObject.quote("{\"error\":\"编辑器正在处理其他操作，请稍后重试\"}") + ")", null);
        }

        @JavascriptInterface
        public synchronized String request(String str, String str2, String str3) {
            JSONObject put;
            InputStream openRead;
            try {
                if (CardDesignerPanel.this.closed) {
                    throw new IOException("编辑器已关闭");
                }
                if ("GET".equals(str) && "/api/state".equals(str2)) {
                    File file = new File(CardDesignerPanel.this.folder, "project.json");
                    if (!file.isFile() && !new File(CardDesignerPanel.this.folder, "project.json.bak").isFile()) {
                        openRead = CardDesignerPanel.this.activity.getAssets().open("card-designer/default-state.json");
                        return new String(CardDesignerPanel.read(openRead, CardDesignerPanel.LIMIT), StandardCharsets.UTF_8);
                    }
                    openRead = new AtomicFile(file).openRead();
                    return new String(CardDesignerPanel.read(openRead, CardDesignerPanel.LIMIT), StandardCharsets.UTF_8);
                }
                if ("GET".equals(str) && "/api/info".equals(str2)) {
                    try {
                        put = new JSONObject(EmbeddedGateway.manage(CardDesignerPanel.this.activity, "diy_info", ""));
                    } catch (Exception unused) {
                        put = new JSONObject().put("enabled", false).put("gameReady", false).put("reason", "游戏资源尚未就绪，请先完成资源准备");
                    }
                    return new JSONObject().put("output", "手机本地 · DIY制卡工程").put("save", "手机本地自动保存").put("generation", put).toString();
                }
                if ("GET".equals(str) && "/api/generation/removed".equals(str2)) {
                    return EmbeddedGateway.manage(CardDesignerPanel.this.activity, "diy_removed", "");
                }
                if ("GET".equals(str) && "/api/generation".equals(str2)) {
                    return EmbeddedGateway.manage(CardDesignerPanel.this.activity, "diy_list", "");
                }
                if (!"POST".equals(str) || str3 == null || str3.length() > CardDesignerPanel.LIMIT) {
                    throw new IOException("请求格式错误");
                }
                JSONObject jSONObject = new JSONObject(str3);
                if ("/api/assets/store".equals(str2)) {
                    return new JSONObject().put("path", CardDesignerPanel.this.imageAssets.store(jSONObject.getString("image"))).toString();
                }
                if (str2.equals("/api/models/search")) {
                    return EmbeddedGateway.manage(CardDesignerPanel.this.activity, "diy_model_list", str3);
                }
                if (!str2.equals("/api/materials/list") && !str2.equals("/api/materials/image")) {
                    if (str2.startsWith("/api/generation/")) {
                        String str4 = str2.equals("/api/generation/remove-owned") ? "diy_remove_owned" : str2.equals("/api/generation/preview") ? "diy_preview" : str2.equals("/api/generation/prepare") ? "diy_prepare" : str2.equals("/api/generation/resources") ? "diy_resources" : str2.equals("/api/generation/check") ? "diy_check" : str2.equals("/api/generation/delete") ? "diy_delete" : str2.equals("/api/generation/restore") ? "diy_restore" : str2.equals("/api/generation/face-list") ? "diy_face_list" : str2.equals("/api/generation/face-preview") ? "diy_face_preview" : str2.equals("/api/generation/face-import") ? "diy_face_import" : str2.equals("/api/generation/face-remove") ? "diy_face_remove" : str2.equals("/api/generation/coach-list") ? "diy_coach_list" : str2.equals("/api/generation/coach-save") ? "diy_coach_save" : str2.equals("/api/generation/coach-trash") ? "diy_coach_trash" : str2.equals("/api/generation/coach-apply") ? "diy_coach_apply" : null;
                        if (str2.matches("/api/generation/face-glb-(begin|chunk|start|status|cancel)")) {
                            if (str3.getBytes(StandardCharsets.UTF_8).length > 400000) {
                                throw new IOException("脸模分块请求过大");
                            }
                            str4 = "diy_face_glb_" + str2.substring(str2.lastIndexOf(45) + 1);
                            if (str2.endsWith("-begin")) {
                                FaceConversionAssets.ensure(CardDesignerPanel.this.activity);
                            }
                        }
                        if (str4 == null) {
                            throw new IOException("生成接口不存在");
                        }
                        if (str3.getBytes(StandardCharsets.UTF_8).length <= 33554432) {
                            return EmbeddedGateway.manage(CardDesignerPanel.this.activity, str4, str3);
                        }
                        throw new IOException("DIY请求超过32MB");
                    }
                    if ("/api/validate".equals(str2)) {
                        CardDesignerPanel.this.validate(jSONObject);
                        return "{\"ok\":true}";
                    }
                    if ("/api/save".equals(str2)) {
                        CardDesignerPanel.this.validate(jSONObject);
                        CardDesignerPanel.this.preserveLegacyProject();
                        CardDesignerPanel.this.atomic(new File(CardDesignerPanel.this.folder, "project.json"), str3.getBytes(StandardCharsets.UTF_8));
                        return "{\"ok\":true}";
                    }
                    if (!"/api/export".equals(str2)) {
                        throw new IOException("接口不存在");
                    }
                    String string = jSONObject.getString("player");
                    String string2 = jSONObject.getString("scene");
                    if (!string.matches("Ronaldo|Zidane|Henry|work_[0-9a-f]{32}") || !string2.matches("small|detail|calibration|back|front")) {
                        throw new IOException("导出类型错误");
                    }
                    String string3 = jSONObject.getString("png");
                    if (!string3.startsWith("data:image/png;base64,")) {
                        throw new IOException("需要PNG图片");
                    }
                    byte[] decode = Base64.decode(string3.substring(string3.indexOf(44) + 1), 0);
                    if (decode.length > 8388608) {
                        throw new IOException("图片过大");
                    }
                    String str5 = string + "-" + string2 + ".png";
                    CardDesignerPanel.this.atomic(new File(CardDesignerPanel.this.folder, str5), decode);
                    return new JSONObject().put("ok", true).put("path", "手机本地制卡工程 / " + str5).toString();
                }
                if (str3.length() <= 1024) {
                    return EmbeddedGateway.manage(CardDesignerPanel.this.activity, str2.endsWith("/list") ? "diy_material_list" : "diy_material_image", str3);
                }
                throw new IOException("素材请求过大");
            } catch (Exception e) {
                try {
                    return new JSONObject().put("error", e.getMessage() == null ? "工程处理失败" : e.getMessage()).toString();
                } catch (JSONException unused2) {
                    return "{\"error\":\"工程处理失败\"}";
                }
            }
        }

        @JavascriptInterface
        public void requestAsync(final String str, final String str2, final String str3, final String str4) {
            if (str == null || !str.matches("[0-9]{1,12}") || CardDesignerPanel.this.closed) {
                throw new IllegalStateException("编辑器请求无效或已关闭");
            }
            try {
                CardDesignerPanel.this.requests.execute(new Runnable() { // from class: org.efootballrevival.runtimeprobe.CardDesignerPanel$Bridge$$ExternalSyntheticLambda2
                    @Override // java.lang.Runnable
                    public final void run() {
                        CardDesignerPanel.Bridge.this.m20x1f7c869(str2, str3, str4, str);
                    }
                });
            } catch (RejectedExecutionException unused) {
                CardDesignerPanel.this.activity.runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.CardDesignerPanel$Bridge$$ExternalSyntheticLambda3
                    @Override // java.lang.Runnable
                    public final void run() {
                        CardDesignerPanel.Bridge.this.m21x7fb93c8(str);
                    }
                });
            }
        }

        @JavascriptInterface
        public int transportVersion() {
            return 2;
        }
    }

    private CardDesignerPanel(Activity activity) {
        this.activity = activity;
        File file = new File(activity.getFilesDir(), "card-designer");
        this.folder = file;
        this.responses = new CardDesignerResponses(activity.getCacheDir());
        this.imageAssets = new CardDesignerAssets(file, new CardDesignerAssets.Decoder() { // from class: org.efootballrevival.runtimeprobe.CardDesignerPanel$$ExternalSyntheticLambda8
            @Override // org.efootballrevival.runtimeprobe.CardDesignerAssets.Decoder
            public final byte[] decode(String str) {
                return CardDesignerPanel.lambda$new$1(str);
            }
        });
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void atomic(File file, byte[] bArr) throws IOException {
        FileOutputStream fileOutputStream;
        if (!this.folder.isDirectory() && !this.folder.mkdirs()) {
            throw new IOException("工程目录创建失败");
        }
        AtomicFile atomicFile = new AtomicFile(file);
        try {
            fileOutputStream = atomicFile.startWrite();
            try {
                fileOutputStream.write(bArr);
                atomicFile.finishWrite(fileOutputStream);
            } catch (IOException e) {
                e = e;
                if (fileOutputStream != null) {
                    atomicFile.failWrite(fileOutputStream);
                }
                throw e;
            }
        } catch (IOException e2) {
            e = e2;
            fileOutputStream = null;
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void close() {
        if (this.closed) {
            return;
        }
        WebView webView = this.web;
        if (webView == null) {
            this.dialog.dismiss();
        } else {
            webView.evaluateJavascript("(async function(){try{if(typeof state!=='undefined'&&state){await save();if(savedRevision<revision)throw Error('unsaved');}AndroidCardDesigner.finishClose();}catch(e){if(typeof inform==='function')inform(e.message,true);}})()", null);
        }
    }

    public static void destroy(Activity activity) {
        CardDesignerPanel cardDesignerPanel = active;
        if (cardDesignerPanel == null || cardDesignerPanel.activity != activity) {
            return;
        }
        cardDesignerPanel.dialog.dismiss();
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void dispose() {
        if (this.closed) {
            return;
        }
        this.closed = true;
        this.requests.shutdown();
        this.responses.close();
        ValueCallback<Uri[]> valueCallback = this.chooser;
        if (valueCallback != null) {
            valueCallback.onReceiveValue(null);
            this.chooser = null;
        }
        WebView webView = this.web;
        if (webView != null) {
            webView.removeJavascriptInterface("AndroidCardDesigner");
            if (this.web.getParent() instanceof ViewGroup) {
                ((ViewGroup) this.web.getParent()).removeView(this.web);
            }
            this.web.destroy();
            this.web = null;
        }
        this.pendingDownload = null;
        if (active == this) {
            active = null;
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void download(final byte[] bArr, final String str, final String str2) {
        this.activity.runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.CardDesignerPanel$$ExternalSyntheticLambda11
            @Override // java.lang.Runnable
            public final void run() {
                CardDesignerPanel.this.m10xc39d885(bArr, str2, str);
            }
        });
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void downloadResult(final boolean z, final String str) {
        this.activity.runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.CardDesignerPanel$$ExternalSyntheticLambda5
            @Override // java.lang.Runnable
            public final void run() {
                CardDesignerPanel.this.m11x4d871bac(z, str);
            }
        });
    }

    private int dp(int i) {
        return (int) (i * this.activity.getResources().getDisplayMetrics().density);
    }

    static /* synthetic */ Thread lambda$new$0(Runnable runnable) {
        Thread thread = new Thread(runnable, "card-designer-requests");
        thread.setDaemon(true);
        return thread;
    }

    static /* synthetic */ byte[] lambda$new$1(String str) throws IOException {
        try {
            return Base64.decode(str, 0);
        } catch (IllegalArgumentException e) {
            throw new IOException("图片编码错误", e);
        }
    }

    static /* synthetic */ void lambda$open$5(DialogInterface dialogInterface) {
    }

    private String localized(String str) {
        if (!UiStrings.isEnglish()) {
            return UiStrings.t(str);
        }
        try {
            if (this.displayWords == null) {
                this.displayWords = new JSONObject(new String(read(this.activity.getAssets().open("card-designer/diy-en.json"), LIMIT), StandardCharsets.UTF_8));
            }
            ArrayList arrayList = new ArrayList();
            Iterator<String> keys = this.displayWords.keys();
            while (keys.hasNext()) {
                arrayList.add(keys.next());
            }
            Collections.sort(arrayList, new Comparator() { // from class: org.efootballrevival.runtimeprobe.CardDesignerPanel$$ExternalSyntheticLambda9
                @Override // java.util.Comparator
                public final int compare(Object obj, Object obj2) {
                    int compare;
                    compare = Integer.compare(((String) obj2).length(), ((String) obj).length());
                    return compare;
                }
            });
            Iterator it = arrayList.iterator();
            String str2 = str;
            while (it.hasNext()) {
                String str3 = (String) it.next();
                if (str2.contains(str3)) {
                    str2 = str2.replace(str3, this.displayWords.getString(str3));
                }
            }
            return str2;
        } catch (Exception e) {
            Log.w("CARD_DESIGNER", "Display dictionary unavailable", e);
            return UiStrings.t(str);
        }
    }

    public static boolean onActivityResult(Activity activity, int i, int i2, Intent intent) {
        if (i != PICK_IMAGE && i != SAVE_PROJECT) {
            return false;
        }
        CardDesignerPanel cardDesignerPanel = active;
        if (cardDesignerPanel != null && cardDesignerPanel.activity == activity) {
            cardDesignerPanel.result(i, i2, intent);
        }
        return true;
    }

    private void open() {
        this.dialog = new Dialog(this.activity, android.R.style.Theme.Material.NoActionBar);
        final LinearLayout linearLayout = new LinearLayout(this.activity);
        linearLayout.setOrientation(1);
        linearLayout.setBackgroundColor(-15528672);
        WebView webView = new WebView(this.activity);
        this.web = webView;
        webView.setBackgroundColor(-15922666);
        WebSettings settings = this.web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setCacheMode(2);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setMixedContentMode(1);
        settings.setSupportZoom(false);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        this.web.addJavascriptInterface(new Bridge(), "AndroidCardDesigner");
        this.web.setWebViewClient(new WebViewClient() { // from class: org.efootballrevival.runtimeprobe.CardDesignerPanel.1
            @Override // android.webkit.WebViewClient
            public void onPageFinished(WebView webView2, String str) {
                CardDesignerPanel.this.publishSafeTop();
            }

            @Override // android.webkit.WebViewClient
            public boolean onRenderProcessGone(WebView webView2, RenderProcessGoneDetail renderProcessGoneDetail) {
                Log.e("CARD_DESIGNER", "Renderer stopped; crashed=" + renderProcessGoneDetail.didCrash());
                if (webView2 == CardDesignerPanel.this.web) {
                    CardDesignerPanel.this.dispose();
                    if (CardDesignerPanel.this.dialog != null && CardDesignerPanel.this.dialog.isShowing()) {
                        CardDesignerPanel.this.dialog.dismiss();
                    }
                    Toast.makeText(CardDesignerPanel.this.activity, UiStrings.t("制卡页面已退出，已保存作品仍保留。请重新打开；未保存修改可能丢失。"), 1).show();
                } else {
                    webView2.destroy();
                }
                return true;
            }

            @Override // android.webkit.WebViewClient
            public WebResourceResponse shouldInterceptRequest(WebView webView2, WebResourceRequest webResourceRequest) {
                InputStream openRead;
                Uri url = webResourceRequest.getUrl();
                String path = url.getPath();
                if (!CardDesignerPanel.HOST.equals(url.getHost()) || path == null || path.contains("..") || path.contains("\\")) {
                    return CardDesignerPanel.response(NanoHTTPD.MIME_PLAINTEXT, 404, "Not found".getBytes(StandardCharsets.UTF_8));
                }
                if (path.equals("/")) {
                    path = "/index.html";
                }
                try {
                    if (path.equals("/api/state") && "GET".equals(webResourceRequest.getMethod())) {
                        File file = new File(CardDesignerPanel.this.folder, "project.json");
                        if (!file.isFile() && !new File(CardDesignerPanel.this.folder, "project.json.bak").isFile()) {
                            openRead = CardDesignerPanel.this.activity.getAssets().open("card-designer/default-state.json");
                            final File compact = CardDesignerPanel.this.imageAssets.compact(openRead, CardDesignerPanel.this.activity.getCacheDir());
                            if (file.isFile() && file.length() > compact.length()) {
                                CardDesignerPanel.this.legacyBackupRequired = true;
                            }
                            return CardDesignerPanel.streamResponse(new FilterInputStream(new FileInputStream(compact)) { // from class: org.efootballrevival.runtimeprobe.CardDesignerPanel.1.1
                                @Override // java.io.FilterInputStream, java.io.InputStream, java.io.Closeable, java.lang.AutoCloseable
                                public void close() throws IOException {
                                    try {
                                        super.close();
                                    } finally {
                                        compact.delete();
                                    }
                                }
                            });
                        }
                        openRead = new AtomicFile(file).openRead();
                        final File compact2 = CardDesignerPanel.this.imageAssets.compact(openRead, CardDesignerPanel.this.activity.getCacheDir());
                        if (file.isFile()) {
                            CardDesignerPanel.this.legacyBackupRequired = true;
                        }
                        return CardDesignerPanel.streamResponse(new FilterInputStream(new FileInputStream(compact2)) { // from class: org.efootballrevival.runtimeprobe.CardDesignerPanel.1.1
                            @Override // java.io.FilterInputStream, java.io.InputStream, java.io.Closeable, java.lang.AutoCloseable
                            public void close() throws IOException {
                                try {
                                    super.close();
                                } finally {
                                    compact2.delete();
                                }
                            }
                        });
                    }
                    String str = "image/png";
                    if (path.startsWith("/assets/diy-local/")) {
                        String substring = path.substring(18);
                        if (substring.endsWith(".jpg")) {
                            str = "image/jpeg";
                        } else if (substring.endsWith(".webp")) {
                            str = "image/webp";
                        } else if (substring.endsWith(".gif")) {
                            str = "image/gif";
                        }
                        return new WebResourceResponse(str, null, CardDesignerPanel.this.imageAssets.open(substring));
                    }
                    if (path.startsWith("/bridge-response/") && "GET".equals(webResourceRequest.getMethod())) {
                        return CardDesignerPanel.streamResponse(CardDesignerPanel.this.responses.take(path.substring(17)));
                    }
                    byte[] read = CardDesignerPanel.read(CardDesignerPanel.this.activity.getAssets().open(CardDesignerPanel.ASSETS + path.substring(1)), CardDesignerPanel.LIMIT);
                    if (path.endsWith(".html")) {
                        str = NanoHTTPD.MIME_HTML;
                    } else if (path.endsWith(".js")) {
                        str = "application/javascript";
                    } else if (path.endsWith(".css")) {
                        str = "text/css";
                    } else if (path.endsWith(".json")) {
                        str = "application/json";
                    } else if (path.endsWith(".svg")) {
                        str = "image/svg+xml";
                    } else if (!path.endsWith(".png")) {
                        str = path.endsWith(".webm") ? "video/webm" : "application/octet-stream";
                    }
                    return CardDesignerPanel.response(str, 200, read);
                } catch (IOException unused) {
                    return CardDesignerPanel.response(NanoHTTPD.MIME_PLAINTEXT, 404, "Not found".getBytes(StandardCharsets.UTF_8));
                }
            }

            @Override // android.webkit.WebViewClient
            public boolean shouldOverrideUrlLoading(WebView webView2, WebResourceRequest webResourceRequest) {
                return !CardDesignerPanel.HOST.equals(webResourceRequest.getUrl().getHost());
            }
        });
        this.web.setWebChromeClient(new WebChromeClient() { // from class: org.efootballrevival.runtimeprobe.CardDesignerPanel.2
            @Override // android.webkit.WebChromeClient
            public boolean onShowFileChooser(WebView webView2, ValueCallback<Uri[]> valueCallback, WebChromeClient.FileChooserParams fileChooserParams) {
                String str;
                if (CardDesignerPanel.this.chooser != null) {
                    CardDesignerPanel.this.chooser.onReceiveValue(null);
                }
                CardDesignerPanel.this.chooser = valueCallback;
                Intent intent = new Intent("android.intent.action.OPEN_DOCUMENT");
                intent.addCategory("android.intent.category.OPENABLE");
                String[] acceptTypes = fileChooserParams.getAcceptTypes();
                if (acceptTypes == null || acceptTypes.length == 0 || (str = acceptTypes[0]) == null) {
                    str = "";
                }
                intent.setType(str.contains("image") ? "image/*" : "*/*");
                intent.putExtra("android.intent.extra.ALLOW_MULTIPLE", fileChooserParams.getMode() == 1);
                try {
                    CardDesignerPanel.this.activity.startActivityForResult(intent, CardDesignerPanel.PICK_IMAGE);
                } catch (Exception unused) {
                    CardDesignerPanel.this.chooser.onReceiveValue(null);
                    CardDesignerPanel.this.chooser = null;
                    CardDesignerPanel.this.toast("请启用系统文件选择器");
                }
                return true;
            }
        });
        linearLayout.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() { // from class: org.efootballrevival.runtimeprobe.CardDesignerPanel$$ExternalSyntheticLambda0
            @Override // android.view.View.OnApplyWindowInsetsListener
            public final WindowInsets onApplyWindowInsets(View view, WindowInsets windowInsets) {
                return CardDesignerPanel.this.m12xca685fc2(view, windowInsets);
            }
        });
        linearLayout.setLayoutDirection(UiStrings.isRtl() ? 1 : 0);
        linearLayout.addView(this.web, new LinearLayout.LayoutParams(-1, 0, 1.0f));
        this.dialog.setContentView(linearLayout);
        this.dialog.setOnCancelListener(new DialogInterface.OnCancelListener() { // from class: org.efootballrevival.runtimeprobe.CardDesignerPanel$$ExternalSyntheticLambda1
            @Override // android.content.DialogInterface.OnCancelListener
            public final void onCancel(DialogInterface dialogInterface) {
                CardDesignerPanel.lambda$open$5(dialogInterface);
            }
        });
        this.dialog.setCancelable(false);
        this.dialog.setOnKeyListener(new DialogInterface.OnKeyListener() { // from class: org.efootballrevival.runtimeprobe.CardDesignerPanel$$ExternalSyntheticLambda2
            @Override // android.content.DialogInterface.OnKeyListener
            public final boolean onKey(DialogInterface dialogInterface, int i, KeyEvent keyEvent) {
                return CardDesignerPanel.this.m13xe4ddc2c4(dialogInterface, i, keyEvent);
            }
        });
        this.dialog.setOnDismissListener(new DialogInterface.OnDismissListener() { // from class: org.efootballrevival.runtimeprobe.CardDesignerPanel$$ExternalSyntheticLambda3
            @Override // android.content.DialogInterface.OnDismissListener
            public final void onDismiss(DialogInterface dialogInterface) {
                CardDesignerPanel.this.m14x72187445(dialogInterface);
            }
        });
        this.dialog.show();
        if (this.dialog.getWindow() != null) {
            InsetsCompat.drawBehindBars(this.dialog.getWindow());
            this.dialog.getWindow().getDecorView().requestApplyInsets();
            this.dialog.getWindow().setLayout(-1, -1);
            this.dialog.getWindow().setStatusBarColor(0);
            this.dialog.getWindow().setNavigationBarColor(-15528672);
        }
        linearLayout.post(new Runnable() { // from class: org.efootballrevival.runtimeprobe.CardDesignerPanel$$ExternalSyntheticLambda4
            @Override // java.lang.Runnable
            public final void run() {
                linearLayout.requestApplyInsets();
            }
        });
        WebView webView2 = this.web;
        StringBuilder sb = new StringBuilder("https://card-designer.local/index.html?workspace=phone&nativeInsets=host&ui=V16-English-1&lang=");
        sb.append(Uri.encode(UiStrings.language()));
        sb.append(this.exportAllOnOpen ? "&exportAll=1" : "");
        sb.append(this.facesOnOpen ? "&page=faces" : "");
        sb.append(this.coachOnOpen ? "&page=coach" : "");
        webView2.loadUrl(sb.toString());
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void preserveLegacyProject() throws IOException {
        File file = new File(this.folder, "project.json");
        if (!this.legacyBackupRequired || !file.isFile()) {
            return;
        }
        File createTempFile = File.createTempFile("project-before-assets-", ".json", this.folder);
        try {
            FileInputStream fileInputStream = new FileInputStream(file);
            try {
                FileOutputStream fileOutputStream = new FileOutputStream(createTempFile);
                try {
                    byte[] bArr = new byte[32768];
                    while (true) {
                        int read = fileInputStream.read(bArr);
                        if (read == -1) {
                            fileOutputStream.getFD().sync();
                            fileOutputStream.close();
                            fileInputStream.close();
                            this.legacyBackupRequired = false;
                            return;
                        }
                        fileOutputStream.write(bArr, 0, read);
                    }
                } finally {
                }
            } finally {
            }
        } catch (IOException e) {
            createTempFile.delete();
            throw e;
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void publishSafeTop() {
        if (this.web == null) {
            return;
        }
        float f = this.activity.getResources().getDisplayMetrics().density;
        this.web.evaluateJavascript("document.documentElement.style.setProperty('--native-safe-top','" + (this.safeTopPx / f) + "px')", null);
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static byte[] read(InputStream inputStream, int i) throws IOException {
        try {
            ByteArrayOutputStream byteArrayOutputStream = new ByteArrayOutputStream();
            try {
                byte[] bArr = new byte[32768];
                int i2 = 0;
                while (true) {
                    int read = inputStream.read(bArr);
                    if (read == -1) {
                        byte[] byteArray = byteArrayOutputStream.toByteArray();
                        byteArrayOutputStream.close();
                        if (inputStream != null) {
                            inputStream.close();
                        }
                        return byteArray;
                    }
                    i2 += read;
                    if (i2 > i) {
                        throw new IOException("工程超过40MB");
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

    /* JADX INFO: Access modifiers changed from: private */
    public static WebResourceResponse response(String str, int i, byte[] bArr) {
        HashMap hashMap = new HashMap();
        hashMap.put("Cache-Control", "no-store");
        return new WebResourceResponse(str, "UTF-8", i, i == 200 ? "OK" : "Not Found", hashMap, new ByteArrayInputStream(bArr));
    }

    private void result(int i, int i2, Intent intent) {
        final Uri data = (i2 != -1 || intent == null) ? null : intent.getData();
        if (i != PICK_IMAGE) {
            final byte[] bArr = this.pendingDownload;
            if (data != null && bArr != null) {
                new Thread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.CardDesignerPanel$$ExternalSyntheticLambda10
                    @Override // java.lang.Runnable
                    public final void run() {
                        CardDesignerPanel.this.m15x5884ebd5(data, bArr);
                    }
                }, "card-project-export").start();
                return;
            } else {
                this.pendingDownload = null;
                downloadResult(false, "已取消保存");
                return;
            }
        }
        if (this.chooser != null) {
            ClipData clipData = (i2 != -1 || intent == null) ? null : intent.getClipData();
            if (clipData != null) {
                int itemCount = clipData.getItemCount();
                if (itemCount > 2) {
                    this.chooser.onReceiveValue(null);
                    toast("最多选择两张图片");
                } else {
                    Uri[] uriArr = new Uri[itemCount];
                    for (int i3 = 0; i3 < itemCount; i3++) {
                        uriArr[i3] = clipData.getItemAt(i3).getUri();
                    }
                    this.chooser.onReceiveValue(uriArr);
                }
            } else {
                this.chooser.onReceiveValue(data == null ? null : new Uri[]{data});
            }
            this.chooser = null;
        }
    }

    private static boolean sameJson(Object obj, Object obj2) throws JSONException {
        if ((obj instanceof JSONObject) && (obj2 instanceof JSONObject)) {
            JSONObject jSONObject = (JSONObject) obj;
            JSONObject jSONObject2 = (JSONObject) obj2;
            if (jSONObject.length() != jSONObject2.length()) {
                return false;
            }
            Iterator<String> keys = jSONObject.keys();
            while (keys.hasNext()) {
                String next = keys.next();
                if (!jSONObject2.has(next) || !sameJson(jSONObject.get(next), jSONObject2.get(next))) {
                    return false;
                }
            }
            return true;
        }
        if (!(obj instanceof JSONArray) || !(obj2 instanceof JSONArray)) {
            return ((obj instanceof Number) && (obj2 instanceof Number)) ? ((Number) obj).doubleValue() == ((Number) obj2).doubleValue() : obj == null ? obj2 == null : obj.equals(obj2);
        }
        JSONArray jSONArray = (JSONArray) obj;
        JSONArray jSONArray2 = (JSONArray) obj2;
        if (jSONArray.length() != jSONArray2.length()) {
            return false;
        }
        for (int i = 0; i < jSONArray.length(); i++) {
            if (!sameJson(jSONArray.get(i), jSONArray2.get(i))) {
                return false;
            }
        }
        return true;
    }

    public static void show(Activity activity) {
        CardDesignerPanel cardDesignerPanel = active;
        if (cardDesignerPanel != null) {
            if (cardDesignerPanel.activity == activity) {
                return;
            } else {
                cardDesignerPanel.dialog.dismiss();
            }
        }
        CardDesignerPanel cardDesignerPanel2 = new CardDesignerPanel(activity);
        active = cardDesignerPanel2;
        cardDesignerPanel2.open();
    }

    public static void showCoach(Activity activity) {
        CardDesignerPanel cardDesignerPanel = active;
        if (cardDesignerPanel != null && cardDesignerPanel.activity == activity) {
            cardDesignerPanel.web.evaluateJavascript("(function wait(n){if(window.DiyLab&&DiyLab.showCoach){DiyLab.showCoach();}else if(n){setTimeout(function(){wait(n-1);},100);}})(300)", null);
            return;
        }
        if (cardDesignerPanel != null) {
            cardDesignerPanel.dialog.dismiss();
        }
        CardDesignerPanel cardDesignerPanel2 = new CardDesignerPanel(activity);
        active = cardDesignerPanel2;
        cardDesignerPanel2.coachOnOpen = true;
        cardDesignerPanel2.open();
    }

    public static void showExportAll(Activity activity) {
        CardDesignerPanel cardDesignerPanel = active;
        if (cardDesignerPanel != null && cardDesignerPanel.activity == activity) {
            cardDesignerPanel.web.evaluateJavascript("(function wait(n){if(window.WorkExchange){WorkExchange.exportAll();}else if(n){setTimeout(function(){wait(n-1);},100);}})(300)", null);
            return;
        }
        if (cardDesignerPanel != null) {
            cardDesignerPanel.dialog.dismiss();
        }
        CardDesignerPanel cardDesignerPanel2 = new CardDesignerPanel(activity);
        active = cardDesignerPanel2;
        cardDesignerPanel2.exportAllOnOpen = true;
        cardDesignerPanel2.open();
    }

    public static void showFaces(Activity activity) {
        CardDesignerPanel cardDesignerPanel = active;
        if (cardDesignerPanel != null && cardDesignerPanel.activity == activity) {
            cardDesignerPanel.web.evaluateJavascript("(function wait(n){if(window.DiyLab&&DiyLab.showFaces){DiyLab.showFaces();}else if(n){setTimeout(function(){wait(n-1);},100);}})(300)", null);
            return;
        }
        if (cardDesignerPanel != null) {
            cardDesignerPanel.dialog.dismiss();
        }
        CardDesignerPanel cardDesignerPanel2 = new CardDesignerPanel(activity);
        active = cardDesignerPanel2;
        cardDesignerPanel2.facesOnOpen = true;
        cardDesignerPanel2.open();
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static WebResourceResponse streamResponse(InputStream inputStream) {
        HashMap hashMap = new HashMap();
        hashMap.put("Cache-Control", "no-store");
        return new WebResourceResponse("application/json", "UTF-8", 200, "OK", hashMap, inputStream);
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void toast(final String str) {
        this.activity.runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.CardDesignerPanel$$ExternalSyntheticLambda6
            @Override // java.lang.Runnable
            public final void run() {
                CardDesignerPanel.this.m16xbfacf804(str);
            }
        });
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void validate(JSONObject jSONObject) throws JSONException {
        String str;
        JSONObject jSONObject2;
        String[] strArr;
        JSONArray jSONArray;
        CardDesignerPanel cardDesignerPanel = this;
        if (!"efootball-portrait-layout/v1".equals(jSONObject.getString("schema"))) {
            throw new JSONException("工程版本不匹配");
        }
        JSONArray jSONArray2 = jSONObject.getJSONArray("canvas");
        if (jSONArray2.length() != 2 || jSONArray2.getInt(0) != 512 || jSONArray2.getInt(1) != 512) {
            throw new JSONException("画布不匹配");
        }
        JSONObject jSONObject3 = jSONObject.getJSONObject("players");
        JSONObject jSONObject4 = jSONObject.getJSONObject("assets");
        Iterator<String> keys = jSONObject4.keys();
        while (keys.hasNext()) {
            String string = jSONObject4.getJSONObject(keys.next()).getString("src");
            if (!string.startsWith("/assets/") && !string.startsWith("/game-materials/") && !string.startsWith("data:image/")) {
                throw new JSONException("素材来源错误");
            }
        }
        if (jSONObject3.length() < 1 || jSONObject3.length() > 1000) {
            throw new JSONException("作品库应有1–1000个球员");
        }
        HashSet hashSet = new HashSet();
        Iterator<String> keys2 = jSONObject3.keys();
        while (keys2.hasNext()) {
            String next = keys2.next();
            if (!next.matches("Ronaldo|Zidane|Henry|work_[0-9a-f]{32}")) {
                throw new JSONException("作品编号错误");
            }
            JSONObject jSONObject5 = jSONObject3.getJSONObject(next);
            if (jSONObject5.has("cardSuite")) {
                cardDesignerPanel.validateSuite(jSONObject5);
            }
            if (jSONObject5.has("diy")) {
                cardDesignerPanel.validateDiy(jSONObject5.getJSONObject("diy"));
            }
            int optInt = jSONObject5.optInt("detailCanvasHeight", 720);
            if (jSONObject5.has("diy") && !hashSet.add(jSONObject5.getJSONObject("diy").getString("uuid").toLowerCase(Locale.ROOT))) {
                throw new JSONException("多个作品使用了同一个编号，请另存新作品");
            }
            if (optInt != 720 && optInt != 512) {
                throw new JSONException("详情画布不匹配");
            }
            JSONObject optJSONObject = jSONObject5.optJSONObject("appearance");
            if (optJSONObject != null) {
                Iterator<String> keys3 = optJSONObject.keys();
                while (keys3.hasNext()) {
                    String next2 = keys3.next();
                    if (!next2.matches("small|detail")) {
                        throw new JSONException("背景场景错误");
                    }
                    JSONObject jSONObject6 = optJSONObject.getJSONObject(next2);
                    Iterator<String> keys4 = jSONObject6.keys();
                    while (keys4.hasNext()) {
                        String next3 = keys4.next();
                        if (!next3.matches("background|frame")) {
                            throw new JSONException("背景字段错误");
                        }
                        String string2 = jSONObject6.getString(next3);
                        if (!string2.isEmpty() && !string2.matches("(0100|0101|0500|0501|0601)(_[0-9]+)?_[bfm][0-9]{2}")) {
                            throw new JSONException("背景类型错误");
                        }
                    }
                }
            }
            cardDesignerPanel = this;
        }
        JSONArray optJSONArray = jSONObject.optJSONArray("backgroundLibrary");
        if (optJSONArray != null) {
            if (optJSONArray.length() > 4000) {
                throw new JSONException("背景图片过多");
            }
            for (int i = 0; i < optJSONArray.length(); i++) {
                JSONObject jSONObject7 = optJSONArray.getJSONObject(i);
                String string3 = jSONObject7.getString("src");
                if (!jSONObject7.getString("id").matches("(0100|0101|0500|0501|0601)(_[0-9]+)?_[bfm][0-9]{2}") || !jSONObject7.getString("series").matches("ST|BT|Epic|Legend") || (!string3.startsWith("/backgrounds/") && !string3.startsWith("/assets/diy-local/") && !string3.startsWith("data:image/"))) {
                    throw new JSONException("背景素材错误");
                }
            }
        }
        Iterator<String> keys5 = jSONObject3.keys();
        while (keys5.hasNext()) {
            String next4 = keys5.next();
            String[] strArr2 = {"small", "detail"};
            int i2 = 0;
            int i3 = 2;
            while (i2 < i3) {
                JSONArray jSONArray3 = jSONObject3.getJSONObject(next4).getJSONArray(strArr2[i2]);
                if (jSONArray3.length() > 8) {
                    throw new JSONException("图层数量错误");
                }
                int i4 = 0;
                while (i4 < jSONArray3.length()) {
                    JSONObject jSONObject8 = jSONArray3.getJSONObject(i4);
                    if (jSONObject8.has("flipX") && !(jSONObject8.get("flipX") instanceof Boolean)) {
                        throw new JSONException("左右翻转格式错误");
                    }
                    String string4 = jSONObject8.getString("asset");
                    if (jSONObject8.has("locked") && !(jSONObject8.get("locked") instanceof Boolean)) {
                        throw new JSONException("图层锁定格式错误");
                    }
                    Iterator<String> it = keys5;
                    if (jSONObject8.has("crop")) {
                        JSONObject jSONObject9 = jSONObject8.getJSONObject("crop");
                        str = next4;
                        if (jSONObject9.length() != 4) {
                            throw new JSONException("裁剪字段错误");
                        }
                        double[] dArr = new double[4];
                        jSONObject2 = jSONObject3;
                        String[] strArr3 = {"x", "y", "w", "h"};
                        strArr = strArr2;
                        int i5 = 0;
                        while (i5 < 4) {
                            Object obj = jSONObject9.get(strArr3[i5]);
                            String[] strArr4 = strArr3;
                            JSONArray jSONArray4 = jSONArray3;
                            if (!(obj instanceof Number)) {
                                throw new JSONException("裁剪数值错误");
                            }
                            double doubleValue = ((Number) obj).doubleValue();
                            dArr[i5] = doubleValue;
                            if (!Double.isFinite(doubleValue)) {
                                throw new JSONException("裁剪数值错误");
                            }
                            i5++;
                            strArr3 = strArr4;
                            jSONArray3 = jSONArray4;
                        }
                        jSONArray = jSONArray3;
                        double d = dArr[0];
                        if (d >= 0.0d) {
                            double d2 = dArr[1];
                            if (d2 >= 0.0d) {
                                double d3 = dArr[2];
                                if (d3 > 0.0d) {
                                    double d4 = dArr[3];
                                    if (d4 > 0.0d) {
                                        if (d + d3 <= 1.000001d) {
                                            if (d2 + d4 > 1.000001d) {
                                            }
                                        }
                                    }
                                }
                            }
                        }
                        throw new JSONException("裁剪范围超出原图");
                    }
                    str = next4;
                    jSONObject2 = jSONObject3;
                    strArr = strArr2;
                    jSONArray = jSONArray3;
                    if (!string4.startsWith("/assets/") && !string4.startsWith("/game-materials/") && !string4.startsWith("data:image/")) {
                        throw new JSONException("素材来源错误");
                    }
                    double d5 = jSONObject8.getDouble("width");
                    double d6 = jSONObject8.getDouble("ratio");
                    double d7 = jSONObject8.getDouble("opacity");
                    double d8 = jSONObject8.getDouble("x");
                    double d9 = jSONObject8.getDouble("y");
                    if (!Double.isFinite(d5) || !Double.isFinite(d6) || !Double.isFinite(d7) || !Double.isFinite(d8) || !Double.isFinite(d9) || d5 < 1.0d || d5 > 4096.0d || d6 <= 0.0d || d6 > 100.0d || d7 < 0.0d || d7 > 1.0d || Math.abs(d8) > 4096.0d || Math.abs(d9) > 4096.0d) {
                        throw new JSONException("布局数值超出范围");
                    }
                    i4++;
                    keys5 = it;
                    next4 = str;
                    strArr2 = strArr;
                    jSONObject3 = jSONObject2;
                    jSONArray3 = jSONArray;
                }
                i2++;
                i3 = 2;
                next4 = next4;
            }
        }
    }

    private void validateDiy(JSONObject jSONObject) throws JSONException {
        int i;
        if (jSONObject.has("profile")) {
            JSONObject jSONObject2 = jSONObject.getJSONObject("profile");
            try {
                JSONObject jSONObject3 = new JSONObject(new String(read(this.activity.getAssets().open("card-designer/profile-catalog.json"), LIMIT), StandardCharsets.UTF_8));
                HashSet hashSet = new HashSet();
                HashSet hashSet2 = new HashSet();
                HashSet hashSet3 = new HashSet();
                JSONArray jSONArray = jSONObject3.getJSONArray("countries");
                for (int i2 = 0; i2 < jSONArray.length(); i2++) {
                    hashSet.add(Integer.valueOf(jSONArray.getJSONObject(i2).getInt("id")));
                }
                JSONArray jSONArray2 = jSONObject3.getJSONArray("clubs");
                for (int i3 = 0; i3 < jSONArray2.length(); i3++) {
                    hashSet2.add(Integer.valueOf(jSONArray2.getJSONObject(i3).getInt("id")));
                }
                JSONArray jSONArray3 = jSONObject3.getJSONArray("skills");
                for (int i4 = 0; i4 < jSONArray3.length(); i4++) {
                    hashSet3.add(Integer.valueOf(jSONArray3.getJSONObject(i4).getInt("id")));
                }
                Iterator<String> keys = jSONObject2.keys();
                while (keys.hasNext()) {
                    String next = keys.next();
                    if (next.equals("skills")) {
                        JSONArray jSONArray4 = jSONObject2.getJSONArray(next);
                        HashSet hashSet4 = new HashSet();
                        for (int i5 = 0; i5 < jSONArray4.length(); i5++) {
                            Object obj = jSONArray4.get(i5);
                            if (!(obj instanceof Number)) {
                                throw new JSONException("技能编号错误");
                            }
                            double doubleValue = ((Number) obj).doubleValue();
                            int intValue = ((Number) obj).intValue();
                            if (doubleValue != intValue || !hashSet3.contains(Integer.valueOf(intValue)) || !hashSet4.add(Integer.valueOf(intValue))) {
                                throw new JSONException("技能重复或未验证");
                            }
                        }
                    } else if (next.equals("nationality")) {
                        if (!hashSet.contains(Integer.valueOf(whole(jSONObject2, next, 1, 511)))) {
                            throw new JSONException("国籍未登记");
                        }
                    } else if (next.equals("club")) {
                        if (!hashSet2.contains(Integer.valueOf(whole(jSONObject2, next, 0, Integer.MAX_VALUE)))) {
                            throw new JSONException("俱乐部未登记");
                        }
                    } else if (next.equals("foot")) {
                        whole(jSONObject2, next, 0, 1);
                    } else {
                        if (!next.equals("weakAccuracy") && !next.equals("weakUsage")) {
                            throw new JSONException("球员资料字段错误");
                        }
                        whole(jSONObject2, next, 1, 4);
                    }
                }
            } catch (IOException unused) {
                throw new JSONException("球员资料目录缺失");
            }
        }
        if (!jSONObject.getString("uuid").matches("[0-9a-fA-F]{8}-(?:[0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}")) {
            throw new JSONException("作品标识错误");
        }
        String trim = jSONObject.getString("name").trim();
        if (trim.isEmpty() || trim.length() > 40) {
            throw new JSONException("球员姓名应为1–40字符");
        }
        whole(jSONObject, "initialLevel", 1, whole(jSONObject, "maxLevel", 1, 50));
        JSONObject jSONObject4 = jSONObject.getJSONObject("model");
        if ((!"11.1.1".equals(jSONObject4.getString("version")) && !"11.2.0".equals(jSONObject4.getString("version"))) || (!jSONObject4.getString("playerId").isEmpty() && !jSONObject4.getString("playerId").matches("[1-9][0-9]{0,15}"))) {
            throw new JSONException("模型引用格式错误");
        }
        JSONObject jSONObject5 = jSONObject.getJSONObject("abilities");
        if (jSONObject5.length() != 26) {
            throw new JSONException("能力项数量错误");
        }
        for (int i6 = 14; i6 <= 40; i6++) {
            if (i6 != 33) {
                whole(jSONObject5, Integer.toString(i6), 0, 99);
            }
        }
        if (jSONObject.has("editorSettings")) {
            validateEditorSettings(jSONObject.getJSONObject("editorSettings"));
        }
        if (jSONObject.has("boosters")) {
            JSONArray jSONArray5 = jSONObject.getJSONArray("boosters");
            if (jSONArray5.length() != 2) {
                throw new JSONException("请选择两个增能槽状态");
            }
            if (this.boosterIds == null) {
                try {
                    JSONArray jSONArray6 = new JSONObject(new String(read(this.activity.getAssets().open("card-designer/booster-catalog.json"), LIMIT), StandardCharsets.UTF_8)).getJSONArray("rows");
                    HashSet hashSet5 = new HashSet();
                    for (int i7 = 0; i7 < jSONArray6.length(); i7++) {
                        hashSet5.add(Integer.valueOf(jSONArray6.getJSONObject(i7).getInt("id")));
                    }
                    this.boosterIds = hashSet5;
                } catch (IOException unused2) {
                    throw new JSONException("增能目录缺失，请更新完整编辑器资源");
                }
            }
            while (i < 2) {
                Object obj2 = jSONArray5.get(i);
                if (!(obj2 instanceof Number)) {
                    throw new JSONException("增能ID必须为整数");
                }
                Number number = (Number) obj2;
                double doubleValue2 = number.doubleValue();
                int intValue2 = number.intValue();
                if (Double.isFinite(doubleValue2) && doubleValue2 == intValue2 && intValue2 >= 0) {
                    i = (intValue2 <= (i == 0 ? 255 : 1023) && (intValue2 == 0 || this.boosterIds.contains(Integer.valueOf(intValue2)))) ? i + 1 : 0;
                }
                throw new JSONException("增能ID不在此槽目录范围内");
            }
        }
    }

    private void validateEditorSettings(JSONObject jSONObject) throws JSONException {
        int i;
        if (jSONObject.has("stars")) {
            whole(jSONObject, "stars", 1, 5);
        }
        Iterator<String> keys = jSONObject.keys();
        while (keys.hasNext()) {
            if (!keys.next().matches("position|aptitudes|personalization|stars")) {
                throw new JSONException("球员扩展设置字段错误");
            }
        }
        if (jSONObject.has("position") || jSONObject.has("aptitudes")) {
            int whole = whole(jSONObject, "position", 0, 12);
            JSONArray jSONArray = jSONObject.getJSONArray("aptitudes");
            if (jSONArray.length() != 13) {
                throw new JSONException("位置适性数量错误");
            }
            for (0; i < 13; i + 1) {
                Object obj = jSONArray.get(i);
                if (obj instanceof Number) {
                    Number number = (Number) obj;
                    i = (number.doubleValue() == number.intValue() && number.intValue() >= 0 && number.intValue() <= 2) ? i + 1 : 0;
                }
                throw new JSONException("位置适性错误");
            }
            if (jSONArray.getInt(new int[]{12, 9, 10, 11, 5, 6, 7, 8, 4, 2, 3, 1, 0}[whole]) != 2) {
                throw new JSONException("主位置须完全熟练");
            }
        }
        if (jSONObject.has("personalization")) {
            JSONObject jSONObject2 = jSONObject.getJSONObject("personalization");
            try {
                JSONObject jSONObject3 = new JSONObject(new String(read(this.activity.getAssets().open("card-designer/editor-catalog.json"), LIMIT), StandardCharsets.UTF_8));
                Iterator<String> keys2 = jSONObject2.keys();
                while (keys2.hasNext()) {
                    String next = keys2.next();
                    if (next.equals("boots_color")) {
                        Object obj2 = jSONObject2.get(next);
                        if (!(obj2 instanceof String) || !((String) obj2).matches("#[0-9a-fA-F]{6}")) {
                            throw new JSONException("球鞋颜色格式错误");
                        }
                    } else {
                        String str = next.equals("sleeve") ? "sleeves" : next.equals("boots_id") ? "boots" : next.equals("celebration") ? "celebrations" : next.equals("motion_profile") ? "motions" : null;
                        if (str == null) {
                            throw new JSONException("个性化设置字段错误");
                        }
                        Object obj3 = jSONObject2.get(next);
                        if (next.equals("boots_id") || next.equals("celebration")) {
                            whole(jSONObject2, next, 0, Integer.MAX_VALUE);
                        } else if (!(obj3 instanceof String)) {
                            throw new JSONException("个性化选项格式错误");
                        }
                        JSONArray jSONArray2 = jSONObject3.getJSONArray(str);
                        boolean z = false;
                        for (int i2 = 0; i2 < jSONArray2.length(); i2++) {
                            if (sameJson(obj3, jSONArray2.getJSONObject(i2).get("id"))) {
                                z = true;
                            }
                        }
                        if (!z) {
                            throw new JSONException("个性化选项未登记");
                        }
                    }
                }
            } catch (IOException unused) {
                throw new JSONException("个性化目录缺失");
            }
        }
    }

    private void validateSuite(JSONObject jSONObject) throws JSONException {
        JSONObject jSONObject2;
        try {
            JSONObject jSONObject3 = jSONObject.getJSONObject("cardSuite");
            if (this.suiteCatalog == null) {
                this.suiteCatalog = new JSONObject(new String(read(this.activity.getAssets().open("card-designer/card-suites.json"), LIMIT), StandardCharsets.UTF_8));
            }
            JSONObject jSONObject4 = this.suiteCatalog;
            JSONArray jSONArray = jSONObject4.getJSONArray("suites");
            int i = 0;
            while (true) {
                if (i >= jSONArray.length()) {
                    jSONObject2 = null;
                    break;
                }
                jSONObject2 = jSONArray.getJSONObject(i);
                if (jSONObject2.getString("id").equals(jSONObject3.optString("id"))) {
                    break;
                } else {
                    i++;
                }
            }
            if (jSONObject2 == null) {
                throw new JSONException("套装未登记");
            }
            jSONObject2.put("sourceVersion", jSONObject4.getString("sourceVersion"));
            if (!sameJson(jSONObject2, jSONObject3) || !sameJson(jSONObject2.getJSONObject("appearance"), jSONObject.getJSONObject("appearance"))) {
                throw new JSONException("套装与原生目录或背景选择不一致");
            }
        } catch (IOException unused) {
            throw new JSONException("套装目录读取失败");
        }
    }

    private static int whole(JSONObject jSONObject, String str, int i, int i2) throws JSONException {
        Object obj = jSONObject.get(str);
        if (!(obj instanceof Number)) {
            throw new JSONException("数值格式错误");
        }
        double doubleValue = ((Number) obj).doubleValue();
        if (!Double.isFinite(doubleValue) || doubleValue != Math.rint(doubleValue) || doubleValue < i || doubleValue > i2) {
            throw new JSONException("数值超出范围");
        }
        return (int) doubleValue;
    }

    /* renamed from: lambda$download$9$org-efootballrevival-runtimeprobe-CardDesignerPanel, reason: not valid java name */
    /* synthetic */ void m10xc39d885(byte[] bArr, String str, String str2) {
        if (this.closed) {
            return;
        }
        if (this.pendingDownload != null) {
            toast("请先完成当前文件保存");
            downloadResult(false, "请先完成当前文件保存");
            return;
        }
        this.pendingDownload = bArr;
        Intent intent = new Intent("android.intent.action.CREATE_DOCUMENT");
        intent.addCategory("android.intent.category.OPENABLE");
        intent.setType(str);
        intent.putExtra("android.intent.extra.TITLE", str2);
        try {
            this.activity.startActivityForResult(intent, SAVE_PROJECT);
        } catch (Exception unused) {
            this.pendingDownload = null;
            toast("请启用系统文件选择器");
            downloadResult(false, "请启用系统文件选择器");
        }
    }

    /* renamed from: lambda$downloadResult$10$org-efootballrevival-runtimeprobe-CardDesignerPanel, reason: not valid java name */
    /* synthetic */ void m11x4d871bac(boolean z, String str) {
        WebView webView;
        if (this.closed || (webView = this.web) == null) {
            return;
        }
        webView.evaluateJavascript("if(window.WorkExchange){WorkExchange.downloadResult(" + z + "," + JSONObject.quote(str) + ");}", null);
    }

    /* renamed from: lambda$open$4$org-efootballrevival-runtimeprobe-CardDesignerPanel, reason: not valid java name */
    /* synthetic */ WindowInsets m12xca685fc2(View view, WindowInsets windowInsets) {
        int[] safe = InsetsCompat.safe(windowInsets);
        int[] iArr = new int[2];
        view.getLocationInWindow(iArr);
        this.safeTopPx = Math.max(0, safe[1] - iArr[1]);
        publishSafeTop();
        view.setPadding(Math.max(0, safe[0] - iArr[0]), 0, safe[2], safe[3]);
        return InsetsCompat.consumeBars(windowInsets);
    }

    /* renamed from: lambda$open$6$org-efootballrevival-runtimeprobe-CardDesignerPanel, reason: not valid java name */
    /* synthetic */ boolean m13xe4ddc2c4(DialogInterface dialogInterface, int i, KeyEvent keyEvent) {
        if (i != 4) {
            return false;
        }
        if (keyEvent.getAction() == 1) {
            this.web.evaluateJavascript("window.DiyLab?window.DiyLab.back():AndroidCardDesigner.closePanel()", null);
        }
        return true;
    }

    /* renamed from: lambda$open$7$org-efootballrevival-runtimeprobe-CardDesignerPanel, reason: not valid java name */
    /* synthetic */ void m14x72187445(DialogInterface dialogInterface) {
        if (this.closed) {
            return;
        }
        dispose();
    }

    /* renamed from: lambda$result$11$org-efootballrevival-runtimeprobe-CardDesignerPanel, reason: not valid java name */
    /* synthetic */ void m15x5884ebd5(Uri uri, byte[] bArr) {
        try {
            OutputStream openOutputStream = this.activity.getContentResolver().openOutputStream(uri, "wt");
            try {
                if (openOutputStream == null) {
                    throw new IOException("保存位置不可写");
                }
                openOutputStream.write(bArr);
                openOutputStream.flush();
                if (openOutputStream != null) {
                    openOutputStream.close();
                }
                this.pendingDownload = null;
                toast("文件已导出");
                downloadResult(true, "");
            } finally {
            }
        } catch (IOException unused) {
            this.pendingDownload = null;
            toast("导出未完成，请重试");
            downloadResult(false, "导出未完成，请重试");
        }
    }

    /* renamed from: lambda$toast$3$org-efootballrevival-runtimeprobe-CardDesignerPanel, reason: not valid java name */
    /* synthetic */ void m16xbfacf804(String str) {
        Toast.makeText(this.activity, localized(str), 1).show();
    }
}
