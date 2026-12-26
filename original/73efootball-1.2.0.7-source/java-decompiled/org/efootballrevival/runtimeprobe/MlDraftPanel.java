package org.efootballrevival.runtimeprobe;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.Dialog;
import android.content.DialogInterface;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.ColorFilter;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.LayerDrawable;
import android.os.Handler;
import android.os.Looper;
import android.text.TextUtils;
import android.util.Base64;
import android.util.Log;
import android.util.LruCache;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;
import java.lang.ref.WeakReference;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.efootballrevival.runtimeprobe.MlPanelKit;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
public final class MlDraftPanel {
    private static final int ACCENT = -3627940;
    private static final int BLUE = -15516161;
    private static final int CHROME_DP = 46;
    private static final String COACH = "coach";
    private static final int FLAT_BG = -15919562;
    private static final int FLAT_LINE = 956301311;
    private static final int FLAT_MUTED = -4735800;
    private static final int FLAT_PANEL = 1711276032;
    private static final int FLAT_TEXT = -724502;
    private static final int GOLD = -2709185;
    private static final int INK = -15321759;
    private static final int LUCKY = -3917;
    private static final int MUTED = -4735800;
    private static final int PANEL = -16245888;
    private static final int PRICE_DP = 20;
    private static final int SURFACE = -722948;
    private static final int SURFACE_PICKED = -3279402;
    private static final int TEXT = -1;
    private final Activity activity;
    private boolean busy;
    private boolean closed;
    private long coachPick;
    private final boolean compact;
    private final LinearLayout content;
    private final Dialog dialog;
    private final MlPanelKit.Geometry geo;
    private Dialog loadingDialog;
    private final int panelWidth;
    private final int perLine;
    private final int rows;
    private JSONObject state;
    private final Dialog strip;
    private final FrameLayout stripHost;
    private final int tileWidth;
    private static final Handler main = new Handler(Looper.getMainLooper());
    private static WeakReference<MlDraftPanel> current = new WeakReference<>(null);
    private static final LruCache<Long, Bitmap> faces = new LruCache<>(80);
    private static final ExecutorService faceLoader = Executors.newSingleThreadExecutor();
    private static final Set<Long> headIds = Collections.synchronizedSet(new HashSet());
    private String group = "attack";
    private final Map<String, Set<Long>> picks = new HashMap();
    private final Set<Long> flipped = new HashSet();
    private final Map<String, Integer> pages = new HashMap();
    private final Set<Long> coachFlipped = new HashSet();

    private static final class BackdropDrawable extends Drawable {
        private final Bitmap bitmap;
        private final int dx;
        private final int dy;
        private final Paint paint = new Paint(3);
        private final int screenH;
        private final int screenW;

        BackdropDrawable(Bitmap bitmap, int i, int i2, int i3, int i4) {
            this.bitmap = bitmap;
            this.screenW = i;
            this.screenH = i2;
            this.dx = i3;
            this.dy = i4;
        }

        @Override // android.graphics.drawable.Drawable
        public void draw(Canvas canvas) {
            Rect bounds = getBounds();
            int save = canvas.save();
            canvas.clipRect(bounds);
            canvas.drawColor(-16052974);
            Bitmap bitmap = this.bitmap;
            if (bitmap != null && bitmap.getWidth() > 0 && this.bitmap.getHeight() > 0) {
                float max = Math.max(this.screenW / this.bitmap.getWidth(), this.screenH / this.bitmap.getHeight());
                float width = this.bitmap.getWidth() * max;
                float height = this.bitmap.getHeight() * max;
                float f = (bounds.left - this.dx) + ((this.screenW - width) / 2.0f);
                float f2 = (bounds.top - this.dy) + ((this.screenH - height) / 2.0f);
                canvas.drawBitmap(this.bitmap, (Rect) null, new RectF(f, f2, width + f, height + f2), this.paint);
            }
            canvas.restoreToCount(save);
        }

        @Override // android.graphics.drawable.Drawable
        public int getOpacity() {
            return MlDraftPanel.TEXT;
        }

        @Override // android.graphics.drawable.Drawable
        public void setAlpha(int i) {
        }

        @Override // android.graphics.drawable.Drawable
        public void setColorFilter(ColorFilter colorFilter) {
        }
    }

