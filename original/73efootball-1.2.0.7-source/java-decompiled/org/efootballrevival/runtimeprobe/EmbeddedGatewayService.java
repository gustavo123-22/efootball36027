package org.efootballrevival.runtimeprobe;

import android.app.Service;
import android.content.Intent;
import android.os.IBinder;
import android.util.Log;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
public final class EmbeddedGatewayService extends Service {
    private static final String TAG = "EFOOTBALL_GATEWAY";

    /* renamed from: lambda$onCreate$0$org-efootballrevival-runtimeprobe-EmbeddedGatewayService, reason: not valid java name */
    /* synthetic */ void m50x20ab5375() {
        try {
            EmbeddedGateway.ensureStarted(getApplicationContext());
        } catch (Throwable th) {
            Log.e(TAG, "embedded gateway startup failed", th);
        }
    }

    @Override // android.app.Service
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override // android.app.Service
    public void onCreate() {
        super.onCreate();
        new Thread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.EmbeddedGatewayService$$ExternalSyntheticLambda0
            @Override // java.lang.Runnable
            public final void run() {
                EmbeddedGatewayService.this.m50x20ab5375();
            }
        }, "gateway-service").start();
    }

    @Override // android.app.Service
    public int onStartCommand(Intent intent, int i, int i2) {
        return 1;
    }
}
