package org.efootballrevival.runtimeprobe;

import android.app.Activity;
import android.app.Application;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.SeekBar;
import android.widget.TextView;
import java.lang.ref.WeakReference;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.efootballrevival.runtimeprobe.CameraPanel;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
public final class CameraPanel implements Application.ActivityLifecycleCallbacks {
    private static final long ACTIVE_POLL_MS = 150;
    private static final long IDLE_POLL_MS = 600;
    private static boolean registered;
    private Activity activity;
    private LinearLayout body;
    private boolean busy;
    private long lastPageCheck;
    private long lifecycle;
    private int pendingAxis;
    private String pendingOp;
    private double pendingValue;
    private boolean pollRunning;
    private boolean resumed;
    private LinearLayout root;
    private TextView status;
    private static final Handler main = new Handler(Looper.getMainLooper());
    private static final ExecutorService worker = Executors.newSingleThreadExecutor();
    private static WeakReference<CameraPanel> current = new WeakReference<>(null);
    private static final String[] NAMES = {"缩放", "高度", "角度"};
    private String pageToken = "";
    private final SeekBar[] axes = new SeekBar[3];
    private final TextView[] labels = new TextView[3];
    private final PageSession session = new PageSession();
    private final Runnable[] delayed = new Runnable[3];
    private final Runnable poll = new AnonymousClass1();

    /* renamed from: org.efootballrevival.runtimeprobe.CameraPanel$1, reason: invalid class name */
    class AnonymousClass1 implements Runnable {
        AnonymousClass1() {
        }

        /* renamed from: lambda$run$0$org-efootballrevival-runtimeprobe-CameraPanel$1, reason: not valid java name */
        /* synthetic */ void m7lambda$run$0$orgefootballrevivalruntimeprobeCameraPanel$1(Activity activity, long j, JSONObject jSONObject, long j2) {
            CameraPanel.this.pollRunning = false;
            if (CameraPanel.this.resumed && CameraPanel.this.activity == activity && j == CameraPanel.this.lifecycle && !activity.isDestroyed()) {
                if (jSONObject == null || SystemClock.elapsedRealtime() - j2 > 450 || !activity.hasWindowFocus()) {
                    CameraPanel.this.hide();
                    return;
                }
                CameraPanel.this.lastPageCheck = SystemClock.elapsedRealtime();
                CameraPanel.this.setPageVisible(jSONObject.optBoolean("visible", false), jSONObject.optString("page_token", ""));
            }
        }

        /* renamed from: lambda$run$1$org-efootballrevival-runtimeprobe-CameraPanel$1, reason: not valid java name */
        /* synthetic */ void m8lambda$run$1$orgefootballrevivalruntimeprobeCameraPanel$1(final Activity activity, final long j, final long j2) {
            JSONObject jSONObject;
            try {
                jSONObject = new JSONObject(EmbeddedGateway.manage(activity, "camera_control", "{\"op\":\"page\"}"));
            } catch (Exception unused) {
                jSONObject = null;
            }
            final JSONObject jSONObject2 = jSONObject;
            CameraPanel.main.post(new Runnable() { // from class: org.efootballrevival.runtimeprobe.CameraPanel$1$$ExternalSyntheticLambda1
                @Override // java.lang.Runnable
                public final void run() {
                    CameraPanel.AnonymousClass1.this.m7lambda$run$0$orgefootballrevivalruntimeprobeCameraPanel$1(activity, j, jSONObject2, j2);
                }
            });
        }

        @Override // java.lang.Runnable
        public void run() {
            if (!CameraPanel.this.resumed || CameraPanel.this.activity == null) {
                return;
            }
            CameraPanel.main.postDelayed(this, (CameraPanel.this.root == null || CameraPanel.this.root.getVisibility() != 0) ? CameraPanel.IDLE_POLL_MS : CameraPanel.ACTIVE_POLL_MS);
            final long elapsedRealtime = SystemClock.elapsedRealtime();
            if (CameraPanel.this.lastPageCheck == 0 || elapsedRealtime - CameraPanel.this.lastPageCheck > 450 || !CameraPanel.this.activity.hasWindowFocus()) {
                CameraPanel.this.hide();
            }
            if (CameraPanel.this.pollRunning || !CameraPanel.this.activity.hasWindowFocus()) {
                return;
            }
            CameraPanel.this.pollRunning = true;
            final Activity activity = CameraPanel.this.activity;
            final long j = CameraPanel.this.lifecycle;
            CameraPanel.worker.execute(new Runnable() { // from class: org.efootballrevival.runtimeprobe.CameraPanel$1$$ExternalSyntheticLambda0
                @Override // java.lang.Runnable
                public final void run() {
                    CameraPanel.AnonymousClass1.this.m8lambda$run$1$orgefootballrevivalruntimeprobeCameraPanel$1(activity, j, elapsedRealtime);
                }
            });
        }
    }

