package org.efootballrevival.runtimeprobe;

import android.app.Instrumentation;
import android.os.Bundle;
import android.util.Log;
import com.chaquo.python.PyObject;
import com.chaquo.python.Python;
import com.chaquo.python.android.AndroidPlatform;
import java.io.File;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
public final class ProbeInstrumentation extends Instrumentation {
    @Override // android.app.Instrumentation
    public void onCreate(Bundle bundle) {
        super.onCreate(bundle);
        start();
    }

    @Override // android.app.Instrumentation
    public void onStart() {
        Bundle bundle = new Bundle();
        try {
            if (!Python.isStarted()) {
                Python.start(new AndroidPlatform(getTargetContext().getApplicationContext()));
            }
            Python python = Python.getInstance();
            PyObject module = python.getModule("runtime_probe");
            byte[] bArr = (byte[]) module.callAttr("make_request", new Object[0]).toJava(byte[].class);
            String absolutePath = new File(getTargetContext().getFilesDir(), "probe-only").getAbsolutePath();
            bundle.putString("codec", module.callAttr("verify_response", (byte[]) module.callAttr("handle_request", absolutePath, bArr).toJava(byte[].class)).toString());
            bundle.putString("storage_privacy", python.getModule("device_checks").callAttr("run", absolutePath).toString());
            bundle.putString("https", LoopbackProbe.exercise(getTargetContext()));
            bundle.putString("result", "PASS");
            finish(-1, bundle);
        } catch (Throwable th) {
            bundle.putString("result", "FAIL");
            bundle.putString("error", Log.getStackTraceString(th));
            finish(0, bundle);
        }
    }
}
