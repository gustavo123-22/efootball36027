package org.efootballrevival.runtimeprobe;

import android.app.Activity;
import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.Process;
import android.os.SystemClock;
import android.util.Log;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebResourceError;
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
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.concurrent.CancellationException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadFactory;
import java.util.function.Function;
import org.efootballrevival.runtimeprobe.ApkUpdater;
import org.efootballrevival.runtimeprobe.LauncherWeb;
import org.efootballrevival.runtimeprobe.OnlineChannel;
import org.efootballrevival.runtimeprobe.ResourceInstaller;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
final class LauncherWeb {
    private static final String ASSETS = "launcher/";
    private static final Map<String, String> EDITOR_OPS;
    private static final Set<String> HEAVY = new HashSet(Arrays.asList("prepare", "downloadResources", "updateResources", "appUpdateStart", "launch", "setDrawCount", "summary", "maxLevel", "dedupePreview", "dedupeDelete", "exportSave", "exportDiagnostics", "importCommit", "resourcePackImport", "storagePreview", "storageClean", "storageRecover", "editor"));
    private static final String HOST = "launcher.local";
    private static final String PAUSED = "已暂停下载。已下载的部分会保留，下次点「下载资源」或「进入游戏」会接着下载。";
    private static final int PICK_EXPORT = 11;
    private static final int PICK_IMPORT = 12;
    private static final Set<String> PREF_KEYS;
    static final String SITE = "https://7othreee.github.io/73football/";
    private final Activity activity;
    private JSONArray catalogCards;
    private JSONObject catalogSquad;
    private volatile boolean closed;
    private volatile int cssLeft;
    private volatile int cssRight;
    private volatile int cssTop;
    private volatile boolean downloadCancel;
    private File exported;
    private final Fallback fallback;
    private final ExecutorService heavy;
    private JSONArray lastGroups;
    private final ExecutorService light;
    private final Handler main;
    private volatile Uri pendingImport;
    private volatile List<Uri> pendingPack;
    private volatile boolean prepared;
    private int rawLeft;
    private int rawRight;
    private int rawTop;
    private final LauncherReadiness readiness;
    private final Runnable startupTimeout;
    private volatile OnlineChannel.App updApp;
    private volatile boolean updBeta;
    private volatile List<OnlineChannel.Delta> updPatch;
    private volatile boolean updPrompt;
    private volatile boolean updRequired;
    private final WebView web;

    /* JADX INFO: Access modifiers changed from: private */
    final class Bridge {
        private Bridge() {
        }

        @JavascriptInterface
        public void call(final String str, final String str2, final String str3) {
            if (str == null || !str.matches("[0-9]{1,12}") || str2 == null || LauncherWeb.this.closed) {
                return;
            }
            LauncherWeb.this.run(LauncherWeb.HEAVY.contains(str2) ? LauncherWeb.this.heavy : LauncherWeb.this.light, new Runnable() { // from class: org.efootballrevival.runtimeprobe.LauncherWeb$Bridge$$ExternalSyntheticLambda1
                @Override // java.lang.Runnable
                public final void run() {
                    LauncherWeb.Bridge.this.m167x4ce8104f(str2, str3, str);
                }
            });
        }

        @JavascriptInterface
        public String insets() {
            return LauncherWeb.this.cssTop + "," + LauncherWeb.this.cssRight + "," + LauncherWeb.this.cssLeft;
        }

        /* renamed from: lambda$call$1$org-efootballrevival-runtimeprobe-LauncherWeb$Bridge, reason: not valid java name */
        /* synthetic */ void m167x4ce8104f(String str, String str2, String str3) {
            String error;
            try {
                LauncherWeb launcherWeb = LauncherWeb.this;
                if (str2 == null || str2.isEmpty()) {
                    str2 = "{}";
                }
                error = launcherWeb.handle(str, new JSONObject(str2)).toString();
            } catch (UserMessage e) {
                DiagnosticLog.record(LauncherWeb.this.activity, "launcher-action", str, e);
                error = LauncherWeb.error(e.getMessage());
            } catch (Exception e2) {
                DiagnosticLog.record(LauncherWeb.this.activity, "launcher-action", str, e2);
                Log.e("V9_BOOT", "launcher action failed: " + str, e2);
                error = LauncherWeb.error(UiStrings.t("操作未完成，请重试。\n") + LauncherWeb.friendly(e2));
            }
            LauncherWeb.this.deliver(str3, error);
        }

        /* renamed from: lambda$startup$0$org-efootballrevival-runtimeprobe-LauncherWeb$Bridge, reason: not valid java name */
        /* synthetic */ void m168x6ef08a8b() {
            if (LauncherWeb.this.closed || !LauncherWeb.this.readiness.ready()) {
                return;
            }
            LauncherWeb.this.main.removeCallbacks(LauncherWeb.this.startupTimeout);
        }

        @JavascriptInterface
        public void startup(String str, String str2) {
            if (LauncherWeb.this.closed) {
                return;
            }
            if ("ready".equals(str)) {
                LauncherWeb.this.main.post(new Runnable() { // from class: org.efootballrevival.runtimeprobe.LauncherWeb$Bridge$$ExternalSyntheticLambda0
                    @Override // java.lang.Runnable
                    public final void run() {
                        LauncherWeb.Bridge.this.m168x6ef08a8b();
                    }
                });
            } else if ("failed".equals(str)) {
                LauncherWeb launcherWeb = LauncherWeb.this;
                StringBuilder sb = new StringBuilder("Launcher bootstrap failed: ");
                sb.append(str2 == null ? "unknown" : str2.substring(0, Math.min(str2.length(), 200)));
                launcherWeb.fail(sb.toString(), true);
            }
        }
    }

    interface Fallback {
        void show(String str);
    }

    private static final class UserMessage extends Exception {
        UserMessage(String str) {
            super(str);
        }
    }

    static {
        HashMap hashMap = new HashMap();
        EDITOR_OPS = hashMap;
        hashMap.put("detail", "editor_detail");
        hashMap.put("preview", "editor_preview");
        hashMap.put("apply", "editor_apply");
        hashMap.put("add", "editor_add");
        hashMap.put("celebrations", "editor_celebrations");
        hashMap.put("portrait", "editor_portrait");
        PREF_KEYS = new HashSet(Arrays.asList("favs", "recent"));
    }

