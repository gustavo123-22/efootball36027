package org.efootballrevival.runtimeprobe;

import android.app.Application;
import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Log;
import android.widget.Toast;
import com.chaquo.python.PyObject;
import com.chaquo.python.Python;
import com.chaquo.python.android.AndroidPlatform;
import fi.iki.elonen.NanoHTTPD;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.Proxy;
import java.net.URL;
import java.net.URLConnection;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.atomic.AtomicBoolean;
import org.efootballrevival.runtimeprobe.GatewayReleaseCheck;
import org.efootballrevival.runtimeprobe.ResourceInstaller;
import org.efootballrevival.runtimeprobe.RuntimeBootstrap;
import org.json.JSONArray;
import org.json.JSONObject;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
public final class EmbeddedGateway extends NanoHTTPD {
    private static final int MAX_BODY = 8388608;
    private static final String TAG = "EFOOTBALL_GATEWAY";
    private static volatile Context applicationContext;
    private static volatile EmbeddedGateway instance;
    private static volatile String lastPortraitNotice;
    private static volatile String pythonManifest;
    private static volatile boolean pythonManifestKnown;
    private static volatile ResourceInstaller.Progress startProgress;
    private static volatile boolean storageBusy;
    private final ExecutorService business;
    private final File payload;
    private final AtomicBoolean warming;
    private static final Object prelaunch = new Object();
    private static final ExecutorService maintenance = Executors.newSingleThreadExecutor();
    private static final GatewayInitialization<EmbeddedGateway> initialization = new GatewayInitialization<>();

    /* JADX INFO: Access modifiers changed from: private */
    static final class GatewayReply {
        final byte[] body;
        final String cupEvent;
        final String mlDraftEvent;
        final String mlGachaEvent;
        final String portraitStatus;

        GatewayReply(byte[] bArr, String str, String str2, String str3, String str4) {
            this.body = bArr;
            this.cupEvent = str;
            this.portraitStatus = str2;
            this.mlDraftEvent = str3;
            this.mlGachaEvent = str4;
        }
    }

    private EmbeddedGateway(File file) {
        super("127.0.0.1", 8085);
        this.business = Executors.newSingleThreadExecutor();
        this.warming = new AtomicBoolean();
        this.payload = file;
    }

