package org.efootballrevival.runtimeprobe;

import android.app.Activity;
import android.app.Application;
import android.app.Dialog;
import android.graphics.Typeface;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.SpannableString;
import android.text.style.ForegroundColorSpan;
import android.util.Log;
import android.util.TypedValue;
import android.view.MotionEvent;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.widget.LinearLayout;
import android.widget.TextView;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
public final class MlEntryButton implements Application.ActivityLifecycleCallbacks {
    private static final int GONE_AFTER_MISSES = 2;
    private static final int MARGIN_BOTTOM_DP = 24;
    private static final int MARGIN_RIGHT_DP = 28;
    private static final long POLL_MS = 700;
    private static final String TAG = "ML_ENTRY";
    private static boolean installed;
    private static final Handler main = new Handler(Looper.getMainLooper());
    private Activity activity;
    private Dialog dialog;
    private boolean errorLogged;
    private String lastWhy = "";
    private int misses;
    private Thread poller;

    /* JADX INFO: Access modifiers changed from: private */
    /* renamed from: apply, reason: merged with bridge method [inline-methods] */
    public void m189lambda$poll$3$orgefootballrevivalruntimeprobeMlEntryButton(Activity activity, boolean z) {
        if (this.activity != activity || activity.isDestroyed() || activity.isFinishing()) {
            hide();
            return;
        }
        if (z) {
            this.misses = 0;
            show(activity);
            return;
        }
        int i = this.misses + 1;
        this.misses = i;
        if (i >= GONE_AFTER_MISSES || MlLeaguePanel.isShowing()) {
            hide();
        }
    }

    private int dp(Activity activity, float f) {
        return Math.round(TypedValue.applyDimension(1, f, activity.getResources().getDisplayMetrics()));
    }

