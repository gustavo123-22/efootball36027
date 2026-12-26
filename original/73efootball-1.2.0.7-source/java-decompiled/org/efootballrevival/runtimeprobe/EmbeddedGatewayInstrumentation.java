package org.efootballrevival.runtimeprobe;

import android.app.Instrumentation;
import android.os.Bundle;
import android.util.Log;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
public final class EmbeddedGatewayInstrumentation extends Instrumentation {
    private boolean checkDocuments;

    @Override // android.app.Instrumentation
    public void onCreate(Bundle bundle) {
        super.onCreate(bundle);
        this.checkDocuments = bundle != null && "true".equals(bundle.getString("documents"));
        start();
    }

    @Override // android.app.Instrumentation
    public void onStart() {
        Bundle bundle = new Bundle();
        try {
            if (this.checkDocuments) {
                bundle.putString("documents", DocumentProviderChecks.exercise(getTargetContext()));
            }
            bundle.putString("gateway", EmbeddedGateway.exercise(getTargetContext()));
            bundle.putString("result", "PASS");
            finish(-1, bundle);
        } catch (Throwable th) {
            bundle.putString("result", "FAIL");
            bundle.putString("error", Log.getStackTraceString(th));
            finish(0, bundle);
        }
    }
}
