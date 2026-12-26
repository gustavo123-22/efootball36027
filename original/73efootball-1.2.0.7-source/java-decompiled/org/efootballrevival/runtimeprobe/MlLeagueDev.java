package org.efootballrevival.runtimeprobe;

import android.app.Activity;
import android.app.Application;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
public final class MlLeagueDev implements Application.ActivityLifecycleCallbacks {
    private static final String FLAG = "iml-open.flag";
    private static final String FOLDER = "embedded-gateway/outputs/efootball";
    private static final long POLL_MS = 1000;
    private static final String RESULT = "iml-open.result";
    private static final String TAG = "ML_LEAGUE_DEV";
    private static boolean installed;
    private static final Handler main = new Handler(Looper.getMainLooper());
    private Activity activity;
    private final Runnable poll = new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlLeagueDev.1
        @Override // java.lang.Runnable
        public void run() {
            String str;
            String str2;
            Activity activity = MlLeagueDev.this.activity;
            if (activity == null || activity.isDestroyed()) {
                return;
            }
            MlLeagueDev.main.postDelayed(this, MlLeagueDev.POLL_MS);
            File file = new File(activity.getFilesDir(), MlLeagueDev.FOLDER);
            File file2 = new File(file, MlLeagueDev.FLAG);
            if (file2.isFile()) {
                try {
                    byte[] bArr = new byte[(int) Math.min(64L, Math.max(0L, file2.length()))];
                    FileInputStream fileInputStream = new FileInputStream(file2);
                    try {
                        int read = fileInputStream.read(bArr);
                        str = read > 0 ? new String(bArr, 0, read, StandardCharsets.UTF_8).trim() : "show";
                        try {
                            fileInputStream.close();
                        } catch (Exception unused) {
                        }
                    } finally {
                    }
                } catch (Exception unused2) {
                    str = "show";
                }
                if (!file2.delete()) {
                    Log.w(MlLeagueDev.TAG, "flag could not be deleted");
                }
                try {
                    if ("hide".equals(str.isEmpty() ? "show" : str)) {
                        MlLeaguePanel.hideActive();
                        str2 = "hidden";
                    } else {
                        MlLeaguePanel.show(activity);
                        str2 = "shown";
                    }
                } catch (RuntimeException e) {
                    Log.e(MlLeagueDev.TAG, "trigger failed", e);
                    str2 = "error: " + e.getClass().getSimpleName() + ": " + e.getMessage();
                }
                try {
                    FileOutputStream fileOutputStream = new FileOutputStream(new File(file, MlLeagueDev.RESULT));
                    try {
                        fileOutputStream.write(str2.getBytes(StandardCharsets.UTF_8));
                        fileOutputStream.close();
                    } finally {
                    }
                } catch (Exception e2) {
                    Log.w(MlLeagueDev.TAG, "result not written", e2);
                }
            }
        }
    };

    public static synchronized void install(Application application) {
        synchronized (MlLeagueDev.class) {
            if (installed) {
                return;
            }
            installed = true;
            try {
                MlEntryButton.install(application);
            } catch (RuntimeException e) {
                Log.e(TAG, "entry button registration failed", e);
            }
            final MlLeagueDev mlLeagueDev = new MlLeagueDev();
            application.registerActivityLifecycleCallbacks(mlLeagueDev);
            main.post(new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlLeagueDev$$ExternalSyntheticLambda0
                @Override // java.lang.Runnable
                public final void run() {
                    MlLeagueDev.lambda$install$0(MlLeagueDev.this);
                }
            });
        }
    }

    static /* synthetic */ void lambda$install$0(MlLeagueDev mlLeagueDev) {
        try {
            Object invoke = Class.forName("com.epicgames.ue4.GameActivity").getMethod("Get", new Class[0]).invoke(null, new Object[0]);
            if (!(invoke instanceof Activity) || ((Activity) invoke).isDestroyed() || ((Activity) invoke).isFinishing()) {
                return;
            }
            mlLeagueDev.onActivityResumed((Activity) invoke);
        } catch (ReflectiveOperationException unused) {
            Log.i(TAG, "waiting for GameActivity");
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
        if (this.activity == activity) {
            this.activity = null;
            main.removeCallbacks(this.poll);
        }
    }

    @Override // android.app.Application.ActivityLifecycleCallbacks
    public void onActivityResumed(Activity activity) {
        if (!activity.getClass().getName().equals("com.epicgames.ue4.GameActivity") || this.activity == activity) {
            return;
        }
        this.activity = activity;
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