    private void hide() {
        this.misses = 0;
        final Dialog dialog = this.dialog;
        this.dialog = null;
        if (dialog == null) {
            return;
        }
        Runnable runnable = new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlEntryButton$$ExternalSyntheticLambda2
            @Override // java.lang.Runnable
            public final void run() {
                MlEntryButton.lambda$hide$6(dialog);
            }
        };
        if (Looper.myLooper() == Looper.getMainLooper()) {
            runnable.run();
        } else {
            main.post(runnable);
        }
    }

    public static synchronized void install(Application application) {
        synchronized (MlEntryButton.class) {
            if (installed) {
                return;
            }
            installed = true;
            final MlEntryButton mlEntryButton = new MlEntryButton();
            application.registerActivityLifecycleCallbacks(mlEntryButton);
            main.post(new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlEntryButton$$ExternalSyntheticLambda3
                @Override // java.lang.Runnable
                public final void run() {
                    MlEntryButton.lambda$install$0(MlEntryButton.this);
                }
            });
        }
    }

    static /* synthetic */ void lambda$hide$6(Dialog dialog) {
        try {
            if (dialog.isShowing()) {
                dialog.dismiss();
            }
        } catch (RuntimeException unused) {
        }
    }

    static /* synthetic */ void lambda$install$0(MlEntryButton mlEntryButton) {
        try {
            Object invoke = Class.forName("com.epicgames.ue4.GameActivity").getMethod("Get", new Class[0]).invoke(null, new Object[0]);
            if (!(invoke instanceof Activity) || ((Activity) invoke).isDestroyed() || ((Activity) invoke).isFinishing()) {
                return;
            }
            mlEntryButton.onActivityResumed((Activity) invoke);
        } catch (ReflectiveOperationException unused) {
            Log.i(TAG, "waiting for GameActivity");
        }
    }

    static /* synthetic */ boolean lambda$show$4(View view, MotionEvent motionEvent) {
        if (motionEvent.getAction() == 0) {
            view.setAlpha(0.65f);
            return false;
        }
        if (motionEvent.getAction() != 1 && motionEvent.getAction() != 3) {
            return false;
        }
        view.setAlpha(1.0f);
        return false;
    }

    /* JADX INFO: Access modifiers changed from: private */
    /* renamed from: openPostMatch, reason: merged with bridge method [inline-methods] */
    public void m188lambda$poll$2$orgefootballrevivalruntimeprobeMlEntryButton(Activity activity, int i) {
        if (this.activity != activity || activity.isDestroyed() || activity.isFinishing() || MlLeaguePanel.busy()) {
            return;
        }
        hide();
        try {
            MlLeaguePanel.showPostMatch(activity, i);
        } catch (RuntimeException e) {
            Log.e(TAG, "post-match panel failed to open", e);
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    /* JADX WARN: Removed duplicated region for block: B:16:0x0098  */
    /* JADX WARN: Removed duplicated region for block: B:23:0x00de  */
    /* renamed from: poll, reason: merged with bridge method [inline-methods] */
    /*
        Code decompiled incorrectly, please refer to instructions dump.
        To view partially-correct add '--show-bad-code' argument
    */
    public void m187xdd29d8c0(final android.app.Activity r11) {
        /*
            Method dump skipped, instructions count: 279
            To view this dump add '--comments-level debug' option
        */
        throw new UnsupportedOperationException("Method not decompiled: org.efootballrevival.runtimeprobe.MlEntryButton.m187xdd29d8c0(android.app.Activity):void");
    }

    private void show(final Activity activity) {
        Dialog dialog = this.dialog;
        if (dialog == null || !dialog.isShowing()) {
            LinearLayout linearLayout = new LinearLayout(activity);
            linearLayout.setOrientation(1);
            linearLayout.setGravity(1);
            linearLayout.setPadding(dp(activity, 18.0f), dp(activity, 9.0f), dp(activity, 18.0f), dp(activity, 9.0f));
            GradientDrawable gradientDrawable = new GradientDrawable();
            gradientDrawable.setColor(-435154410);
            gradientDrawable.setCornerRadius(dp(activity, 10.0f));
            gradientDrawable.setStroke(dp(activity, 1.0f), -4602925);
            linearLayout.setBackground(gradientDrawable);
            TextView textView = new TextView(activity);
            SpannableString spannableString = new SpannableString("73efootball");
            spannableString.setSpan(new ForegroundColorSpan(-1895633), 0, GONE_AFTER_MISSES, 33);
            textView.setText(spannableString);
            textView.setTextColor(-1);
            textView.setTextSize(GONE_AFTER_MISSES, 16.0f);
            textView.setTypeface(Typeface.DEFAULT_BOLD);
            textView.setLetterSpacing(0.03f);
            linearLayout.addView(textView);
            linearLayout.setOnTouchListener(new View.OnTouchListener() { // from class: org.efootballrevival.runtimeprobe.MlEntryButton$$ExternalSyntheticLambda5
                @Override // android.view.View.OnTouchListener
                public final boolean onTouch(View view, MotionEvent motionEvent) {
                    return MlEntryButton.lambda$show$4(view, motionEvent);
                }
            });
            linearLayout.setOnClickListener(new View.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.MlEntryButton$$ExternalSyntheticLambda6
                @Override // android.view.View.OnClickListener
                public final void onClick(View view) {
                    MlEntryButton.this.m190lambda$show$5$orgefootballrevivalruntimeprobeMlEntryButton(activity, view);
                }
            });
            Dialog dialog2 = new Dialog(activity, android.R.style.Theme.Translucent.NoTitleBar);
            dialog2.setContentView(linearLayout);
            dialog2.setCancelable(false);
            Window window = dialog2.getWindow();
            if (window == null) {
                return;
            }
            window.setBackgroundDrawable(new ColorDrawable(0));
            window.clearFlags(GONE_AFTER_MISSES);
            window.addFlags(296);
            window.setLayout(-2, -2);
            window.setGravity(8388693);
            WindowManager.LayoutParams attributes = window.getAttributes();
            attributes.x = dp(activity, 28.0f);
            attributes.y = dp(activity, 24.0f);
            window.setAttributes(attributes);
            try {
                dialog2.show();
                this.dialog = dialog2;
            } catch (RuntimeException e) {
                Log.w(TAG, "button not shown", e);
            }
        }
    }

    private void stop() {
        this.activity = null;
        this.poller = null;
        hide();
    }

    /* renamed from: lambda$show$5$org-efootballrevival-runtimeprobe-MlEntryButton, reason: not valid java name */
    /* synthetic */ void m190lambda$show$5$orgefootballrevivalruntimeprobeMlEntryButton(Activity activity, View view) {
        hide();
        try {
            MlLeaguePanel.show(activity);
        } catch (RuntimeException e) {
            Log.e(TAG, "panel failed to open", e);
        }
    }

    @Override // android.app.Application.ActivityLifecycleCallbacks
    public void onActivityCreated(Activity activity, Bundle bundle) {
    }

    @Override // android.app.Application.ActivityLifecycleCallbacks
    public void onActivityDestroyed(Activity activity) {
        if (this.activity == activity) {
            stop();
        }
    }

    @Override // android.app.Application.ActivityLifecycleCallbacks
    public void onActivityPaused(Activity activity) {
        if (this.activity == activity) {
            stop();
        }
    }

    @Override // android.app.Application.ActivityLifecycleCallbacks
    public void onActivityResumed(final Activity activity) {
        if (!activity.getClass().getName().equals("com.epicgames.ue4.GameActivity") || this.activity == activity) {
            return;
        }
        stop();
        this.activity = activity;
        Thread thread = new Thread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlEntryButton$$ExternalSyntheticLambda4
            @Override // java.lang.Runnable
            public final void run() {
                MlEntryButton.this.m187xdd29d8c0(activity);
            }
        }, "ml-entry-poll");
        thread.setDaemon(true);
        this.poller = thread;
        thread.start();
    }

    @Override // android.app.Application.ActivityLifecycleCallbacks
    public void onActivitySaveInstanceState(Activity activity, Bundle bundle) {
    }

    @Override // android.app.Application.ActivityLifecycleCallbacks
    public void onActivityStarted(Activity activity) {
    }

    @Override // android.app.Application.ActivityLifecycleCallbacks
    public void onActivityStopped(Activity activity) {
        if (this.activity == activity) {
            stop();
        }
    }
}