    private static void copyAsset(Context context, String str, File file) throws IOException {
        File parentFile = file.getParentFile();
        if (!parentFile.isDirectory() && !parentFile.mkdirs()) {
            throw new IOException("create directory failed");
        }
        File file2 = new File(parentFile, file.getName() + ".installing");
        InputStream open = context.getAssets().open(str);
        try {
            FileOutputStream fileOutputStream = new FileOutputStream(file2);
            try {
                byte[] bArr = new byte[65536];
                while (true) {
                    int read = open.read(bArr);
                    if (read == -1) {
                        break;
                    } else {
                        fileOutputStream.write(bArr, 0, read);
                    }
                }
                fileOutputStream.close();
                if (open != null) {
                    open.close();
                }
                if (file2.renameTo(file)) {
                    return;
                }
                throw new IOException("commit asset failed: " + str);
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

    private static void copyBundled(Context context, File file, JSONArray jSONArray) throws Exception {
        String str = file.getCanonicalPath() + File.separator;
        for (int i = 0; i < jSONArray.length(); i++) {
            JSONObject jSONObject = jSONArray.getJSONObject(i);
            String string = jSONObject.getString("path");
            File file2 = new File(file, string);
            if (!file2.getCanonicalPath().startsWith(str)) {
                throw new IOException("asset path escapes root");
            }
            if (!string.equals("outputs/efootball/local-club.sqlite3") || !file2.exists()) {
                copyAsset(context, "gateway-release/" + string, file2);
                if (jSONObject.has("bytes") && file2.length() != jSONObject.getLong("bytes")) {
                    throw new IOException("asset size differs after copy: " + string);
                }
            }
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static EmbeddedGateway create(Context context) throws Exception {
        byte[] readAll;
        String str;
        final File file = new File(context.getFilesDir(), "embedded-gateway");
        if (!file.isDirectory() && !file.mkdirs()) {
            throw new IOException("gateway directory failed");
        }
        File file2 = new File(context.getFilesDir(), "efr/gateway-release");
        boolean isFile = new File(file2, "release-manifest.json").isFile();
        if (isFile) {
            readAll = readAll(new FileInputStream(new File(file2, "release-manifest.json")));
        } else {
            try {
                readAll = readAll(context.getAssets().open("gateway-release/release-manifest.json"));
            } catch (IOException e) {
                throw new IOException("RESOURCES_REQUIRED gateway release not installed", e);
            }
        }
        JSONObject jSONObject = new JSONObject(new String(readAll, StandardCharsets.UTF_8));
        File file3 = new File(file, "installed-release.txt");
        String string = jSONObject.getString("release_id");
        String str2 = file3.isFile() ? new String(readAll(new FileInputStream(file3)), StandardCharsets.UTF_8) : "";
        JSONArray jSONArray = jSONObject.getJSONArray("files");
        ArrayList arrayList = new ArrayList();
        int i = 0;
        while (true) {
            String str3 = null;
            if (i >= jSONArray.length()) {
                break;
            }
            JSONObject jSONObject2 = jSONArray.getJSONObject(i);
            String string2 = jSONObject2.getString("path");
            int i2 = i;
            long j = jSONObject2.has("bytes") ? jSONObject2.getLong("bytes") : -1L;
            if (jSONObject2.has("sha256")) {
                str3 = jSONObject2.getString("sha256");
            }
            arrayList.add(new GatewayReleaseCheck.Entry(string2, j, str3));
            i = i2 + 1;
        }
        String recopyReason = GatewayReleaseCheck.recopyReason(file, arrayList, str2, string, isFile ? file2 : null);
        if (recopyReason != null && !"marker differs".equals(recopyReason)) {
            Log.w(TAG, "gateway files stale, re-copying: " + recopyReason);
        }
        if (recopyReason != null) {
            long elapsedRealtime = SystemClock.elapsedRealtime();
            if (isFile) {
                GatewayReleaseCheck.requireDownloadedLegends(file2, arrayList);
                str = GatewayReleaseCheck.sync(file, arrayList, file2, "marker differs".equals(recopyReason), new ResourceInstaller.Progress() { // from class: org.efootballrevival.runtimeprobe.EmbeddedGateway$$ExternalSyntheticLambda6
                    @Override // org.efootballrevival.runtimeprobe.ResourceInstaller.Progress
                    public final void update(String str4, long j2, long j3) {
                        EmbeddedGateway.report(str4, j2, j3);
                    }
                }).toString();
            } else {
                copyBundled(context, file, jSONArray);
                str = "bundled=" + jSONArray.length();
            }
            DiagnosticLog.record(context, "gateway", "release files " + str + " ms=" + (SystemClock.elapsedRealtime() - elapsedRealtime) + " reason=" + recopyReason, null);
            GatewayReleaseCheck.requireInstalledLegends(file, arrayList);
            FileOutputStream fileOutputStream = new FileOutputStream(file3);
            try {
                fileOutputStream.write(string.getBytes(StandardCharsets.UTF_8));
                fileOutputStream.getFD().sync();
                fileOutputStream.close();
            } finally {
            }
        }
        report("start", 0L, 1L);
        startPython(context);
        EmbeddedGateway embeddedGateway = new EmbeddedGateway(file);
        final long longVersionCode = context.getPackageManager().getPackageInfo(context.getPackageName(), 0).getLongVersionCode();
        try {
            String str4 = (String) embeddedGateway.business.submit(new Callable() { // from class: org.efootballrevival.runtimeprobe.EmbeddedGateway$$ExternalSyntheticLambda7
                @Override // java.util.concurrent.Callable
                public final Object call() {
                    return EmbeddedGateway.lambda$create$1(file, longVersionCode);
                }
            }).get();
            embeddedGateway.start(30000, true);
            instance = embeddedGateway;
            try {
                MlMarketPageBridge.install((Application) context);
            } catch (RuntimeException e2) {
                Log.e("ML_GACHA_UI", "page bridge registration failed", e2);
            }
            try {
                MlLeagueDev.install((Application) context);
            } catch (RuntimeException e3) {
                Log.e("ML_LEAGUE_DEV", "dev trigger registration failed", e3);
            }
            Log.i(TAG, "ready " + str4);
            DiagnosticLog.record(context, "gateway", "initialization: " + str4, null);
            return embeddedGateway;
        } catch (Exception e4) {
            embeddedGateway.stop();
            DiagnosticLog.record(context, "gateway", "initialization failed", e4);
            embeddedGateway.business.shutdownNow();
            throw e4;
        }
    }

    public static void ensureStarted(Context context) throws Exception {
        DiagnosticLog.install(context);
        applicationContext = context.getApplicationContext();
        requireCurrentPython(context);
        synchronized (prelaunch) {
            ensureStartedLocked(context);
        }
    }

    public static void ensureStarted(Context context, ResourceInstaller.Progress progress) throws Exception {
        startProgress = progress;
        try {
            ensureStarted(context);
        } finally {
            if (startProgress == progress) {
                startProgress = null;
            }
        }
    }

    private static void ensureStartedLocked(Context context) throws Exception {
        if (instance != null) {
            return;
        }
        final Context applicationContext2 = context.getApplicationContext();
        try {
            initialization.await(new Callable() { // from class: org.efootballrevival.runtimeprobe.EmbeddedGateway$$ExternalSyntheticLambda3
                @Override // java.util.concurrent.Callable
                public final Object call() {
                    EmbeddedGateway create;
                    create = EmbeddedGateway.create(applicationContext2);
                    return create;
                }
            }, 120L, TimeUnit.SECONDS);
        } catch (TimeoutException e) {
            throw new IOException("资源准备仍在后台继续，请稍后重试；重复进入会复用当前任务。", e);
        }
    }

    public static String exercise(Context context) throws Exception {
        ensureStarted(context);
        byte[] bArr = (byte[]) instance.business.submit(new Callable() { // from class: org.efootballrevival.runtimeprobe.EmbeddedGateway$$ExternalSyntheticLambda1
            @Override // java.util.concurrent.Callable
            public final Object call() {
                return EmbeddedGateway.lambda$exercise$6();
            }
        }).get(10L, TimeUnit.SECONDS);
        HttpURLConnection httpURLConnection = (HttpURLConnection) open(new URL("https://pes22-game.cs.konami.net/gate/CMD_LOGIN.php"));
        httpURLConnection.setConnectTimeout(NanoHTTPD.SOCKET_READ_TIMEOUT);
        httpURLConnection.setReadTimeout(90000);
        httpURLConnection.setRequestMethod("POST");
        httpURLConnection.setDoOutput(true);
        httpURLConnection.setFixedLengthStreamingMode(bArr.length);
        httpURLConnection.setRequestProperty("Content-Encoding", "gzip");
        httpURLConnection.setRequestProperty("Accept-Encoding", "gzip");
        OutputStream outputStream = httpURLConnection.getOutputStream();
        try {
            outputStream.write(bArr);
            if (outputStream != null) {
                outputStream.close();
            }
            try {
                if (httpURLConnection.getResponseCode() != 200 || !"0".equals(httpURLConnection.getHeaderField("Response-Kind"))) {
                    throw new IOException("wire HTTP response failed");
                }
                if (httpURLConnection.getHeaderField("Content-Encoding") != null || httpURLConnection.getContentLength() < 1) {
                    throw new IOException("encrypted response was recompressed or lost its fixed length");
                }
                final byte[] readAll = readAll(httpURLConnection.getInputStream());
                return (String) instance.business.submit(new Callable() { // from class: org.efootballrevival.runtimeprobe.EmbeddedGateway$$ExternalSyntheticLambda2
                    @Override // java.util.concurrent.Callable
                    public final Object call() {
                        String pyObject;
                        pyObject = Python.getInstance().getModule("embedded_gateway").callAttr("verify_login", readAll).toString();
                        return pyObject;
                    }
                }).get(10L, TimeUnit.SECONDS);
            } finally {
                httpURLConnection.disconnect();
            }
        } catch (Throwable th) {
            if (outputStream != null) {
                try {
                    outputStream.close();
                } catch (Throwable th2) {
                    th.addSuppressed(th2);
                }
            }
            throw th;
        }
    }

    static /* synthetic */ String lambda$create$1(File file, long j) throws Exception {
        Python python = Python.getInstance();
        python.getModule("_protected_runtime").callAttr("install_root", file.getAbsolutePath());
        return python.getModule("embedded_gateway").callAttr("initialize", file.getAbsolutePath(), Long.valueOf(j)).toString();
    }

    static /* synthetic */ byte[] lambda$exercise$6() throws Exception {
        return (byte[]) Python.getInstance().getModule("embedded_gateway").callAttr("make_login_request", new Object[0]).toJava(byte[].class);
    }

    static /* synthetic */ GatewayReply lambda$serve$3(String str, byte[] bArr) throws Exception {
        String str2;
        String str3;
        String str4 = "0";
        PyObject module = Python.getInstance().getModule("embedded_gateway");
        byte[] bArr2 = (byte[]) module.callAttr("handle", str, bArr).toJava(byte[].class);
        String pyObject = module.callAttr("consume_cup_ui_event", new Object[0]).toString();
        try {
            str2 = module.callAttr("portrait_status", new Object[0]).toString();
        } catch (Exception e) {
            Log.w(TAG, "portrait status read failed", e);
            str2 = "{\"status\":\"UNKNOWN\"}";
        }
        String str5 = str2;
        try {
            str3 = module.callAttr("consume_ml_draft_event", new Object[0]).toString();
        } catch (Exception unused) {
            str3 = "0";
        }
        try {
            str4 = module.callAttr("consume_ml_gacha_event", new Object[0]).toString();
        } catch (Exception unused2) {
        }
        return new GatewayReply(bArr2, pyObject, str5, str3, str4);
    }

    public static String manage(Context context, final String str, final String str2) throws Exception {
        ensureStarted(context);
        return (String) instance.business.submit(new Callable() { // from class: org.efootballrevival.runtimeprobe.EmbeddedGateway$$ExternalSyntheticLambda5
            @Override // java.util.concurrent.Callable
            public final Object call() {
                String pyObject;
                pyObject = Python.getInstance().getModule("embedded_gateway").callAttr("manage", str, str2).toString();
                return pyObject;
            }
        }).get(180L, TimeUnit.SECONDS);
    }

    static String marketPageStatus() throws Exception {
        return instance == null ? "{\"visible\":false,\"page_token\":\"\",\"status\":\"waiting\"}" : Python.getInstance().getModule("ml_market_page_runtime").callAttr("status_json", new Object[0]).toString();
    }

    private static void notifyPortraitStatus(String str) {
        final Context context;
        try {
            JSONObject jSONObject = new JSONObject(str);
            String optString = jSONObject.optString("status", "UNKNOWN");
            if ("READY".equals(optString)) {
                lastPortraitNotice = null;
                return;
            }
            if ("PENDING".equals(optString) || "FAILED".equals(optString)) {
                String str2 = optString + ":" + jSONObject.optString("error", "");
                if (str2.equals(lastPortraitNotice)) {
                    return;
                }
                lastPortraitNotice = str2;
                Log.w(TAG, "portrait routes " + str);
                if ("FAILED".equals(optString) || (context = applicationContext) == null) {
                    return;
                }
                final String str3 = "自制球员头像仍在加载，游戏可继续。";
                new Handler(Looper.getMainLooper()).post(new Runnable() { // from class: org.efootballrevival.runtimeprobe.EmbeddedGateway$$ExternalSyntheticLambda0
                    @Override // java.lang.Runnable
                    public final void run() {
                        Toast.makeText(context, UiStrings.t(str3), 1).show();
                    }
                });
            }
        } catch (Exception e) {
            Log.w(TAG, "invalid portrait status", e);
        }
    }

    public static URLConnection open(URL url) throws IOException {
        boolean z = url.getHost().equals("pes22-game.cs.konami.net") || url.getPath().contains("/CMD_");
        boolean contains = url.getPath().contains("/livedata/");
        if (!z && !contains) {
            return url.openConnection();
        }
        if (instance == null) {
            throw new IOException("embedded gateway not ready");
        }
        String file = url.getFile();
        if (contains) {
            file = "/livedata/" + url.getPath().substring(url.getPath().lastIndexOf(47) + 1);
        }
        URL url2 = new URL("http", "127.0.0.1", 8085, file);
        Log.i(TAG, "route " + url.getPath());
        return url2.openConnection(Proxy.NO_PROXY);
    }

    private static byte[] readAll(InputStream inputStream) throws IOException {
        try {
            ByteArrayOutputStream byteArrayOutputStream = new ByteArrayOutputStream();
            try {
                byte[] bArr = new byte[65536];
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

    /* JADX INFO: Access modifiers changed from: private */
    public static void report(String str, long j, long j2) {
        ResourceInstaller.Progress progress = startProgress;
        if (progress == null) {
            return;
        }
        try {
            progress.update(str, j, j2);
        } catch (RuntimeException unused) {
            startProgress = null;
        }
    }

    private static void requireCurrentPython(Context context) throws IOException {
        if (restartRequired(context)) {
            throw new IOException("RESTART_REQUIRED resources changed after the Python runtime was loaded in this process");
        }
    }

    public static boolean restartRequired(Context context) {
        String installedManifest;
        return (!pythonManifestKnown || pythonManifest == null || !Python.isStarted() || (installedManifest = PersistentResources.installedManifest(context.getApplicationContext().getFilesDir())) == null || installedManifest.equals(pythonManifest)) ? false : true;
    }

    private static void startPython(final Context context) throws IOException {
        if (Python.isStarted()) {
            return;
        }
        RuntimeBootstrap.prepare(context.getFilesDir(), new RuntimeBootstrap.Source() { // from class: org.efootballrevival.runtimeprobe.EmbeddedGateway$$ExternalSyntheticLambda11
            @Override // org.efootballrevival.runtimeprobe.RuntimeBootstrap.Source
            public final InputStream open() {
                InputStream open;
                open = context.getAssets().open("chaquopy/bootstrap.imy");
                return open;
            }
        });
        Python.start(new AndroidPlatform(context));
        pythonManifest = PersistentResources.installedManifest(context.getFilesDir());
        pythonManifestKnown = true;
    }

    public static String storage(Context context, final String str, final String str2) throws Exception {
        String str3;
        if (!str.equals("preview") && !str.equals("clean") && !str.equals("recover")) {
            throw new IOException("未知存储操作");
        }
        final Context applicationContext2 = context.getApplicationContext();
        synchronized (prelaunch) {
            if (initialization.isPending()) {
                throw new IOException("资源准备仍在进行，请完成后再扫描。");
            }
            startPython(applicationContext2);
            requireCurrentPython(applicationContext2);
            ExecutorService executorService = instance == null ? maintenance : instance.business;
            storageBusy = true;
            try {
                str3 = (String) executorService.submit(new Callable() { // from class: org.efootballrevival.runtimeprobe.EmbeddedGateway$$ExternalSyntheticLambda4
                    @Override // java.util.concurrent.Callable
                    public final Object call() {
                        String pyObject;
                        pyObject = Python.getInstance().getModule("storage_manager").callAttr("dispatch", applicationContext2.getFilesDir().getAbsolutePath(), str, str2).toString();
                        return pyObject;
                    }
                }).get();
            } finally {
                storageBusy = false;
            }
        }
        return str3;
    }

    public static boolean storageBusy() {
        return storageBusy;
    }

    /* renamed from: lambda$serve$4$org-efootballrevival-runtimeprobe-EmbeddedGateway, reason: not valid java name */
    /* synthetic */ void m49lambda$serve$4$orgefootballrevivalruntimeprobeEmbeddedGateway() {
        try {
            Python.getInstance().getModule("embedded_gateway").callAttr("prewarm_ml_panels", new Object[0]);
        } catch (Exception unused) {
        } catch (Throwable th) {
            this.warming.set(false);
            throw th;
        }
        this.warming.set(false);
    }

    @Override // fi.iki.elonen.NanoHTTPD
    public NanoHTTPD.Response serve(NanoHTTPD.IHTTPSession iHTTPSession) {
        final String uri = iHTTPSession.getUri();
        try {
            if (iHTTPSession.getMethod() == NanoHTTPD.Method.GET && uri.equals("/health")) {
                return newFixedLengthResponse(NanoHTTPD.Response.Status.OK, "application/json", (String) this.business.submit(new Callable() { // from class: org.efootballrevival.runtimeprobe.EmbeddedGateway$$ExternalSyntheticLambda8
                    @Override // java.util.concurrent.Callable
                    public final Object call() {
                        String pyObject;
                        pyObject = Python.getInstance().getModule("embedded_gateway").callAttr("status", new Object[0]).toString();
                        return pyObject;
                    }
                }).get(10L, TimeUnit.SECONDS));
            }
            if (iHTTPSession.getMethod() == NanoHTTPD.Method.GET && uri.startsWith("/livedata/")) {
                File file = new File(this.payload, "livedata");
                File file2 = new File(file, uri.substring(10));
                if (file2.getCanonicalPath().startsWith(file.getCanonicalPath() + File.separator) && file2.isFile()) {
                    return newFixedLengthResponse(NanoHTTPD.Response.Status.OK, "application/octet-stream", new FileInputStream(file2), file2.length());
                }
                return newFixedLengthResponse(NanoHTTPD.Response.Status.NOT_FOUND, NanoHTTPD.MIME_PLAINTEXT, "resource missing");
            }
            if (iHTTPSession.getMethod() != NanoHTTPD.Method.POST) {
                return newFixedLengthResponse(NanoHTTPD.Response.Status.METHOD_NOT_ALLOWED, NanoHTTPD.MIME_PLAINTEXT, "POST required");
            }
            int parseInt = Integer.parseInt(iHTTPSession.getHeaders().getOrDefault("content-length", "-1"));
            if (parseInt >= 0 && parseInt <= MAX_BODY) {
                final byte[] bArr = new byte[parseInt];
                String command = MlMarketTrigger.command(uri);
                if (command.contains("ML_EVENT")) {
                    Log.i(TAG, "ML_UI_CMD " + command);
                }
                int i = 0;
                while (i < parseInt) {
                    int read = iHTTPSession.getInputStream().read(bArr, i, parseInt - i);
                    if (read < 0) {
                        throw new IOException("truncated encrypted body");
                    }
                    i += read;
                }
                GatewayReply gatewayReply = (GatewayReply) this.business.submit(new Callable() { // from class: org.efootballrevival.runtimeprobe.EmbeddedGateway$$ExternalSyntheticLambda9
                    @Override // java.util.concurrent.Callable
                    public final Object call() {
                        return EmbeddedGateway.lambda$serve$3(uri, bArr);
                    }
                }).get(90L, TimeUnit.SECONDS);
                byte[] bArr2 = gatewayReply.body;
                notifyPortraitStatus(gatewayReply.portraitStatus);
                if (!"0".equals(gatewayReply.cupEvent)) {
                    CupTournamentPanel.openFromGateway(Integer.parseInt(gatewayReply.cupEvent));
                }
                if ("1".equals(gatewayReply.mlDraftEvent)) {
                    MlDraftPanel.openFromGateway();
                }
                if ("1".equals(gatewayReply.mlGachaEvent) || MlMarketTrigger.opensMarket(uri)) {
                    Log.i(TAG, "ML_GACHA_UI open from market, command=" + command);
                    MlGachaPanel.openFromMarket();
                }
                if (command.contains("ML_EVENT") && this.warming.compareAndSet(false, true)) {
                    this.business.submit(new Runnable() { // from class: org.efootballrevival.runtimeprobe.EmbeddedGateway$$ExternalSyntheticLambda10
                        @Override // java.lang.Runnable
                        public final void run() {
                            EmbeddedGateway.this.m49lambda$serve$4$orgefootballrevivalruntimeprobeEmbeddedGateway();
                        }
                    });
                }
                NanoHTTPD.Response newFixedLengthResponse = newFixedLengthResponse(NanoHTTPD.Response.Status.OK, "application/json;charset=UTF-8", new ByteArrayInputStream(bArr2), bArr2.length);
                newFixedLengthResponse.addHeader("Response-Kind", "0");
                newFixedLengthResponse.addHeader("Connection", "close");
                return newFixedLengthResponse;
            }
            return newFixedLengthResponse(NanoHTTPD.Response.Status.BAD_REQUEST, NanoHTTPD.MIME_PLAINTEXT, "invalid body length");
        } catch (Exception e) {
            Log.e(TAG, "request failed " + uri, e);
            DiagnosticLog.record("gateway", "request failed " + uri, e);
            return newFixedLengthResponse(NanoHTTPD.Response.Status.INTERNAL_ERROR, NanoHTTPD.MIME_PLAINTEXT, "local gateway request failed");
        }
    }

    @Override // fi.iki.elonen.NanoHTTPD
    protected boolean useGzipWhenAccepted(NanoHTTPD.Response response) {
        return false;
    }
}
