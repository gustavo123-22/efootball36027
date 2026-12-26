package org.efootballrevival.runtimeprobe;

import android.app.Activity;
import android.app.Dialog;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Insets;
import android.graphics.Paint;
import android.graphics.Point;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.GradientDrawable;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import java.io.InputStream;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
final class MlPanelKit {
    static final int ACCENT = -3627940;
    static final int ACCENT_TEXT = -992864;
    static final int GLASS = 1711276032;
    static final int GOLD = -2709185;
    static final int LINE = 956301311;
    static final int MUTED = -4735800;
    static final Typeface NUMBERS = Typeface.create("sans-serif-condensed", 1);
    static final int ON_ACCENT = -15330806;
    static final int TEXT = -724502;

    static final class Geometry {
        float buttonHeight;
        float buttonRight;
        float buttonTop;
        float density;
        int holeRight;
        int holeTop;
        float hs;
        int screenH;
        int screenW;

        Geometry() {
        }

        int dp(float f) {
            return (int) ((f * this.density) + 0.5f);
        }

        boolean inHole(float f, float f2) {
            return f >= 0.0f && f < ((float) this.holeRight) && f2 >= ((float) this.holeTop);
        }
    }

    static final class PitchIcon extends View {
        private boolean active;
        private final Paint fill;
        private final Paint line;
        private final String position;

        PitchIcon(Activity activity, String str) {
            super(activity);
            Paint paint = new Paint(1);
            this.line = paint;
            Paint paint2 = new Paint(1);
            this.fill = paint2;
            this.position = str;
            paint.setStyle(Paint.Style.STROKE);
            paint2.setStyle(Paint.Style.FILL);
        }

        /* JADX WARN: Failed to restore switch over string. Please report as a decompilation issue */
        @Override // android.view.View
        protected void onDraw(Canvas canvas) {
            int i = this.active ? MlPanelKit.ON_ACCENT : MlPanelKit.MUTED;
            float width = getWidth();
            float height = getHeight();
            float f = 26.0f;
            float min = Math.min(width / 26.0f, height / 42.0f);
            float f2 = (width - (min * 26.0f)) / 2.0f;
            float f3 = (height - (42.0f * min)) / 2.0f;
            this.line.setColor(i);
            this.line.setAlpha(190);
            this.line.setStrokeWidth(Math.max(1.5f, 1.4f * min));
            this.fill.setColor(i);
            this.fill.setAlpha(230);
            String str = this.position;
            str.hashCode();
            char c = 65535;
            switch (str.hashCode()) {
                case -1648253006:
                    if (str.equals("midfield")) {
                        c = 0;
                        break;
                    }
                    break;
                case -1407259064:
                    if (str.equals("attack")) {
                        c = 1;
                        break;
                    }
                    break;
                case 1544916048:
                    if (str.equals("defence")) {
                        c = 2;
                        break;
                    }
                    break;
            }
            float f4 = 14.0f;
            switch (c) {
                case 0:
                    f = 14.0f;
                    f4 = 26.0f;
                    break;
                case 1:
                    f = 3.0f;
                    break;
                case 2:
                    f4 = 37.0f;
                    break;
                default:
                    f = 31.0f;
                    f4 = 41.0f;
                    break;
            }
            float f5 = 2.0f * min;
            float f6 = 1.5f * min;
            canvas.drawRoundRect(new RectF(f2 + f5, (f * min) + f3, (24.0f * min) + f2, (f4 * min) + f3), f6, f6, this.fill);
            float f7 = (1.0f * min) + f2;
            float f8 = f3 + f6;
            float f9 = f2 + (25.0f * min);
            float f10 = f3 + (40.5f * min);
            canvas.drawRoundRect(new RectF(f7, f8, f9, f10), f5, f5, this.line);
            float f11 = f3 + (21.0f * min);
            canvas.drawLine(f7, f11, f9, f11, this.line);
            float f12 = f2 + (13.0f * min);
            canvas.drawCircle(f12, f11, 4.5f * min, this.line);
            float f13 = f2 + (7.5f * min);
            float f14 = f2 + (18.5f * min);
            canvas.drawRect(f13, f8, f14, f3 + (6.5f * min), this.line);
            canvas.drawRect(f13, f3 + (35.0f * min), f14, f10, this.line);
            if ("gk".equals(this.position)) {
                canvas.drawCircle(f12, f3 + (38.2f * min), min * 1.8f, this.fill);
            }
        }

        void setActive(boolean z) {
            this.active = z;
            invalidate();
        }
    }

    private MlPanelKit() {
    }

    /* JADX INFO: Access modifiers changed from: package-private */
    public static void dismiss(Dialog dialog) {
        if (dialog != null) {
            try {
                if (dialog.isShowing()) {
                    dialog.dismiss();
                }
            } catch (Exception unused) {
            }
        }
    }

