package org.efootballrevival.runtimeprobe;

import android.app.Activity;
import android.app.Instrumentation;
import android.os.SystemClock;
import android.util.Log;
import android.view.MotionEvent;
import android.view.View;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import org.json.JSONArray;
import org.json.JSONObject;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
final class MlNav {
    private static final String TAG = "ML_LEAGUE_NAV";

    private MlNav() {
    }

    private static float[] configured(Activity activity) throws Exception {
        InputStream open = activity.getAssets().open("ml-league/nav.json");
        try {
            ByteArrayOutputStream byteArrayOutputStream = new ByteArrayOutputStream();
            byte[] bArr = new byte[2048];
            while (true) {
                int read = open.read(bArr);
                if (read == -1) {
                    break;
                }
                byteArrayOutputStream.write(bArr, 0, read);
            }
            JSONArray jSONArray = new JSONObject(byteArrayOutputStream.toString("UTF-8")).getJSONArray("aiDivisionCard");
            float f = (float) jSONArray.getDouble(0);
            float f2 = (float) jSONArray.getDouble(1);
            if (f <= 0.0f || f >= 1.0f || f2 <= 0.0f || f2 >= 1.0f) {
                throw new IllegalArgumentException("nav.json out of range");
            }
            float[] fArr = {f, f2};
            if (open != null) {
                open.close();
            }
            return fArr;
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

    static boolean openAiDivision(Activity activity) {
        try {
            float[] configured = configured(activity);
            View decorView = activity.getWindow().getDecorView();
            int width = decorView.getWidth();
            int height = decorView.getHeight();
            if (width > 0 && height > 0) {
                tap(configured[0] * width, configured[1] * height);
                return true;
            }
            return false;
        } catch (Exception e) {
            Log.w(TAG, "tap failed", e);
            return false;
        }
    }

    private static void tap(float f, float f2) {
        Instrumentation instrumentation = new Instrumentation();
        long uptimeMillis = SystemClock.uptimeMillis();
        MotionEvent obtain = MotionEvent.obtain(uptimeMillis, uptimeMillis, 0, f, f2, 0);
        MotionEvent obtain2 = MotionEvent.obtain(uptimeMillis, uptimeMillis + 80, 1, f, f2, 0);
        try {
            instrumentation.sendPointerSync(obtain);
            SystemClock.sleep(80L);
            instrumentation.sendPointerSync(obtain2);
        } finally {
            obtain.recycle();
            obtain2.recycle();
        }
    }
}
