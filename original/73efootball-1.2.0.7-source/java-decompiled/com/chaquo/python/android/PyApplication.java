package com.chaquo.python.android;

import android.app.Application;
import com.chaquo.python.Python;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
public class PyApplication extends Application {
    @Override // android.app.Application
    public void onCreate() {
        super.onCreate();
        Python.start(new AndroidPlatform(this));
    }
}