    private MlDraftPanel(Activity activity) {
        this.activity = activity;
        int i = activity.getResources().getDisplayMetrics().widthPixels;
        int i2 = activity.getResources().getDisplayMetrics().heightPixels;
        boolean z = i > i2;
        MlPanelKit.Geometry geometry = MlPanelKit.geometry(activity);
        float f = activity.getResources().getDisplayMetrics().density;
        int min = Math.min((int) (i2 * 0.86f), geometry.holeTop - dp(10));
        this.rows = z ? 2 : 4;
        float f2 = min / f;
        int i3 = ((int) ((i * 0.94f) / f)) - 32;
        int max = Math.max(56, Math.min(z ? 104 : 100, (((((((((int) f2) - 20) - 46) - (z ? 0 : 80)) / r9) - 8) - 20) * 480) / 678));
        int max2 = Math.max(2, Math.min(10, i3 / (max + 8)));
        this.perLine = max2;
        int dp = dp(max);
        this.tileWidth = dp;
        int dp2 = (max2 * (dp + dp(8))) + dp(32);
        this.panelWidth = dp2;
        this.compact = max < 90 || f2 < 460.0f;
        LinearLayout linearLayout = new LinearLayout(activity);
        linearLayout.setOrientation(1);
        linearLayout.setPadding(dp(16), dp(10), dp(16), dp(10));
        Bitmap backdropBitmap = CupTournamentPanel.backdropBitmap(activity);
        LinearLayout linearLayout2 = new LinearLayout(activity);
        this.content = linearLayout2;
        linearLayout2.setOrientation(1);
        ScrollView scrollView = new ScrollView(activity);
        scrollView.setFillViewport(true);
        scrollView.setVerticalScrollBarEnabled(false);
        scrollView.addView(linearLayout2);
        linearLayout.addView(scrollView, new LinearLayout.LayoutParams(TEXT, TEXT));
        FrameLayout frameLayout = new FrameLayout(activity);
        frameLayout.setBackground(new BackdropDrawable(backdropBitmap, geometry.screenW, geometry.screenH, 0, 0));
        int i4 = geometry.holeTop;
        FrameLayout.LayoutParams layoutParams = new FrameLayout.LayoutParams(dp2, min, 49);
        layoutParams.topMargin = Math.max(dp(5), (i4 - min) / 2);
        frameLayout.addView(linearLayout, layoutParams);
        Dialog window = MlPanelKit.window(activity, frameLayout, 0, 0, geometry.screenW, i4, true, geometry, new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlDraftPanel$$ExternalSyntheticLambda2
            @Override // java.lang.Runnable
            public final void run() {
                MlDraftPanel.this.leave();
            }
        });
        this.dialog = window;
        window.setOnDismissListener(new DialogInterface.OnDismissListener() { // from class: org.efootballrevival.runtimeprobe.MlDraftPanel$$ExternalSyntheticLambda3
            @Override // android.content.DialogInterface.OnDismissListener
            public final void onDismiss(DialogInterface dialogInterface) {
                MlDraftPanel.this.m177lambda$new$1$orgefootballrevivalruntimeprobeMlDraftPanel(dialogInterface);
            }
        });
        this.geo = geometry;
        FrameLayout frameLayout2 = new FrameLayout(activity);
        this.stripHost = frameLayout2;
        frameLayout2.setBackground(new BackdropDrawable(backdropBitmap, geometry.screenW, geometry.screenH, geometry.holeRight, geometry.holeTop));
        this.strip = MlPanelKit.window(activity, frameLayout2, geometry.holeRight, geometry.holeTop, geometry.screenW - geometry.holeRight, geometry.screenH - geometry.holeTop, true, geometry, null);
        render();
    }

    private int budget() {
        JSONObject jSONObject = this.state;
        if (jSONObject == null) {
            return 0;
        }
        return jSONObject.optInt("budget", 0);
    }

    private Button button(String str, boolean z, final Runnable runnable) {
        Button button = new Button(this.activity);
        button.setText(str);
        boolean z2 = false;
        button.setAllCaps(false);
        button.setTextSize(this.compact ? 13.0f : 14.0f);
        button.setPadding(dp(4), 0, dp(4), 0);
        button.setMinHeight(0);
        button.setMinimumHeight(0);
        button.setMinWidth(0);
        button.setMinimumWidth(0);
        button.setIncludeFontPadding(false);
        button.setGravity(17);
        button.setSingleLine(true);
        if (z && !this.busy) {
            z2 = true;
        }
        button.setEnabled(z2);
        button.setAlpha((!z || this.busy) ? 0.46f : 1.0f);
        styleButton(button, SURFACE, INK);
        button.setOnClickListener(new View.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.MlDraftPanel$$ExternalSyntheticLambda4
            @Override // android.view.View.OnClickListener
            public final void onClick(View view) {
                MlDraftPanel.this.m170lambda$button$18$orgefootballrevivalruntimeprobeMlDraftPanel(runnable, view);
            }
        });
        return button;
    }

    private View candidate(JSONObject jSONObject, int i) {
        final long optLong = jSONObject.optLong("id");
        Set<Long> set = this.picks.get(this.group);
        boolean z = set != null && set.contains(Long.valueOf(optLong));
        boolean optBoolean = jSONObject.optBoolean("lucky");
        FrameLayout frameLayout = new FrameLayout(this.activity);
        FrameLayout frameLayout2 = new FrameLayout(this.activity);
        GradientDrawable gradientDrawable = new GradientDrawable(GradientDrawable.Orientation.TL_BR, typeColors(jSONObject.optString("card_type")));
        gradientDrawable.setCornerRadius(dp(7));
        gradientDrawable.setStroke(dp(z ? 3 : 1), z ? -11713 : FLAT_LINE);
        frameLayout2.setBackground(gradientDrawable);
        ImageView imageView = new ImageView(this.activity);
        imageView.setScaleType(ImageView.ScaleType.CENTER_CROP);
        frameLayout2.addView(imageView, new FrameLayout.LayoutParams(TEXT, TEXT));
        loadFace(optLong, imageView);
        LinearLayout linearLayout = new LinearLayout(this.activity);
        linearLayout.setOrientation(1);
        linearLayout.setGravity(1);
        linearLayout.addView(overlay((!jSONObject.has("overall") || jSONObject.isNull("overall")) ? "" : String.valueOf(jSONObject.optInt("overall")), this.compact ? 18 : 24, TEXT, true));
        linearLayout.addView(overlay(jSONObject.optString("position"), this.compact ? 9 : 11, TEXT, true));
        FrameLayout.LayoutParams layoutParams = new FrameLayout.LayoutParams(-2, -2, 8388659);
        layoutParams.setMargins(dp(6), dp(4), 0, 0);
        frameLayout2.addView(linearLayout, layoutParams);
        TextView overlay = overlay(jSONObject.optString("name"), this.compact ? 10 : 12, TEXT, true);
        overlay.setSingleLine(true);
        overlay.setEllipsize(TextUtils.TruncateAt.END);
        overlay.setGravity(1);
        overlay.setPadding(dp(4), dp(16), dp(4), dp(5));
        overlay.setBackground(new GradientDrawable(GradientDrawable.Orientation.BOTTOM_TOP, new int[]{-587202560, 0}));
        frameLayout2.addView(overlay, new FrameLayout.LayoutParams(TEXT, -2, 80));
        int i2 = GOLD;
        if (optBoolean) {
            TextView overlay2 = overlay("★", 14, GOLD, true);
            FrameLayout.LayoutParams layoutParams2 = new FrameLayout.LayoutParams(-2, -2, 8388661);
            layoutParams2.setMargins(0, dp(30), dp(7), 0);
            frameLayout2.addView(overlay2, layoutParams2);
        }
        String str = "◆ " + jSONObject.optInt("price", 0);
        int i3 = this.compact ? 11 : 12;
        if (z) {
            i2 = -15068160;
        }
        TextView overlay3 = overlay(str, i3, i2, true);
        overlay3.setShadowLayer(0.0f, 0.0f, 0.0f, 0);
        overlay3.setGravity(17);
        GradientDrawable gradientDrawable2 = new GradientDrawable();
        gradientDrawable2.setColor(z ? -11713 : -1291845632);
        gradientDrawable2.setCornerRadius(dp(9));
        overlay3.setBackground(gradientDrawable2);
        overlay3.setPadding(dp(8), 0, dp(8), 0);
        int i4 = (i * 678) / 480;
        frameLayout.addView(frameLayout2, new FrameLayout.LayoutParams(i, i4));
        FrameLayout frameLayout3 = new FrameLayout(this.activity);
        GradientDrawable gradientDrawable3 = new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[]{-1946157056, -1946157056});
        gradientDrawable3.setCornerRadius(dp(7));
        gradientDrawable3.setStroke(1, FLAT_LINE);
        frameLayout3.setBackground(gradientDrawable3);
        View view = new View(this.activity);
        GradientDrawable gradientDrawable4 = new GradientDrawable();
        gradientDrawable4.setColor(0);
        gradientDrawable4.setCornerRadius(dp(4));
        gradientDrawable4.setStroke(1, FLAT_LINE);
        view.setBackground(gradientDrawable4);
        FrameLayout.LayoutParams layoutParams3 = new FrameLayout.LayoutParams(TEXT, TEXT);
        layoutParams3.setMargins(dp(6), dp(6), dp(6), dp(6));
        frameLayout3.addView(view, layoutParams3);
        TextView overlay4 = overlay("◇", this.compact ? 30 : 38, -4735800, false);
        overlay4.setShadowLayer(0.0f, 0.0f, 0.0f, 0);
        frameLayout3.addView(overlay4, new FrameLayout.LayoutParams(-2, -2, 17));
        frameLayout.addView(frameLayout3, new FrameLayout.LayoutParams(i, i4));
        boolean contains = this.flipped.contains(Long.valueOf(optLong));
        frameLayout3.setVisibility(contains ? 8 : 0);
        frameLayout2.setVisibility(contains ? 0 : 8);
        final LinearLayout linearLayout2 = new LinearLayout(this.activity);
        linearLayout2.setOrientation(1);
        linearLayout2.setGravity(1);
        linearLayout2.addView(frameLayout, new LinearLayout.LayoutParams(i, i4));
        LinearLayout.LayoutParams layoutParams4 = new LinearLayout.LayoutParams(-2, dp(17));
        layoutParams4.topMargin = dp(3);
        linearLayout2.addView(overlay3, layoutParams4);
        overlay3.setVisibility(contains ? 0 : 4);
        linearLayout2.setOnClickListener(new View.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.MlDraftPanel$$ExternalSyntheticLambda6
            @Override // android.view.View.OnClickListener
            public final void onClick(View view2) {
                MlDraftPanel.this.m171x1846d6fe(optLong, linearLayout2, view2);
            }
        });
        return linearLayout2;
    }

    private View cardBack(int i, int i2) {
        FrameLayout frameLayout = new FrameLayout(this.activity);
        GradientDrawable gradientDrawable = new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[]{-1946157056, -1946157056});
        gradientDrawable.setCornerRadius(dp(7));
        gradientDrawable.setStroke(1, FLAT_LINE);
        frameLayout.setBackground(gradientDrawable);
        View view = new View(this.activity);
        GradientDrawable gradientDrawable2 = new GradientDrawable();
        gradientDrawable2.setColor(0);
        gradientDrawable2.setCornerRadius(dp(4));
        gradientDrawable2.setStroke(1, FLAT_LINE);
        view.setBackground(gradientDrawable2);
        FrameLayout.LayoutParams layoutParams = new FrameLayout.LayoutParams(TEXT, TEXT);
        layoutParams.setMargins(dp(6), dp(6), dp(6), dp(6));
        frameLayout.addView(view, layoutParams);
        TextView overlay = overlay("◇", this.compact ? 30 : 38, -4735800, false);
        overlay.setShadowLayer(0.0f, 0.0f, 0.0f, 0);
        frameLayout.addView(overlay, new FrameLayout.LayoutParams(-2, -2, 17));
        return frameLayout;
    }

    private View coachCandidate(JSONObject jSONObject, int i) {
        final long optLong = jSONObject.optLong("id");
        boolean z = this.coachPick == optLong;
        final FrameLayout frameLayout = new FrameLayout(this.activity);
        FrameLayout frameLayout2 = new FrameLayout(this.activity);
        GradientDrawable gradientDrawable = new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, new int[]{-870634923, -871689680});
        gradientDrawable.setCornerRadius(dp(7));
        gradientDrawable.setStroke(dp(z ? 3 : 1), z ? -11713 : FLAT_LINE);
        frameLayout2.setBackground(gradientDrawable);
        JSONArray optJSONArray = jSONObject.optJSONArray("top");
        JSONObject optJSONObject = optJSONArray == null ? null : optJSONArray.optJSONObject(0);
        if (optJSONObject != null) {
            LinearLayout linearLayout = new LinearLayout(this.activity);
            linearLayout.setOrientation(1);
            linearLayout.setGravity(1);
            linearLayout.addView(overlay(String.valueOf(optJSONObject.optInt("value")), this.compact ? 18 : 24, TEXT, true));
            linearLayout.addView(overlay(optJSONObject.optString("label"), this.compact ? 9 : 10, TEXT, true));
            FrameLayout.LayoutParams layoutParams = new FrameLayout.LayoutParams(-2, -2, 8388659);
            layoutParams.setMargins(dp(6), dp(4), 0, 0);
            frameLayout2.addView(linearLayout, layoutParams);
        }
        TextView overlay = overlay(jSONObject.optString("name"), this.compact ? 14 : 17, TEXT, true);
        overlay.setMaxLines(4);
        overlay.setEllipsize(TextUtils.TruncateAt.END);
        overlay.setGravity(17);
        overlay.setPadding(dp(8), 0, dp(8), 0);
        frameLayout2.addView(overlay, new FrameLayout.LayoutParams(TEXT, -2, 17));
        int i2 = (i * 678) / 480;
        frameLayout.addView(frameLayout2, new FrameLayout.LayoutParams(i, i2));
        frameLayout.addView(cardBack(i2, i), new FrameLayout.LayoutParams(i, i2));
        boolean contains = this.coachFlipped.contains(Long.valueOf(optLong));
        frameLayout.getChildAt(1).setVisibility(contains ? 8 : 0);
        frameLayout2.setVisibility(contains ? 0 : 8);
        frameLayout.setOnClickListener(new View.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.MlDraftPanel$$ExternalSyntheticLambda14
            @Override // android.view.View.OnClickListener
            public final void onClick(View view) {
                MlDraftPanel.this.m172xda11b901(optLong, frameLayout, view);
            }
        });
        return frameLayout;
    }

    private boolean complete() {
        JSONArray optJSONArray = this.state.optJSONArray("groups");
        for (int i = 0; optJSONArray != null && i < optJSONArray.length(); i++) {
            JSONObject optJSONObject = optJSONArray.optJSONObject(i);
            if (optJSONObject != null && picked(optJSONObject.optString("id")) != optJSONObject.optInt("pick")) {
                return false;
            }
        }
        if (optJSONArray == null || optJSONArray.length() == 0) {
            return false;
        }
        JSONArray optJSONArray2 = this.state.optJSONArray("coaches");
        return optJSONArray2 == null || optJSONArray2.length() == 0 || this.coachPick != 0;
    }

    private int dp(int i) {
        return (int) (i * this.activity.getResources().getDisplayMetrics().density);
    }

    private void flat(Button button, int i, int i2, int i3) {
        flat(button, i, i2, i3, 10);
    }

    private void flat(Button button, int i, int i2, int i3, int i4) {
        GradientDrawable gradientDrawable = new GradientDrawable();
        gradientDrawable.setColor(i);
        gradientDrawable.setCornerRadius(dp(i4));
        gradientDrawable.setStroke(1, i3);
        button.setBackground(gradientDrawable);
        button.setTextColor(i2);
        button.setTextSize(this.compact ? 12.0f : 13.0f);
    }

    private void flipAll(List<View> list, List<Long> list2) {
        int i = 0;
        for (int i2 = 0; i2 < list.size(); i2++) {
            long longValue = list2.get(i2).longValue();
            if (!this.flipped.contains(Long.valueOf(longValue))) {
                this.flipped.add(Long.valueOf(longValue));
                final View view = list.get(i2);
                main.postDelayed(new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlDraftPanel$$ExternalSyntheticLambda15
                    @Override // java.lang.Runnable
                    public final void run() {
                        MlDraftPanel.this.m173lambda$flipAll$13$orgefootballrevivalruntimeprobeMlDraftPanel(view);
                    }
                }, i);
                i += 70;
            }
        }
    }

    private void flipAllCoaches(List<View> list, List<Long> list2) {
        int i = 0;
        for (int i2 = 0; i2 < list.size(); i2++) {
            long longValue = list2.get(i2).longValue();
            if (!this.coachFlipped.contains(Long.valueOf(longValue))) {
                this.coachFlipped.add(Long.valueOf(longValue));
                final View view = list.get(i2);
                main.postDelayed(new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlDraftPanel$$ExternalSyntheticLambda20
                    @Override // java.lang.Runnable
                    public final void run() {
                        MlDraftPanel.this.m174x62a15a8d(view);
                    }
                }, i);
                i += 70;
            }
        }
    }

    static /* synthetic */ void lambda$openWhenReady$0(int i) {
        MlDraftPanel mlDraftPanel = current.get();
        if (mlDraftPanel == null || mlDraftPanel.closed) {
            try {
                Object invoke = Class.forName("com.epicgames.ue4.GameActivity").getMethod("Get", new Class[0]).invoke(null, new Object[0]);
                if (invoke instanceof Activity) {
                    Activity activity = (Activity) invoke;
                    if (!activity.isFinishing() && !activity.isDestroyed()) {
                        if (activity.hasWindowFocus()) {
                            MlDraftPanel mlDraftPanel2 = new MlDraftPanel(activity);
                            current = new WeakReference<>(mlDraftPanel2);
                            mlDraftPanel2.request("snapshot", new JSONObject());
                        } else if (i < 6) {
                            openWhenReady(i + 1);
                        }
                    }
                }
            } catch (Exception e) {
                Log.e("ML_DRAFT_UI", "open failed", e);
            }
        }
    }

    static /* synthetic */ void lambda$playFlip$14(View view, View view2, View view3) {
        view.setVisibility(8);
        if (view2 != null) {
            view2.setVisibility(0);
        }
        view3.setRotationY(-90.0f);
        view3.setVisibility(0);
        view3.animate().rotationY(0.0f).setDuration(200L).start();
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void leave() {
        this.closed = true;
        MlPanelKit.dismiss(this.loadingDialog);
        try {
            if (this.dialog.isShowing()) {
                this.dialog.dismiss();
            }
        } catch (Exception unused) {
        }
        try {
            if (this.strip.isShowing()) {
                this.strip.dismiss();
            }
        } catch (Exception unused2) {
        }
    }

    private void loadFace(final long j, final ImageView imageView) {
        Bitmap bitmap = faces.get(Long.valueOf(j));
        if (bitmap != null) {
            show(imageView, bitmap, j);
        } else {
            imageView.setTag(Long.valueOf(j));
            faceLoader.execute(new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlDraftPanel$$ExternalSyntheticLambda0
                @Override // java.lang.Runnable
                public final void run() {
                    MlDraftPanel.this.m176x4195b7f6(j, imageView);
                }
            });
        }
    }

    private int need(String str) {
        JSONArray optJSONArray = this.state.optJSONArray("groups");
        for (int i = 0; optJSONArray != null && i < optJSONArray.length(); i++) {
            JSONObject optJSONObject = optJSONArray.optJSONObject(i);
            if (optJSONObject != null && str.equals(optJSONObject.optString("id"))) {
                return optJSONObject.optInt("pick");
            }
        }
        return 0;
    }

    private void notice(String str) {
        String str2;
        int indexOf = str.indexOf(10);
        if (indexOf > 0) {
            str2 = str.substring(0, indexOf);
            str = str.substring(indexOf + 1);
        } else {
            str2 = null;
        }
        try {
            MlPanelKit.message(this.activity, this.geo, str2, str);
        } catch (Exception unused) {
            new AlertDialog.Builder(this.activity, android.R.style.Theme.Material.Light.Dialog.Alert).setMessage(str).setPositiveButton("好", (DialogInterface.OnClickListener) null).show();
        }
    }

    public static void openFromGateway() {
        openWhenReady(0);
    }

    private static void openWhenReady(final int i) {
        main.postDelayed(new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlDraftPanel$$ExternalSyntheticLambda1
            @Override // java.lang.Runnable
            public final void run() {
                MlDraftPanel.lambda$openWhenReady$0(i);
            }
        }, 600L);
    }

    private void outline(Button button, int i, int i2, int i3) {
        GradientDrawable gradientDrawable = new GradientDrawable();
        gradientDrawable.setColor(0);
        gradientDrawable.setCornerRadius(i3);
        gradientDrawable.setStroke(1, i);
        button.setBackground(gradientDrawable);
        button.setTextColor(i2);
    }

    private TextView overlay(String str, int i, int i2, boolean z) {
        TextView text = text(str, i, i2);
        text.setShadowLayer(dp(2), 0.0f, dp(1), -1442840576);
        if (z) {
            text.setTypeface(null, 1);
        }
        return text;
    }

    private int picked(String str) {
        Set<Long> set = this.picks.get(str);
        if (set == null) {
            return 0;
        }
        return set.size();
    }

    /* JADX WARN: Removed duplicated region for block: B:10:0x0022  */
    /* JADX WARN: Removed duplicated region for block: B:8:0x0021 A[RETURN] */
    /*
        Code decompiled incorrectly, please refer to instructions dump.
        To view partially-correct add '--show-bad-code' argument
    */
    private void playFlip(android.view.View r7) {
        /*
            r6 = this;
            boolean r0 = r7 instanceof android.widget.LinearLayout
            r1 = 0
            r2 = 1
            if (r0 == 0) goto L1c
            r0 = r7
            android.widget.LinearLayout r0 = (android.widget.LinearLayout) r0
            int r3 = r0.getChildCount()
            r4 = 2
            if (r3 != r4) goto L1c
            android.view.View r7 = r0.getChildAt(r2)
            android.view.View r0 = r0.getChildAt(r1)
            r5 = r0
            r0 = r7
            r7 = r5
            goto L1d
        L1c:
            r0 = 0
        L1d:
            boolean r3 = r7 instanceof android.widget.FrameLayout
            if (r3 != 0) goto L22
            return
        L22:
            android.widget.FrameLayout r7 = (android.widget.FrameLayout) r7
            android.view.View r2 = r7.getChildAt(r2)
            android.view.View r7 = r7.getChildAt(r1)
            if (r2 == 0) goto L68
            if (r7 == 0) goto L68
            int r1 = r2.getVisibility()
            if (r1 == 0) goto L37
            goto L68
        L37:
            android.app.Activity r1 = r6.activity
            android.content.res.Resources r1 = r1.getResources()
            android.util.DisplayMetrics r1 = r1.getDisplayMetrics()
            float r1 = r1.density
            r3 = 1174011904(0x45fa0000, float:8000.0)
            float r1 = r1 * r3
            r2.setCameraDistance(r1)
            r7.setCameraDistance(r1)
            android.view.ViewPropertyAnimator r1 = r2.animate()
            r3 = 1119092736(0x42b40000, float:90.0)
            android.view.ViewPropertyAnimator r1 = r1.rotationY(r3)
            r3 = 170(0xaa, double:8.4E-322)
            android.view.ViewPropertyAnimator r1 = r1.setDuration(r3)
            org.efootballrevival.runtimeprobe.MlDraftPanel$$ExternalSyntheticLambda19 r3 = new org.efootballrevival.runtimeprobe.MlDraftPanel$$ExternalSyntheticLambda19
            r3.<init>()
            android.view.ViewPropertyAnimator r7 = r1.withEndAction(r3)
            r7.start()
        L68:
            return
        */
        throw new UnsupportedOperationException("Method not decompiled: org.efootballrevival.runtimeprobe.MlDraftPanel.playFlip(android.view.View):void");
    }

    private int price(long j) {
        JSONObject jSONObject = this.state;
        JSONObject optJSONObject = jSONObject == null ? null : jSONObject.optJSONObject("offers");
        if (optJSONObject == null) {
            return 0;
        }
        Iterator<String> keys = optJSONObject.keys();
        while (keys.hasNext()) {
            JSONArray optJSONArray = optJSONObject.optJSONArray(keys.next());
            for (int i = 0; optJSONArray != null && i < optJSONArray.length(); i++) {
                JSONObject optJSONObject2 = optJSONArray.optJSONObject(i);
                if (optJSONObject2 != null && optJSONObject2.optLong("id") == j) {
                    return optJSONObject2.optInt("price", 0);
                }
            }
        }
        return 0;
    }

    /* JADX WARN: Removed duplicated region for block: B:39:0x01c7  */
    /* JADX WARN: Removed duplicated region for block: B:42:0x01cb  */
    /*
        Code decompiled incorrectly, please refer to instructions dump.
        To view partially-correct add '--show-bad-code' argument
    */
    private void render() {
        /*
            Method dump skipped, instructions count: 1582
            To view this dump add '--comments-level debug' option
        */
        throw new UnsupportedOperationException("Method not decompiled: org.efootballrevival.runtimeprobe.MlDraftPanel.render():void");
    }

    private void request(final String str, final JSONObject jSONObject) {
        if (this.busy || this.closed) {
            return;
        }
        this.busy = true;
        MlPanelKit.dismiss(this.loadingDialog);
        try {
            this.loadingDialog = MlPanelKit.loading(this.activity, this.geo, "submit".equals(str) ? "正在组建球队…" : "正在加载选秀…");
        } catch (Exception e) {
            Log.w("ML_DRAFT_UI", "loading notice failed", e);
        }
        render();
        new Thread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlDraftPanel$$ExternalSyntheticLambda5
            @Override // java.lang.Runnable
            public final void run() {
                MlDraftPanel.this.m186lambda$request$4$orgefootballrevivalruntimeprobeMlDraftPanel(str, jSONObject);
            }
        }, "ml-draft").start();
    }

    private static void setEnabled(ViewGroup viewGroup, boolean z) {
        for (int i = 0; i < viewGroup.getChildCount(); i++) {
            View childAt = viewGroup.getChildAt(i);
            childAt.setEnabled(z);
            if (childAt instanceof ViewGroup) {
                setEnabled((ViewGroup) childAt, z);
            }
        }
    }

    private static void show(ImageView imageView, Bitmap bitmap, long j) {
        imageView.setScaleType(headIds.contains(Long.valueOf(j)) ? ImageView.ScaleType.FIT_END : ImageView.ScaleType.CENTER_CROP);
        imageView.setImageBitmap(bitmap);
    }

    private int spent() {
        Iterator<Set<Long>> it = this.picks.values().iterator();
        int i = 0;
        while (it.hasNext()) {
            Iterator<Long> it2 = it.next().iterator();
            while (it2.hasNext()) {
                i += price(it2.next().longValue());
            }
        }
        return i;
    }

    private void styleButton(Button button, int i, int i2) {
        styleButton(button, i, i2, dp(5));
    }

    private void styleButton(Button button, int i, int i2, int i3) {
        GradientDrawable gradientDrawable = new GradientDrawable();
        gradientDrawable.setColor(i);
        gradientDrawable.setCornerRadius(i3);
        button.setBackground(gradientDrawable);
        button.setTextColor(i2);
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void submit() {
        try {
            JSONObject jSONObject = new JSONObject();
            JSONObject jSONObject2 = new JSONObject();
            for (Map.Entry<String, Set<Long>> entry : this.picks.entrySet()) {
                JSONArray jSONArray = new JSONArray();
                Iterator<Long> it = entry.getValue().iterator();
                while (it.hasNext()) {
                    jSONArray.put(it.next().longValue());
                }
                jSONObject2.put(entry.getKey(), jSONArray);
            }
            jSONObject.put("picks", jSONObject2);
            long j = this.coachPick;
            if (j != 0) {
                jSONObject.put(COACH, j);
            }
            request("submit", jSONObject);
        } catch (JSONException e) {
            notice("提交失败：" + e.getMessage());
        }
    }

    private TextView text(String str, int i, int i2) {
        TextView textView = new TextView(this.activity);
        textView.setText(str);
        textView.setTextSize(i);
        textView.setTextColor(i2);
        return textView;
    }

    private void toast(String str) {
        Toast.makeText(this.activity, str, 0).show();
    }

    private void toggle(long j) {
        if (this.busy) {
            return;
        }
        Set<Long> set = this.picks.get(this.group);
        if (set == null) {
            set = new HashSet<>();
            this.picks.put(this.group, set);
        }
        if (set.contains(Long.valueOf(j))) {
            set.remove(Long.valueOf(j));
        } else {
            if (set.size() >= need(this.group)) {
                toast("这个位置已选满 " + need(this.group) + " 人，先取消一个");
                return;
            }
            if (spent() + price(j) > budget()) {
                toast("预算不足：还剩 " + (budget() - spent()) + "，这张要 " + price(j));
                return;
            }
            set.add(Long.valueOf(j));
        }
        render();
    }

    private int totalPicked() {
        Iterator<Set<Long>> it = this.picks.values().iterator();
        int i = 0;
        while (it.hasNext()) {
            i += it.next().size();
        }
        return i;
    }

    private static int[] typeColors(String str) {
        str.hashCode();
        switch (str) {
            case "Featured":
                return new int[]{-12682241, -15519576};
            case "Legendary":
                return new int[]{-601771, -6657520};
            case "Epic":
                return new int[]{-4953089, -11920742};
            case "Trending":
                return new int[]{-13319574, -15963334};
            default:
                return new int[]{-7694424, -12102550};
        }
    }

    private Drawable underline() {
        GradientDrawable gradientDrawable = new GradientDrawable();
        gradientDrawable.setColor(ACCENT);
        LayerDrawable layerDrawable = new LayerDrawable(new Drawable[]{gradientDrawable});
        layerDrawable.setLayerInset(0, 0, 0, 0, 0);
        layerDrawable.setLayerHeight(0, dp(2));
        layerDrawable.setLayerGravity(0, 80);
        return layerDrawable;
    }

    /* renamed from: lambda$button$18$org-efootballrevival-runtimeprobe-MlDraftPanel, reason: not valid java name */
    /* synthetic */ void m170lambda$button$18$orgefootballrevivalruntimeprobeMlDraftPanel(Runnable runnable, View view) {
        if (this.busy) {
            return;
        }
        runnable.run();
    }

    /* renamed from: lambda$candidate$15$org-efootballrevival-runtimeprobe-MlDraftPanel, reason: not valid java name */
    /* synthetic */ void m171x1846d6fe(long j, LinearLayout linearLayout, View view) {
        if (this.busy) {
            return;
        }
        if (this.flipped.contains(Long.valueOf(j))) {
            toggle(j);
        } else {
            this.flipped.add(Long.valueOf(j));
            playFlip(linearLayout);
        }
    }

    /* renamed from: lambda$coachCandidate$12$org-efootballrevival-runtimeprobe-MlDraftPanel, reason: not valid java name */
    /* synthetic */ void m172xda11b901(long j, FrameLayout frameLayout, View view) {
        if (this.busy) {
            return;
        }
        if (!this.coachFlipped.contains(Long.valueOf(j))) {
            this.coachFlipped.add(Long.valueOf(j));
            playFlip(frameLayout);
        } else {
            if (this.coachPick == j) {
                j = 0;
            }
            this.coachPick = j;
            render();
        }
    }

    /* renamed from: lambda$flipAll$13$org-efootballrevival-runtimeprobe-MlDraftPanel, reason: not valid java name */
    /* synthetic */ void m173lambda$flipAll$13$orgefootballrevivalruntimeprobeMlDraftPanel(View view) {
        if (this.closed) {
            return;
        }
        playFlip(view);
    }

    /* renamed from: lambda$flipAllCoaches$11$org-efootballrevival-runtimeprobe-MlDraftPanel, reason: not valid java name */
    /* synthetic */ void m174x62a15a8d(View view) {
        if (this.closed) {
            return;
        }
        playFlip(view);
    }

    /* renamed from: lambda$loadFace$16$org-efootballrevival-runtimeprobe-MlDraftPanel, reason: not valid java name */
    /* synthetic */ void m175x7cb1617(ImageView imageView, long j, Bitmap bitmap) {
        if (!this.closed && (imageView.getTag() instanceof Long) && ((Long) imageView.getTag()).longValue() == j) {
            show(imageView, bitmap, j);
        }
    }

    /* renamed from: lambda$loadFace$17$org-efootballrevival-runtimeprobe-MlDraftPanel, reason: not valid java name */
    /* synthetic */ void m176x4195b7f6(final long j, final ImageView imageView) {
        try {
            byte[] read = CardArtPack.read(this.activity, "card-art", String.valueOf(j));
            boolean z = false;
            Bitmap decodeByteArray = read == null ? null : BitmapFactory.decodeByteArray(read, 0, read.length);
            if (decodeByteArray == null) {
                JSONObject jSONObject = new JSONObject(EmbeddedGateway.manage(this.activity, "editor_portrait", new JSONObject().put("id", String.valueOf(j)).toString()));
                if (!jSONObject.optBoolean("found")) {
                    return;
                }
                byte[] decode = Base64.decode(jSONObject.optString("png"), 0);
                decodeByteArray = BitmapFactory.decodeByteArray(decode, 0, decode.length);
                z = true;
            }
            final Bitmap bitmap = decodeByteArray;
            if (bitmap == null) {
                return;
            }
            if (z) {
                headIds.add(Long.valueOf(j));
            }
            faces.put(Long.valueOf(j), bitmap);
            main.post(new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlDraftPanel$$ExternalSyntheticLambda18
                @Override // java.lang.Runnable
                public final void run() {
                    MlDraftPanel.this.m175x7cb1617(imageView, j, bitmap);
                }
            });
        } catch (Exception e) {
            Log.w("ML_DRAFT_UI", "portrait " + j + " unavailable", e);
        }
    }

    /* renamed from: lambda$new$1$org-efootballrevival-runtimeprobe-MlDraftPanel, reason: not valid java name */
    /* synthetic */ void m177lambda$new$1$orgefootballrevivalruntimeprobeMlDraftPanel(DialogInterface dialogInterface) {
        this.closed = true;
    }

    /* renamed from: lambda$render$10$org-efootballrevival-runtimeprobe-MlDraftPanel, reason: not valid java name */
    /* synthetic */ void m178lambda$render$10$orgefootballrevivalruntimeprobeMlDraftPanel(boolean z, List list, List list2, List list3, List list4) {
        if (z) {
            flipAllCoaches(list, list2);
        } else {
            flipAll(list3, list4);
        }
    }

    /* renamed from: lambda$render$5$org-efootballrevival-runtimeprobe-MlDraftPanel, reason: not valid java name */
    /* synthetic */ void m179lambda$render$5$orgefootballrevivalruntimeprobeMlDraftPanel() {
        request("snapshot", new JSONObject());
    }

    /* renamed from: lambda$render$6$org-efootballrevival-runtimeprobe-MlDraftPanel, reason: not valid java name */
    /* synthetic */ void m180lambda$render$6$orgefootballrevivalruntimeprobeMlDraftPanel(String str) {
        this.group = str;
        render();
    }

    /* renamed from: lambda$render$7$org-efootballrevival-runtimeprobe-MlDraftPanel, reason: not valid java name */
    /* synthetic */ void m181lambda$render$7$orgefootballrevivalruntimeprobeMlDraftPanel() {
        this.group = COACH;
        render();
    }

    /* renamed from: lambda$render$8$org-efootballrevival-runtimeprobe-MlDraftPanel, reason: not valid java name */
    /* synthetic */ void m182lambda$render$8$orgefootballrevivalruntimeprobeMlDraftPanel(int i) {
        this.pages.put(this.group, Integer.valueOf(i + TEXT));
        render();
    }

    /* renamed from: lambda$render$9$org-efootballrevival-runtimeprobe-MlDraftPanel, reason: not valid java name */
    /* synthetic */ void m183lambda$render$9$orgefootballrevivalruntimeprobeMlDraftPanel(int i) {
        this.pages.put(this.group, Integer.valueOf(i + 1));
        render();
    }

    /* renamed from: lambda$request$2$org-efootballrevival-runtimeprobe-MlDraftPanel, reason: not valid java name */
    /* synthetic */ void m184lambda$request$2$orgefootballrevivalruntimeprobeMlDraftPanel(JSONObject jSONObject, String str) {
        MlPanelKit.dismiss(this.loadingDialog);
        if (this.closed || this.activity.isDestroyed()) {
            return;
        }
        this.busy = false;
        if (!"NOERR".equals(jSONObject.optString("result"))) {
            render();
            notice(jSONObject.optString("message", "操作未完成，请稍后重试"));
            return;
        }
        String optString = jSONObject.optString("status");
        if (!"submit".equals(str) && !"DONE".equals(optString) && !"STARTED".equals(optString) && !"NO_TEAM".equals(optString)) {
            this.state = jSONObject;
            render();
        } else {
            leave();
            if ("submit".equals(str)) {
                notice("选秀完成\n球队已更新。阵容画面要退出大师联赛后重新进入，才会显示你选的新球员，已选的球员不会丢。");
            }
        }
    }

    /* renamed from: lambda$request$3$org-efootballrevival-runtimeprobe-MlDraftPanel, reason: not valid java name */
    /* synthetic */ void m185lambda$request$3$orgefootballrevivalruntimeprobeMlDraftPanel() {
        MlPanelKit.dismiss(this.loadingDialog);
        if (this.closed || this.activity.isDestroyed()) {
            return;
        }
        this.busy = false;
        render();
        notice("读取失败，请重试；不会影响当前球队");
    }

    /* renamed from: lambda$request$4$org-efootballrevival-runtimeprobe-MlDraftPanel, reason: not valid java name */
    /* synthetic */ void m186lambda$request$4$orgefootballrevivalruntimeprobeMlDraftPanel(final String str, JSONObject jSONObject) {
        try {
            final JSONObject jSONObject2 = new JSONObject(EmbeddedGateway.manage(this.activity, "ml_draft_" + str, jSONObject.toString()));
            main.post(new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlDraftPanel$$ExternalSyntheticLambda16
                @Override // java.lang.Runnable
                public final void run() {
                    MlDraftPanel.this.m184lambda$request$2$orgefootballrevivalruntimeprobeMlDraftPanel(jSONObject2, str);
                }
            });
        } catch (Exception e) {
            Log.e("ML_DRAFT_UI", "request failed", e);
            main.post(new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlDraftPanel$$ExternalSyntheticLambda17
                @Override // java.lang.Runnable
                public final void run() {
                    MlDraftPanel.this.m185lambda$request$3$orgefootballrevivalruntimeprobeMlDraftPanel();
                }
            });
        }
    }
}
