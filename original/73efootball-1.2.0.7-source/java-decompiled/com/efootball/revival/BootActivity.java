package com.efootball.revival;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import fi.iki.elonen.NanoHTTPD;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import org.efootballrevival.runtimeprobe.EmbeddedGatewayService;

/* loaded from: /workspace/73efootball/dex/classes4.dex */
public final class BootActivity extends Activity {
    private void copyDescriptor(File file) throws Exception {
        File parentFile = file.getParentFile();
        if (!parentFile.exists() && !parentFile.mkdirs()) {
            throw new IllegalStateException("mkdir");
        }
        InputStream open = getAssets().open("UE4Game/PesMobile/PesMobile.uproject");
        try {
            FileOutputStream fileOutputStream = new FileOutputStream(file);
            try {
                byte[] bArr = new byte[NanoHTTPD.HTTPSession.BUFSIZE];
                while (true) {
                    int read = open.read(bArr);
                    if (read < 0) {
                        break;
                    } else {
                        fileOutputStream.write(bArr, 0, read);
                    }
                }
                fileOutputStream.close();
                if (open != null) {
                    open.close();
                }
            } finally {
            }
        } catch (Throwable th) {
            if (open != null) {
                try {
                    open.close();
                } catch (Throwable th2) {
                    th.addSuppressed(th2);
                }
            }
            throw th;
        }
    }

    @Override // android.app.Activity
    public void onCreate(Bundle bundle) {
        super.onCreate(bundle);
        try {
            try {
                copyDescriptor(new File(getFilesDir(), "UE4Game/PesMobile/PesMobile.uproject"));
                File externalFilesDir = getExternalFilesDir(null);
                if (externalFilesDir != null) {
                    copyDescriptor(new File(externalFilesDir, "UE4Game/PesMobile/PesMobile.uproject"));
                }
                startService(new Intent(this, (Class<?>) EmbeddedGatewayService.class));
                startActivity(new Intent(this, Class.forName("com.epicgames.ue4.SplashActivity")));
            } catch (Exception e) {
                throw new RuntimeException(e);
            }
        } finally {
            finish();
        }
    }
}
