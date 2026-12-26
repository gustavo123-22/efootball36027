package org.efootballrevival.runtimeprobe;

import java.io.Closeable;
import java.net.HttpURLConnection;

/* compiled from: D8$$SyntheticClass */
/* loaded from: /workspace/73efootball/dex/classes5.dex */
public final /* synthetic */ class OnlineChannel$Http$$ExternalSyntheticLambda0 implements Closeable {
    public final /* synthetic */ HttpURLConnection f$0;

    public /* synthetic */ OnlineChannel$Http$$ExternalSyntheticLambda0(HttpURLConnection httpURLConnection) {
        this.f$0 = httpURLConnection;
    }

    @Override // java.io.Closeable, java.lang.AutoCloseable
    public final void close() {
        this.f$0.disconnect();
    }
}