    /* renamed from: org.efootballrevival.runtimeprobe.CameraPanel$2, reason: invalid class name */
    class AnonymousClass2 implements SeekBar.OnSeekBarChangeListener {
        private final Runnable apply;
        final /* synthetic */ int val$axis;

        AnonymousClass2(final int i) {
            this.val$axis = i;
            Runnable[] runnableArr = CameraPanel.this.delayed;
            Runnable runnable = new Runnable() { // from class: org.efootballrevival.runtimeprobe.CameraPanel$2$$ExternalSyntheticLambda0
                @Override // java.lang.Runnable
                public final void run() {
                    CameraPanel.AnonymousClass2.this.m9lambda$$0$orgefootballrevivalruntimeprobeCameraPanel$2(i);
                }
            };
            runnableArr[i] = runnable;
            this.apply = runnable;
        }

        /* renamed from: lambda$$0$org-efootballrevival-runtimeprobe-CameraPanel$2, reason: not valid java name */
        /* synthetic */ void m9lambda$$0$orgefootballrevivalruntimeprobeCameraPanel$2(int i) {
            CameraPanel.this.request("axis", i, r0.axes[i].getProgress() / 100.0d);
        }

        @Override // android.widget.SeekBar.OnSeekBarChangeListener
        public void onProgressChanged(SeekBar seekBar, int i, boolean z) {
            if (z) {
                CameraPanel.this.labels[this.val$axis].setText(CameraPanel.NAMES[this.val$axis] + " " + String.format(Locale.ROOT, "%.2f", Float.valueOf(i / 100.0f)));
                CameraPanel.main.removeCallbacks(this.apply);
                CameraPanel.main.postDelayed(this.apply, 60L);
            }
        }

        @Override // android.widget.SeekBar.OnSeekBarChangeListener
        public void onStartTrackingTouch(SeekBar seekBar) {
        }

        @Override // android.widget.SeekBar.OnSeekBarChangeListener
        public void onStopTrackingTouch(SeekBar seekBar) {
            CameraPanel.main.removeCallbacks(this.apply);
            CameraPanel.this.request("axis", this.val$axis, seekBar.getProgress() / 100.0d);
        }
    }

    static final class PageSession {
        private volatile long generation;
        private volatile boolean resumed;
        private volatile boolean visible;

        PageSession() {
        }

        synchronized boolean accepts(long j) {
            boolean z;
            if (this.visible && j >= 0) {
                z = j == this.generation;
            }
            return z;
        }

        synchronized void page(boolean z) {
            this.visible = this.resumed && z;
            this.generation++;
        }

        synchronized void pause() {
            this.resumed = false;
            this.visible = false;
            this.generation++;
        }

        synchronized void resume() {
            this.resumed = true;
            this.visible = false;
            this.generation++;
        }

        synchronized long token() {
            return this.visible ? this.generation : -1L;
        }
    }