    LauncherWeb(Activity activity, Fallback fallback) {
        Handler handler = new Handler(Looper.getMainLooper());
        this.main = handler;
        this.readiness = new LauncherReadiness();
        Runnable runnable = new Runnable() { // from class: org.efootballrevival.runtimeprobe.LauncherWeb$$ExternalSyntheticLambda5
            @Override // java.lang.Runnable
            public final void run() {
                LauncherWeb.this.m156lambda$new$0$orgefootballrevivalruntimeprobeLauncherWeb();
            }
        };
        this.startupTimeout = runnable;
        this.heavy = single("launcher-heavy");
        this.light = Executors.newFixedThreadPool(2, new ThreadFactory() { // from class: org.efootballrevival.runtimeprobe.LauncherWeb$$ExternalSyntheticLambda6
            @Override // java.util.concurrent.ThreadFactory
            public final Thread newThread(Runnable runnable2) {
                return LauncherWeb.lambda$new$1(runnable2);
            }
        });
        this.lastGroups = new JSONArray();
        this.catalogCards = new JSONArray();
        this.activity = activity;
        this.fallback = fallback;
        WebView webView = new WebView(activity);
        this.web = webView;
        webView.setBackgroundColor(-16119281);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(false);
        settings.setCacheMode(2);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(1);
        settings.setSupportZoom(false);
        webView.addJavascriptInterface(new Bridge(), "AndroidLauncher");
        webView.setWebViewClient(new WebViewClient() { // from class: org.efootballrevival.runtimeprobe.LauncherWeb.1
            @Override // android.webkit.WebViewClient
            public void onReceivedError(WebView webView2, WebResourceRequest webResourceRequest, WebResourceError webResourceError) {
                if (webResourceRequest.isForMainFrame() || LauncherWeb.requiredAsset(webResourceRequest.getUrl())) {
                    LauncherWeb.this.fail("Launcher resource failed: " + webResourceRequest.getUrl().getPath(), !webResourceRequest.isForMainFrame());
                }
            }

            @Override // android.webkit.WebViewClient
            public void onReceivedHttpError(WebView webView2, WebResourceRequest webResourceRequest, WebResourceResponse webResourceResponse) {
                if (webResourceRequest.isForMainFrame() || LauncherWeb.requiredAsset(webResourceRequest.getUrl())) {
                    LauncherWeb.this.fail("Launcher HTTP error: " + webResourceResponse.getStatusCode(), !webResourceRequest.isForMainFrame());
                }
            }

            @Override // android.webkit.WebViewClient
            public boolean onRenderProcessGone(WebView webView2, RenderProcessGoneDetail renderProcessGoneDetail) {
                LauncherWeb.this.fail("Launcher renderer stopped", false);
                return true;
            }

            @Override // android.webkit.WebViewClient
            public WebResourceResponse shouldInterceptRequest(WebView webView2, WebResourceRequest webResourceRequest) {
                Uri url = webResourceRequest.getUrl();
                String path = url.getPath();
                if (!LauncherWeb.HOST.equals(url.getHost()) || path == null || path.contains("..") || path.contains("\\")) {
                    return LauncherWeb.response(NanoHTTPD.MIME_PLAINTEXT, 404, "Not found".getBytes(StandardCharsets.UTF_8));
                }
                if (path.matches("/card-art/[0-9]{1,20}\\.webp")) {
                    byte[] packRead = LauncherWeb.this.packRead(path.substring(10, path.length() - 5));
                    return packRead == null ? LauncherWeb.response(NanoHTTPD.MIME_PLAINTEXT, 404, new byte[0]) : LauncherWeb.response("image/webp", 200, packRead);
                }
                if (path.equals("/")) {
                    path = "/index.html";
                }
                try {
                    return LauncherWeb.response(path.endsWith(".html") ? NanoHTTPD.MIME_HTML : path.endsWith(".js") ? "application/javascript" : path.endsWith(".css") ? "text/css" : path.endsWith(".svg") ? "image/svg+xml" : "application/octet-stream", 200, LauncherWeb.readAll(LauncherWeb.this.activity.getAssets().open(LauncherWeb.ASSETS + path.substring(1))));
                } catch (IOException unused) {
                    if (LauncherWeb.requiredAsset(url)) {
                        LauncherWeb.this.fail("Missing launcher asset: " + path, true);
                    }
                    return LauncherWeb.response(NanoHTTPD.MIME_PLAINTEXT, 404, "Not found".getBytes(StandardCharsets.UTF_8));
                }
            }

            @Override // android.webkit.WebViewClient
            public boolean shouldOverrideUrlLoading(WebView webView2, WebResourceRequest webResourceRequest) {
                return true;
            }
        });
        webView.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() { // from class: org.efootballrevival.runtimeprobe.LauncherWeb$$ExternalSyntheticLambda7
            @Override // android.view.View.OnApplyWindowInsetsListener
            public final WindowInsets onApplyWindowInsets(View view, WindowInsets windowInsets) {
                return LauncherWeb.this.m157lambda$new$2$orgefootballrevivalruntimeprobeLauncherWeb(view, windowInsets);
            }
        });
        webView.addOnLayoutChangeListener(new View.OnLayoutChangeListener() { // from class: org.efootballrevival.runtimeprobe.LauncherWeb$$ExternalSyntheticLambda8
            @Override // android.view.View.OnLayoutChangeListener
            public final void onLayoutChange(View view, int i, int i2, int i3, int i4, int i5, int i6, int i7, int i8) {
                LauncherWeb.this.m158lambda$new$3$orgefootballrevivalruntimeprobeLauncherWeb(view, i, i2, i3, i4, i5, i6, i7, i8);
            }
        });
        activity.setContentView(webView);
        handler.postDelayed(runnable, 15000L);
        try {
            webView.loadUrl("https://launcher.local/index.html");
        } catch (RuntimeException e) {
            destroy();
            throw e;
        }
    }

    private JSONObject appUpdateJson() throws JSONException {
        OnlineChannel.App app = this.updApp;
        if (app == null) {
            return new JSONObject().put("available", false);
        }
        List<OnlineChannel.Delta> list = this.updPatch;
        boolean z = (list == null || list.isEmpty()) ? false : true;
        return new JSONObject().put("available", true).put("version", app.versionName).put("notes", app.notesFor(UiStrings.language())).put("bytes", z ? list.get(0).bytes : app.bytes).put("patch", z).put("required", this.updRequired).put(OnlineChannel.BETA, this.updBeta).put("prompt", this.updPrompt).put("prepared", ApkUpdater.ready(this.activity, app) != null).put("installAllowed", ApkUpdater.canInstall(this.activity)).put("routes", patchRoutes(list)).put("route", chosenPatchRoute(list));
    }

    private JSONObject appUpdateStart() throws Exception {
        OnlineChannel.App app = this.updApp;
        List<OnlineChannel.Delta> list = this.updPatch;
        if (app == null) {
            throw new UserMessage(UiStrings.t("没有可用的更新。"));
        }
        if (list == null || list.isEmpty()) {
            openFullApk(app);
            return new JSONObject().put("browser", true);
        }
        if (!ApkUpdater.canInstall(this.activity)) {
            return new JSONObject().put("needPermission", true);
        }
        this.downloadCancel = false;
        this.activity.runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.LauncherWeb$$ExternalSyntheticLambda12
            @Override // java.lang.Runnable
            public final void run() {
                LauncherWeb.this.m133x6f290d5c();
            }
        });
        try {
            File prepare = ApkUpdater.prepare(this.activity, app, list, resourceProgress(new Function() { // from class: org.efootballrevival.runtimeprobe.LauncherWeb$$ExternalSyntheticLambda13
                @Override // java.util.function.Function
                public final Object apply(Object obj) {
                    return LauncherWeb.lambda$appUpdateStart$6((String) obj);
                }
            }));
            progress(UiStrings.t("正在交给系统安装…"));
            try {
                event("resProgress", new JSONObject().put("phase", "install").put("label", UiStrings.t("正在交给系统安装…")).put("done", 1).put("total", 1).put("t", SystemClock.elapsedRealtime()));
            } catch (JSONException unused) {
            }
            return !ApkUpdater.install(this.activity, prepare, new ApkUpdater.Listener() { // from class: org.efootballrevival.runtimeprobe.LauncherWeb$$ExternalSyntheticLambda14
                @Override // org.efootballrevival.runtimeprobe.ApkUpdater.Listener
                public final void message(String str, boolean z) {
                    LauncherWeb.this.m134x5a1d59de(str, z);
                }
            }) ? new JSONObject().put("needPermission", true) : new JSONObject().put("installing", true);
        } catch (IOException e) {
            Log.e("V9_UPDATE", "patch update failed", e);
            return new JSONObject().put("failed", true).put("message", UiStrings.t(ApkUpdater.failureText(e, app)));
        } catch (CancellationException e2) {
            if (this.downloadCancel) {
                return new JSONObject().put("paused", true);
            }
            throw e2;
        } finally {
            this.downloadCancel = false;
            this.activity.runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.LauncherWeb$$ExternalSyntheticLambda15
                @Override // java.lang.Runnable
                public final void run() {
                    LauncherWeb.this.m135xcf97801f();
                }
            });
        }
    }

    private String appVersionName() {
        try {
            return this.activity.getPackageManager().getPackageInfo(this.activity.getPackageName(), 0).versionName;
        } catch (Exception unused) {
            return "";
        }
    }

    private JSONObject catalogQuery(JSONObject jSONObject) throws Exception {
        HashSet hashSet;
        int i;
        int i2;
        String str;
        HashSet hashSet2;
        String str2;
        ArrayList arrayList;
        String str3;
        JSONObject jSONObject2;
        String str4;
        int i3;
        boolean z;
        LauncherWeb launcherWeb = this;
        String lowerCase = jSONObject.optString("q").trim().toLowerCase(Locale.ROOT);
        HashSet hashSet3 = new HashSet();
        HashSet hashSet4 = new HashSet();
        JSONArray optJSONArray = jSONObject.optJSONArray("positions");
        JSONArray optJSONArray2 = jSONObject.optJSONArray("types");
        for (int i4 = 0; optJSONArray != null && i4 < optJSONArray.length(); i4++) {
            hashSet3.add(Integer.valueOf(optJSONArray.optInt(i4, -1)));
        }
        for (int i5 = 0; optJSONArray2 != null && i5 < optJSONArray2.length(); i5++) {
            hashSet4.add(optJSONArray2.optString(i5));
        }
        HashSet hashSet5 = new HashSet();
        HashSet hashSet6 = new HashSet();
        JSONArray optJSONArray3 = jSONObject.optJSONArray("nations");
        JSONArray optJSONArray4 = jSONObject.optJSONArray("teams");
        for (int i6 = 0; optJSONArray3 != null && i6 < optJSONArray3.length(); i6++) {
            hashSet5.add(Integer.valueOf(optJSONArray3.optInt(i6, -1)));
        }
        for (int i7 = 0; optJSONArray4 != null && i7 < optJSONArray4.length(); i7++) {
            hashSet6.add(Integer.valueOf(optJSONArray4.optInt(i7, -1)));
        }
        String trim = jSONObject.optString("omin").trim();
        String trim2 = jSONObject.optString("omax").trim();
        int parseInt = trim.matches("[0-9]{1,3}") ? Integer.parseInt(trim) : Integer.MIN_VALUE;
        int parseInt2 = trim2.matches("[0-9]{1,3}") ? Integer.parseInt(trim2) : Integer.MAX_VALUE;
        String str5 = "ab";
        JSONObject optJSONObject = jSONObject.optJSONObject("ab");
        String optString = jSONObject.optString("own");
        JSONArray optJSONArray5 = jSONObject.optJSONArray("only");
        if (optJSONArray5 != null) {
            hashSet = new HashSet();
            for (int i8 = 0; i8 < optJSONArray5.length(); i8++) {
                hashSet.add(optJSONArray5.optString(i8));
            }
        } else {
            hashSet = null;
        }
        HashSet hashSet7 = hashSet;
        int optInt = jSONObject.optInt("order");
        int max = Math.max(0, jSONObject.optInt("offset"));
        int max2 = Math.max(1, Math.min(200, jSONObject.optInt("limit", 60)));
        ArrayList arrayList2 = new ArrayList();
        int i9 = 0;
        while (i9 < launcherWeb.catalogCards.length()) {
            JSONObject optJSONObject2 = launcherWeb.catalogCards.optJSONObject(i9);
            if (optJSONObject2 == null) {
                i2 = i9;
                str = lowerCase;
                hashSet2 = hashSet3;
                str3 = optString;
                jSONObject2 = optJSONObject;
                str4 = str5;
                i3 = parseInt2;
                i = optInt;
                arrayList = arrayList2;
            } else {
                StringBuilder sb = new StringBuilder();
                ArrayList arrayList3 = arrayList2;
                sb.append(optJSONObject2.optString("name"));
                sb.append(" ");
                i = optInt;
                sb.append(optJSONObject2.optString("name_en"));
                sb.append(" ");
                i2 = i9;
                sb.append(optJSONObject2.optString("id"));
                sb.append(" ");
                str = lowerCase;
                sb.append(optJSONObject2.optString("card_type_label"));
                sb.append(" ");
                sb.append(UiStrings.t(optJSONObject2.optString("card_type_label")));
                String sb2 = sb.toString();
                int optInt2 = optJSONObject2.optInt("overall");
                if ((hashSet3.isEmpty() || hashSet3.contains(Integer.valueOf(optJSONObject2.optInt("position", -1)))) && ((hashSet4.isEmpty() || hashSet4.contains(optJSONObject2.optString("card_type_label"))) && optInt2 >= parseInt && optInt2 <= parseInt2 && ((hashSet5.isEmpty() || hashSet5.contains(Integer.valueOf(optJSONObject2.optInt("nation")))) && ((hashSet6.isEmpty() || hashSet6.contains(Integer.valueOf(optJSONObject2.optInt("team")))) && ((hashSet7 == null || hashSet7.contains(optJSONObject2.optString("id"))) && ((!"owned".equals(optString) || optJSONObject2.optInt("owned") > 0) && (!"unowned".equals(optString) || optJSONObject2.optInt("owned") <= 0))))))) {
                    if (optJSONObject == null || optJSONObject.length() <= 0) {
                        hashSet2 = hashSet3;
                        str2 = optString;
                    } else {
                        JSONArray optJSONArray6 = optJSONObject2.optJSONArray(str5);
                        boolean z2 = optJSONArray6 != null;
                        Iterator<String> keys = optJSONObject.keys();
                        while (z2 && keys.hasNext()) {
                            hashSet2 = hashSet3;
                            String next = keys.next();
                            boolean z3 = z2;
                            try {
                                int parseInt3 = Integer.parseInt(next);
                                String str6 = optString;
                                z2 = (parseInt3 < 0 || parseInt3 >= optJSONArray6.length() || optJSONArray6.optInt(parseInt3) < optJSONObject.optInt(next)) ? false : z3;
                                hashSet3 = hashSet2;
                                optString = str6;
                            } catch (NumberFormatException unused) {
                                str2 = optString;
                                z = false;
                            }
                        }
                        hashSet2 = hashSet3;
                        str2 = optString;
                        z = z2;
                        if (!z) {
                            jSONObject2 = optJSONObject;
                            str4 = str5;
                            i3 = parseInt2;
                            arrayList = arrayList3;
                            str3 = str2;
                        }
                    }
                    arrayList = arrayList3;
                    str3 = str2;
                    jSONObject2 = optJSONObject;
                    str4 = str5;
                    i3 = parseInt2;
                    if (EditorSearch.catalogMatches(str, sb2, -1, optJSONObject2.optInt("position", -1), "", optJSONObject2.optString("card_type_label"))) {
                        arrayList.add(optJSONObject2);
                    }
                } else {
                    hashSet2 = hashSet3;
                    jSONObject2 = optJSONObject;
                    str4 = str5;
                    i3 = parseInt2;
                    arrayList = arrayList3;
                    str3 = optString;
                }
            }
            i9 = i2 + 1;
            str5 = str4;
            parseInt2 = i3;
            arrayList2 = arrayList;
            optString = str3;
            optInt = i;
            lowerCase = str;
            optJSONObject = jSONObject2;
            hashSet3 = hashSet2;
            launcherWeb = this;
        }
        final int i10 = optInt;
        ArrayList arrayList4 = arrayList2;
        Collections.sort(arrayList4, new Comparator() { // from class: org.efootballrevival.runtimeprobe.LauncherWeb$$ExternalSyntheticLambda0
            @Override // java.util.Comparator
            public final int compare(Object obj, Object obj2) {
                return LauncherWeb.lambda$catalogQuery$38(i10, (JSONObject) obj, (JSONObject) obj2);
            }
        });
        JSONArray jSONArray = new JSONArray();
        for (int i11 = max; i11 < Math.min(arrayList4.size(), max + max2); i11++) {
            jSONArray.put(arrayList4.get(i11));
        }
        return new JSONObject().put("total", arrayList4.size()).put("cards", jSONArray);
    }

    private JSONObject checkAppUpdate() throws Exception {
        if (!OnlineUpdate.enabled(this.activity)) {
            return new JSONObject().put("available", false).put("online", false);
        }
        OnlineUpdate.refresh();
        try {
            OnlineUpdate.channel(this.activity);
            OnlineChannel.App newerApp = OnlineUpdate.newerApp(this.activity);
            List<OnlineChannel.Delta> arrayList = newerApp == null ? new ArrayList<>() : ApkUpdater.deltas(this.activity);
            if (newerApp == null) {
                this.updApp = null;
                return new JSONObject().put("available", false).put("current", appVersionName());
            }
            ApkUpdater.cleanup(this.activity, newerApp, arrayList);
            this.updApp = newerApp;
            this.updPatch = arrayList;
            this.updRequired = OnlineUpdate.required(this.activity, newerApp);
            this.updBeta = OnlineChannel.BETA.equals(OnlineUpdate.track(this.activity));
            this.updPrompt = true;
            return appUpdateJson();
        } catch (IOException e) {
            Log.w("V9_UPDATE", "manual app update check failed", e);
            return new JSONObject().put("available", false).put("offline", true);
        }
    }

    private String chosenPatchRoute(List<OnlineChannel.Delta> list) {
        List<String> routeHosts = ApkUpdater.routeHosts(list);
        String apkRoute = OnlineUpdate.apkRoute(this.activity);
        return routeHosts.contains(apkRoute) ? apkRoute : routeHosts.isEmpty() ? "" : routeHosts.get(0);
    }

    private static void copy(InputStream inputStream, OutputStream outputStream, long j) throws IOException {
        byte[] bArr = new byte[65536];
        long j2 = 0;
        while (true) {
            int read = inputStream.read(bArr);
            if (read == -1) {
                outputStream.flush();
                return;
            }
            j2 += read;
            if (j2 > j) {
                throw new IOException("存档文件过大");
            }
            outputStream.write(bArr, 0, read);
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void deliver(final String str, final String str2) {
        if (this.closed) {
            return;
        }
        this.activity.runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.LauncherWeb$$ExternalSyntheticLambda1
            @Override // java.lang.Runnable
            public final void run() {
                LauncherWeb.this.m136lambda$deliver$34$orgefootballrevivalruntimeprobeLauncherWeb(str, str2);
            }
        });
    }

    private JSONObject downloadOptions() throws Exception {
        JSONArray jSONArray = new JSONArray();
        JSONArray jSONArray2 = new JSONArray();
        String route = OnlineUpdate.route(this.activity);
        try {
            Activity activity = this.activity;
            OnlineChannel.Bundle published = OnlineUpdate.published(activity, EmbeddedResources.planId(activity));
            if (published != null) {
                for (String str : published.objectUrls) {
                    jSONArray.put(new JSONObject().put("id", str).put("host", routeHost(str)));
                }
                Iterator<String> it = published.packLinks.keySet().iterator();
                while (it.hasNext()) {
                    jSONArray2.put(it.next());
                }
                if (!published.objectUrls.contains(route)) {
                    route = published.objectUrls.isEmpty() ? "" : published.objectUrls.get(0);
                }
            }
        } catch (Exception e) {
            Log.w("V9_UPDATE", "download options unavailable", e);
        }
        return new JSONObject().put("routes", jSONArray).put("route", route).put("links", jSONArray2);
    }

    private JSONObject downloadResources(boolean z) throws Exception {
        JSONObject put;
        Activity activity;
        Runnable runnable;
        requireIdle();
        this.downloadCancel = false;
        this.activity.runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.LauncherWeb$$ExternalSyntheticLambda9
            @Override // java.lang.Runnable
            public final void run() {
                LauncherWeb.this.m137xd198ae0();
            }
        });
        try {
            try {
                String prepare = EmbeddedResources.prepare(this.activity, resourceProgress(), false, z);
                put = new JSONObject().put("installed", "INSTALLED".equals(prepare)).put("result", prepare).put("restart", EmbeddedGateway.restartRequired(this.activity));
                this.downloadCancel = false;
                activity = this.activity;
                runnable = new Runnable() { // from class: org.efootballrevival.runtimeprobe.LauncherWeb$$ExternalSyntheticLambda10
                    @Override // java.lang.Runnable
                    public final void run() {
                        LauncherWeb.this.m138x8293b121();
                    }
                };
            } catch (CancellationException e) {
                if (!this.downloadCancel) {
                    throw e;
                }
                put = new JSONObject().put("paused", true).put("message", UiStrings.t(PAUSED));
                this.downloadCancel = false;
                activity = this.activity;
                runnable = new Runnable() { // from class: org.efootballrevival.runtimeprobe.LauncherWeb$$ExternalSyntheticLambda10
                    @Override // java.lang.Runnable
                    public final void run() {
                        LauncherWeb.this.m138x8293b121();
                    }
                };
            } catch (Exception e2) {
                Log.e("V9_BOOT", "resource download failed", e2);
                throw new UserMessage(UiStrings.t(EmbeddedResources.failureText(e2, friendly(e2))));
            }
            activity.runOnUiThread(runnable);
            return put;
        } catch (Throwable th) {
            this.downloadCancel = false;
            this.activity.runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.LauncherWeb$$ExternalSyntheticLambda10
                @Override // java.lang.Runnable
                public final void run() {
                    LauncherWeb.this.m138x8293b121();
                }
            });
            throw th;
        }
    }

    private JSONObject editor(String str, JSONObject jSONObject) throws Exception {
        int i;
        SharedPreferences sharedPreferences;
        if (GatewayBootActivity.gameEntered) {
            throw new UserMessage(UiStrings.t("请关闭游戏并重新打开，再编辑球员。"));
        }
        if (jSONObject == null) {
            jSONObject = new JSONObject();
        }
        sharedPreferences = this.activity.getSharedPreferences("player-editor", 0);
        str.hashCode();
        switch (str) {
            case "catalogQuery":
                return catalogQuery(jSONObject);
            case "catalogOpen":
                JSONObject jSONObject2 = new JSONObject(EmbeddedGateway.manage(this.activity, "editor_catalog", ""));
                JSONArray optJSONArray = jSONObject2.optJSONArray("cards");
                if (optJSONArray == null) {
                    optJSONArray = new JSONArray();
                }
                this.catalogCards = optJSONArray;
                this.catalogSquad = jSONObject2.optJSONObject("squad");
                TreeSet treeSet = new TreeSet();
                JSONObject jSONObject3 = new JSONObject();
                JSONObject jSONObject4 = new JSONObject();
                for (i = 0; i < this.catalogCards.length(); i++) {
                    JSONObject optJSONObject = this.catalogCards.optJSONObject(i);
                    if (optJSONObject != null) {
                        if (!optJSONObject.optString("card_type_label").isEmpty()) {
                            treeSet.add(optJSONObject.optString("card_type_label"));
                        }
                        String valueOf = String.valueOf(optJSONObject.optInt("nation"));
                        String valueOf2 = String.valueOf(optJSONObject.optInt("team"));
                        jSONObject3.put(valueOf, jSONObject3.optInt(valueOf) + 1);
                        jSONObject4.put(valueOf2, jSONObject4.optInt(valueOf2) + 1);
                    }
                }
                JSONObject put = new JSONObject().put("count", this.catalogCards.length()).put("types", new JSONArray((Collection) treeSet)).put("nationCounts", jSONObject3).put("teamCounts", jSONObject4);
                Object obj = this.catalogSquad;
                if (obj == null) {
                    obj = JSONObject.NULL;
                }
                return put.put("squad", obj);
            case "list":
                return new JSONObject(EmbeddedGateway.manage(this.activity, "editor_list", "{\"summary\":true}")).put("has_undo", !sharedPreferences.getString("undo", "").isEmpty());
            case "undo":
                String string = sharedPreferences.getString("undo", "");
                if (string.isEmpty()) {
                    throw new UserMessage(UiStrings.t("暂无可撤销记录"));
                }
                JSONObject jSONObject5 = new JSONObject(EmbeddedGateway.manage(this.activity, "editor_undo", new JSONObject().put("undo", string).toString()));
                sharedPreferences.edit().remove("undo").commit();
                return jSONObject5;
            case "apply":
                JSONObject jSONObject6 = new JSONObject(EmbeddedGateway.manage(this.activity, "editor_apply", jSONObject.toString()));
                if (jSONObject6.optBoolean("changed") && jSONObject6.has("undo")) {
                    sharedPreferences.edit().putString("undo", jSONObject6.getString("undo")).commit();
                }
                jSONObject6.remove("undo");
                return jSONObject6;
            default:
                String str2 = EDITOR_OPS.get(str);
                if (str2 != null) {
                    return new JSONObject(EmbeddedGateway.manage(this.activity, str2, jSONObject.toString()));
                }
                throw new UserMessage("未知操作 " + str);
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static String error(String str) {
        try {
            JSONObject jSONObject = new JSONObject();
            if (str == null) {
                str = "请重试。";
            }
            return jSONObject.put("error", str).toString();
        } catch (JSONException unused) {
            return "{\"error\":\"error\"}";
        }
    }

    private void event(final String str, final JSONObject jSONObject) {
        if (this.closed) {
            return;
        }
        this.activity.runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.LauncherWeb$$ExternalSyntheticLambda19
            @Override // java.lang.Runnable
            public final void run() {
                LauncherWeb.this.m139lambda$event$35$orgefootballrevivalruntimeprobeLauncherWeb(str, jSONObject);
            }
        });
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void fail(final String str, final boolean z) {
        DiagnosticLog.record(this.activity, "launcher", str, null);
        this.main.post(new Runnable() { // from class: org.efootballrevival.runtimeprobe.LauncherWeb$$ExternalSyntheticLambda22
            @Override // java.lang.Runnable
            public final void run() {
                LauncherWeb.this.m140lambda$fail$4$orgefootballrevivalruntimeprobeLauncherWeb(z, str);
            }
        });
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static String friendly(Exception exc) {
        String message = exc.getMessage();
        return message == null ? "请重试。" : message.length() > 220 ? message.substring(0, 220) : message;
    }

    /* JADX INFO: Access modifiers changed from: private */
    /* JADX WARN: Multi-variable type inference failed */
    /* JADX WARN: Removed duplicated region for block: B:412:0x02f9  */
    /* JADX WARN: Removed duplicated region for block: B:415:0x0306  */
    /* JADX WARN: Removed duplicated region for block: B:423:0x0309  */
    /* JADX WARN: Removed duplicated region for block: B:424:0x02fc  */
    /* JADX WARN: Type inference failed for: r2v0, types: [org.json.JSONObject] */
    /* JADX WARN: Type inference failed for: r2v43 */
    /*
        Code decompiled incorrectly, please refer to instructions dump.
        To view partially-correct add '--show-bad-code' argument
    */
    public org.json.JSONObject handle(java.lang.String r24, org.json.JSONObject r25) throws java.lang.Exception {
        /*
            Method dump skipped, instructions count: 3008
            To view this dump add '--comments-level debug' option
        */
        throw new UnsupportedOperationException("Method not decompiled: org.efootballrevival.runtimeprobe.LauncherWeb.handle(java.lang.String, org.json.JSONObject):org.json.JSONObject");
    }

    static /* synthetic */ String lambda$appUpdateStart$6(String str) {
        return "download".equals(str) ? "下载更新包" : "生成新版本";
    }

    static /* synthetic */ void lambda$back$10(Runnable runnable, String str) {
        if ("true".equals(str)) {
            return;
        }
        runnable.run();
    }

    /* JADX WARN: Removed duplicated region for block: B:11:? A[RETURN, SYNTHETIC] */
    /* JADX WARN: Removed duplicated region for block: B:6:0x0028  */
    /* JADX WARN: Removed duplicated region for block: B:8:0x0038  */
    /*
        Code decompiled incorrectly, please refer to instructions dump.
        To view partially-correct add '--show-bad-code' argument
    */
    static /* synthetic */ int lambda$catalogQuery$38(int r1, org.json.JSONObject r2, org.json.JSONObject r3) {
        /*
            if (r1 != 0) goto L11
            java.lang.String r1 = "overall"
        L4:
            int r0 = r3.optInt(r1)
            int r1 = r2.optInt(r1)
        Lc:
            int r1 = java.lang.Integer.compare(r0, r1)
            goto L26
        L11:
            r0 = 2
            if (r1 != r0) goto L17
            java.lang.String r1 = "level_limit"
            goto L4
        L17:
            r0 = 3
            if (r1 != r0) goto L25
            java.lang.String r1 = "owned"
            int r0 = r2.optInt(r1)
            int r1 = r3.optInt(r1)
            goto Lc
        L25:
            r1 = 0
        L26:
            if (r1 != 0) goto L36
            java.lang.String r1 = "name"
            java.lang.String r0 = r2.optString(r1)
            java.lang.String r1 = r3.optString(r1)
            int r1 = r0.compareTo(r1)
        L36:
            if (r1 != 0) goto L46
            java.lang.String r1 = "id"
            java.lang.String r2 = r2.optString(r1)
            java.lang.String r1 = r3.optString(r1)
            int r1 = r2.compareTo(r1)
        L46:
            return r1
        */
        throw new UnsupportedOperationException("Method not decompiled: org.efootballrevival.runtimeprobe.LauncherWeb.lambda$catalogQuery$38(int, org.json.JSONObject, org.json.JSONObject):int");
    }

    static /* synthetic */ Thread lambda$new$1(Runnable runnable) {
        Thread thread = new Thread(runnable, "launcher-light");
        thread.setDaemon(true);
        return thread;
    }

    static /* synthetic */ Thread lambda$single$37(String str, Runnable runnable) {
        Thread thread = new Thread(runnable, str);
        thread.setDaemon(true);
        return thread;
    }

    private void message(String str) {
        try {
            event("message", new JSONObject().put("text", UiStrings.t(str)));
        } catch (JSONException unused) {
        }
    }

    private static JSONObject ok() throws JSONException {
        return new JSONObject().put("ok", true);
    }

    private void openFullApk(final OnlineChannel.App app) {
        this.activity.runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.LauncherWeb$$ExternalSyntheticLambda20
            @Override // java.lang.Runnable
            public final void run() {
                LauncherWeb.this.m160xf40327b1(app);
            }
        });
    }

    /* JADX INFO: Access modifiers changed from: private */
    public byte[] packRead(String str) {
        return CardArtPack.read(this.activity, "card-art", str);
    }

    private static JSONArray patchRoutes(List<OnlineChannel.Delta> list) throws JSONException {
        JSONArray jSONArray = new JSONArray();
        for (String str : ApkUpdater.routeHosts(list)) {
            jSONArray.put(new JSONObject().put("id", str).put("host", str));
        }
        return jSONArray;
    }

    private JSONObject prefs(JSONObject jSONObject) throws Exception {
        JSONArray jSONArray;
        SharedPreferences sharedPreferences = this.activity.getSharedPreferences("launcher-prefs", 0);
        String optString = jSONObject.optString("op");
        if ("get".equals(optString)) {
            JSONObject jSONObject2 = new JSONObject();
            for (String str : PREF_KEYS) {
                try {
                    jSONArray = new JSONArray(sharedPreferences.getString(str, "[]"));
                } catch (JSONException unused) {
                    jSONArray = new JSONArray();
                }
                jSONObject2.put(str, jSONArray);
            }
            return jSONObject2;
        }
        if (!"set".equals(optString)) {
            throw new UserMessage("未知操作 " + optString);
        }
        String optString2 = jSONObject.optString("key");
        if (!PREF_KEYS.contains(optString2)) {
            throw new UserMessage("未知设置");
        }
        JSONArray optJSONArray = jSONObject.optJSONArray("value");
        boolean equals = "favs".equals(optString2);
        if (optJSONArray != null) {
            if (optJSONArray.length() <= (equals ? 300 : 20)) {
                JSONArray jSONArray2 = new JSONArray();
                for (int i = 0; i < optJSONArray.length(); i++) {
                    if (equals) {
                        String optString3 = optJSONArray.optString(i);
                        if (!optString3.matches("[0-9]{1,20}")) {
                            throw new UserMessage("设置格式异常");
                        }
                        jSONArray2.put(optString3);
                    } else {
                        JSONObject optJSONObject = optJSONArray.optJSONObject(i);
                        if (optJSONObject != null) {
                            String optString4 = optJSONObject.optString("id");
                            if (optString4.matches("[0-9]{1,20}")) {
                                String optString5 = optJSONObject.optString("name");
                                if (optString5.length() > 40) {
                                    optString5 = optString5.substring(0, 40);
                                }
                                JSONObject put = new JSONObject().put("id", optString4).put("name", optString5).put("overall", optJSONObject.optInt("overall")).put("position", optJSONObject.optInt("position", -1)).put("kind", "owned".equals(optJSONObject.optString("kind")) ? "owned" : "card");
                                if (optJSONObject.has("serial")) {
                                    put.put("serial", optJSONObject.optInt("serial"));
                                }
                                jSONArray2.put(put);
                            }
                        }
                    }
                }
                sharedPreferences.edit().putString(optString2, jSONArray2.toString()).apply();
                return ok();
            }
        }
        throw new UserMessage("设置格式异常");
    }

    private JSONObject prepare(boolean z) throws Exception {
        requireIdle();
        this.prepared = false;
        this.downloadCancel = false;
        this.activity.runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.LauncherWeb$$ExternalSyntheticLambda2
            @Override // java.lang.Runnable
            public final void run() {
                LauncherWeb.this.m161lambda$prepare$30$orgefootballrevivalruntimeprobeLauncherWeb();
            }
        });
        try {
            try {
                String prepare = EmbeddedResources.prepare(this.activity, resourceProgress(), z);
                progress(UiStrings.isEnglish() ? "Starting local services…" : "正在启动本地服务…");
                final ResourceInstaller.Progress resourceProgress = resourceProgress();
                EmbeddedGateway.ensureStarted(this.activity, new ResourceInstaller.Progress() { // from class: org.efootballrevival.runtimeprobe.LauncherWeb$$ExternalSyntheticLambda3
                    @Override // org.efootballrevival.runtimeprobe.ResourceInstaller.Progress
                    public final void update(String str, long j, long j2) {
                        LauncherWeb.this.m162lambda$prepare$31$orgefootballrevivalruntimeprobeLauncherWeb(resourceProgress, str, j, j2);
                    }
                });
                File[] fileArr = {this.activity.getFilesDir(), this.activity.getExternalFilesDir(null)};
                for (int i = 0; i < 2; i++) {
                    File file = fileArr[i];
                    if (file != null) {
                        File file2 = new File(file, "UE4Game/PesMobile/PesMobile.uproject");
                        file2.getParentFile().mkdirs();
                        InputStream open = this.activity.getAssets().open("UE4Game/PesMobile/PesMobile.uproject");
                        try {
                            FileOutputStream fileOutputStream = new FileOutputStream(file2);
                            try {
                                copy(open, fileOutputStream, 1048576L);
                                fileOutputStream.close();
                                if (open != null) {
                                    open.close();
                                }
                            } finally {
                            }
                        } catch (Throwable th) {
                            if (open != null) {
                                try {
                                    open.close();
                                } catch (Throwable th2) {
                                    th.addSuppressed(th2);
                                }
                            }
                            throw th;
                        }
                    }
                }
                this.prepared = true;
                return new JSONObject().put("installed", "INSTALLED".equals(prepare));
            } finally {
                this.downloadCancel = false;
                this.activity.runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.LauncherWeb$$ExternalSyntheticLambda4
                    @Override // java.lang.Runnable
                    public final void run() {
                        LauncherWeb.this.m163lambda$prepare$32$orgefootballrevivalruntimeprobeLauncherWeb();
                    }
                });
            }
        } catch (CancellationException e) {
            if (this.downloadCancel) {
                throw new UserMessage(UiStrings.t(PAUSED));
            }
            throw e;
        } catch (Exception e2) {
            Log.e("V9_BOOT", "startup failed", e2);
            throw new UserMessage(UiStrings.t(EmbeddedResources.failureText(e2, friendly(e2))));
        }
    }

    private void progress(final String str) {
        if (this.closed) {
            return;
        }
        this.activity.runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.LauncherWeb$$ExternalSyntheticLambda18
            @Override // java.lang.Runnable
            public final void run() {
                LauncherWeb.this.m164lambda$progress$36$orgefootballrevivalruntimeprobeLauncherWeb(str);
            }
        });
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static byte[] readAll(InputStream inputStream) throws IOException {
        try {
            ByteArrayOutputStream byteArrayOutputStream = new ByteArrayOutputStream();
            try {
                byte[] bArr = new byte[32768];
                while (true) {
                    int read = inputStream.read(bArr);
                    if (read == -1) {
                        break;
                    }
                    byteArrayOutputStream.write(bArr, 0, read);
                }
                byte[] byteArray = byteArrayOutputStream.toByteArray();
                byteArrayOutputStream.close();
                if (inputStream != null) {
                    inputStream.close();
                }
                return byteArray;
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

    private void readInsets(WindowInsets windowInsets) {
        if (Build.VERSION.SDK_INT < 30) {
            this.rawTop = windowInsets.getSystemWindowInsetTop();
            this.rawLeft = windowInsets.getSystemWindowInsetLeft();
            this.rawRight = windowInsets.getSystemWindowInsetRight();
        } else {
            Insets insets = windowInsets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
            this.rawTop = insets.top;
            this.rawLeft = insets.left;
            this.rawRight = insets.right;
        }
    }

    private void requireIdle() throws UserMessage {
        if (GatewayBootActivity.gameEntered) {
            throw new UserMessage(UiStrings.t("游戏已经进入，请先关闭游戏并重新打开。"));
        }
        if (EmbeddedGateway.storageBusy()) {
            throw new UserMessage(UiStrings.t("正在处理，请稍候"));
        }
    }

    private void requireResources() throws UserMessage {
        String str;
        try {
            str = EmbeddedResources.need(this.activity).state;
        } catch (Exception unused) {
        }
        if ("ready".equals(str)) {
            return;
        }
        if ("adapt".equals(str)) {
            return;
        }
        throw new UserMessage(UiStrings.t("请先完成资源准备，再使用此功能。点「更新资源」或「进入游戏」即可。"));
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static boolean requiredAsset(Uri uri) {
        String path = uri.getPath();
        return HOST.equals(uri.getHost()) && path != null && (path.equals("/") || path.equals("/index.html") || path.endsWith(".js") || path.endsWith(".css"));
    }

    private ResourceInstaller.Progress resourceProgress() {
        return resourceProgress(new Function() { // from class: org.efootballrevival.runtimeprobe.LauncherWeb$$ExternalSyntheticLambda39
            @Override // java.util.function.Function
            public final Object apply(Object obj) {
                return EmbeddedResources.phaseLabel((String) obj);
            }
        });
    }

    private ResourceInstaller.Progress resourceProgress(final Function<String, String> function) {
        final long[] jArr = {0};
        return new ResourceInstaller.Progress() { // from class: org.efootballrevival.runtimeprobe.LauncherWeb$$ExternalSyntheticLambda16
            @Override // org.efootballrevival.runtimeprobe.ResourceInstaller.Progress
            public final void update(String str, long j, long j2) {
                LauncherWeb.this.m165xff91cee7(jArr, function, str, j, j2);
            }
        };
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static WebResourceResponse response(String str, int i, byte[] bArr) {
        HashMap hashMap = new HashMap();
        hashMap.put("Cache-Control", "no-store");
        return new WebResourceResponse(str, "UTF-8", i, i == 200 ? "OK" : "Not Found", hashMap, new ByteArrayInputStream(bArr));
    }

    private void restartApp() throws UserMessage {
        try {
            Intent launchIntentForPackage = this.activity.getPackageManager().getLaunchIntentForPackage(this.activity.getPackageName());
            if (launchIntentForPackage == null) {
                throw new UserMessage(UiStrings.t("请从最近任务里划掉 73efootball，再重新打开。"));
            }
            launchIntentForPackage.addFlags(268468224);
            ((AlarmManager) this.activity.getSystemService("alarm")).set(3, SystemClock.elapsedRealtime() + 300, PendingIntent.getActivity(this.activity, 447, launchIntentForPackage, 335544320));
            new Handler(Looper.getMainLooper()).postDelayed(new Runnable() { // from class: org.efootballrevival.runtimeprobe.LauncherWeb$$ExternalSyntheticLambda21
                @Override // java.lang.Runnable
                public final void run() {
                    LauncherWeb.this.m166x1abc75ab();
                }
            }, 150L);
        } catch (RuntimeException unused) {
            throw new UserMessage(UiStrings.t("请从最近任务里划掉 73efootball，再重新打开。"));
        } catch (UserMessage e) {
            throw e;
        }
    }

    static String routeHost(String str) {
        String replaceFirst = str.replaceFirst("^https?://", "");
        int indexOf = replaceFirst.indexOf(47);
        return indexOf < 0 ? replaceFirst : replaceFirst.substring(0, indexOf);
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void run(ExecutorService executorService, Runnable runnable) {
        try {
            executorService.execute(runnable);
        } catch (RejectedExecutionException unused) {
        }
    }

    private static ExecutorService single(final String str) {
        return Executors.newSingleThreadExecutor(new ThreadFactory() { // from class: org.efootballrevival.runtimeprobe.LauncherWeb$$ExternalSyntheticLambda38
            @Override // java.util.concurrent.ThreadFactory
            public final Thread newThread(Runnable runnable) {
                return LauncherWeb.lambda$single$37(str, runnable);
            }
        });
    }

    private JSONObject storageClean(JSONObject jSONObject) throws Exception {
        requireIdle();
        if (GatewayBootActivity.gameEntered) {
            throw new UserMessage(UiStrings.t("请完全退出游戏并重新打开，在进入游戏前清理。"));
        }
        JSONArray optJSONArray = jSONObject.optJSONArray("ids");
        JSONArray jSONArray = new JSONArray();
        if (optJSONArray != null) {
            for (int i = 0; i < optJSONArray.length(); i++) {
                String string = optJSONArray.getString(i);
                for (int i2 = 0; i2 < this.lastGroups.length(); i2++) {
                    JSONObject jSONObject2 = this.lastGroups.getJSONObject(i2);
                    if (jSONObject2.getString("id").equals(string) && jSONObject2.getInt("count") > 0) {
                        jSONArray.put(string);
                    }
                }
            }
        }
        if (jSONArray.length() == 0) {
            return new JSONObject().put("message", UiStrings.t("没有选中可清理项目。"));
        }
        JSONObject jSONObject3 = new JSONObject(EmbeddedGateway.storage(this.activity, "clean", new JSONObject().put("token", jSONObject.getString("token")).put("categories", jSONArray).toString()));
        return new JSONObject().put("message", UiStrings.t("已清理 " + jSONObject3.getInt("removed") + " 项，预计释放 " + storageSize(jSONObject3.getLong("releasedBytes")) + "。\n作品、存档和当前资源保留；系统存储统计可能延迟刷新。"));
    }

    private JSONObject storagePreview() throws Exception {
        requireIdle();
        if (GatewayBootActivity.gameEntered) {
            throw new UserMessage(UiStrings.t("请完全退出游戏并重新打开，在进入游戏前清理。"));
        }
        JSONObject jSONObject = new JSONObject(EmbeddedGateway.storage(this.activity, "preview", "{}"));
        if (jSONObject.optBoolean("recoveryRequired")) {
            return new JSONObject().put("recovery", true).put("message", UiStrings.t("发现中断的清理，请先恢复。"));
        }
        JSONArray jSONArray = jSONObject.getJSONArray("usage");
        JSONArray jSONArray2 = jSONObject.getJSONArray("groups");
        StringBuilder sb = new StringBuilder("旧作品接入缓存可单独清理：保留作品、球员与存档，再次使用时重新生成。当前使用和待恢复的资源保留。占用按独立文件统计，共享硬链接不重复计数。若勾选历史备份，将永久删除全部发布备份及已确认闲置的恢复副本。\n\n");
        for (int i = 0; i < jSONArray.length(); i++) {
            JSONObject jSONObject2 = jSONArray.getJSONObject(i);
            sb.append(jSONObject2.getString("label"));
            sb.append("：");
            sb.append(storageSize(jSONObject2.getLong("bytes")));
            sb.append("\n");
        }
        sb.append("\n保留无法确认冗余的项目：");
        sb.append(jSONObject.getJSONArray("skipped").length());
        sb.append(" 项。\n勾选要清理的类别，执行前会重新核验。");
        for (int i2 = 0; i2 < Math.min(jSONObject.getJSONArray("skipped").length(), 3); i2++) {
            sb.append("\n");
            sb.append(jSONObject.getJSONArray("skipped").getString(i2));
        }
        JSONArray jSONArray3 = new JSONArray();
        long j = 0;
        int i3 = 0;
        while (i3 < jSONArray2.length()) {
            JSONObject jSONObject3 = jSONArray2.getJSONObject(i3);
            long j2 = j + jSONObject3.getLong("bytes");
            jSONArray3.put(new JSONObject().put("id", jSONObject3.getString("id")).put("label", jSONObject3.getString("label") + " · " + jSONObject3.getInt("count") + " 项 · 约 " + storageSize(jSONObject3.getLong("bytes"))).put("selected", (jSONObject3.getString("id").equals("duplicates") || jSONObject3.getString("id").equals("diy_cache")) && jSONObject3.getInt("count") > 0));
            i3++;
            j = j2;
        }
        this.lastGroups = jSONArray2;
        return new JSONObject().put("text", sb.toString()).put("token", jSONObject.getString("token")).put("groups", jSONArray3).put("message", UiStrings.t("扫描完成，可回收约 " + storageSize(j) + "；等待选择和确认。"));
    }

    private static String storageSize(long j) {
        Locale locale = Locale.ROOT;
        String str = j >= 1073741824 ? "%.2f GiB" : "%.1f MiB";
        Object[] objArr = new Object[1];
        objArr[0] = Double.valueOf(j / (j >= 1073741824 ? 1.073741824E9d : 1048576.0d));
        return String.format(locale, str, objArr);
    }

    private void updateInsets() {
        int i;
        if (this.closed) {
            return;
        }
        float f = this.activity.getResources().getDisplayMetrics().density;
        int i2 = this.rawTop;
        int[] iArr = new int[2];
        this.web.getLocationOnScreen(iArr);
        int identifier = this.activity.getResources().getIdentifier("status_bar_height", "dimen", "android");
        int dimensionPixelSize = identifier > 0 ? this.activity.getResources().getDimensionPixelSize(identifier) : 0;
        if (this.web.getWidth() > 0 && (i = iArr[1]) < dimensionPixelSize) {
            i2 = Math.max(i2, dimensionPixelSize - i);
        }
        int min = Math.min(160, Math.round(i2 / f));
        int min2 = Math.min(160, Math.round(this.rawLeft / f));
        int min3 = Math.min(160, Math.round(this.rawRight / f));
        if (min == this.cssTop && min2 == this.cssLeft && min3 == this.cssRight) {
            return;
        }
        this.cssTop = min;
        this.cssLeft = min2;
        this.cssRight = min3;
        this.web.evaluateJavascript("window.Launcher&&window.Launcher.insets&&window.Launcher.insets(" + min + "," + min3 + "," + min2 + ")", null);
    }

    void back(final Runnable runnable) {
        if (this.closed) {
            runnable.run();
        } else {
            this.web.evaluateJavascript("window.Launcher?window.Launcher.back():false", new ValueCallback() { // from class: org.efootballrevival.runtimeprobe.LauncherWeb$$ExternalSyntheticLambda37
                @Override // android.webkit.ValueCallback
                public final void onReceiveValue(Object obj) {
                    LauncherWeb.lambda$back$10(runnable, (String) obj);
                }
            });
        }
    }

    void destroy() {
        if (this.closed) {
            return;
        }
        this.closed = true;
        this.readiness.close();
        this.main.removeCallbacks(this.startupTimeout);
        this.heavy.shutdownNow();
        this.light.shutdownNow();
        try {
            this.web.removeJavascriptInterface("AndroidLauncher");
            if (this.web.getParent() instanceof ViewGroup) {
                ((ViewGroup) this.web.getParent()).removeView(this.web);
            }
            this.web.destroy();
        } catch (RuntimeException unused) {
        }
        File file = this.exported;
        if (file != null) {
            file.delete();
        }
    }

    /* renamed from: lambda$appUpdateStart$5$org-efootballrevival-runtimeprobe-LauncherWeb, reason: not valid java name */
    /* synthetic */ void m133x6f290d5c() {
        this.activity.getWindow().addFlags(128);
    }

    /* renamed from: lambda$appUpdateStart$7$org-efootballrevival-runtimeprobe-LauncherWeb, reason: not valid java name */
    /* synthetic */ void m134x5a1d59de(String str, boolean z) {
        message(str);
    }

    /* renamed from: lambda$appUpdateStart$8$org-efootballrevival-runtimeprobe-LauncherWeb, reason: not valid java name */
    /* synthetic */ void m135xcf97801f() {
        this.activity.getWindow().clearFlags(128);
    }

    /* renamed from: lambda$deliver$34$org-efootballrevival-runtimeprobe-LauncherWeb, reason: not valid java name */
    /* synthetic */ void m136lambda$deliver$34$orgefootballrevivalruntimeprobeLauncherWeb(String str, String str2) {
        if (this.closed) {
            return;
        }
        this.web.evaluateJavascript("window.Launcher&&window.Launcher.deliver(" + JSONObject.quote(str) + "," + JSONObject.quote(str2) + ")", null);
    }

    /* renamed from: lambda$downloadResources$28$org-efootballrevival-runtimeprobe-LauncherWeb, reason: not valid java name */
    /* synthetic */ void m137xd198ae0() {
        this.activity.getWindow().addFlags(128);
    }

    /* renamed from: lambda$downloadResources$29$org-efootballrevival-runtimeprobe-LauncherWeb, reason: not valid java name */
    /* synthetic */ void m138x8293b121() {
        this.activity.getWindow().clearFlags(128);
    }

    /* renamed from: lambda$event$35$org-efootballrevival-runtimeprobe-LauncherWeb, reason: not valid java name */
    /* synthetic */ void m139lambda$event$35$orgefootballrevivalruntimeprobeLauncherWeb(String str, JSONObject jSONObject) {
        if (this.closed) {
            return;
        }
        this.web.evaluateJavascript("window.Launcher&&window.Launcher.event(" + JSONObject.quote(str) + "," + jSONObject + ")", null);
    }

    /* renamed from: lambda$fail$4$org-efootballrevival-runtimeprobe-LauncherWeb, reason: not valid java name */
    /* synthetic */ void m140lambda$fail$4$orgefootballrevivalruntimeprobeLauncherWeb(boolean z, String str) {
        if (this.closed || GatewayBootActivity.gameEntered || this.activity.isFinishing() || !this.readiness.fail(z)) {
            return;
        }
        this.main.removeCallbacks(this.startupTimeout);
        Log.w("V9_BOOT", str);
        this.fallback.show(str);
    }

    /* renamed from: lambda$handle$12$org-efootballrevival-runtimeprobe-LauncherWeb, reason: not valid java name */
    /* synthetic */ void m141lambda$handle$12$orgefootballrevivalruntimeprobeLauncherWeb() {
        ((GatewayBootActivity) this.activity).checkForUpdate();
    }

    /* renamed from: lambda$handle$13$org-efootballrevival-runtimeprobe-LauncherWeb, reason: not valid java name */
    /* synthetic */ void m142lambda$handle$13$orgefootballrevivalruntimeprobeLauncherWeb() {
        ApkUpdater.openInstallSettings(this.activity);
    }

    /* renamed from: lambda$handle$14$org-efootballrevival-runtimeprobe-LauncherWeb, reason: not valid java name */
    /* synthetic */ void m143lambda$handle$14$orgefootballrevivalruntimeprobeLauncherWeb() {
        GatewayBootActivity.gameEntered = true;
        Intent intent = new Intent();
        intent.setClassName(this.activity.getPackageName(), "com.epicgames.ue4.SplashActivity");
        this.activity.startActivity(intent);
        this.activity.finish();
    }

    /* renamed from: lambda$handle$15$org-efootballrevival-runtimeprobe-LauncherWeb, reason: not valid java name */
    /* synthetic */ void m144lambda$handle$15$orgefootballrevivalruntimeprobeLauncherWeb() {
        ((GatewayBootActivity) this.activity).requestGameLaunch(new Runnable() { // from class: org.efootballrevival.runtimeprobe.LauncherWeb$$ExternalSyntheticLambda17
            @Override // java.lang.Runnable
            public final void run() {
                LauncherWeb.this.m143lambda$handle$14$orgefootballrevivalruntimeprobeLauncherWeb();
            }
        });
    }

    /* renamed from: lambda$handle$16$org-efootballrevival-runtimeprobe-LauncherWeb, reason: not valid java name */
    /* synthetic */ void m145lambda$handle$16$orgefootballrevivalruntimeprobeLauncherWeb(String str) {
        Intent intent = new Intent("android.intent.action.CREATE_DOCUMENT");
        intent.setType("application/octet-stream");
        intent.addCategory("android.intent.category.OPENABLE");
        intent.putExtra("android.intent.extra.TITLE", str);
        try {
            this.activity.startActivityForResult(intent, PICK_EXPORT);
        } catch (ActivityNotFoundException unused) {
            message("请启用系统文件管理器。");
        }
    }

    /* renamed from: lambda$handle$17$org-efootballrevival-runtimeprobe-LauncherWeb, reason: not valid java name */
    /* synthetic */ void m146lambda$handle$17$orgefootballrevivalruntimeprobeLauncherWeb() {
        ((GatewayBootActivity) this.activity).exportDiagnostics();
    }

    /* renamed from: lambda$handle$18$org-efootballrevival-runtimeprobe-LauncherWeb, reason: not valid java name */
    /* synthetic */ void m147lambda$handle$18$orgefootballrevivalruntimeprobeLauncherWeb() {
        Intent intent = new Intent("android.intent.action.OPEN_DOCUMENT");
        intent.addCategory("android.intent.category.OPENABLE");
        intent.setType("*/*");
        try {
            this.activity.startActivityForResult(intent, PICK_IMPORT);
        } catch (ActivityNotFoundException unused) {
            message("请启用系统文件管理器后重试。");
        }
    }

    /* renamed from: lambda$handle$19$org-efootballrevival-runtimeprobe-LauncherWeb, reason: not valid java name */
    /* synthetic */ void m148lambda$handle$19$orgefootballrevivalruntimeprobeLauncherWeb() {
        try {
            this.activity.startActivityForResult(EmbeddedResources.packPicker(), 14);
        } catch (ActivityNotFoundException unused) {
            message("请启用系统文件管理器后重试。");
        }
    }

    /* renamed from: lambda$handle$20$org-efootballrevival-runtimeprobe-LauncherWeb, reason: not valid java name */
    /* synthetic */ void m149lambda$handle$20$orgefootballrevivalruntimeprobeLauncherWeb() {
        this.activity.getWindow().addFlags(128);
    }

    /* renamed from: lambda$handle$21$org-efootballrevival-runtimeprobe-LauncherWeb, reason: not valid java name */
    /* synthetic */ void m150lambda$handle$21$orgefootballrevivalruntimeprobeLauncherWeb() {
        this.activity.getWindow().clearFlags(128);
    }

    /* renamed from: lambda$handle$22$org-efootballrevival-runtimeprobe-LauncherWeb, reason: not valid java name */
    /* synthetic */ void m151lambda$handle$22$orgefootballrevivalruntimeprobeLauncherWeb() {
        PlayerEditorPanel.show(this.activity);
    }

    /* renamed from: lambda$handle$23$org-efootballrevival-runtimeprobe-LauncherWeb, reason: not valid java name */
    /* synthetic */ void m152lambda$handle$23$orgefootballrevivalruntimeprobeLauncherWeb() {
        CardDesignerPanel.show(this.activity);
    }

    /* renamed from: lambda$handle$24$org-efootballrevival-runtimeprobe-LauncherWeb, reason: not valid java name */
    /* synthetic */ void m153lambda$handle$24$orgefootballrevivalruntimeprobeLauncherWeb() {
        CardDesignerPanel.showFaces(this.activity);
    }

    /* renamed from: lambda$handle$25$org-efootballrevival-runtimeprobe-LauncherWeb, reason: not valid java name */
    /* synthetic */ void m154lambda$handle$25$orgefootballrevivalruntimeprobeLauncherWeb() {
        CardDesignerPanel.showCoach(this.activity);
    }

    /* renamed from: lambda$handle$26$org-efootballrevival-runtimeprobe-LauncherWeb, reason: not valid java name */
    /* synthetic */ void m155lambda$handle$26$orgefootballrevivalruntimeprobeLauncherWeb() {
        CardDesignerPanel.showExportAll(this.activity);
    }

    /* renamed from: lambda$new$0$org-efootballrevival-runtimeprobe-LauncherWeb, reason: not valid java name */
    /* synthetic */ void m156lambda$new$0$orgefootballrevivalruntimeprobeLauncherWeb() {
        fail("HTML launcher readiness timed out", true);
    }

    /* renamed from: lambda$new$2$org-efootballrevival-runtimeprobe-LauncherWeb, reason: not valid java name */
    /* synthetic */ WindowInsets m157lambda$new$2$orgefootballrevivalruntimeprobeLauncherWeb(View view, WindowInsets windowInsets) {
        readInsets(windowInsets);
        updateInsets();
        return view.onApplyWindowInsets(windowInsets);
    }

    /* renamed from: lambda$new$3$org-efootballrevival-runtimeprobe-LauncherWeb, reason: not valid java name */
    /* synthetic */ void m158lambda$new$3$orgefootballrevivalruntimeprobeLauncherWeb(View view, int i, int i2, int i3, int i4, int i5, int i6, int i7, int i8) {
        updateInsets();
    }

    /* renamed from: lambda$onActivityResult$11$org-efootballrevival-runtimeprobe-LauncherWeb, reason: not valid java name */
    /* synthetic */ void m159x7ae3ca12(Uri uri) {
        try {
            File file = this.exported;
            if (file == null || !file.isFile()) {
                throw new IOException("导出缓存已失效，请重新点击导出存档。");
            }
            FileInputStream fileInputStream = new FileInputStream(file);
            try {
                OutputStream openOutputStream = this.activity.getContentResolver().openOutputStream(uri, "wt");
                try {
                    if (openOutputStream == null) {
                        throw new IOException("保存位置不可写");
                    }
                    copy(fileInputStream, openOutputStream, 629145600L);
                    if (openOutputStream != null) {
                        openOutputStream.close();
                    }
                    fileInputStream.close();
                    file.delete();
                    this.exported = null;
                    message("存档已导出，请妥善保存。");
                } finally {
                }
            } finally {
            }
        } catch (Exception e) {
            Log.e("V9_SAVE", "export failed", e);
            message(UiStrings.t("操作未完成，请重试。\n") + friendly(e));
        }
    }

    /* renamed from: lambda$openFullApk$9$org-efootballrevival-runtimeprobe-LauncherWeb, reason: not valid java name */
    /* synthetic */ void m160xf40327b1(OnlineChannel.App app) {
        try {
            this.activity.startActivity(new Intent("android.intent.action.VIEW", Uri.parse(app.urls.get(0))));
        } catch (ActivityNotFoundException unused) {
            message("请安装浏览器后重试。");
        }
    }

    /* renamed from: lambda$prepare$30$org-efootballrevival-runtimeprobe-LauncherWeb, reason: not valid java name */
    /* synthetic */ void m161lambda$prepare$30$orgefootballrevivalruntimeprobeLauncherWeb() {
        this.activity.getWindow().addFlags(128);
    }

    /* renamed from: lambda$prepare$31$org-efootballrevival-runtimeprobe-LauncherWeb, reason: not valid java name */
    /* synthetic */ void m162lambda$prepare$31$orgefootballrevivalruntimeprobeLauncherWeb(ResourceInstaller.Progress progress, String str, long j, long j2) {
        if ("start".equals(str)) {
            progress(UiStrings.isEnglish() ? "Starting local services…" : "正在启动本地服务…");
        } else {
            progress.update(str, j, j2);
        }
    }

    /* renamed from: lambda$prepare$32$org-efootballrevival-runtimeprobe-LauncherWeb, reason: not valid java name */
    /* synthetic */ void m163lambda$prepare$32$orgefootballrevivalruntimeprobeLauncherWeb() {
        this.activity.getWindow().clearFlags(128);
    }

    /* renamed from: lambda$progress$36$org-efootballrevival-runtimeprobe-LauncherWeb, reason: not valid java name */
    /* synthetic */ void m164lambda$progress$36$orgefootballrevivalruntimeprobeLauncherWeb(String str) {
        if (this.closed) {
            return;
        }
        this.web.evaluateJavascript("window.Launcher&&window.Launcher.progress(" + JSONObject.quote(str) + ")", null);
    }

    /* renamed from: lambda$resourceProgress$27$org-efootballrevival-runtimeprobe-LauncherWeb, reason: not valid java name */
    /* synthetic */ void m165xff91cee7(long[] jArr, Function function, String str, long j, long j2) {
        if (this.closed || this.downloadCancel) {
            throw new CancellationException();
        }
        long elapsedRealtime = SystemClock.elapsedRealtime();
        if (elapsedRealtime - jArr[0] >= 150 || j == j2) {
            jArr[0] = elapsedRealtime;
            String t = UiStrings.t((String) function.apply(str));
            StringBuilder sb = new StringBuilder();
            sb.append(t);
            sb.append(" · ");
            sb.append(j2 == 0 ? 100 : (int) ((j * 100.0d) / j2));
            sb.append("%");
            progress(sb.toString());
            try {
                event("resProgress", new JSONObject().put("phase", str).put("label", t).put("done", j).put("total", j2).put("t", elapsedRealtime));
            } catch (JSONException unused) {
            }
        }
    }

    /* renamed from: lambda$restartApp$33$org-efootballrevival-runtimeprobe-LauncherWeb, reason: not valid java name */
    /* synthetic */ void m166x1abc75ab() {
        this.activity.finishAffinity();
        Process.killProcess(Process.myPid());
    }

    void offerAppUpdate(OnlineChannel.App app, List<OnlineChannel.Delta> list, boolean z, boolean z2, boolean z3) {
        this.updApp = app;
        this.updPatch = list;
        this.updRequired = z;
        this.updBeta = z2;
        this.updPrompt = z3;
        try {
            event("appUpdate", appUpdateJson());
        } catch (JSONException unused) {
        }
    }

    boolean onActivityResult(int i, int i2, Intent intent) {
        File file;
        if (i == 14) {
            this.pendingPack = i2 == -1 ? EmbeddedResources.pickedParts(this.activity, intent) : null;
            if (this.pendingPack != null && !this.pendingPack.isEmpty()) {
                try {
                    event("packPicked", new JSONObject().put("count", this.pendingPack.size()));
                } catch (JSONException unused) {
                }
            }
            return true;
        }
        if (i != PICK_EXPORT && i != PICK_IMPORT) {
            return false;
        }
        if (i2 != -1 || intent == null || intent.getData() == null) {
            if (i == PICK_EXPORT && (file = this.exported) != null) {
                file.delete();
                this.exported = null;
            }
            return true;
        }
        final Uri data = intent.getData();
        if (i != PICK_IMPORT) {
            run(this.heavy, new Runnable() { // from class: org.efootballrevival.runtimeprobe.LauncherWeb$$ExternalSyntheticLambda11
                @Override // java.lang.Runnable
                public final void run() {
                    LauncherWeb.this.m159x7ae3ca12(data);
                }
            });
            return true;
        }
        this.pendingImport = data;
        event("importPicked", new JSONObject());
        return true;
    }

    void resumed() {
        try {
            event("resumed", new JSONObject().put("installAllowed", ApkUpdater.canInstall(this.activity)));
        } catch (JSONException unused) {
        }
    }
}
