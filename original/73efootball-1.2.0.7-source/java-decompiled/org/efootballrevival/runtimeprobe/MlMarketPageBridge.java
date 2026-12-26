package org.efootballrevival.runtimeprobe;

import android.app.Activity;
import android.app.Application;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Log;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.efootballrevival.runtimeprobe.MlMarketPageBridge;
import org.json.JSONObject;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
public final class MlMarketPageBridge implements Application.ActivityLifecycleCallbacks {
    private static boolean installed;
    private static final Handler main = new Handler(Looper.getMainLooper());
    private static final ExecutorService worker = Executors.newSingleThreadExecutor();
    private Activity activity;
    private long lastReply;
    private boolean lastVisible;
    private long lifecycle;
    private boolean polling;
    private String lastStatus = "";
    private final Runnable poll = new AnonymousClass1();

    /* renamed from: org.efootballrevival.runtimeprobe.MlMarketPageBridge$1, reason: invalid class name */
    class AnonymousClass1 implements Runnable {
        AnonymousClass1() {
        }

        /* renamed from: lambda$run$0$org-efootballrevival-runtimeprobe-MlMarketPageBridge$1, reason: not valid java name */
        /* synthetic */ void m230xd83fd964(Activity activity, long j, JSONObject jSONObject, long j2) {
            MlMarketPageBridge.this.polling = false;
            if (MlMarketPageBridge.this.activity == activity && MlMarketPageBridge.this.lifecycle == j && !activity.isDestroyed()) {
                if (jSONObject == null || SystemClock.elapsedRealtime() - j2 > 1000) {
                    MlMarketPageBridge.this.lastVisible = false;
                    MlGachaPanel.nativePage(false, "");
                    return;
                }
                MlMarketPageBridge.this.lastReply = SystemClock.elapsedRealtime();
                String optString = jSONObject.optString("status", "unknown");
                if (!optString.equals(MlMarketPageBridge.this.lastStatus)) {
                    MlMarketPageBridge.this.lastStatus = optString;
                    Log.i("ML_GACHA_UI", "page observer " + optString + " " + jSONObject.optString("error", ""));
                }
                MlMarketPageBridge.this.lastVisible = jSONObject.optBoolean("visible", false);
                MlGachaPanel.nativePage(jSONObject.optBoolean("visible", false), jSONObject.optString("page_token", ""));
            }
        }

        /* renamed from: lambda$run$1$org-efootballrevival-runtimeprobe-MlMarketPageBridge$1, reason: not valid java name */
        /* synthetic */ void m231xd9762c43(final Activity activity, final long j, final long j2) {
            JSONObject jSONObject;
            try {
                jSONObject = new JSONObject(EmbeddedGateway.marketPageStatus());
            } catch (Exception e) {
                Log.w("ML_GACHA_UI", "page observer failed", e);
                jSONObject = null;
            }
            final JSONObject jSONObject2 = jSONObject;
            MlMarketPageBridge.main.post(new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlMarketPageBridge$1$$ExternalSyntheticLambda0
                @Override // java.lang.Runnable
                public final void run() {
                    MlMarketPageBridge.AnonymousClass1.this.m230xd83fd964(activity, j, jSONObject2, j2);
                }
            });
        }

        @Override // java.lang.Runnable
        public void run() {
            final Activity activity = MlMarketPageBridge.this.activity;
            if (activity == null || activity.isDestroyed()) {
                return;
            }
            MlMarketPageBridge.main.postDelayed(this, MlMarketPageBridge.this.lastVisible ? 150L : 600L);
            final long elapsedRealtime = SystemClock.elapsedRealtime();
            if (MlMarketPageBridge.this.lastReply == 0 || elapsedRealtime - MlMarketPageBridge.this.lastReply > 1000) {
                MlGachaPanel.nativePage(false, "");
            }
            if (MlMarketPageBridge.this.polling) {
                return;
            }
            MlMarketPageBridge.this.polling = true;
            final long j = MlMarketPageBridge.this.lifecycle;
            MlMarketPageBridge.worker.execute(new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlMarketPageBridge$1$$ExternalSyntheticLambda1
                @Override // java.lang.Runnable
                public final void run() {
                    MlMarketPageBridge.AnonymousClass1.this.m231xd9762c43(activity, j, elapsedRealtime);
                }
            });
        }
    }

    public static synchronized void install(Application application) {
        synchronized (MlMarketPageBridge.class) {
            if (installed) {
                return;
            }
            installed = true;
            final MlMarketPageBridge mlMarketPageBridge = new MlMarketPageBridge();
            application.registerActivityLifecycleCallbacks(mlMarketPageBridge);
            main.post(new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlMarketPageBridge$$ExternalSyntheticLambda0
                @Override // java.lang.Runnable
                public final void run() {
                    MlMarketPageBridge.lambda$install$0(MlMarketPageBridge.this);
                }
            });
        }
    }

    static /* synthetic */ void lambda$install$0(MlMarketPageBridge mlMarketPageBridge) {
        try {
            Object invoke = Class.forName("com.epicgames.ue4.GameActivity").getMethod("Get", new Class[0]).invoke(null, new Object[0]);
            if (!(invoke instanceof Activity) || ((Activity) invoke).isDestroyed() || ((Activity) invoke).isFinishing()) {
                return;
            }
            mlMarketPageBridge.onActivityResumed((Activity) invoke);
        } catch (ReflectiveOperationException e) {
            Log.w("ML_GACHA_UI", "page observer waiting for GameActivity", e);
        }
    }

    @Override // android.app.Application.ActivityLifecycleCallbacks
    public void onActivityCreated(Activity activity, Bundle bundle) {
    }

    @Override // android.app.Application.ActivityLifecycleCallbacks
    public void onActivityDestroyed(Activity activity) {
        onActivityPaused(activity);
    }

    @Override // android.app.Application.ActivityLifecycleCallbacks
    public void onActivityPaused(Activity activity) {
        if (this.activity != activity) {
            return;
        }
        this.activity = null;
        this.lifecycle++;
        this.lastReply = 0L;
        main.removeCallbacks(this.poll);
        MlGachaPanel.nativePage(false, "");
    }

    @Override // android.app.Application.ActivityLifecycleCallbacks
    public void onActivityResumed(Activity activity) {
        if (!activity.getClass().getName().equals("com.epicgames.ue4.GameActivity") || this.activity == activity) {
            return;
        }
        this.activity = activity;
        this.lifecycle++;
        this.lastReply = 0L;
        Handler handler = main;
        handler.removeCallbacks(this.poll);
        handler.post(this.poll);
    }

    @Override // android.app.Application.ActivityLifecycleCallbacks
    public void onActivitySaveInstanceState(Activity activity, Bundle bundle) {
    }

    @Override // android.app.Application.ActivityLifecycleCallbacks
    public void onActivityStarted(Activity activity) {
    }

    @Override // android.app.Application.ActivityLifecycleCallbacks
    public void onActivityStopped(Activity activity) {
        onActivityPaused(activity);
    }
}