    private void attach(Activity activity) {
        CameraPanel cameraPanel = current.get();
        if (cameraPanel == null || cameraPanel.activity != activity) {
            if (cameraPanel != null) {
                cameraPanel.detach();
            }
            this.activity = activity;
            current = new WeakReference<>(this);
            LinearLayout linearLayout = new LinearLayout(activity);
            this.root = linearLayout;
            linearLayout.setOrientation(1);
            this.root.setVisibility(8);
            LinearLayout linearLayout2 = new LinearLayout(activity);
            this.body = linearLayout2;
            linearLayout2.setOrientation(1);
            this.body.setPadding(dp(8), dp(6), dp(8), dp(6));
            this.body.setBackgroundColor(-299686099);
            ScrollView scrollView = new ScrollView(activity);
            scrollView.addView(this.body);
            this.root.addView(scrollView, new LinearLayout.LayoutParams(Math.min(dp(260), activity.getResources().getDisplayMetrics().widthPixels - dp(16)), Math.max(dp(96), Math.min(dp(340), activity.getResources().getDisplayMetrics().heightPixels - dp(64)))));
            TextView label = label("镜头");
            this.status = label;
            this.body.addView(label);
            for (int i = 0; i < 3; i++) {
                this.labels[i] = label(NAMES[i]);
                this.body.addView(this.labels[i]);
                this.axes[i] = new SeekBar(activity);
                this.axes[i].setMax(300);
                this.body.addView(this.axes[i]);
                this.axes[i].setOnSeekBarChangeListener(new AnonymousClass2(i));
            }
            Button button = new Button(activity);
            button.setText("恢复原生镜头");
            this.body.addView(button);
            button.setOnClickListener(new View.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.CameraPanel$$ExternalSyntheticLambda1
                @Override // android.view.View.OnClickListener
                public final void onClick(View view) {
                    CameraPanel.this.m3lambda$attach$2$orgefootballrevivalruntimeprobeCameraPanel(view);
                }
            });
            activity.addContentView(this.root, new FrameLayout.LayoutParams(-2, -2, 53));
        }
    }

    private void detach() {
        stop();
        LinearLayout linearLayout = this.root;
        if (linearLayout != null && (linearLayout.getParent() instanceof ViewGroup)) {
            ((ViewGroup) this.root.getParent()).removeView(this.root);
        }
        this.root = null;
        this.activity = null;
    }

    private int dp(int i) {
        return Math.round(i * this.activity.getResources().getDisplayMetrics().density);
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void hide() {
        this.session.page(false);
        this.pageToken = "";
        this.pendingOp = null;
        for (Runnable runnable : this.delayed) {
            if (runnable != null) {
                main.removeCallbacks(runnable);
            }
        }
        LinearLayout linearLayout = this.root;
        if (linearLayout != null) {
            linearLayout.setVisibility(8);
        }
    }

    public static synchronized void install(Application application) {
        synchronized (CameraPanel.class) {
            if (registered) {
                return;
            }
            final CameraPanel cameraPanel = new CameraPanel();
            application.registerActivityLifecycleCallbacks(cameraPanel);
            registered = true;
            main.post(new Runnable() { // from class: org.efootballrevival.runtimeprobe.CameraPanel$$ExternalSyntheticLambda5
                @Override // java.lang.Runnable
                public final void run() {
                    CameraPanel.lambda$install$1(CameraPanel.this);
                }
            });
        }
    }

    private TextView label(String str) {
        TextView textView = new TextView(this.activity);
        textView.setText(str);
        textView.setTextSize(13.0f);
        textView.setTextColor(-1);
        textView.setPadding(dp(6), dp(4), dp(6), dp(4));
        return textView;
    }

    static /* synthetic */ void lambda$install$1(CameraPanel cameraPanel) {
        try {
            Object invoke = Class.forName("com.epicgames.ue4.GameActivity").getMethod("Get", new Class[0]).invoke(null, new Object[0]);
            if ((invoke instanceof Activity) && !((Activity) invoke).isDestroyed() && ((Activity) invoke).hasWindowFocus()) {
                cameraPanel.onActivityResumed((Activity) invoke);
            }
        } catch (ReflectiveOperationException unused) {
        }
    }

    static /* synthetic */ void lambda$setNativeCameraPageVisible$0(Activity activity, boolean z) {
        CameraPanel cameraPanel = current.get();
        if (cameraPanel == null || cameraPanel.activity != activity || activity.isDestroyed()) {
            return;
        }
        cameraPanel.setPageVisible(z, "native");
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void request(final String str, final int i, final double d) {
        Activity activity;
        final long j = this.session.token();
        if (j < 0 || (activity = this.activity) == null || activity.isDestroyed()) {
            return;
        }
        if (this.busy) {
            if (str.equals("status")) {
                return;
            }
            this.pendingOp = str;
            this.pendingAxis = i;
            this.pendingValue = d;
            return;
        }
        this.busy = true;
        this.status.setText("处理中");
        final Activity activity2 = this.activity;
        final String str2 = this.pageToken;
        worker.execute(new Runnable() { // from class: org.efootballrevival.runtimeprobe.CameraPanel$$ExternalSyntheticLambda0
            @Override // java.lang.Runnable
            public final void run() {
                CameraPanel.this.m6lambda$request$5$orgefootballrevivalruntimeprobeCameraPanel(j, str, str2, i, d, activity2);
            }
        });
    }

    public static void setNativeCameraPageVisible(final Activity activity, final boolean z) {
        main.post(new Runnable() { // from class: org.efootballrevival.runtimeprobe.CameraPanel$$ExternalSyntheticLambda4
            @Override // java.lang.Runnable
            public final void run() {
                CameraPanel.lambda$setNativeCameraPageVisible$0(activity, z);
            }
        });
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void setPageVisible(boolean z, String str) {
        if (z && this.resumed && this.session.token() >= 0 && this.pageToken.equals(str)) {
            return;
        }
        if (z || this.session.token() >= 0) {
            hide();
            if (z && this.resumed && !str.isEmpty()) {
                this.pageToken = str;
                this.session.page(true);
                this.root.setVisibility(0);
                request("status", -1, 0.0d);
            }
        }
    }

    private void stop() {
        this.resumed = false;
        this.lifecycle++;
        this.lastPageCheck = 0L;
        main.removeCallbacks(this.poll);
        hide();
        this.session.pause();
    }

    /* renamed from: lambda$attach$2$org-efootballrevival-runtimeprobe-CameraPanel, reason: not valid java name */
    /* synthetic */ void m3lambda$attach$2$orgefootballrevivalruntimeprobeCameraPanel(View view) {
        request("reset", -1, 0.0d);
    }

    /* renamed from: lambda$request$3$org-efootballrevival-runtimeprobe-CameraPanel, reason: not valid java name */
    /* synthetic */ void m4lambda$request$3$orgefootballrevivalruntimeprobeCameraPanel() {
        this.busy = false;
        if (this.session.token() >= 0) {
            request("status", -1, 0.0d);
        }
    }

    /* renamed from: lambda$request$4$org-efootballrevival-runtimeprobe-CameraPanel, reason: not valid java name */
    /* synthetic */ void m5lambda$request$4$orgefootballrevivalruntimeprobeCameraPanel(Activity activity, long j, JSONObject jSONObject, String str) {
        this.busy = false;
        if (activity.isDestroyed() || this.activity != activity) {
            return;
        }
        if (!this.session.accepts(j)) {
            if (this.session.token() >= 0) {
                request("status", -1, 0.0d);
                return;
            }
            return;
        }
        if (jSONObject == null) {
            this.status.setText("镜头未启用：" + str);
            this.pendingOp = null;
            return;
        }
        try {
            JSONArray jSONArray = jSONObject.getJSONArray("values");
            for (int i = 0; i < 3; i++) {
                boolean isNull = jSONArray.isNull(i);
                this.axes[i].setProgress(isNull ? 0 : (int) Math.round(jSONArray.getDouble(i) * 100.0d));
                TextView textView = this.labels[i];
                StringBuilder sb = new StringBuilder();
                sb.append(NAMES[i]);
                sb.append(isNull ? " · 原生" : " " + String.format(Locale.ROOT, "%.2f", Double.valueOf(jSONArray.getDouble(i))));
                textView.setText(sb.toString());
            }
            this.status.setText("镜头微调");
        } catch (JSONException unused) {
            this.status.setText("镜头数据读取失败");
        }
        String str2 = this.pendingOp;
        if (str2 != null) {
            int i2 = this.pendingAxis;
            double d = this.pendingValue;
            this.pendingOp = null;
            request(str2, i2, d);
        }
    }

    /* renamed from: lambda$request$5$org-efootballrevival-runtimeprobe-CameraPanel, reason: not valid java name */
    /* synthetic */ void m6lambda$request$5$orgefootballrevivalruntimeprobeCameraPanel(final long j, String str, String str2, int i, double d, final Activity activity) {
        String message;
        JSONObject jSONObject;
        try {
        } catch (Exception e) {
            e = e;
        }
        try {
        } catch (Exception e2) {
            e = e2;
            message = e.getMessage();
            jSONObject = null;
            final JSONObject jSONObject2 = jSONObject;
            final String str3 = message;
            main.post(new Runnable() { // from class: org.efootballrevival.runtimeprobe.CameraPanel$$ExternalSyntheticLambda3
                @Override // java.lang.Runnable
                public final void run() {
                    CameraPanel.this.m5lambda$request$4$orgefootballrevivalruntimeprobeCameraPanel(activity, j, jSONObject2, str3);
                }
            });
        }
        if (!this.session.accepts(j)) {
            main.post(new Runnable() { // from class: org.efootballrevival.runtimeprobe.CameraPanel$$ExternalSyntheticLambda2
                @Override // java.lang.Runnable
                public final void run() {
                    CameraPanel.this.m4lambda$request$3$orgefootballrevivalruntimeprobeCameraPanel();
                }
            });
            return;
        }
        JSONObject jSONObject3 = new JSONObject();
        jSONObject3.put("op", str);
        jSONObject3.put("page_token", str2);
        if (str.equals("axis")) {
            jSONObject3.put("axis", i);
            jSONObject3.put("value", d);
        }
        if (str.equals("type")) {
            jSONObject3.put("value", (int) d);
        }
        try {
            jSONObject = new JSONObject(EmbeddedGateway.manage(activity, "camera_control", jSONObject3.toString()));
            message = null;
        } catch (Exception e3) {
            e = e3;
            message = e.getMessage();
            jSONObject = null;
            final JSONObject jSONObject22 = jSONObject;
            final String str32 = message;
            main.post(new Runnable() { // from class: org.efootballrevival.runtimeprobe.CameraPanel$$ExternalSyntheticLambda3
                @Override // java.lang.Runnable
                public final void run() {
                    CameraPanel.this.m5lambda$request$4$orgefootballrevivalruntimeprobeCameraPanel(activity, j, jSONObject22, str32);
                }
            });
        }
        final JSONObject jSONObject222 = jSONObject;
        final String str322 = message;
        main.post(new Runnable() { // from class: org.efootballrevival.runtimeprobe.CameraPanel$$ExternalSyntheticLambda3
            @Override // java.lang.Runnable
            public final void run() {
                CameraPanel.this.m5lambda$request$4$orgefootballrevivalruntimeprobeCameraPanel(activity, j, jSONObject222, str322);
            }
        });
    }

    @Override // android.app.Application.ActivityLifecycleCallbacks
    public void onActivityCreated(Activity activity, Bundle bundle) {
    }

    @Override // android.app.Application.ActivityLifecycleCallbacks
    public void onActivityDestroyed(Activity activity) {
        if (activity == this.activity) {
            detach();
            if (current.get() == this) {
                current.clear();
            }
        }
    }

    @Override // android.app.Application.ActivityLifecycleCallbacks
    public void onActivityPaused(Activity activity) {
        if (activity == this.activity) {
            stop();
        }
    }

    @Override // android.app.Application.ActivityLifecycleCallbacks
    public void onActivityResumed(Activity activity) {
        if (activity.getClass().getName().equals("com.epicgames.ue4.GameActivity")) {
            if (this.resumed && this.activity == activity) {
                return;
            }
            attach(activity);
            hide();
            this.session.resume();
            this.resumed = true;
            this.lifecycle++;
            this.lastPageCheck = 0L;
            Handler handler = main;
            handler.removeCallbacks(this.poll);
            handler.post(this.poll);
        }
    }

    @Override // android.app.Application.ActivityLifecycleCallbacks
    public void onActivitySaveInstanceState(Activity activity, Bundle bundle) {
    }

    @Override // android.app.Application.ActivityLifecycleCallbacks
    public void onActivityStarted(Activity activity) {
    }

    @Override // android.app.Application.ActivityLifecycleCallbacks
    public void onActivityStopped(Activity activity) {
        if (activity == this.activity) {
            stop();
        }
    }
}