    static Geometry geometry(Activity activity) {
        int i;
        Geometry geometry = new Geometry();
        geometry.density = activity.getResources().getDisplayMetrics().density;
        Point point = new Point(activity.getResources().getDisplayMetrics().widthPixels, activity.getResources().getDisplayMetrics().heightPixels);
        try {
            activity.getWindowManager().getDefaultDisplay().getRealSize(point);
        } catch (Exception unused) {
        }
        geometry.screenW = Math.max(point.x, point.y);
        geometry.screenH = Math.min(point.x, point.y);
        int i2 = 0;
        try {
            Insets insetsIgnoringVisibility = activity.getWindowManager().getCurrentWindowMetrics().getWindowInsets().getInsetsIgnoringVisibility(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
            i = insetsIgnoringVisibility.left;
            try {
                i2 = insetsIgnoringVisibility.bottom;
            } catch (Throwable unused2) {
            }
        } catch (Throwable unused3) {
            i = 0;
        }
        geometry.hs = geometry.screenH / 1080.0f;
        geometry.buttonHeight = (float) (Math.pow(geometry.hs, 0.23d) * 90.0d);
        geometry.buttonTop = (geometry.screenH - ((geometry.hs * 18.0f) + (i2 * 0.62f))) - geometry.buttonHeight;
        geometry.buttonRight = i + (geometry.hs * 48.0f) + ((float) (Math.pow(geometry.hs, 0.85d) * 407.0d));
        geometry.holeRight = Math.round(geometry.buttonRight + (geometry.hs * 14.0f));
        geometry.holeTop = Math.round(geometry.buttonTop - (geometry.hs * 12.0f));
        return geometry;
    }

    static Dialog loading(Activity activity, Geometry geometry, String str) {
        LinearLayout linearLayout = new LinearLayout(activity);
        linearLayout.setOrientation(0);
        linearLayout.setGravity(17);
        linearLayout.setPadding(geometry.dp(18.0f), geometry.dp(10.0f), geometry.dp(22.0f), geometry.dp(10.0f));
        linearLayout.setBackground(rounded(-871689680, ACCENT, Math.max(1, geometry.dp(1.0f)), geometry.dp(14.0f)));
        ProgressBar progressBar = new ProgressBar(activity);
        progressBar.setIndeterminate(true);
        linearLayout.addView(progressBar, new LinearLayout.LayoutParams(geometry.dp(26.0f), geometry.dp(26.0f)));
        TextView textView = new TextView(activity);
        textView.setText(str);
        textView.setTextColor(TEXT);
        textView.setTextSize(15.0f);
        textView.setPadding(geometry.dp(12.0f), 0, 0, 0);
        linearLayout.addView(textView);
        int dp = geometry.dp(240.0f);
        int dp2 = geometry.dp(64.0f);
        return window(activity, linearLayout, (geometry.screenW - dp) / 2, (geometry.screenH - dp2) / 2, dp, dp2, false, geometry, null);
    }

    static Dialog message(Activity activity, Geometry geometry, String str, String str2) {
        LinearLayout linearLayout = new LinearLayout(activity);
        linearLayout.setOrientation(1);
        linearLayout.setGravity(1);
        linearLayout.setPadding(geometry.dp(26.0f), geometry.dp(20.0f), geometry.dp(26.0f), geometry.dp(18.0f));
        linearLayout.setBackground(rounded(-234155472, ACCENT, Math.max(1, geometry.dp(1.0f)), geometry.dp(16.0f)));
        if (str != null && !str.isEmpty()) {
            TextView textView = new TextView(activity);
            textView.setText(str);
            textView.setTextColor(ACCENT_TEXT);
            textView.setTextSize(17.0f);
            textView.setTypeface(null, 1);
            textView.setGravity(17);
            linearLayout.addView(textView, new LinearLayout.LayoutParams(-1, -2));
        }
        TextView textView2 = new TextView(activity);
        textView2.setText(str2);
        textView2.setTextColor(TEXT);
        textView2.setTextSize(14.0f);
        float f = 0.0f;
        textView2.setLineSpacing(0.0f, 1.25f);
        textView2.setGravity(17);
        LinearLayout.LayoutParams layoutParams = new LinearLayout.LayoutParams(0, 0, 1.0f);
        layoutParams.width = -1;
        if (str != null && !str.isEmpty()) {
            f = 8.0f;
        }
        layoutParams.topMargin = geometry.dp(f);
        linearLayout.addView(textView2, layoutParams);
        final Dialog[] dialogArr = new Dialog[1];
        Button button = new Button(activity);
        button.setText("知道了");
        button.setAllCaps(false);
        button.setTextSize(14.0f);
        button.setTypeface(null, 1);
        button.setTextColor(ON_ACCENT);
        button.setBackground(rounded(ACCENT, ACCENT, 0, geometry.dp(20.0f)));
        button.setOnClickListener(new View.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.MlPanelKit$$ExternalSyntheticLambda0
            @Override // android.view.View.OnClickListener
            public final void onClick(View view) {
                MlPanelKit.dismiss(dialogArr[0]);
            }
        });
        LinearLayout.LayoutParams layoutParams2 = new LinearLayout.LayoutParams(geometry.dp(150.0f), geometry.dp(40.0f));
        layoutParams2.topMargin = geometry.dp(14.0f);
        linearLayout.addView(button, layoutParams2);
        int min = Math.min(geometry.dp(440.0f), (int) (geometry.screenW * 0.55f));
        int min2 = Math.min(geometry.dp((str == null || str.isEmpty()) ? 190.0f : 220.0f), (int) (geometry.screenH * 0.8f));
        Dialog window = window(activity, linearLayout, (geometry.screenW - min) / 2, (geometry.screenH - min2) / 2, min, min2, true, geometry, null);
        dialogArr[0] = window;
        return window;
    }

