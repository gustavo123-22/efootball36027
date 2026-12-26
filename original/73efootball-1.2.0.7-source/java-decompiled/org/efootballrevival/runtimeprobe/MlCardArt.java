package org.efootballrevival.runtimeprobe;

import android.app.Activity;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;
import android.util.LruCache;
import android.widget.ImageView;
import java.util.Collections;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
final class MlCardArt {
    private static final Handler MAIN = new Handler(Looper.getMainLooper());
    private static final LruCache<Long, Bitmap> CACHE = new LruCache<>(96);
    private static final Set<Long> HEADS = Collections.synchronizedSet(new HashSet());
    private static final ExecutorService LOADER = Executors.newFixedThreadPool(2);

    private MlCardArt() {
    }

    static /* synthetic */ void lambda$load$0(ImageView imageView, long j, Bitmap bitmap) {
        if ((imageView.getTag() instanceof Long) && ((Long) imageView.getTag()).longValue() == j) {
            show(imageView, bitmap, j);
        }
    }

    static /* synthetic */ void lambda$load$1(Activity activity, final long j, final ImageView imageView) {
        boolean z = false;
        try {
            byte[] read = CardArtPack.read(activity, "card-art", String.valueOf(j));
            r0 = read != null ? BitmapFactory.decodeByteArray(read, 0, read.length) : null;
            if (r0 == null) {
                JSONObject jSONObject = new JSONObject(EmbeddedGateway.manage(activity, "editor_portrait", new JSONObject().put("id", String.valueOf(j)).toString()));
                if (jSONObject.optBoolean("found")) {
                    byte[] decode = Base64.decode(jSONObject.optString("png"), 0);
                    r0 = BitmapFactory.decodeByteArray(decode, 0, decode.length);
                    if (r0 != null) {
                        z = true;
                    }
                }
            }
        } catch (Exception unused) {
        }
        if (r0 == null) {
            return;
        }
        if (z) {
            HEADS.add(Long.valueOf(j));
        }
        CACHE.put(Long.valueOf(j), r0);
        MAIN.post(new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlCardArt$$ExternalSyntheticLambda1
            @Override // java.lang.Runnable
            public final void run() {
                MlCardArt.lambda$load$0(imageView, j, r4);
            }
        });
    }

    static void load(final Activity activity, final long j, final ImageView imageView) {
        Bitmap bitmap = CACHE.get(Long.valueOf(j));
        if (bitmap != null) {
            show(imageView, bitmap, j);
        } else {
            imageView.setTag(Long.valueOf(j));
            LOADER.execute(new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlCardArt$$ExternalSyntheticLambda0
                @Override // java.lang.Runnable
                public final void run() {
                    MlCardArt.lambda$load$1(activity, j, imageView);
                }
            });
        }
    }

    private static void show(ImageView imageView, Bitmap bitmap, long j) {
        imageView.setScaleType(HEADS.contains(Long.valueOf(j)) ? ImageView.ScaleType.FIT_END : ImageView.ScaleType.CENTER_CROP);
        imageView.setImageBitmap(bitmap);
    }
}
