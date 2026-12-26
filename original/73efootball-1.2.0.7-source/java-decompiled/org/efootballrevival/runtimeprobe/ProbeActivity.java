package org.efootballrevival.runtimeprobe;

import android.app.Activity;
import android.os.Bundle;
import android.util.Log;
import android.widget.TextView;
import com.chaquo.python.PyObject;
import com.chaquo.python.Python;
import com.chaquo.python.android.AndroidPlatform;
import java.io.File;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
public final class ProbeActivity extends Activity {
    private TextView output;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();

    /* renamed from: lambda$onCreate$0$org-efootballrevival-runtimeprobe-ProbeActivity, reason: not valid java name */
    /* synthetic */ void m242x45d97b25(String str) {
        this.output.setText(str);
    }

    /* renamed from: lambda$onCreate$1$org-efootballrevival-runtimeprobe-ProbeActivity, reason: not valid java name */
    /* synthetic */ void m243x45631526(Exception exc) {
        this.output.setText("FAILED\n" + Log.getStackTraceString(exc));
    }

    /* renamed from: lambda$onCreate$2$org-efootballrevival-runtimeprobe-ProbeActivity, reason: not valid java name */
    /* synthetic */ void m244x44ecaf27() {
        try {
            if (!Python.isStarted()) {
                Python.start(new AndroidPlatform(getApplicationContext()));
            }
            PyObject module = Python.getInstance().getModule("runtime_probe");
            final String pyObject = module.callAttr("verify_response", (byte[]) module.callAttr("handle_request", new File(getFilesDir(), "probe-only").getAbsolutePath(), (byte[]) module.callAttr("make_request", new Object[0]).toJava(byte[].class)).toJava(byte[].class)).toString();
            Log.i("OFFLINE_PROBE_RESULT", pyObject);
            runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.ProbeActivity$$ExternalSyntheticLambda0
                @Override // java.lang.Runnable
                public final void run() {
                    ProbeActivity.this.m242x45d97b25(pyObject);
                }
            });
        } catch (Exception e) {
            Log.e("OFFLINE_PROBE_RESULT", "FAILED", e);
            runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.ProbeActivity$$ExternalSyntheticLambda1
                @Override // java.lang.Runnable
                public final void run() {
                    ProbeActivity.this.m243x45631526(e);
                }
            });
        }
    }

    @Override // android.app.Activity
    public void onCreate(Bundle bundle) {
        super.onCreate(bundle);
        TextView textView = new TextView(this);
        this.output = textView;
        textView.setTextSize(16.0f);
        this.output.setPadding(24, 32, 24, 24);
        this.output.setText("Starting embedded Python probe...\nNo game data is accessed.");
        setContentView(this.output);
        this.worker.execute(new Runnable() { // from class: org.efootballrevival.runtimeprobe.ProbeActivity$$ExternalSyntheticLambda2
            @Override // java.lang.Runnable
            public final void run() {
                ProbeActivity.this.m244x44ecaf27();
            }
        });
    }

    @Override // android.app.Activity
    public void onDestroy() {
        this.worker.shutdown();
        super.onDestroy();
    }
}
