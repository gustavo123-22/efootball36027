package org.efootballrevival.runtimeprobe;

import android.app.Activity;
import android.app.Dialog;
import android.content.DialogInterface;
import android.net.Uri;
import android.util.Base64;
import android.util.Log;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.LinearLayout;
import android.widget.Toast;
import com.chaquo.python.Python;
import fi.iki.elonen.NanoHTTPD;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.ThreadFactory;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import org.efootballrevival.runtimeprobe.MlLeaguePanel;
import org.json.JSONArray;
import org.json.JSONObject;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
public final class MlLeaguePanel {
    private static final int ART_CACHE = 8;
    private static final String ASSETS = "ml-league/";
    private static final int FACE_CACHE = 320;
    private static final long FACE_TTL_MS = 259200000;
    private static final String HOST = "ml-league.local";
    private static final int LIMIT = 12000000;
    private static final long PAGE_HINT_AFTER_MS = 1200;
    private static final long PAGE_TIMEOUT_MS = 120000;
    private static final long READY_GRACE_MS = 45000;
    private static final String TAG = "ML_LEAGUE";
    private static MlLeaguePanel active;
    private static final Map<String, byte[]> artVideos;
    private static final Map<String, String> artWhy;
    private static final Map<String, byte[]> arts;
    private static Map<Integer, int[]> crestIndex;
    private static byte[] crestPack;
    private static final Map<String, byte[]> faces;
    private final Activity activity;
    private volatile boolean closed;
    private Dialog dialog;
    private boolean pageReady;
    private int pendingPostMatch;
    private WebView web;
    private static final AtomicBoolean simulating = new AtomicBoolean(false);
    private static final byte[] NO_FACE = new byte[0];
    private static final Set<String> artVideoBg = Collections.synchronizedSet(new HashSet());
    private static final AtomicBoolean leaving = new AtomicBoolean(false);
    private int safeLeft = -1;
    private int safeRight = -1;
    private final AtomicBoolean starting = new AtomicBoolean(false);
    private final AtomicInteger readySeq = new AtomicInteger();
    private volatile int readyOpen = -1;

    /* JADX INFO: Access modifiers changed from: private */
    final class Bridge {
        private Bridge() {
        }

        @JavascriptInterface
        public String act(String str, String str2) {
            if (MlLeaguePanel.simulating.get()) {
                return "{\"error\":\"正在模拟比赛\",\"reason\":\"busy\"}";
            }
            try {
                JSONObject put = new JSONObject().put("method", "POST");
                if (str == null) {
                    str = "";
                }
                JSONObject put2 = put.put("path", str);
                if (str2 == null) {
                    str2 = "";
                }
                return EmbeddedGateway.manage(MlLeaguePanel.this.activity, "iml_api", put2.put("body", str2).toString());
            } catch (Exception e) {
                Log.w(MlLeaguePanel.TAG, "iml_api POST failed", e);
                return "{\"error\":\"数据暂时不可用\",\"reason\":\"exception\"}";
            }
        }