    static Bitmap pointsIcon(Activity activity) {
        try {
            InputStream open = activity.getAssets().open("ml/points_icon.png");
            try {
                Bitmap decodeStream = BitmapFactory.decodeStream(open);
                if (open != null) {
                    open.close();
                }
                return decodeStream;
            } finally {
            }
        } catch (Exception unused) {
            return null;
        }
    }

    static View pricePill(Activity activity, Geometry geometry, int i, float f, boolean z) {
        LinearLayout linearLayout = new LinearLayout(activity);
        linearLayout.setOrientation(0);
        linearLayout.setGravity(16);
        linearLayout.setPadding(geometry.dp(5.0f), geometry.dp(2.0f), geometry.dp(9.0f), geometry.dp(2.0f));
        linearLayout.setBackground(rounded(868787292, ACCENT, Math.max(1, geometry.dp(1.0f)), geometry.dp(14.0f)));
        ImageView imageView = new ImageView(activity);
        Bitmap pointsIcon = pointsIcon(activity);
        if (pointsIcon != null) {
            imageView.setImageBitmap(pointsIcon);
        }
        int i2 = (int) (1.05f * f);
        linearLayout.addView(imageView, new LinearLayout.LayoutParams(i2, i2));
        TextView textView = new TextView(activity);
        textView.setText(String.valueOf(i));
        textView.setTypeface(NUMBERS);
        textView.setTextColor(z ? -1712268896 : ACCENT_TEXT);
        textView.setTextSize(0, f);
        textView.setPadding(geometry.dp(4.0f), 0, 0, 0);
        textView.setIncludeFontPadding(false);
        linearLayout.addView(textView);
        return linearLayout;
    }

    static GradientDrawable rounded(int i, int i2, int i3, float f) {
        GradientDrawable gradientDrawable = new GradientDrawable();
        gradientDrawable.setColor(i);
        gradientDrawable.setCornerRadius(f);
        if (i3 > 0) {
            gradientDrawable.setStroke(i3, i2);
        }
        return gradientDrawable;
    }

    static Dialog window(Activity activity, View view, int i, int i2, int i3, int i4, boolean z, final Geometry geometry, final Runnable runnable) {
        Dialog dialog = new Dialog(activity, android.R.style.Theme.Translucent.NoTitleBar) { // from class: org.efootballrevival.runtimeprobe.MlPanelKit.1
            @Override // android.app.Dialog
            public boolean onTouchEvent(MotionEvent motionEvent) {
                if (motionEvent.getAction() == 4 && runnable != null && geometry.inHole(motionEvent.getRawX(), motionEvent.getRawY())) {
                    runnable.run();
                }
                return super.onTouchEvent(motionEvent);
            }
        };
        dialog.requestWindowFeature(1);
        dialog.setCancelable(false);
        dialog.setContentView(view, new ViewGroup.LayoutParams(i3, i4));
        dialog.show();
        Window window = dialog.getWindow();
        if (window != null) {
            window.setBackgroundDrawable(new ColorDrawable(0));
            window.setWindowAnimations(0);
            window.setGravity(8388659);
            window.setLayout(i3, i4);
            window.clearFlags(2);
            window.setDimAmount(0.0f);
            window.addFlags((z ? 0 : 16) | 262952);
            WindowManager.LayoutParams attributes = window.getAttributes();
            attributes.x = i;
            attributes.y = i2;
            attributes.layoutInDisplayCutoutMode = 3;
            window.setAttributes(attributes);
        }
        return dialog;
    }
}