        @JavascriptInterface
        public void closePanel() {
            if (MlLeaguePanel.simulating.get()) {
                MlLeaguePanel.this.toast("正在模拟比赛");
                return;
            }
            MlLeaguePanel.this.hide();
            if (MlLeaguePanel.this.starting.get() || !MlLeaguePanel.leaving.compareAndSet(false, true)) {
                return;
            }
            final MlLeaguePanel mlLeaguePanel = MlLeaguePanel.this;
            Thread thread = new Thread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlLeaguePanel$Bridge$$ExternalSyntheticLambda1
                @Override // java.lang.Runnable
                public final void run() {
                    MlLeaguePanel.this.runLeave();
                }
            }, "ml-league-leave");
            thread.setDaemon(true);
            thread.start();
        }

        @JavascriptInterface
        public boolean exportSave(String str) {
            if (MlLeaguePanel.this.closed || MlLeaguePanel.busy()) {
                return false;
            }
            return MlSaveTransfer.start(MlLeaguePanel.this.activity, "export", str);
        }

        @JavascriptInterface
        public void gameAudio(boolean z) {
            if (MlLeaguePanel.this.closed && z) {
                return;
            }
            GameAudio.set(z);
        }

        @JavascriptInterface
        public boolean importSave(String str) {
            if (MlLeaguePanel.this.closed || MlLeaguePanel.busy()) {
                return false;
            }
            return MlSaveTransfer.start(MlLeaguePanel.this.activity, "import", str);
        }

        @JavascriptInterface
        public void introDone() {
            int i = MlLeaguePanel.this.readyOpen;
            if (i >= 0) {
                MlLeaguePanel.this.m225lambda$ready$7$orgefootballrevivalruntimeprobeMlLeaguePanel(i);
            }
        }

        /* renamed from: lambda$simulateAsync$1$org-efootballrevival-runtimeprobe-MlLeaguePanel$Bridge, reason: not valid java name */
        /* synthetic */ void m229x4ccfeead(String str) {
            String str2;
            try {
                try {
                    str2 = EmbeddedGateway.manage(MlLeaguePanel.this.activity, "iml_api", new JSONObject().put("method", "POST").put("path", "/api/sim").put("body", "{}").toString());
                } catch (Exception e) {
                    Log.w(MlLeaguePanel.TAG, "asynchronous simulation failed", e);
                    str2 = "{\"error\":\"模拟结果暂时不可用，请重进查看赛程\",\"reason\":\"result-unknown\"}";
                }
                MlLeaguePanel.simulating.set(false);
                MlLeaguePanel mlLeaguePanel = MlLeaguePanel.this;
                StringBuilder sb = new StringBuilder("window.MlLeague&&window.MlLeague.simDone&&window.MlLeague.simDone(");
                if (str == null) {
                    str = "";
                }
                sb.append(JSONObject.quote(str));
                sb.append(",");
                sb.append(JSONObject.quote(str2 != null ? str2 : "{}"));
                sb.append(")");
                mlLeaguePanel.js(sb.toString());
            } catch (Throwable th) {
                MlLeaguePanel.simulating.set(false);
                throw th;
            }
        }

        @JavascriptInterface
        public String newSeason(int i) {
            if (MlLeaguePanel.simulating.get()) {
                return "{\"ok\":false,\"reason\":\"busy\"}";
            }
            try {
                return EmbeddedGateway.manage(MlLeaguePanel.this.activity, "iml_new_season", new JSONObject().put("team", i).toString());
            } catch (Exception e) {
                Log.w(MlLeaguePanel.TAG, "iml_new_season failed", e);
                return "{\"ok\":false,\"reason\":\"exception\"}";
            }
        }

        @JavascriptInterface
        public boolean simulateAsync(final String str) {
            if (!MlLeaguePanel.this.closed && !MlLeaguePanel.busy() && MlLeaguePanel.simulating.compareAndSet(false, true)) {
                try {
                    new Thread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlLeaguePanel$Bridge$$ExternalSyntheticLambda2
                        @Override // java.lang.Runnable
                        public final void run() {
                            MlLeaguePanel.Bridge.this.m229x4ccfeead(str);
                        }
                    }, "ml-league-sim").start();
                    return true;
                } catch (RuntimeException e) {
                    MlLeaguePanel.simulating.set(false);
                    Log.w(MlLeaguePanel.TAG, "simulation worker unavailable", e);
                }
            }
            return false;
        }

        @JavascriptInterface
        public void startMatch() {
            if (MlLeaguePanel.simulating.get()) {
                MlLeaguePanel.this.js("window.MlLeague&&window.MlLeague.matchFailed('正在模拟比赛')");
                return;
            }
            if (MlLeaguePanel.this.closed || !MlLeaguePanel.this.starting.compareAndSet(false, true)) {
                return;
            }
            final MlLeaguePanel mlLeaguePanel = MlLeaguePanel.this;
            Thread thread = new Thread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlLeaguePanel$Bridge$$ExternalSyntheticLambda0
                @Override // java.lang.Runnable
                public final void run() {
                    MlLeaguePanel.this.runMatchStart();
                }
            }, "ml-league-match");
            thread.setDaemon(true);
            thread.start();
        }
    }

    static final class GameAudio {
        static final boolean NATIVE_MUTE = true;
        private static final ScheduledExecutorService RUN = Executors.newSingleThreadScheduledExecutor(new ThreadFactory() { // from class: org.efootballrevival.runtimeprobe.MlLeaguePanel$GameAudio$$ExternalSyntheticLambda0
            @Override // java.util.concurrent.ThreadFactory
            public final Thread newThread(Runnable runnable) {
                return MlLeaguePanel.GameAudio.lambda$static$0(runnable);
            }
        });
        private static final long WATCHDOG_MS = 75000;
        private static volatile boolean wantMuted;
        private static ScheduledFuture<?> watchdog;

        GameAudio() {
        }

        private static void apply(boolean z) {
            try {
                if (Python.isStarted()) {
                    String pyObject = Python.getInstance().getModule("intro_audio").callAttr("set_muted", Boolean.valueOf(z)).toString();
                    StringBuilder sb = new StringBuilder("game audio ");
                    sb.append(z ? "pause" : "resume");
                    sb.append(": ");
                    sb.append(pyObject);
                    Log.i(MlLeaguePanel.TAG, sb.toString());
                }
            } catch (Throwable th) {
                Log.w(MlLeaguePanel.TAG, "game audio toggle failed", th);
            }
        }

        static /* synthetic */ void lambda$set$1() {
            wantMuted = false;
            apply(false);
        }

        static /* synthetic */ void lambda$set$2(boolean z) {
            ScheduledFuture<?> scheduledFuture = watchdog;
            if (scheduledFuture != null) {
                scheduledFuture.cancel(false);
                watchdog = null;
            }
            apply(z);
            if (z) {
                watchdog = RUN.schedule(new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlLeaguePanel$GameAudio$$ExternalSyntheticLambda1
                    @Override // java.lang.Runnable
                    public final void run() {
                        MlLeaguePanel.GameAudio.lambda$set$1();
                    }
                }, WATCHDOG_MS, TimeUnit.MILLISECONDS);
            }
        }

        static /* synthetic */ Thread lambda$static$0(Runnable runnable) {
            Thread thread = new Thread(runnable, "ml-game-audio");
            thread.setDaemon(NATIVE_MUTE);
            return thread;
        }

        static void set(final boolean z) {
            if (z || wantMuted) {
                wantMuted = z;
                RUN.execute(new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlLeaguePanel$GameAudio$$ExternalSyntheticLambda2
                    @Override // java.lang.Runnable
                    public final void run() {
                        MlLeaguePanel.GameAudio.lambda$set$2(z);
                    }
                });
            }
        }
    }

    static {
        float f = 0.75f;
        boolean z = true;
        faces = Collections.synchronizedMap(new LinkedHashMap<String, byte[]>(64, f, z) { // from class: org.efootballrevival.runtimeprobe.MlLeaguePanel.2
            @Override // java.util.LinkedHashMap
            protected boolean removeEldestEntry(Map.Entry<String, byte[]> entry) {
                return size() > MlLeaguePanel.FACE_CACHE;
            }
        });
        int i = 16;
        artWhy = Collections.synchronizedMap(new LinkedHashMap<String, String>(i, f, z) { // from class: org.efootballrevival.runtimeprobe.MlLeaguePanel.3
            @Override // java.util.LinkedHashMap
            protected boolean removeEldestEntry(Map.Entry<String, String> entry) {
                return size() > 64;
            }
        });
        arts = Collections.synchronizedMap(new LinkedHashMap<String, byte[]>(i, f, z) { // from class: org.efootballrevival.runtimeprobe.MlLeaguePanel.4
            @Override // java.util.LinkedHashMap
            protected boolean removeEldestEntry(Map.Entry<String, byte[]> entry) {
                return size() > 16;
            }
        });
        artVideos = Collections.synchronizedMap(new LinkedHashMap<String, byte[]>(ART_CACHE, f, z) { // from class: org.efootballrevival.runtimeprobe.MlLeaguePanel.5
            @Override // java.util.LinkedHashMap
            protected boolean removeEldestEntry(Map.Entry<String, byte[]> entry) {
                return size() > 3;
            }
        });
    }

    private MlLeaguePanel(Activity activity) {
        this.activity = activity;
    }

    private WebResourceResponse api(String str, Uri uri) {
        String str2;
        int i = 200;
        if (!"GET".equals(str)) {
            return response("application/json", 200, "{}".getBytes(StandardCharsets.UTF_8));
        }
        try {
            str2 = EmbeddedGateway.manage(this.activity, "iml_api", new JSONObject().put("method", "GET").put("path", uri.getPath()).toString());
            if (!new JSONObject(str2).isNull("error")) {
                i = 404;
            }
        } catch (Exception e) {
            Log.w(TAG, "iml_api failed", e);
            str2 = "{\"error\":\"数据暂时不可用\"}";
            i = 500;
        }
        return response("application/json", i, str2.getBytes(StandardCharsets.UTF_8));
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void applySafe() {
        if (this.web == null || this.safeLeft < 0) {
            return;
        }
        float f = this.activity.getResources().getDisplayMetrics().density;
        this.web.evaluateJavascript("document.documentElement.style.setProperty('--safe-l','" + Math.round(this.safeLeft / f) + "px');document.documentElement.style.setProperty('--safe-r','" + Math.round(this.safeRight / f) + "px');", null);
    }

    private File artFile(String str) {
        File file = new File(this.activity.getCacheDir(), "ml-cards");
        if (!file.isDirectory() && !file.mkdirs() && !file.isDirectory()) {
            return null;
        }
        return new File(file, str + ".png");
    }

    public static boolean busy() {
        MlLeaguePanel mlLeaguePanel;
        return simulating.get() || leaving.get() || ((mlLeaguePanel = active) != null && mlLeaguePanel.starting.get());
    }

    /* JADX WARN: Removed duplicated region for block: B:103:0x0167  */
    /* JADX WARN: Removed duplicated region for block: B:105:0x01f9 A[Catch: Exception -> 0x0274, TryCatch #7 {Exception -> 0x0274, blocks: (B:35:0x00e9, B:39:0x010e, B:42:0x011b, B:45:0x0123, B:48:0x012b, B:51:0x0133, B:53:0x013b, B:55:0x0145, B:60:0x0153, B:63:0x015a, B:65:0x0160, B:66:0x0169, B:68:0x016f, B:70:0x0177, B:74:0x0184, B:76:0x018b, B:78:0x01bd, B:89:0x01e4, B:100:0x01f3, B:99:0x01f0, B:101:0x01f4, B:105:0x01f9, B:107:0x01ff, B:108:0x0249, B:122:0x0233, B:127:0x0151), top: B:34:0x00e9, inners: #5 }] */
    /* JADX WARN: Removed duplicated region for block: B:124:0x0270  */
    /* JADX WARN: Removed duplicated region for block: B:126:0x0272 A[ORIG_RETURN, RETURN] */
    /* JADX WARN: Removed duplicated region for block: B:127:0x0151 A[Catch: Exception -> 0x0274, TryCatch #7 {Exception -> 0x0274, blocks: (B:35:0x00e9, B:39:0x010e, B:42:0x011b, B:45:0x0123, B:48:0x012b, B:51:0x0133, B:53:0x013b, B:55:0x0145, B:60:0x0153, B:63:0x015a, B:65:0x0160, B:66:0x0169, B:68:0x016f, B:70:0x0177, B:74:0x0184, B:76:0x018b, B:78:0x01bd, B:89:0x01e4, B:100:0x01f3, B:99:0x01f0, B:101:0x01f4, B:105:0x01f9, B:107:0x01ff, B:108:0x0249, B:122:0x0233, B:127:0x0151), top: B:34:0x00e9, inners: #5 }] */
    /* JADX WARN: Removed duplicated region for block: B:131:0x0117  */
    /* JADX WARN: Removed duplicated region for block: B:37:0x0107  */
    /* JADX WARN: Removed duplicated region for block: B:42:0x011b A[Catch: Exception -> 0x0274, TryCatch #7 {Exception -> 0x0274, blocks: (B:35:0x00e9, B:39:0x010e, B:42:0x011b, B:45:0x0123, B:48:0x012b, B:51:0x0133, B:53:0x013b, B:55:0x0145, B:60:0x0153, B:63:0x015a, B:65:0x0160, B:66:0x0169, B:68:0x016f, B:70:0x0177, B:74:0x0184, B:76:0x018b, B:78:0x01bd, B:89:0x01e4, B:100:0x01f3, B:99:0x01f0, B:101:0x01f4, B:105:0x01f9, B:107:0x01ff, B:108:0x0249, B:122:0x0233, B:127:0x0151), top: B:34:0x00e9, inners: #5 }] */
    /* JADX WARN: Removed duplicated region for block: B:48:0x012b A[Catch: Exception -> 0x0274, TRY_ENTER, TryCatch #7 {Exception -> 0x0274, blocks: (B:35:0x00e9, B:39:0x010e, B:42:0x011b, B:45:0x0123, B:48:0x012b, B:51:0x0133, B:53:0x013b, B:55:0x0145, B:60:0x0153, B:63:0x015a, B:65:0x0160, B:66:0x0169, B:68:0x016f, B:70:0x0177, B:74:0x0184, B:76:0x018b, B:78:0x01bd, B:89:0x01e4, B:100:0x01f3, B:99:0x01f0, B:101:0x01f4, B:105:0x01f9, B:107:0x01ff, B:108:0x0249, B:122:0x0233, B:127:0x0151), top: B:34:0x00e9, inners: #5 }] */
    /* JADX WARN: Removed duplicated region for block: B:59:0x014f  */
    /* JADX WARN: Removed duplicated region for block: B:62:0x0158 A[ADDED_TO_REGION] */
    /* JADX WARN: Removed duplicated region for block: B:65:0x0160 A[Catch: Exception -> 0x0274, TryCatch #7 {Exception -> 0x0274, blocks: (B:35:0x00e9, B:39:0x010e, B:42:0x011b, B:45:0x0123, B:48:0x012b, B:51:0x0133, B:53:0x013b, B:55:0x0145, B:60:0x0153, B:63:0x015a, B:65:0x0160, B:66:0x0169, B:68:0x016f, B:70:0x0177, B:74:0x0184, B:76:0x018b, B:78:0x01bd, B:89:0x01e4, B:100:0x01f3, B:99:0x01f0, B:101:0x01f4, B:105:0x01f9, B:107:0x01ff, B:108:0x0249, B:122:0x0233, B:127:0x0151), top: B:34:0x00e9, inners: #5 }] */
    /* JADX WARN: Removed duplicated region for block: B:74:0x0184 A[Catch: Exception -> 0x0274, TryCatch #7 {Exception -> 0x0274, blocks: (B:35:0x00e9, B:39:0x010e, B:42:0x011b, B:45:0x0123, B:48:0x012b, B:51:0x0133, B:53:0x013b, B:55:0x0145, B:60:0x0153, B:63:0x015a, B:65:0x0160, B:66:0x0169, B:68:0x016f, B:70:0x0177, B:74:0x0184, B:76:0x018b, B:78:0x01bd, B:89:0x01e4, B:100:0x01f3, B:99:0x01f0, B:101:0x01f4, B:105:0x01f9, B:107:0x01ff, B:108:0x0249, B:122:0x0233, B:127:0x0151), top: B:34:0x00e9, inners: #5 }] */
    /* JADX WARN: Removed duplicated region for block: B:76:0x018b A[Catch: Exception -> 0x0274, TRY_LEAVE, TryCatch #7 {Exception -> 0x0274, blocks: (B:35:0x00e9, B:39:0x010e, B:42:0x011b, B:45:0x0123, B:48:0x012b, B:51:0x0133, B:53:0x013b, B:55:0x0145, B:60:0x0153, B:63:0x015a, B:65:0x0160, B:66:0x0169, B:68:0x016f, B:70:0x0177, B:74:0x0184, B:76:0x018b, B:78:0x01bd, B:89:0x01e4, B:100:0x01f3, B:99:0x01f0, B:101:0x01f4, B:105:0x01f9, B:107:0x01ff, B:108:0x0249, B:122:0x0233, B:127:0x0151), top: B:34:0x00e9, inners: #5 }] */
    /*
        Code decompiled incorrectly, please refer to instructions dump.
        To view partially-correct add '--show-bad-code' argument
    */
    private byte[] cardArt(java.lang.String r21, java.lang.String r22) {
        /*
            Method dump skipped, instructions count: 679
            To view this dump add '--comments-level debug' option
        */
        throw new UnsupportedOperationException("Method not decompiled: org.efootballrevival.runtimeprobe.MlLeaguePanel.cardArt(java.lang.String, java.lang.String):byte[]");
    }

    private byte[] crest(String str) {
        byte[] bArr;
        try {
            int parseInt = Integer.parseInt(str);
            synchronized (MlLeaguePanel.class) {
                try {
                    if (crestIndex == null) {
                        HashMap hashMap = new HashMap();
                        try {
                            try {
                                byte[] read = read(this.activity.getAssets().open("cup-crests/crests.bin"), LIMIT);
                                ByteBuffer order = ByteBuffer.wrap(read).order(ByteOrder.LITTLE_ENDIAN);
                                int length = read.length;
                                int i = ART_CACHE;
                                if (length >= ART_CACHE && read[0] == 67 && read[1] == 82 && read[2] == 83 && read[3] == 84) {
                                    int i2 = order.getInt(4);
                                    int i3 = 0;
                                    while (i3 < i2) {
                                        int i4 = (i3 * 12) + i;
                                        if (i4 + 12 > read.length) {
                                            break;
                                        }
                                        int i5 = order.getInt(i4 + 4);
                                        int i6 = order.getInt(i4 + ART_CACHE);
                                        if (i5 >= 0 && i6 > 0 && i5 + i6 <= read.length) {
                                            hashMap.put(Integer.valueOf(order.getInt(i4)), new int[]{i5, i6});
                                        }
                                        i3++;
                                        i = ART_CACHE;
                                    }
                                    crestPack = read;
                                }
                            } catch (IOException e) {
                                Log.w(TAG, "crest pack unavailable", e);
                            }
                            crestIndex = hashMap;
                        } catch (Throwable th) {
                            th = th;
                            throw th;
                        }
                    }
                    int[] iArr = crestIndex.get(Integer.valueOf(parseInt));
                    if (iArr != null && (bArr = crestPack) != null) {
                        int i7 = iArr[1];
                        byte[] bArr2 = new byte[i7];
                        System.arraycopy(bArr, iArr[0], bArr2, 0, i7);
                        return bArr2;
                    }
                    return null;
                } catch (Throwable th2) {
                    th = th2;
                }
            }
        } catch (NumberFormatException unused) {
            return null;
        }
    }

    public static void destroy(Activity activity) {
        MlLeaguePanel mlLeaguePanel = active;
        if (mlLeaguePanel == null || mlLeaguePanel.activity != activity) {
            return;
        }
        mlLeaguePanel.dispose();
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void dispose() {
        GameAudio.set(false);
        if (this.closed) {
            return;
        }
        this.closed = true;
        WebView webView = this.web;
        if (webView != null) {
            webView.removeJavascriptInterface("AndroidMlLeague");
            if (this.web.getParent() instanceof ViewGroup) {
                ((ViewGroup) this.web.getParent()).removeView(this.web);
            }
            this.web.destroy();
            this.web = null;
        }
        Dialog dialog = this.dialog;
        if (dialog != null && dialog.isShowing()) {
            this.dialog.dismiss();
        }
        if (active == this) {
            active = null;
        }
    }

    private File faceFile(String str) {
        File file = new File(this.activity.getCacheDir(), "ml-faces");
        if (!file.isDirectory() && !file.mkdirs() && !file.isDirectory()) {
            return null;
        }
        return new File(file, str + ".png");
    }

    private void fail(String str) {
        failText(reasonText(str));
    }

    private void failText(String str) {
        passTouches(false);
        this.activity.runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlLeaguePanel$$ExternalSyntheticLambda8
            @Override // java.lang.Runnable
            public final void run() {
                MlLeaguePanel.this.m217x115cc53();
            }
        });
        js("window.MlLeague&&window.MlLeague.matchFailed(" + JSONObject.quote(str) + ")");
    }

    private void failWith(JSONObject jSONObject) {
        String optString = jSONObject.optString("reason");
        if (!"blocked".equals(optString)) {
            fail(optString);
            return;
        }
        JSONObject optJSONObject = jSONObject.optJSONObject("detail");
        JSONArray optJSONArray = optJSONObject == null ? null : optJSONObject.optJSONArray("blockers");
        if (optJSONArray != null && optJSONArray.length() > 0) {
            JSONObject optJSONObject2 = optJSONArray.optJSONObject(0);
            String optString2 = optJSONObject2 == null ? null : optJSONObject2.optString("text", "");
            r0 = (optString2 == null || !optString2.isEmpty()) ? optString2 : null;
            if (r0 != null && optJSONArray.length() > 1) {
                r0 = r0 + "（另有 " + (optJSONArray.length() - 1) + " 项）";
            }
        }
        if (r0 == null) {
            r0 = "开赛前检查没有通过，请调整阵容后再试";
        }
        failText(r0);
    }

    /* JADX INFO: Access modifiers changed from: private */
    /* renamed from: finishReady, reason: merged with bridge method [inline-methods] */
    public void m225lambda$ready$7$orgefootballrevivalruntimeprobeMlLeaguePanel(int i) {
        if (this.readyOpen != i) {
            return;
        }
        this.readyOpen = -1;
        GameAudio.set(false);
        this.activity.runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlLeaguePanel$$ExternalSyntheticLambda0
            @Override // java.lang.Runnable
            public final void run() {
                MlLeaguePanel.this.m218x6d705300();
            }
        });
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void hide() {
        this.activity.runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlLeaguePanel$$ExternalSyntheticLambda2
            @Override // java.lang.Runnable
            public final void run() {
                MlLeaguePanel.this.m219lambda$hide$3$orgefootballrevivalruntimeprobeMlLeaguePanel();
            }
        });
    }

    public static void hideActive() {
        Dialog dialog;
        MlLeaguePanel mlLeaguePanel = active;
        if (mlLeaguePanel == null || mlLeaguePanel.closed || (dialog = active.dialog) == null || !dialog.isShowing()) {
            return;
        }
        active.hideDialog();
    }

    private void hideDialog() {
        Dialog dialog = this.dialog;
        if (dialog == null) {
            return;
        }
        dialog.hide();
        GameAudio.set(false);
        js("window.MlLeague&&window.MlLeague.setHidden&&window.MlLeague.setHidden(true)");
    }

    public static boolean isShowing() {
        Dialog dialog;
        MlLeaguePanel mlLeaguePanel = active;
        return (mlLeaguePanel == null || mlLeaguePanel.closed || (dialog = active.dialog) == null || !dialog.isShowing()) ? false : true;
    }

    private static boolean isWebp(byte[] bArr) {
        return bArr.length > 12 && bArr[0] == 82 && bArr[1] == 73 && bArr[2] == 70 && bArr[3] == 70 && bArr[ART_CACHE] == 87 && bArr[9] == 69 && bArr[10] == 66 && bArr[11] == 80;
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void js(final String str) {
        this.activity.runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlLeaguePanel$$ExternalSyntheticLambda12
            @Override // java.lang.Runnable
            public final void run() {
                MlLeaguePanel.this.m220lambda$js$4$orgefootballrevivalruntimeprobeMlLeaguePanel(str);
            }
        });
    }

    private static String leaveFailText(String str) {
        if ("cancelled".equals(str)) {
            return null;
        }
        if ("not-on-match-page".equals(str) || "timeout".equals(str)) {
            return "没能切回主存档（没等到「比赛」页）；游戏重启后会自动回到主存档";
        }
        return "切回主存档没有完成（" + str + "）；游戏重启后会自动回到主存档";
    }

    private static String mime(String str) {
        return str.endsWith(".html") ? NanoHTTPD.MIME_HTML : str.endsWith(".js") ? "application/javascript" : str.endsWith(".css") ? "text/css" : str.endsWith(".json") ? "application/json" : str.endsWith(".svg") ? "image/svg+xml" : str.endsWith(".png") ? "image/png" : str.endsWith(".jpg") ? "image/jpeg" : str.endsWith(".wav") ? "audio/wav" : str.endsWith(".ttf") ? "font/ttf" : str.endsWith(".mp4") ? "video/mp4" : str.endsWith(".webm") ? "video/webm" : "application/octet-stream";
    }

    private void open() {
        this.dialog = new Dialog(this.activity, android.R.style.Theme.Material.NoActionBar);
        final LinearLayout linearLayout = new LinearLayout(this.activity);
        linearLayout.setOrientation(1);
        linearLayout.setBackgroundColor(-16053492);
        WebView webView = new WebView(this.activity);
        this.web = webView;
        webView.setBackgroundColor(-16053492);
        WebSettings settings = this.web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setCacheMode(2);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(1);
        settings.setSupportZoom(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        this.web.addJavascriptInterface(new Bridge(), "AndroidMlLeague");
        this.web.setWebViewClient(new WebViewClient() { // from class: org.efootballrevival.runtimeprobe.MlLeaguePanel.1
            @Override // android.webkit.WebViewClient
            public void onPageFinished(WebView webView2, String str) {
                MlLeaguePanel.this.applySafe();
                MlLeaguePanel.this.pageReady = true;
                if (MlLeaguePanel.this.pendingPostMatch > 0) {
                    int i = MlLeaguePanel.this.pendingPostMatch;
                    MlLeaguePanel.this.pendingPostMatch = 0;
                    MlLeaguePanel.this.runPostMatch(i);
                }
            }

            @Override // android.webkit.WebViewClient
            public boolean onRenderProcessGone(WebView webView2, RenderProcessGoneDetail renderProcessGoneDetail) {
                Log.e(MlLeaguePanel.TAG, "renderer gone, crashed=" + renderProcessGoneDetail.didCrash());
                if (webView2 == MlLeaguePanel.this.web) {
                    MlLeaguePanel.this.dispose();
                    return true;
                }
                webView2.destroy();
                return true;
            }

            @Override // android.webkit.WebViewClient
            public WebResourceResponse shouldInterceptRequest(WebView webView2, WebResourceRequest webResourceRequest) {
                return MlLeaguePanel.this.serve(webResourceRequest);
            }

            @Override // android.webkit.WebViewClient
            public boolean shouldOverrideUrlLoading(WebView webView2, WebResourceRequest webResourceRequest) {
                return !MlLeaguePanel.HOST.equals(webResourceRequest.getUrl().getHost());
            }
        });
        linearLayout.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() { // from class: org.efootballrevival.runtimeprobe.MlLeaguePanel$$ExternalSyntheticLambda4
            @Override // android.view.View.OnApplyWindowInsetsListener
            public final WindowInsets onApplyWindowInsets(View view, WindowInsets windowInsets) {
                return MlLeaguePanel.this.m221lambda$open$0$orgefootballrevivalruntimeprobeMlLeaguePanel(view, windowInsets);
            }
        });
        linearLayout.addView(this.web, new LinearLayout.LayoutParams(-1, 0, 1.0f));
        this.dialog.setContentView(linearLayout);
        this.dialog.setCancelable(false);
        this.dialog.setOnKeyListener(new DialogInterface.OnKeyListener() { // from class: org.efootballrevival.runtimeprobe.MlLeaguePanel$$ExternalSyntheticLambda5
            @Override // android.content.DialogInterface.OnKeyListener
            public final boolean onKey(DialogInterface dialogInterface, int i, KeyEvent keyEvent) {
                return MlLeaguePanel.this.m222lambda$open$1$orgefootballrevivalruntimeprobeMlLeaguePanel(dialogInterface, i, keyEvent);
            }
        });
        this.dialog.setOnDismissListener(new DialogInterface.OnDismissListener() { // from class: org.efootballrevival.runtimeprobe.MlLeaguePanel$$ExternalSyntheticLambda6
            @Override // android.content.DialogInterface.OnDismissListener
            public final void onDismiss(DialogInterface dialogInterface) {
                MlLeaguePanel.this.m223lambda$open$2$orgefootballrevivalruntimeprobeMlLeaguePanel(dialogInterface);
            }
        });
        this.dialog.show();
        if (this.dialog.getWindow() != null) {
            InsetsCompat.drawBehindBars(this.dialog.getWindow());
            this.dialog.getWindow().setLayout(-1, -1);
            this.dialog.getWindow().setStatusBarColor(0);
            this.dialog.getWindow().setNavigationBarColor(-16053492);
            InsetsCompat.hideBarsImmersive(this.dialog.getWindow());
            this.dialog.getWindow().addFlags(768);
            WindowManager.LayoutParams attributes = this.dialog.getWindow().getAttributes();
            attributes.layoutInDisplayCutoutMode = 3;
            this.dialog.getWindow().setAttributes(attributes);
        }
        linearLayout.post(new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlLeaguePanel$$ExternalSyntheticLambda7
            @Override // java.lang.Runnable
            public final void run() {
                linearLayout.requestApplyInsets();
            }
        });
        String language = UiStrings.language();
        this.web.loadUrl("https://ml-league.local/index.html?lang=".concat(language != null && language.toLowerCase(Locale.ROOT).startsWith("zh") ? "zh" : "en"));
    }

    private void passTouches(final boolean z) {
        this.activity.runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlLeaguePanel$$ExternalSyntheticLambda3
            @Override // java.lang.Runnable
            public final void run() {
                MlLeaguePanel.this.m224xbfa45608(z);
            }
        });
    }

    private byte[] playerFace(String str) {
        if (!str.matches("[0-9]{1,18}")) {
            return null;
        }
        Map<String, byte[]> map = faces;
        byte[] bArr = map.get(str);
        if (bArr != null) {
            if (bArr.length == 0) {
                return null;
            }
            return bArr;
        }
        File faceFile = faceFile(str);
        if (faceFile != null && faceFile.isFile() && faceFile.length() > 8 && System.currentTimeMillis() - faceFile.lastModified() < FACE_TTL_MS) {
            try {
                byte[] read = read(new FileInputStream(faceFile), LIMIT);
                if (read.length > ART_CACHE) {
                    map.put(str, read);
                    return read;
                }
            } catch (IOException e) {
                Log.w(TAG, "face cache " + str + " unreadable", e);
            }
        }
        try {
            JSONObject jSONObject = new JSONObject(EmbeddedGateway.manage(this.activity, "editor_portrait", new JSONObject().put("id", str).toString()));
            boolean z = false;
            byte[] decode = jSONObject.optBoolean("found") ? Base64.decode(jSONObject.optString("png"), 0) : null;
            if (decode != null && decode.length > ART_CACHE) {
                z = true;
            }
            faces.put(str, z ? decode : NO_FACE);
            if (z && faceFile != null) {
                File file = new File(faceFile.getPath() + ".tmp");
                try {
                    FileOutputStream fileOutputStream = new FileOutputStream(file);
                    try {
                        fileOutputStream.write(decode);
                        fileOutputStream.getFD().sync();
                        if (!file.renameTo(faceFile)) {
                            file.delete();
                        }
                        fileOutputStream.close();
                    } finally {
                    }
                } catch (IOException unused) {
                    file.delete();
                }
            }
            if (z) {
                return decode;
            }
            return null;
        } catch (Exception e2) {
            Log.w(TAG, "portrait " + str + " unavailable", e2);
            return null;
        }
    }

    private void pushSafe(int i, int i2) {
        if (i == this.safeLeft && i2 == this.safeRight) {
            return;
        }
        this.safeLeft = i;
        this.safeRight = i2;
        applySafe();
    }

    private static byte[] read(InputStream inputStream, int i) throws IOException {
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
                        throw new IOException("asset too large");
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

    private void ready() {
        final int incrementAndGet = this.readySeq.incrementAndGet();
        this.readyOpen = incrementAndGet;
        js("window.MlLeague&&window.MlLeague.matchReady()");
        this.activity.runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlLeaguePanel$$ExternalSyntheticLambda1
            @Override // java.lang.Runnable
            public final void run() {
                MlLeaguePanel.this.m226lambda$ready$8$orgefootballrevivalruntimeprobeMlLeaguePanel(incrementAndGet);
            }
        });
    }

    private static String reasonText(String str) {
        if (str == null) {
            return "开赛没有完成，请重试";
        }
        if (str.equals("not-on-ai-division")) {
            return "没等到 AI Division 主页：请从「比赛」进入 AI Division 后再开赛";
        }
        if (str.equals("not-on-match-page")) {
            return "没等到「比赛」页：切换大师联赛阵容要在「比赛」页进行，请回到该页后再开赛";
        }
        if (str.equals("page-unavailable")) {
            return "无法识别当前游戏页面，请重启游戏后再试";
        }
        if (str.equals("restart-required")) {
            return "你现在在「比赛」页，从这里进 eFootball联赛 会弹出选队教程（选了会闪退）。请重启游戏后再开赛；之后两场之间请停在 AI Division 页";
        }
        if (str.equals("open-card-unavailable")) {
            return "AI Division 现在不可进入，请在「比赛」页确认后再试";
        }
        if (str.startsWith("open-")) {
            return "没能从「比赛」页进入 AI Division，请手动进入后再开赛";
        }
        if (str.startsWith("hop-")) {
            return "没能从联赛分类页进入 AI Division，请手动点「对阵AI类别」后再开赛";
        }
        if (str.startsWith("switch")) {
            return "切换到大师联赛存档失败，请重试";
        }
        if (str.startsWith("proceed-timeout") || str.startsWith("proceed-not-idle")) {
            return "AI Division 主页还没准备好，请停在该页再试";
        }
        if (str.startsWith("proceed-busy")) {
            return "上一次操作还没结束，请稍等再试";
        }
        return "开赛没有完成（" + str + "），请重试";
    }

    private static WebResourceResponse response(String str, int i, byte[] bArr) {
        HashMap hashMap = new HashMap();
        hashMap.put("Cache-Control", "no-store");
        return new WebResourceResponse(str, "UTF-8", i, i == 200 ? "OK" : i == 404 ? "Not Found" : "Error", hashMap, new ByteArrayInputStream(bArr));
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void runLeave() {
        try {
            try {
                JSONObject jSONObject = new JSONObject(EmbeddedGateway.manage(this.activity, "iml_leave", new JSONObject().put("pageTimeout", 120.0d).toString()));
                long currentTimeMillis = System.currentTimeMillis();
                long j = PAGE_TIMEOUT_MS + currentTimeMillis + 90000;
                boolean z = false;
                while (System.currentTimeMillis() < j) {
                    if ("leave".equals(jSONObject.optString("kind"))) {
                        String optString = jSONObject.optString("state");
                        if ("ready".equals(optString)) {
                            if (jSONObject.optDouble("elapsed", 0.0d) >= 1.0d) {
                                toast("已切回主存档");
                            }
                        } else if ("failed".equals(optString)) {
                            toast(leaveFailText(jSONObject.optString("reason")));
                        } else {
                            if (!z && jSONObject.optBoolean("need_user") && System.currentTimeMillis() - currentTimeMillis > PAGE_HINT_AFTER_MS) {
                                toast("请回到「比赛」页，回到后自动切回主存档");
                                z = true;
                            }
                            Thread.sleep(300L);
                            jSONObject = new JSONObject(EmbeddedGateway.manage(this.activity, "iml_status", "{}"));
                        }
                    }
                    return;
                }
                toast(leaveFailText("timeout"));
            } catch (Exception e) {
                Log.e(TAG, "leave failed", e);
                toast(leaveFailText("exception"));
            }
        } finally {
            leaving.set(false);
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void runMatchStart() {
        JSONObject jSONObject;
        try {
            try {
                jSONObject = new JSONObject(EmbeddedGateway.manage(this.activity, "iml_start", new JSONObject().put("pageTimeout", 120.0d).toString()));
            } catch (Exception e) {
                Log.e(TAG, "match start failed", e);
                fail("exception");
            }
            if (!"start".equals(jSONObject.optString("kind"))) {
                fail("proceed-busy");
            } else {
                if (!"failed".equals(jSONObject.optString("state"))) {
                    long currentTimeMillis = System.currentTimeMillis();
                    long j = PAGE_TIMEOUT_MS + currentTimeMillis + 90000;
                    boolean z = false;
                    while (!this.closed && System.currentTimeMillis() < j) {
                        Thread.sleep(300L);
                        JSONObject jSONObject2 = new JSONObject(EmbeddedGateway.manage(this.activity, "iml_status", "{}"));
                        if ("start".equals(jSONObject2.optString("kind"))) {
                            String optString = jSONObject2.optString("state");
                            if ("ready".equals(optString)) {
                                ready();
                            } else if ("failed".equals(optString)) {
                                failWith(jSONObject2);
                            } else if (!z && jSONObject2.optBoolean("need_user") && System.currentTimeMillis() - currentTimeMillis > PAGE_HINT_AFTER_MS) {
                                showPageHint(jSONObject2.optString("hint"));
                                z = true;
                            }
                        } else {
                            fail("proceed-busy");
                        }
                    }
                    fail("timeout");
                    return;
                }
                failWith(jSONObject);
            }
        } finally {
            this.starting.set(false);
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void runPostMatch(int i) {
        WebView webView;
        if (this.closed || (webView = this.web) == null) {
            return;
        }
        webView.evaluateJavascript("window.MlLeague&&window.MlLeague.postMatch&&window.MlLeague.postMatch(" + i + ")", null);
    }

    static void saveTransferDone(String str, String str2) {
        MlLeaguePanel mlLeaguePanel = active;
        if (mlLeaguePanel == null || mlLeaguePanel.closed) {
            return;
        }
        StringBuilder sb = new StringBuilder("window.MlLeague&&window.MlLeague.saveTransferDone&&window.MlLeague.saveTransferDone(");
        if (str == null) {
            str = "";
        }
        sb.append(JSONObject.quote(str));
        sb.append(",");
        if (str2 == null) {
            str2 = "{}";
        }
        sb.append(JSONObject.quote(str2));
        sb.append(")");
        mlLeaguePanel.js(sb.toString());
    }

    /* JADX INFO: Access modifiers changed from: private */
    public WebResourceResponse serve(WebResourceRequest webResourceRequest) {
        String str;
        byte[] read;
        Uri url = webResourceRequest.getUrl();
        String path = url.getPath();
        if (!HOST.equals(url.getHost()) || path == null || path.contains("..") || path.contains("\\")) {
            return response(NanoHTTPD.MIME_PLAINTEXT, 404, "Not found".getBytes(StandardCharsets.UTF_8));
        }
        try {
            if (path.equals("/")) {
                path = "/index.html";
            }
            if (path.equals("/fonts.css")) {
                return response("text/css", 200, new byte[0]);
            }
            if (path.equals("/i18n.js")) {
                return response("application/javascript", 200, "window.LANG_PACKS={};".getBytes(StandardCharsets.UTF_8));
            }
            if (path.startsWith("/api/")) {
                return api(webResourceRequest.getMethod(), url);
            }
            if (path.equals("/user-music/lineup.mp3")) {
                File externalFilesDir = this.activity.getExternalFilesDir(null);
                File file = externalFilesDir == null ? null : new File(new File(externalFilesDir, "music"), "lineup.mp3");
                if (file != null && file.isFile() && file.length() > 0 && file.length() <= 30000000) {
                    WebResourceResponse webResourceResponse = new WebResourceResponse("audio/mpeg", null, new FileInputStream(file));
                    HashMap hashMap = new HashMap();
                    hashMap.put("Content-Length", String.valueOf(file.length()));
                    hashMap.put("Cache-Control", "no-store");
                    webResourceResponse.setResponseHeaders(hashMap);
                    return webResourceResponse;
                }
                return response(NanoHTTPD.MIME_PLAINTEXT, 404, "No music".getBytes(StandardCharsets.UTF_8));
            }
            str = "image/png";
            if (path.startsWith("/img/emblem/")) {
                byte[] crest = crest(path.substring(12).replaceAll("\\.png$", ""));
                return crest != null ? response("image/png", 200, crest) : response(NanoHTTPD.MIME_PLAINTEXT, 404, "No crest".getBytes(StandardCharsets.UTF_8));
            }
            if (path.startsWith("/img/player/")) {
                byte[] playerFace = playerFace(path.substring(12).replaceAll("\\.png$", ""));
                return playerFace != null ? response("image/png", 200, playerFace) : response(NanoHTTPD.MIME_PLAINTEXT, 404, "No portrait".getBytes(StandardCharsets.UTF_8));
            }
            if (!path.startsWith("/img/card/")) {
                return response(mime(path), 200, read(this.activity.getAssets().open(ASSETS + path.substring(1)), LIMIT));
            }
            String substring = path.substring(10);
            String str2 = substring.endsWith(".webm") ? "video" : substring.endsWith(".over.png") ? "overlay" : substring.endsWith(".cut.png") ? "cut" : "card";
            String replaceAll = substring.replaceAll("(\\.over|\\.cut)?\\.(png|webm)$", "");
            if ("card".equals(str2) && "1".equals(url.getQueryParameter("pack")) && replaceAll.matches("[0-9]{1,18}") && (read = CardArtPack.read(this.activity, "card-art", replaceAll)) != null && read.length > ART_CACHE) {
                return response(isWebp(read) ? "image/webp" : "image/png", 200, read);
            }
            byte[] cardArt = cardArt(replaceAll, str2);
            if (cardArt != null && "card".equals(str2) && artVideoBg.contains(replaceAll)) {
                WebResourceResponse response = response(isWebp(cardArt) ? "image/webp" : "image/png", 200, cardArt);
                HashMap hashMap2 = new HashMap(response.getResponseHeaders());
                hashMap2.put("X-Card-Video", "1");
                response.setResponseHeaders(hashMap2);
                return response;
            }
            if (cardArt != null) {
                if ("video".equals(str2)) {
                    str = "video/webm";
                } else if (isWebp(cardArt)) {
                    str = "image/webp";
                }
                return response(str, 200, cardArt);
            }
            String str3 = artWhy.get(str2 + ":" + replaceAll);
            if (str3 == null) {
                str3 = "No card art";
            }
            return response(NanoHTTPD.MIME_PLAINTEXT, 404, str3.getBytes(StandardCharsets.UTF_8));
        } catch (IOException unused) {
            return response(NanoHTTPD.MIME_PLAINTEXT, 404, "Not found".getBytes(StandardCharsets.UTF_8));
        }
    }

    public static void show(Activity activity) {
        MlLeaguePanel mlLeaguePanel = active;
        if (mlLeaguePanel != null && mlLeaguePanel.activity == activity && !mlLeaguePanel.closed) {
            Dialog dialog = active.dialog;
            if (dialog == null || dialog.isShowing()) {
                return;
            }
            active.showDialog();
            return;
        }
        MlLeaguePanel mlLeaguePanel2 = active;
        if (mlLeaguePanel2 != null) {
            mlLeaguePanel2.dispose();
        }
        MlLeaguePanel mlLeaguePanel3 = new MlLeaguePanel(activity);
        active = mlLeaguePanel3;
        mlLeaguePanel3.open();
    }

    private void showDialog() {
        Dialog dialog = this.dialog;
        if (dialog == null) {
            return;
        }
        dialog.show();
        js("window.MlLeague&&window.MlLeague.setHidden&&window.MlLeague.setHidden(false)");
    }

    private void showPageHint(String str) {
        this.activity.runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlLeaguePanel$$ExternalSyntheticLambda9
            @Override // java.lang.Runnable
            public final void run() {
                MlLeaguePanel.this.m227xdd4ff9da();
            }
        });
    }

    public static void showPostMatch(Activity activity, int i) {
        show(activity);
        MlLeaguePanel mlLeaguePanel = active;
        if (mlLeaguePanel == null || mlLeaguePanel.closed) {
            return;
        }
        MlLeaguePanel mlLeaguePanel2 = active;
        if (mlLeaguePanel2.pageReady) {
            mlLeaguePanel2.runPostMatch(i);
        } else {
            mlLeaguePanel2.pendingPostMatch = i;
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void toast(final String str) {
        if (str == null) {
            return;
        }
        this.activity.runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlLeaguePanel$$ExternalSyntheticLambda10
            @Override // java.lang.Runnable
            public final void run() {
                MlLeaguePanel.this.m228lambda$toast$11$orgefootballrevivalruntimeprobeMlLeaguePanel(str);
            }
        });
    }

    /* renamed from: lambda$failText$10$org-efootballrevival-runtimeprobe-MlLeaguePanel, reason: not valid java name */
    /* synthetic */ void m217x115cc53() {
        Dialog dialog;
        if (this.closed || (dialog = this.dialog) == null || dialog.isShowing()) {
            return;
        }
        showDialog();
    }

    /* renamed from: lambda$finishReady$9$org-efootballrevival-runtimeprobe-MlLeaguePanel, reason: not valid java name */
    /* synthetic */ void m218x6d705300() {
        Dialog dialog;
        if (this.closed || (dialog = this.dialog) == null) {
            return;
        }
        dialog.getWindow().clearFlags(16);
        hideDialog();
    }

    /* renamed from: lambda$hide$3$org-efootballrevival-runtimeprobe-MlLeaguePanel, reason: not valid java name */
    /* synthetic */ void m219lambda$hide$3$orgefootballrevivalruntimeprobeMlLeaguePanel() {
        if (this.closed || this.dialog == null) {
            return;
        }
        hideDialog();
    }

    /* renamed from: lambda$js$4$org-efootballrevival-runtimeprobe-MlLeaguePanel, reason: not valid java name */
    /* synthetic */ void m220lambda$js$4$orgefootballrevivalruntimeprobeMlLeaguePanel(String str) {
        WebView webView;
        if (this.closed || (webView = this.web) == null) {
            return;
        }
        webView.evaluateJavascript(str, null);
    }

    /* renamed from: lambda$open$0$org-efootballrevival-runtimeprobe-MlLeaguePanel, reason: not valid java name */
    /* synthetic */ WindowInsets m221lambda$open$0$orgefootballrevivalruntimeprobeMlLeaguePanel(View view, WindowInsets windowInsets) {
        int[] safe = InsetsCompat.safe(windowInsets);
        view.setPadding(0, 0, 0, 0);
        pushSafe(safe[0], safe[2]);
        return InsetsCompat.consumeBars(windowInsets);
    }

    /* renamed from: lambda$open$1$org-efootballrevival-runtimeprobe-MlLeaguePanel, reason: not valid java name */
    /* synthetic */ boolean m222lambda$open$1$orgefootballrevivalruntimeprobeMlLeaguePanel(DialogInterface dialogInterface, int i, KeyEvent keyEvent) {
        if (i != 4) {
            return false;
        }
        if (keyEvent.getAction() == 1) {
            hide();
        }
        return true;
    }

    /* renamed from: lambda$open$2$org-efootballrevival-runtimeprobe-MlLeaguePanel, reason: not valid java name */
    /* synthetic */ void m223lambda$open$2$orgefootballrevivalruntimeprobeMlLeaguePanel(DialogInterface dialogInterface) {
        if (this.closed) {
            return;
        }
        dispose();
    }

    /* renamed from: lambda$passTouches$5$org-efootballrevival-runtimeprobe-MlLeaguePanel, reason: not valid java name */
    /* synthetic */ void m224xbfa45608(boolean z) {
        Dialog dialog;
        if (this.closed || (dialog = this.dialog) == null || dialog.getWindow() == null) {
            return;
        }
        if (z) {
            this.dialog.getWindow().addFlags(16);
        } else {
            this.dialog.getWindow().clearFlags(16);
        }
    }

    /* renamed from: lambda$ready$8$org-efootballrevival-runtimeprobe-MlLeaguePanel, reason: not valid java name */
    /* synthetic */ void m226lambda$ready$8$orgefootballrevivalruntimeprobeMlLeaguePanel(final int i) {
        Dialog dialog = this.dialog;
        if (dialog == null || dialog.getWindow() == null) {
            m225lambda$ready$7$orgefootballrevivalruntimeprobeMlLeaguePanel(i);
        } else {
            this.dialog.getWindow().getDecorView().postDelayed(new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlLeaguePanel$$ExternalSyntheticLambda11
                @Override // java.lang.Runnable
                public final void run() {
                    MlLeaguePanel.this.m225lambda$ready$7$orgefootballrevivalruntimeprobeMlLeaguePanel(i);
                }
            }, READY_GRACE_MS);
        }
    }

    /* renamed from: lambda$showPageHint$6$org-efootballrevival-runtimeprobe-MlLeaguePanel, reason: not valid java name */
    /* synthetic */ void m227xdd4ff9da() {
        if (this.closed || this.dialog == null) {
            return;
        }
        hideDialog();
    }

    /* renamed from: lambda$toast$11$org-efootballrevival-runtimeprobe-MlLeaguePanel, reason: not valid java name */
    /* synthetic */ void m228lambda$toast$11$orgefootballrevivalruntimeprobeMlLeaguePanel(String str) {
        Toast.makeText(this.activity, str, 1).show();
    }
}
