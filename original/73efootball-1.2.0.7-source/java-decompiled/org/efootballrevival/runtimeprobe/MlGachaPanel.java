package org.efootballrevival.runtimeprobe;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.Dialog;
import android.content.DialogInterface;
import android.graphics.Outline;
import android.graphics.drawable.GradientDrawable;
import android.os.Handler;
import android.os.Looper;
import android.text.TextUtils;
import android.util.Log;
import android.view.View;
import android.view.ViewOutlineProvider;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.lang.ref.WeakReference;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.efootballrevival.runtimeprobe.MlGachaPanel;
import org.efootballrevival.runtimeprobe.MlPanelKit;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
public final class MlGachaPanel {
    private static boolean opening;
    private final Activity activity;
    private boolean busy;
    private volatile boolean closed;
    private Dialog contentDialog;
    private int contentH;
    private FrameLayout contentRoot;
    private int contentW;
    private int contentX;
    private int contentY;
    private final MlPanelKit.Geometry g;
    private Dialog loadingDialog;
    private LinearLayout oddsBar;
    private Dialog oddsDialog;
    private JSONObject resultCard;
    private boolean resultTurned;
    private JSONObject state;
    private JSONArray tenCards;
    private boolean[] tenTurned;
    private boolean windowsReady;
    private static final Handler main = new Handler(Looper.getMainLooper());
    private static WeakReference<MlGachaPanel> current = new WeakReference<>(null);
    private static final MlMarketPageSession pageSession = new MlMarketPageSession();
    private static final String[] POSITIONS = {"attack", "midfield", "defence", "gk"};
    private String position = "attack";
    private String contract = "standard";
    private final Map<String, JSONObject> showcases = new HashMap();
    private final List<Dialog> childDialogs = new ArrayList();
    private final List<MlPanelKit.PitchIcon> pitchIcons = new ArrayList();

    /* JADX INFO: Access modifiers changed from: private */
    final class FlipCard {
        final View back;
        final int color;
        final View front;
        final View glow;
        Runnable onTurn;
        final View sweep;
        boolean turned;
        final FrameLayout view;

        FlipCard(JSONObject jSONObject, int i, int i2, float f, float f2, boolean z) {
            FrameLayout frameLayout = new FrameLayout(MlGachaPanel.this.activity);
            this.view = frameLayout;
            int fxColor = MlGachaPanel.fxColor(jSONObject.optString("rarity"));
            this.color = fxColor;
            View cardFace = MlGachaPanel.this.cardFace(jSONObject, i, i2, f, f2, true);
            this.front = cardFace;
            View cardBack = MlGachaPanel.this.cardBack(i, i2);
            this.back = cardBack;
            View view = new View(MlGachaPanel.this.activity);
            this.glow = view;
            GradientDrawable gradientDrawable = new GradientDrawable();
            gradientDrawable.setGradientType(1);
            gradientDrawable.setGradientRadius(Math.max(i, i2) * 0.7f);
            int i3 = (fxColor == 0 ? 0 : fxColor) & 16777215;
            gradientDrawable.setColors(new int[]{(-805306368) | i3, i3});
            view.setBackground(gradientDrawable);
            view.setAlpha(0.0f);
            View view2 = new View(MlGachaPanel.this.activity);
            this.sweep = view2;
            view2.setBackground(new GradientDrawable(GradientDrawable.Orientation.LEFT_RIGHT, new int[]{16777215, -1996488705, 16777215}));
            view2.setAlpha(0.0f);
            frameLayout.addView(cardFace, new FrameLayout.LayoutParams(i, i2));
            frameLayout.addView(view, new FrameLayout.LayoutParams(i, i2));
            float f3 = i;
            frameLayout.addView(view2, new FrameLayout.LayoutParams((int) (0.35f * f3), i2));
            frameLayout.addView(cardBack, new FrameLayout.LayoutParams(i, i2));
            MlGachaPanel.roundClip(frameLayout, f3 * 0.06f);
            this.turned = z;
            cardFace.setVisibility(z ? 0 : 8);
            cardBack.setVisibility(this.turned ? 8 : 0);
            if (!this.turned || fxColor == 0) {
                return;
            }
            setBorder();
        }

        /* JADX INFO: Access modifiers changed from: private */
        public void effects() {
            if (this.color == 0 || MlGachaPanel.this.closed) {
                return;
            }
            setBorder();
            this.glow.setScaleX(0.6f);
            this.glow.setScaleY(0.6f);
            this.glow.animate().alpha(0.95f).scaleX(1.0f).scaleY(1.0f).setDuration(320L).withEndAction(new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlGachaPanel$FlipCard$$ExternalSyntheticLambda0
                @Override // java.lang.Runnable
                public final void run() {
                    MlGachaPanel.FlipCard.this.m214x4b123c14();
                }
            }).start();
            this.sweep.setTranslationX((-this.view.getWidth()) * 0.4f);
            this.sweep.setAlpha(1.0f);
            this.sweep.animate().translationX(this.view.getWidth() * 1.1f).setDuration(1100L).setStartDelay(250L).withEndAction(new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlGachaPanel$FlipCard$$ExternalSyntheticLambda1
                @Override // java.lang.Runnable
                public final void run() {
                    MlGachaPanel.FlipCard.this.m215x70a64515();
                }
            }).start();
        }

        private void setBorder() {
            if (this.front.getBackground() instanceof GradientDrawable) {
                ((GradientDrawable) this.front.getBackground()).setStroke(Math.max(2, MlGachaPanel.this.g.dp(2.0f)), this.color);
            }
        }

        /* renamed from: lambda$effects$1$org-efootballrevival-runtimeprobe-MlGachaPanel$FlipCard, reason: not valid java name */
        /* synthetic */ void m214x4b123c14() {
            this.glow.animate().alpha(0.0f).scaleX(1.3f).scaleY(1.3f).setDuration(900L).start();
        }

        /* renamed from: lambda$effects$2$org-efootballrevival-runtimeprobe-MlGachaPanel$FlipCard, reason: not valid java name */
        /* synthetic */ void m215x70a64515() {
            this.sweep.setAlpha(0.0f);
        }

        /* renamed from: lambda$turn$0$org-efootballrevival-runtimeprobe-MlGachaPanel$FlipCard, reason: not valid java name */
        /* synthetic */ void m216x5b10d8e8() {
            this.back.setVisibility(8);
            this.front.setRotationY(-90.0f);
            this.front.setVisibility(0);
            this.front.animate().rotationY(0.0f).setDuration(260L).withEndAction(new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlGachaPanel$FlipCard$$ExternalSyntheticLambda3
                @Override // java.lang.Runnable
                public final void run() {
                    MlGachaPanel.FlipCard.this.effects();
                }
            }).start();
        }

        /* JADX INFO: Access modifiers changed from: package-private */
        public void turn() {
            if (this.turned || MlGachaPanel.this.closed) {
                return;
            }
            this.turned = true;
            Runnable runnable = this.onTurn;
            if (runnable != null) {
                runnable.run();
            }
            float f = MlGachaPanel.this.activity.getResources().getDisplayMetrics().density * 8000.0f;
            this.back.setCameraDistance(f);
            this.front.setCameraDistance(f);
            this.back.animate().rotationY(90.0f).setDuration(220L).withEndAction(new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlGachaPanel$FlipCard$$ExternalSyntheticLambda2
                @Override // java.lang.Runnable
                public final void run() {
                    MlGachaPanel.FlipCard.this.m216x5b10d8e8();
                }
            }).start();
        }
    }

    private MlGachaPanel(Activity activity) {
        this.activity = activity;
        this.g = MlPanelKit.geometry(activity);
    }

    private boolean active() {
        JSONObject jSONObject = this.state;
        return (jSONObject == null || !jSONObject.optBoolean("active") || this.state.optBoolean("busy")) ? false : true;
    }

    private void assign(final JSONObject jSONObject) {
        final JSONArray optJSONArray = this.state.optJSONArray("roster");
        String[] strArr = new String[optJSONArray.length() + 1];
        int i = 0;
        strArr[0] = "加入空位（有空位时）";
        while (i < optJSONArray.length()) {
            int i2 = i + 1;
            strArr[i2] = "替换：" + description(optJSONArray.optJSONObject(i));
            i = i2;
        }
        final String optString = this.state.optString("revision");
        showDialog(new AlertDialog.Builder(this.activity, android.R.style.Theme.Material.Light.Dialog.Alert).setTitle("选择编入位置").setItems(strArr, new DialogInterface.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.MlGachaPanel$$ExternalSyntheticLambda14
            @Override // android.content.DialogInterface.OnClickListener
            public final void onClick(DialogInterface dialogInterface, int i3) {
                MlGachaPanel.this.m191lambda$assign$26$orgefootballrevivalruntimeprobeMlGachaPanel(jSONObject, optString, optJSONArray, dialogInterface, i3);
            }
        }).setNegativeButton("取消", (DialogInterface.OnClickListener) null));
    }

    /* JADX INFO: Access modifiers changed from: private */
    public View cardBack(int i, int i2) {
        FrameLayout frameLayout = new FrameLayout(this.activity);
        float f = i;
        float f2 = 0.06f * f;
        frameLayout.setBackground(MlPanelKit.rounded(-1946157056, 956301311, Math.max(1, this.g.dp(1.0f)), f2));
        View view = new View(this.activity);
        view.setBackground(MlPanelKit.rounded(0, 956301311, Math.max(1, this.g.dp(1.0f)), 0.04f * f));
        FrameLayout.LayoutParams layoutParams = new FrameLayout.LayoutParams(-1, -1);
        int i3 = (int) f2;
        layoutParams.setMargins(i3, i3, i3, i3);
        frameLayout.addView(view, layoutParams);
        TextView textView = new TextView(this.activity);
        textView.setText("◇");
        textView.setTextColor(-4735800);
        textView.setTextSize(0, f * 0.42f);
        textView.setGravity(17);
        frameLayout.addView(textView, new FrameLayout.LayoutParams(-1, -1, 17));
        return frameLayout;
    }

    /* JADX INFO: Access modifiers changed from: private */
    public View cardFace(JSONObject jSONObject, int i, int i2, float f, float f2, boolean z) {
        FrameLayout frameLayout = new FrameLayout(this.activity);
        float f3 = i;
        float f4 = 0.06f * f3;
        frameLayout.setBackground(MlPanelKit.rounded(-871689680, 956301311, Math.max(1, this.g.dp(1.0f)), f4));
        roundClip(frameLayout, f4);
        ImageView imageView = new ImageView(this.activity);
        imageView.setScaleType(ImageView.ScaleType.CENTER_CROP);
        frameLayout.addView(imageView, new FrameLayout.LayoutParams(-1, -1));
        long optLong = jSONObject.optLong("id", jSONObject.optJSONObject("identity") != null ? jSONObject.optJSONObject("identity").optLong("id") : 0L);
        if (optLong > 0) {
            MlCardArt.load(this.activity, optLong, imageView);
        }
        if (jSONObject.has("overall") && !jSONObject.isNull("overall")) {
            LinearLayout linearLayout = new LinearLayout(this.activity);
            linearLayout.setOrientation(1);
            linearLayout.setGravity(1);
            float f5 = f3 * f;
            linearLayout.addView(shadowText(String.valueOf(jSONObject.optInt("overall")), f5, -1, true));
            linearLayout.addView(shadowText(jSONObject.optString("position"), f5 * 0.42f, -1, true));
            FrameLayout.LayoutParams layoutParams = new FrameLayout.LayoutParams(-2, -2, 8388659);
            layoutParams.leftMargin = (int) f4;
            layoutParams.topMargin = (int) (f3 * 0.04f);
            frameLayout.addView(linearLayout, layoutParams);
        }
        TextView shadowText = shadowText(jSONObject.optString("name"), f3 * f2, -1, true);
        shadowText.setGravity(17);
        shadowText.setMaxLines(1);
        shadowText.setEllipsize(TextUtils.TruncateAt.END);
        FrameLayout.LayoutParams layoutParams2 = new FrameLayout.LayoutParams(-1, -2, 80);
        layoutParams2.bottomMargin = (int) (i2 * 0.07f);
        frameLayout.addView(shadowText, layoutParams2);
        if (z) {
            TextView shadowText2 = shadowText(jSONObject.optString("rarity_label", rarityLabel(jSONObject.optString("rarity"))), 0.075f * f3, -2709185, true);
            shadowText2.setBackground(MlPanelKit.rounded(-1291845632, 0, 0, 0.08f * f3));
            int i3 = (int) (0.05f * f3);
            int i4 = (int) (0.01f * f3);
            shadowText2.setPadding(i3, i4, i3, i4);
            FrameLayout.LayoutParams layoutParams3 = new FrameLayout.LayoutParams(-2, -2, 8388661);
            int i5 = (int) (f3 * 0.04f);
            layoutParams3.topMargin = i5;
            layoutParams3.rightMargin = i5;
            frameLayout.addView(shadowText2, layoutParams3);
        }
        return frameLayout;
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void closePanel() {
        pageSession.dismiss();
        closeWindows();
    }

    private void closeWindows() {
        if (this.closed) {
            return;
        }
        this.closed = true;
        MlPanelKit.dismiss(this.loadingDialog);
        Iterator it = new ArrayList(this.childDialogs).iterator();
        while (it.hasNext()) {
            try {
                ((Dialog) it.next()).dismiss();
            } catch (Exception unused) {
            }
        }
        this.childDialogs.clear();
        Dialog[] dialogArr = {this.contentDialog, this.oddsDialog};
        for (int i = 0; i < 2; i++) {
            Dialog dialog = dialogArr[i];
            if (dialog != null) {
                try {
                    if (dialog.isShowing()) {
                        dialog.dismiss();
                    }
                } catch (Exception unused2) {
                }
            }
        }
    }

    private void collection() {
        if (this.busy) {
            return;
        }
        final JSONArray rows = rows("players");
        if (rows.length() == 0) {
            notice("暂无签约球员，可先选择位置和合约抽取。");
            return;
        }
        int length = rows.length();
        String[] strArr = new String[length];
        for (int i = 0; i < length; i++) {
            strArr[i] = description(rows.optJSONObject(i));
        }
        showDialog(new AlertDialog.Builder(this.activity, android.R.style.Theme.Material.Light.Dialog.Alert).setTitle("大师联赛 · 已签约球员").setItems(strArr, new DialogInterface.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.MlGachaPanel$$ExternalSyntheticLambda5
            @Override // android.content.DialogInterface.OnClickListener
            public final void onClick(DialogInterface dialogInterface, int i2) {
                MlGachaPanel.this.m192x705e8d75(rows, dialogInterface, i2);
            }
        }).setNegativeButton("返回", (DialogInterface.OnClickListener) null));
    }

    private void confirmReset() {
        if (this.busy || this.closed) {
            return;
        }
        final AlertDialog create = new AlertDialog.Builder(this.activity, android.R.style.Theme.Material.Light.Dialog.Alert).setTitle("重置联赛").setMessage("将清空当前大师联赛的球队、已签约球员、点数和赛程，且无法恢复。\n重置后需退出大师联赛并重新进入。").setNegativeButton("取消", (DialogInterface.OnClickListener) null).setPositiveButton("确认重置 (5)", (DialogInterface.OnClickListener) null).create();
        this.childDialogs.add(create);
        final Runnable[] runnableArr = new Runnable[1];
        create.setOnDismissListener(new DialogInterface.OnDismissListener() { // from class: org.efootballrevival.runtimeprobe.MlGachaPanel$$ExternalSyntheticLambda1
            @Override // android.content.DialogInterface.OnDismissListener
            public final void onDismiss(DialogInterface dialogInterface) {
                MlGachaPanel.this.m193x5605d941(create, runnableArr, dialogInterface);
            }
        });
        create.show();
        final Button button = create.getButton(-1);
        button.setEnabled(false);
        button.setOnClickListener(new View.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.MlGachaPanel$$ExternalSyntheticLambda2
            @Override // android.view.View.OnClickListener
            public final void onClick(View view) {
                MlGachaPanel.this.m194x8fd07b20(create, view);
            }
        });
        final int[] iArr = {5};
        runnableArr[0] = new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlGachaPanel$$ExternalSyntheticLambda3
            @Override // java.lang.Runnable
            public final void run() {
                MlGachaPanel.lambda$confirmReset$19(create, iArr, button, runnableArr);
            }
        };
        main.postDelayed(runnableArr[0], 1000L);
    }

    private View contractCard(JSONObject jSONObject, int i, int i2, float f) {
        FrameLayout frameLayout;
        int i3;
        int i4;
        final String optString = jSONObject.optString("id");
        boolean equals = optString.equals(this.contract);
        int i5 = (int) (10.0f * f);
        LinearLayout linearLayout = new LinearLayout(this.activity);
        linearLayout.setOrientation(1);
        linearLayout.setPadding(i5, i5, i5, i5);
        linearLayout.setBackground(MlPanelKit.rounded(1711276032, equals ? -3627940 : 956301311, Math.max(1, this.g.dp(equals ? 2.0f : 1.0f)), 12.0f * f));
        linearLayout.setOnClickListener(new View.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.MlGachaPanel$$ExternalSyntheticLambda6
            @Override // android.view.View.OnClickListener
            public final void onClick(View view) {
                MlGachaPanel.this.m195x687dc396(optString, view);
            }
        });
        int i6 = i5 * 2;
        int i7 = i - i6;
        LinearLayout linearLayout2 = new LinearLayout(this.activity);
        linearLayout2.setGravity(16);
        TextView textView = new TextView(this.activity);
        textView.setText(jSONObject.optString("label"));
        textView.setTextColor(-724502);
        textView.setTypeface(null, 1);
        float f2 = 15.0f * f;
        textView.setTextSize(0, f2);
        textView.setIncludeFontPadding(false);
        linearLayout2.addView(textView, new LinearLayout.LayoutParams(0, -2, 1.0f));
        linearLayout2.addView(MlPanelKit.pricePill(this.activity, this.g, jSONObject.optInt("price"), f2, false));
        int i8 = (int) (26.0f * f);
        linearLayout.addView(linearLayout2, new LinearLayout.LayoutParams(i7, i8));
        int max = Math.max(this.g.dp(34.0f), Math.min(this.g.dp(52.0f), (int) (36.0f * f)));
        int i9 = (int) (8.0f * f);
        int i10 = (((i2 - i6) - i8) - max) - (i9 * 2);
        int min = Math.min(i7, (int) ((i10 * 480.0f) / 678.0f));
        FrameLayout frameLayout2 = new FrameLayout(this.activity);
        JSONObject showcase = showcase(jSONObject);
        if (showcase == null || min <= 0) {
            frameLayout = frameLayout2;
            i3 = i10;
            i4 = i9;
        } else {
            frameLayout = frameLayout2;
            i4 = i9;
            i3 = i10;
            frameLayout.addView(cardFace(showcase, min, i10, 0.2f, 0.115f, false), new FrameLayout.LayoutParams(min, i3, 1));
        }
        LinearLayout.LayoutParams layoutParams = new LinearLayout.LayoutParams(i7, i3);
        int i11 = i4;
        layoutParams.topMargin = i11;
        linearLayout.addView(frameLayout, layoutParams);
        LinearLayout linearLayout3 = new LinearLayout(this.activity);
        linearLayout3.setOrientation(0);
        int optInt = jSONObject.optInt("price");
        int optInt2 = jSONObject.optInt("ten_price", optInt * 9);
        String str = this.position;
        linearLayout3.addView(drawButton(str, optString, "1", optInt, 1, max, f), new LinearLayout.LayoutParams(0, max, 1.5f));
        View drawButton = drawButton(str, optString, "10", optInt2, 10, max, f);
        LinearLayout.LayoutParams layoutParams2 = new LinearLayout.LayoutParams(0, max, 3.0f);
        layoutParams2.leftMargin = i11;
        linearLayout3.addView(drawButton, layoutParams2);
        LinearLayout.LayoutParams layoutParams3 = new LinearLayout.LayoutParams(i7, max);
        layoutParams3.topMargin = i11;
        linearLayout.addView(linearLayout3, layoutParams3);
        linearLayout.setTag(optString);
        return linearLayout;
    }

    private String description(JSONObject jSONObject) {
        StringBuilder sb = new StringBuilder();
        sb.append(jSONObject.optString("name"));
        sb.append(" · ");
        sb.append(jSONObject.optString("rarity"));
        sb.append(" · Lv.");
        sb.append(jSONObject.optInt("level"));
        sb.append("/");
        sb.append(jSONObject.optInt("limit"));
        sb.append(jSONObject.optBoolean("in_squad") ? " · 在队" : "");
        sb.append(jSONObject.optBoolean("locked") ? " · 已锁定" : "");
        return sb.toString();
    }

    private void draw(String str, String str2, int i) {
        if (this.busy) {
            return;
        }
        this.contract = str2;
        try {
            request("draw", new JSONObject().put("draw_count", i).put("position", str).put("contract", str2).put("rqid", UUID.randomUUID().toString()));
        } catch (JSONException e) {
            notice(e.getMessage());
        }
    }

    /* JADX WARN: Removed duplicated region for block: B:10:0x0033  */
    /* JADX WARN: Removed duplicated region for block: B:13:0x0088  */
    /* JADX WARN: Removed duplicated region for block: B:16:0x00c9  */
    /* JADX WARN: Removed duplicated region for block: B:20:0x0037  */
    /*
        Code decompiled incorrectly, please refer to instructions dump.
        To view partially-correct add '--show-bad-code' argument
    */
    private android.view.View drawButton(final java.lang.String r13, final java.lang.String r14, java.lang.String r15, final int r16, final int r17, int r18, float r19) {
        /*
            r12 = this;
            r7 = r12
            boolean r0 = r12.active()
            r1 = 1
            r2 = 0
            if (r0 == 0) goto L1b
            boolean r0 = r7.busy
            if (r0 != 0) goto L1b
            org.json.JSONObject r0 = r7.state
            java.lang.String r3 = "point"
            int r0 = r0.optInt(r3)
            r6 = r16
            if (r0 < r6) goto L1d
            r3 = r1
            goto L1e
        L1b:
            r6 = r16
        L1d:
            r3 = r2
        L1e:
            android.widget.LinearLayout r8 = new android.widget.LinearLayout
            android.app.Activity r0 = r7.activity
            r8.<init>(r0)
            r8.setOrientation(r2)
            r0 = 17
            r8.setGravity(r0)
            r0 = 10
            r5 = r17
            if (r5 != r0) goto L37
            r0 = 1120445532(0x42c8a45c, float:100.321014)
            goto L3a
        L37:
            r0 = 868787292(0x33c8a45c, float:9.3431225E-8)
        L3a:
            org.efootballrevival.runtimeprobe.MlPanelKit$Geometry r4 = r7.g
            r9 = 1065353216(0x3f800000, float:1.0)
            int r4 = r4.dp(r9)
            int r1 = java.lang.Math.max(r1, r4)
            r4 = r18
            float r4 = (float) r4
            r10 = 1073741824(0x40000000, float:2.0)
            float r4 = r4 / r10
            r10 = -3627940(0xffffffffffc8a45c, float:NaN)
            android.graphics.drawable.GradientDrawable r0 = org.efootballrevival.runtimeprobe.MlPanelKit.rounded(r0, r10, r1, r4)
            r8.setBackground(r0)
            android.widget.TextView r0 = new android.widget.TextView
            android.app.Activity r1 = r7.activity
            r0.<init>(r1)
            r1 = r15
            r0.setText(r15)
            android.graphics.Typeface r1 = org.efootballrevival.runtimeprobe.MlPanelKit.NUMBERS
            r0.setTypeface(r1)
            r1 = -992864(0xfffffffffff0d9a0, float:NaN)
            r0.setTextColor(r1)
            r4 = 1099431936(0x41880000, float:17.0)
            float r4 = r4 * r19
            r0.setTextSize(r2, r4)
            r0.setIncludeFontPadding(r2)
            r8.addView(r0)
            android.widget.ImageView r0 = new android.widget.ImageView
            android.app.Activity r4 = r7.activity
            r0.<init>(r4)
            android.app.Activity r4 = r7.activity
            android.graphics.Bitmap r4 = org.efootballrevival.runtimeprobe.MlPanelKit.pointsIcon(r4)
            if (r4 == 0) goto L8b
            r0.setImageBitmap(r4)
        L8b:
            android.widget.LinearLayout$LayoutParams r4 = new android.widget.LinearLayout$LayoutParams
            r10 = 1094713344(0x41400000, float:12.0)
            float r10 = r10 * r19
            int r11 = (int) r10
            r4.<init>(r11, r11)
            r11 = 1086324736(0x40c00000, float:6.0)
            float r11 = r11 * r19
            int r11 = (int) r11
            r4.leftMargin = r11
            r8.addView(r0, r4)
            android.widget.TextView r0 = new android.widget.TextView
            android.app.Activity r4 = r7.activity
            r0.<init>(r4)
            java.lang.String r4 = java.lang.String.valueOf(r16)
            r0.setText(r4)
            android.graphics.Typeface r4 = org.efootballrevival.runtimeprobe.MlPanelKit.NUMBERS
            r0.setTypeface(r4)
            r0.setTextColor(r1)
            r0.setTextSize(r2, r10)
            r1 = 1077936128(0x40400000, float:3.0)
            float r1 = r1 * r19
            int r1 = (int) r1
            r0.setPadding(r1, r2, r2, r2)
            r0.setIncludeFontPadding(r2)
            r8.addView(r0)
            if (r3 == 0) goto Lc9
            goto Lcc
        Lc9:
            r9 = 1053609165(0x3ecccccd, float:0.4)
        Lcc:
            r8.setAlpha(r9)
            org.efootballrevival.runtimeprobe.MlGachaPanel$$ExternalSyntheticLambda23 r9 = new org.efootballrevival.runtimeprobe.MlGachaPanel$$ExternalSyntheticLambda23
            r0 = r9
            r1 = r12
            r2 = r3
            r3 = r13
            r4 = r14
            r5 = r17
            r6 = r16
            r0.<init>()
            r8.setOnClickListener(r9)
            return r8
        */
        throw new UnsupportedOperationException("Method not decompiled: org.efootballrevival.runtimeprobe.MlGachaPanel.drawButton(java.lang.String, java.lang.String, java.lang.String, int, int, int, float):android.view.View");
    }

    private String drawUnavailableReason(int i) {
        if (this.busy) {
            return "正在处理上一笔操作，请稍候";
        }
        JSONObject jSONObject = this.state;
        if (jSONObject == null || !jSONObject.optBoolean("active")) {
            return "请先创建大师联赛球队";
        }
        if (this.state.optBoolean("busy")) {
            return "还有一场比赛未结算，请先完成或处理该场比赛";
        }
        if (this.state.optInt("point") >= i) {
            return "请刷新面板后重试";
        }
        return "积分不足，本次需要 " + i + " 点";
    }

    private void ensureWindows() {
        if (this.windowsReady) {
            return;
        }
        this.windowsReady = true;
        int i = this.g.screenW;
        int i2 = this.g.screenH;
        Runnable runnable = new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlGachaPanel$$ExternalSyntheticLambda25
            @Override // java.lang.Runnable
            public final void run() {
                MlGachaPanel.this.closePanel();
            }
        };
        this.contentX = 0;
        float f = i2;
        this.contentY = (int) (0.105f * f);
        this.contentW = i;
        this.contentH = ((int) (this.g.buttonTop - (0.04f * f))) - this.contentY;
        FrameLayout frameLayout = new FrameLayout(this.activity);
        this.contentRoot = frameLayout;
        frameLayout.setClipChildren(false);
        Dialog window = MlPanelKit.window(this.activity, this.contentRoot, this.contentX, this.contentY, this.contentW, this.contentH, true, this.g, runnable);
        this.contentDialog = window;
        window.setOnDismissListener(new DialogInterface.OnDismissListener() { // from class: org.efootballrevival.runtimeprobe.MlGachaPanel$$ExternalSyntheticLambda26
            @Override // android.content.DialogInterface.OnDismissListener
            public final void onDismiss(DialogInterface dialogInterface) {
                MlGachaPanel.this.m197x3687ab09(dialogInterface);
            }
        });
        LinearLayout linearLayout = new LinearLayout(this.activity);
        this.oddsBar = linearLayout;
        linearLayout.setOrientation(0);
        this.oddsBar.setGravity(16);
        this.oddsBar.setPadding(this.g.dp(12.0f), 0, this.g.dp(12.0f), 0);
        this.oddsBar.setBackground(MlPanelKit.rounded(1711276032, 956301311, Math.max(1, this.g.dp(1.0f)), this.g.dp(10.0f)));
        float f2 = i;
        int i3 = this.g.holeRight + ((int) (0.02f * f2));
        this.oddsDialog = MlPanelKit.window(this.activity, this.oddsBar, i3, (int) (this.g.buttonTop - (0.012f * f)), ((int) (f2 * 0.97f)) - i3, (int) (this.g.buttonHeight + (f * 0.024f)), false, this.g, null);
    }

    private JSONObject findContract(String str, String str2) {
        JSONObject findPosition = findPosition(str);
        JSONArray optJSONArray = findPosition == null ? null : findPosition.optJSONArray("contracts");
        for (int i = 0; optJSONArray != null && i < optJSONArray.length(); i++) {
            JSONObject optJSONObject = optJSONArray.optJSONObject(i);
            if (optJSONObject != null && str2.equals(optJSONObject.optString("id"))) {
                return optJSONObject;
            }
        }
        return null;
    }

    private JSONObject findPosition(String str) {
        JSONArray rows = rows("positions");
        for (int i = 0; i < rows.length(); i++) {
            JSONObject optJSONObject = rows.optJSONObject(i);
            if (optJSONObject != null && str.equals(optJSONObject.optString("id"))) {
                return optJSONObject;
            }
        }
        return null;
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static int fxColor(String str) {
        if (str == null) {
            str = "";
        }
        str.hashCode();
        switch (str) {
            case "ShowTime":
                return -4294401;
            case "Legendary":
                return -12966;
            case "Epic":
                return -42326;
            case "BigTime":
                return -8853761;
            default:
                return 0;
        }
    }

    private JSONObject identity(JSONObject jSONObject) throws JSONException {
        return new JSONObject().put("gameplayer_id", jSONObject.getJSONObject("identity")).put("rqid", UUID.randomUUID().toString());
    }

    private static JSONObject jsonOf(String str, Object obj) {
        try {
            return new JSONObject().put(str, obj);
        } catch (JSONException unused) {
            return new JSONObject();
        }
    }

    static /* synthetic */ void lambda$confirmReset$19(AlertDialog alertDialog, int[] iArr, Button button, Runnable[] runnableArr) {
        if (alertDialog.isShowing()) {
            int i = iArr[0] - 1;
            iArr[0] = i;
            if (i <= 0) {
                button.setText("确认重置");
                button.setEnabled(true);
                return;
            }
            button.setText("确认重置 (" + iArr[0] + ")");
            main.postDelayed(runnableArr[0], 1000L);
        }
    }

    static /* synthetic */ void lambda$openFromMarket$0() {
        MlGachaPanel mlGachaPanel = current.get();
        MlMarketPageSession mlMarketPageSession = pageSession;
        if (!mlMarketPageSession.accepts(mlMarketPageSession.ticket()) || opening) {
            return;
        }
        if (mlGachaPanel == null || mlGachaPanel.closed) {
            opening = true;
            openWhenReady(0, mlMarketPageSession.ticket());
        }
    }

    static /* synthetic */ void lambda$openWhenReady$1(long j, int i) {
        if (pageSession.accepts(j)) {
            MlGachaPanel mlGachaPanel = current.get();
            if (mlGachaPanel != null && !mlGachaPanel.closed) {
                opening = false;
                return;
            }
            try {
                Object invoke = Class.forName("com.epicgames.ue4.GameActivity").getMethod("Get", new Class[0]).invoke(null, new Object[0]);
                if (!(invoke instanceof Activity)) {
                    retryOpen(i, j, "activity unavailable");
                    return;
                }
                Activity activity = (Activity) invoke;
                if (!activity.isFinishing() && !activity.isDestroyed()) {
                    if (activity.hasWindowFocus() && activity.getWindow().getDecorView().isAttachedToWindow()) {
                        MlGachaPanel mlGachaPanel2 = new MlGachaPanel(activity);
                        current = new WeakReference<>(mlGachaPanel2);
                        opening = false;
                        Log.i("ML_GACHA_UI", "requesting panel snapshot");
                        mlGachaPanel2.request("list", new JSONObject());
                        return;
                    }
                    retryOpen(i, j, "window not ready");
                    return;
                }
                retryOpen(i, j, "activity closing");
            } catch (Exception e) {
                Log.e("ML_GACHA_UI", "open failed", e);
                retryOpen(i, j, e.getClass().getSimpleName());
            }
        }
    }

    static void nativePage(boolean z, String str) {
        MlMarketPageSession mlMarketPageSession = pageSession;
        if (!mlMarketPageSession.update(z, str)) {
            if (mlMarketPageSession.accepts(mlMarketPageSession.ticket())) {
                openFromMarket();
                return;
            }
            return;
        }
        opening = false;
        MlGachaPanel mlGachaPanel = current.get();
        if (mlGachaPanel != null) {
            mlGachaPanel.closeWindows();
        }
        if (mlMarketPageSession.accepts(mlMarketPageSession.ticket())) {
            openFromMarket();
        }
    }

    private void notice(String str) {
        showDialog(new AlertDialog.Builder(this.activity, android.R.style.Theme.Material.Light.Dialog.Alert).setTitle("大师联赛").setMessage(str).setPositiveButton("知道了", (DialogInterface.OnClickListener) null));
    }

    public static void openFromMarket() {
        main.post(new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlGachaPanel$$ExternalSyntheticLambda24
            @Override // java.lang.Runnable
            public final void run() {
                MlGachaPanel.lambda$openFromMarket$0();
            }
        });
    }

    private static void openWhenReady(final int i, final long j) {
        main.postDelayed(new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlGachaPanel$$ExternalSyntheticLambda12
            @Override // java.lang.Runnable
            public final void run() {
                MlGachaPanel.lambda$openWhenReady$1(j, i);
            }
        }, 350L);
    }

    private static String percent(double d) {
        if (d <= 0.0d) {
            return "—";
        }
        if (d < 1.0d) {
            return String.format(Locale.US, "%.2f%%", Double.valueOf(d));
        }
        if (Math.abs(d - Math.round(d)) >= 1.0E-9d) {
            return String.format(Locale.US, "%.1f%%", Double.valueOf(d));
        }
        return Math.round(d) + "%";
    }

    private void player(final JSONObject jSONObject) {
        final String[] strArr = new String[4];
        strArr[0] = "编入球队 / 替换球员";
        strArr[1] = jSONObject.optBoolean("locked") ? "解锁" : "锁定";
        strArr[2] = "培养升一级 · " + this.state.optInt("train_price") + " 点";
        strArr[3] = "出售 · +" + jSONObject.optInt("sell_point", this.state.optInt("sell_price")) + " 点";
        showDialog(new AlertDialog.Builder(this.activity, android.R.style.Theme.Material.Light.Dialog.Alert).setTitle(description(jSONObject)).setItems(strArr, new DialogInterface.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.MlGachaPanel$$ExternalSyntheticLambda11
            @Override // android.content.DialogInterface.OnClickListener
            public final void onClick(DialogInterface dialogInterface, int i) {
                MlGachaPanel.this.m199lambda$player$25$orgefootballrevivalruntimeprobeMlGachaPanel(jSONObject, strArr, dialogInterface, i);
            }
        }).setNegativeButton("返回", (DialogInterface.OnClickListener) null));
    }

    private static String rarityLabel(String str) {
        if (str == null) {
            str = "";
        }
        str.hashCode();
        switch (str) {
            case "ShowTime":
                return "Show Time";
            case "Featured":
                return "精选";
            case "Legendary":
                return "传奇";
            case "Epic":
                return "史诗";
            case "Trending":
                return "状态火热";
            case "BigTime":
                return "Big Time";
            default:
                return "普通";
        }
    }

    private void render() {
        LinearLayout linearLayout;
        int i;
        int i2;
        int i3;
        if (!this.windowsReady || this.state == null || this.closed) {
            return;
        }
        this.contentRoot.removeAllViews();
        this.pitchIcons.clear();
        int i4 = this.contentW;
        int i5 = this.contentH;
        float f = i5;
        float f2 = f / 285.0f;
        float f3 = i4;
        int max = Math.max(this.g.dp(8.0f), (int) (0.016f * f3));
        int max2 = Math.max(this.g.dp(8.0f), (int) (0.013f * f3));
        int max3 = Math.max(this.g.dp(46.0f), (int) (f3 * 0.067f));
        int i6 = (int) ((f * 480.0f) / 678.0f);
        int i7 = (((i4 - (max * 2)) - max3) - i6) - (max2 * 2);
        float f4 = 10.0f * f2;
        int i8 = (int) f4;
        int i9 = (i7 - (i8 * 2)) / 3;
        LinearLayout linearLayout2 = new LinearLayout(this.activity);
        linearLayout2.setOrientation(1);
        linearLayout2.setGravity(1);
        linearLayout2.setPadding(this.g.dp(3.0f), this.g.dp(4.0f), this.g.dp(3.0f), this.g.dp(4.0f));
        float f5 = 12.0f * f2;
        linearLayout2.setBackground(MlPanelKit.rounded(1711276032, 956301311, Math.max(1, this.g.dp(1.0f)), f5));
        String[] strArr = POSITIONS;
        int length = strArr.length;
        int i10 = 0;
        while (i10 < length) {
            final String str = strArr[i10];
            String[] strArr2 = strArr;
            int i11 = length;
            FrameLayout frameLayout = new FrameLayout(this.activity);
            boolean equals = str.equals(this.position);
            int i12 = i7;
            int i13 = (int) (max3 * 0.74f);
            int i14 = max;
            float f6 = i13;
            int i15 = max3;
            int i16 = i6;
            float f7 = f5;
            int min = (int) Math.min(f6 * 1.26f, ((i5 - this.g.dp(8.0f)) / 5.0f) * 0.9f);
            FrameLayout frameLayout2 = new FrameLayout(this.activity);
            if (equals) {
                i3 = i8;
                frameLayout2.setBackground(MlPanelKit.rounded(-3627940, 0, 0, f4));
            } else {
                i3 = i8;
            }
            MlPanelKit.PitchIcon pitchIcon = new MlPanelKit.PitchIcon(this.activity, str);
            pitchIcon.setActive(equals);
            int i17 = (int) (f6 * 0.56f);
            frameLayout2.addView(pitchIcon, new FrameLayout.LayoutParams(i17, (int) Math.min(min * 0.72f, (i17 * 42.0f) / 26.0f), 17));
            frameLayout.addView(frameLayout2, new FrameLayout.LayoutParams(i13, min, 17));
            frameLayout.setOnClickListener(new View.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.MlGachaPanel$$ExternalSyntheticLambda15
                @Override // android.view.View.OnClickListener
                public final void onClick(View view) {
                    MlGachaPanel.this.m200lambda$render$10$orgefootballrevivalruntimeprobeMlGachaPanel(str, view);
                }
            });
            linearLayout2.addView(frameLayout, new LinearLayout.LayoutParams(-1, 0, 1.0f));
            i10++;
            strArr = strArr2;
            length = i11;
            i7 = i12;
            max = i14;
            i6 = i16;
            max3 = i15;
            f5 = f7;
            i8 = i3;
            f4 = f4;
        }
        int i18 = i8;
        float f8 = f5;
        int i19 = max;
        int i20 = max3;
        int i21 = i6;
        int i22 = i7;
        TextView textView = new TextView(this.activity);
        textView.setText("管理");
        textView.setContentDescription("大师联赛球员库：阵容、训练、锁定与解约");
        textView.setGravity(17);
        textView.setTextColor(-4735800);
        textView.setTextSize(0, 13.0f * f2);
        textView.setOnClickListener(new View.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.MlGachaPanel$$ExternalSyntheticLambda16
            @Override // android.view.View.OnClickListener
            public final void onClick(View view) {
                MlGachaPanel.this.m201lambda$render$11$orgefootballrevivalruntimeprobeMlGachaPanel(view);
            }
        });
        linearLayout2.addView(textView, new LinearLayout.LayoutParams(-1, 0, 0.8f));
        TextView textView2 = new TextView(this.activity);
        textView2.setText("重置\n联赛");
        textView2.setContentDescription("重置大师联赛：清空球队与球员，需等待5秒确认");
        textView2.setGravity(17);
        textView2.setTextColor(-34182);
        textView2.setTextSize(0, 11.0f * f2);
        textView2.setOnClickListener(new View.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.MlGachaPanel$$ExternalSyntheticLambda17
            @Override // android.view.View.OnClickListener
            public final void onClick(View view) {
                MlGachaPanel.this.m202lambda$render$12$orgefootballrevivalruntimeprobeMlGachaPanel(view);
            }
        });
        linearLayout2.addView(textView2, new LinearLayout.LayoutParams(-1, 0, 0.8f));
        LinearLayout linearLayout3 = new LinearLayout(this.activity);
        linearLayout3.setOrientation(0);
        JSONObject findPosition = findPosition(this.position);
        JSONArray jSONArray = findPosition == null ? new JSONArray() : findPosition.optJSONArray("contracts");
        int i23 = 0;
        while (jSONArray != null && i23 < jSONArray.length()) {
            JSONObject optJSONObject = jSONArray.optJSONObject(i23);
            if (optJSONObject == null) {
                i2 = i18;
            } else {
                LinearLayout.LayoutParams layoutParams = new LinearLayout.LayoutParams(i9, i5);
                i2 = i18;
                if (i23 > 0) {
                    layoutParams.leftMargin = i2;
                }
                linearLayout3.addView(contractCard(optJSONObject, i9, i5, f2), layoutParams);
            }
            i23++;
            i18 = i2;
        }
        FrameLayout frameLayout3 = new FrameLayout(this.activity);
        frameLayout3.setBackground(MlPanelKit.rounded(1711276032, 956301311, Math.max(1, this.g.dp(1.0f)), f8));
        JSONObject jSONObject = this.resultCard;
        if (jSONObject != null) {
            linearLayout = linearLayout2;
            final FlipCard flipCard = new FlipCard(jSONObject, i21, i5, 0.23f, 0.095f, this.resultTurned);
            flipCard.onTurn = new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlGachaPanel$$ExternalSyntheticLambda18
                @Override // java.lang.Runnable
                public final void run() {
                    MlGachaPanel.this.m203lambda$render$13$orgefootballrevivalruntimeprobeMlGachaPanel();
                }
            };
            i = i21;
            frameLayout3.addView(flipCard.view, new FrameLayout.LayoutParams(i, i5));
            flipCard.view.setOnClickListener(new View.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.MlGachaPanel$$ExternalSyntheticLambda19
                @Override // android.view.View.OnClickListener
                public final void onClick(View view) {
                    MlGachaPanel.FlipCard.this.turn();
                }
            });
        } else {
            linearLayout = linearLayout2;
            i = i21;
        }
        FrameLayout.LayoutParams layoutParams2 = new FrameLayout.LayoutParams(i20, i5);
        layoutParams2.leftMargin = i19;
        this.contentRoot.addView(linearLayout, layoutParams2);
        FrameLayout.LayoutParams layoutParams3 = new FrameLayout.LayoutParams(i22, i5);
        int i24 = i20 + i19 + max2;
        layoutParams3.leftMargin = i24;
        this.contentRoot.addView(linearLayout3, layoutParams3);
        FrameLayout.LayoutParams layoutParams4 = new FrameLayout.LayoutParams(i, i5);
        layoutParams4.leftMargin = i24 + i22 + max2;
        this.contentRoot.addView(frameLayout3, layoutParams4);
        if (this.tenCards != null) {
            this.contentRoot.addView(tenOverlay(i24, i22 + max2 + i, i5, f2));
        }
        updateOdds(f2);
    }

    private void request(final String str, final JSONObject jSONObject) {
        if (this.busy || this.closed) {
            return;
        }
        MlMarketPageSession mlMarketPageSession = pageSession;
        final long ticket = mlMarketPageSession.ticket();
        if (mlMarketPageSession.accepts(ticket)) {
            this.busy = true;
            MlPanelKit.dismiss(this.loadingDialog);
            try {
                this.loadingDialog = MlPanelKit.loading(this.activity, this.g, "draw".equals(str) ? "正在抽取…" : "正在加载…");
            } catch (Exception e) {
                Log.w("ML_GACHA_UI", "loading notice failed", e);
            }
            if (this.windowsReady) {
                render();
            }
            new Thread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlGachaPanel$$ExternalSyntheticLambda10
                @Override // java.lang.Runnable
                public final void run() {
                    MlGachaPanel.this.m210lambda$request$9$orgefootballrevivalruntimeprobeMlGachaPanel(ticket, str, jSONObject);
                }
            }, "ml-acquisition").start();
        }
    }

    private static void retryOpen(int i, long j, String str) {
        if (pageSession.accepts(j)) {
            if (i < 10) {
                openWhenReady(i + 1, j);
                return;
            }
            opening = false;
            Log.w("ML_GACHA_UI", "open exhausted: " + str);
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static void roundClip(View view, final float f) {
        view.setClipToOutline(true);
        view.setOutlineProvider(new ViewOutlineProvider() { // from class: org.efootballrevival.runtimeprobe.MlGachaPanel.1
            @Override // android.view.ViewOutlineProvider
            public void getOutline(View view2, Outline outline) {
                outline.setRoundRect(0, 0, view2.getWidth(), view2.getHeight(), f);
            }
        });
    }

    private JSONArray rows(String str) {
        JSONObject jSONObject = this.state;
        JSONArray optJSONArray = jSONObject == null ? null : jSONObject.optJSONArray(str);
        return optJSONArray == null ? new JSONArray() : optJSONArray;
    }

    private TextView shadowText(String str, float f, int i, boolean z) {
        TextView textView = new TextView(this.activity);
        textView.setText(str);
        textView.setTextColor(i);
        textView.setTextSize(0, f);
        textView.setIncludeFontPadding(false);
        textView.setShadowLayer(Math.max(2.0f, f * 0.18f), 0.0f, 1.0f, -16777216);
        if (z) {
            textView.setTypeface(null, 1);
        }
        return textView;
    }

    private void showDialog(AlertDialog.Builder builder) {
        if (this.closed || this.activity.isDestroyed()) {
            return;
        }
        final AlertDialog create = builder.create();
        this.childDialogs.add(create);
        create.setOnDismissListener(new DialogInterface.OnDismissListener() { // from class: org.efootballrevival.runtimeprobe.MlGachaPanel$$ExternalSyntheticLambda0
            @Override // android.content.DialogInterface.OnDismissListener
            public final void onDismiss(DialogInterface dialogInterface) {
                MlGachaPanel.this.m211x35c20938(create, dialogInterface);
            }
        });
        create.show();
    }

    private JSONObject showcase(JSONObject jSONObject) {
        String str = this.position + "/" + jSONObject.optString("id");
        if (!this.showcases.containsKey(str)) {
            this.showcases.put(str, jSONObject.optJSONObject("showcase"));
        }
        return this.showcases.get(str);
    }

    private View tenOverlay(int i, int i2, int i3, float f) {
        final int i4;
        FrameLayout frameLayout = new FrameLayout(this.activity);
        float f2 = f * 12.0f;
        frameLayout.setBackground(MlPanelKit.rounded(-1946024418, 956301311, Math.max(1, this.g.dp(1.0f)), f2));
        int i5 = (int) (((i3 * 0.86f) - f2) / 2.0f);
        int i6 = (int) ((i5 * 480.0f) / 678.0f);
        int i7 = (int) (10.0f * f);
        LinearLayout linearLayout = new LinearLayout(this.activity);
        linearLayout.setOrientation(1);
        int i8 = 0;
        int i9 = 0;
        while (i9 < 2) {
            LinearLayout linearLayout2 = new LinearLayout(this.activity);
            linearLayout2.setOrientation(i8);
            int i10 = i8;
            while (i10 < 5 && (i4 = (i9 * 5) + i10) < this.tenCards.length()) {
                int i11 = i10;
                LinearLayout linearLayout3 = linearLayout2;
                int i12 = i9;
                LinearLayout linearLayout4 = linearLayout;
                int i13 = i7;
                float f3 = f2;
                int i14 = i6;
                final FlipCard flipCard = new FlipCard(this.tenCards.optJSONObject(i4), i6, i5, 0.3f, 0.11f, this.tenTurned[i4]);
                flipCard.onTurn = new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlGachaPanel$$ExternalSyntheticLambda7
                    @Override // java.lang.Runnable
                    public final void run() {
                        MlGachaPanel.this.m212x9a196b6d(i4);
                    }
                };
                flipCard.view.setOnClickListener(new View.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.MlGachaPanel$$ExternalSyntheticLambda8
                    @Override // android.view.View.OnClickListener
                    public final void onClick(View view) {
                        MlGachaPanel.FlipCard.this.turn();
                    }
                });
                LinearLayout.LayoutParams layoutParams = new LinearLayout.LayoutParams(i14, i5);
                if (i11 > 0) {
                    layoutParams.leftMargin = i13;
                }
                linearLayout3.addView(flipCard.view, layoutParams);
                i10 = i11 + 1;
                i7 = i13;
                linearLayout = linearLayout4;
                linearLayout2 = linearLayout3;
                i6 = i14;
                i9 = i12;
                f2 = f3;
            }
            LinearLayout linearLayout5 = linearLayout2;
            int i15 = i9;
            LinearLayout linearLayout6 = linearLayout;
            int i16 = i7;
            float f4 = f2;
            int i17 = i6;
            LinearLayout.LayoutParams layoutParams2 = new LinearLayout.LayoutParams(-2, i5);
            if (i15 > 0) {
                layoutParams2.topMargin = i16;
            }
            linearLayout6.addView(linearLayout5, layoutParams2);
            i9 = i15 + 1;
            i7 = i16;
            linearLayout = linearLayout6;
            i6 = i17;
            f2 = f4;
            i8 = 0;
        }
        frameLayout.addView(linearLayout, new FrameLayout.LayoutParams(-2, -2, 17));
        TextView textView = new TextView(this.activity);
        textView.setText("×");
        textView.setGravity(17);
        textView.setTextColor(-1);
        textView.setTextSize(0, 17.0f * f);
        textView.setBackground(MlPanelKit.rounded(1929379840, 956301311, Math.max(1, this.g.dp(1.0f)), 14.0f * f));
        textView.setOnClickListener(new View.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.MlGachaPanel$$ExternalSyntheticLambda9
            @Override // android.view.View.OnClickListener
            public final void onClick(View view) {
                MlGachaPanel.this.m213xdaeaf2b(view);
            }
        });
        int i18 = (int) (28.0f * f);
        FrameLayout.LayoutParams layoutParams3 = new FrameLayout.LayoutParams(i18, i18, 8388661);
        layoutParams3.topMargin = i7;
        layoutParams3.rightMargin = (int) f2;
        frameLayout.addView(textView, layoutParams3);
        FrameLayout.LayoutParams layoutParams4 = new FrameLayout.LayoutParams(i2, i3);
        layoutParams4.leftMargin = i;
        frameLayout.setLayoutParams(layoutParams4);
        return frameLayout;
    }

    private void updateOdds(float f) {
        this.oddsBar.removeAllViews();
        JSONObject findContract = findContract(this.position, this.contract);
        if (findContract == null) {
            return;
        }
        float height = this.oddsBar.getHeight() > 0 ? this.oddsBar.getHeight() : (int) (this.g.buttonHeight + (this.g.screenH * 0.024f));
        float f2 = height / 48.0f;
        TextView textView = new TextView(this.activity);
        textView.setText("卡包概率\n" + findContract.optString("label"));
        textView.setTextColor(-724502);
        textView.setTypeface(null, 1);
        textView.setTextSize(0, 12.0f * f2);
        textView.setLineSpacing(0.0f, 1.05f);
        textView.setPadding(0, 0, this.g.dp(10.0f), 0);
        this.oddsBar.addView(textView);
        View view = new View(this.activity);
        view.setBackgroundColor(956301311);
        this.oddsBar.addView(view, new LinearLayout.LayoutParams(Math.max(1, this.g.dp(1.0f)), (int) (height * 0.6f)));
        JSONArray optJSONArray = findContract.optJSONArray("odds");
        int i = 0;
        while (optJSONArray != null && i < optJSONArray.length()) {
            JSONObject optJSONObject = optJSONArray.optJSONObject(i);
            if (optJSONObject != null) {
                LinearLayout linearLayout = new LinearLayout(this.activity);
                linearLayout.setOrientation(1);
                linearLayout.setGravity(17);
                TextView textView2 = new TextView(this.activity);
                textView2.setText(percent(optJSONObject.optDouble("percent")));
                textView2.setTypeface(null, 1);
                textView2.setTextColor(i < 4 ? -2709185 : -724502);
                textView2.setTextSize(0, 13.0f * f2);
                textView2.setIncludeFontPadding(false);
                TextView textView3 = new TextView(this.activity);
                textView3.setText(optJSONObject.optString("label"));
                textView3.setTextColor(-4735800);
                textView3.setTextSize(0, f2 * 10.0f);
                textView3.setIncludeFontPadding(false);
                linearLayout.addView(textView2);
                linearLayout.addView(textView3);
                this.oddsBar.addView(linearLayout, new LinearLayout.LayoutParams(0, -2, 1.0f));
            }
            i++;
        }
    }

    /* renamed from: lambda$assign$26$org-efootballrevival-runtimeprobe-MlGachaPanel, reason: not valid java name */
    /* synthetic */ void m191lambda$assign$26$orgefootballrevivalruntimeprobeMlGachaPanel(JSONObject jSONObject, String str, JSONArray jSONArray, DialogInterface dialogInterface, int i) {
        try {
            JSONObject put = identity(jSONObject).put("revision", str);
            if (i > 0) {
                put.put("replace", jSONArray.getJSONObject(i - 1).getJSONObject("identity"));
            }
            request("assign", put);
        } catch (JSONException e) {
            notice(e.getMessage());
        }
    }

    /* renamed from: lambda$collection$23$org-efootballrevival-runtimeprobe-MlGachaPanel, reason: not valid java name */
    /* synthetic */ void m192x705e8d75(JSONArray jSONArray, DialogInterface dialogInterface, int i) {
        player(jSONArray.optJSONObject(i));
    }

    /* renamed from: lambda$confirmReset$17$org-efootballrevival-runtimeprobe-MlGachaPanel, reason: not valid java name */
    /* synthetic */ void m193x5605d941(AlertDialog alertDialog, Runnable[] runnableArr, DialogInterface dialogInterface) {
        this.childDialogs.remove(alertDialog);
        main.removeCallbacks(runnableArr[0]);
    }

    /* renamed from: lambda$confirmReset$18$org-efootballrevival-runtimeprobe-MlGachaPanel, reason: not valid java name */
    /* synthetic */ void m194x8fd07b20(AlertDialog alertDialog, View view) {
        alertDialog.dismiss();
        request("reset", jsonOf("confirm", true));
    }

    /* renamed from: lambda$contractCard$15$org-efootballrevival-runtimeprobe-MlGachaPanel, reason: not valid java name */
    /* synthetic */ void m195x687dc396(String str, View view) {
        if (this.busy) {
            return;
        }
        this.contract = str;
        render();
    }

    /* renamed from: lambda$drawButton$16$org-efootballrevival-runtimeprobe-MlGachaPanel, reason: not valid java name */
    /* synthetic */ void m196xb48cba09(boolean z, String str, String str2, int i, int i2, View view) {
        if (z) {
            draw(str, str2, i);
        } else {
            notice(drawUnavailableReason(i2));
        }
    }

    /* renamed from: lambda$ensureWindows$2$org-efootballrevival-runtimeprobe-MlGachaPanel, reason: not valid java name */
    /* synthetic */ void m197x3687ab09(DialogInterface dialogInterface) {
        if (this.closed) {
            return;
        }
        closePanel();
    }

    /* renamed from: lambda$player$24$org-efootballrevival-runtimeprobe-MlGachaPanel, reason: not valid java name */
    /* synthetic */ void m198lambda$player$24$orgefootballrevivalruntimeprobeMlGachaPanel(JSONObject jSONObject, String str, DialogInterface dialogInterface, int i) {
        try {
            request(str, identity(jSONObject).put("locked", !jSONObject.optBoolean("locked")));
        } catch (JSONException e) {
            notice(e.getMessage());
        }
    }

    /* renamed from: lambda$player$25$org-efootballrevival-runtimeprobe-MlGachaPanel, reason: not valid java name */
    /* synthetic */ void m199lambda$player$25$orgefootballrevivalruntimeprobeMlGachaPanel(final JSONObject jSONObject, String[] strArr, DialogInterface dialogInterface, int i) {
        if (this.busy) {
            return;
        }
        if (i == 0) {
            assign(jSONObject);
            return;
        }
        final String str = i == 1 ? "lock" : i == 2 ? "train" : "sell";
        showDialog(new AlertDialog.Builder(this.activity, android.R.style.Theme.Material.Light.Dialog.Alert).setTitle(strArr[i]).setMessage("确认对 " + jSONObject.optString("name") + " 执行此操作？").setNegativeButton("取消", (DialogInterface.OnClickListener) null).setPositiveButton("确认", new DialogInterface.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.MlGachaPanel$$ExternalSyntheticLambda13
            @Override // android.content.DialogInterface.OnClickListener
            public final void onClick(DialogInterface dialogInterface2, int i2) {
                MlGachaPanel.this.m198lambda$player$24$orgefootballrevivalruntimeprobeMlGachaPanel(jSONObject, str, dialogInterface2, i2);
            }
        }));
    }

    /* renamed from: lambda$render$10$org-efootballrevival-runtimeprobe-MlGachaPanel, reason: not valid java name */
    /* synthetic */ void m200lambda$render$10$orgefootballrevivalruntimeprobeMlGachaPanel(String str, View view) {
        if (this.busy) {
            return;
        }
        this.position = str;
        render();
    }

    /* renamed from: lambda$render$11$org-efootballrevival-runtimeprobe-MlGachaPanel, reason: not valid java name */
    /* synthetic */ void m201lambda$render$11$orgefootballrevivalruntimeprobeMlGachaPanel(View view) {
        collection();
    }

    /* renamed from: lambda$render$12$org-efootballrevival-runtimeprobe-MlGachaPanel, reason: not valid java name */
    /* synthetic */ void m202lambda$render$12$orgefootballrevivalruntimeprobeMlGachaPanel(View view) {
        confirmReset();
    }

    /* renamed from: lambda$render$13$org-efootballrevival-runtimeprobe-MlGachaPanel, reason: not valid java name */
    /* synthetic */ void m203lambda$render$13$orgefootballrevivalruntimeprobeMlGachaPanel() {
        this.resultTurned = true;
    }

    /* renamed from: lambda$request$3$org-efootballrevival-runtimeprobe-MlGachaPanel, reason: not valid java name */
    /* synthetic */ void m204lambda$request$3$orgefootballrevivalruntimeprobeMlGachaPanel() {
        MlPanelKit.dismiss(this.loadingDialog);
    }

    /* renamed from: lambda$request$4$org-efootballrevival-runtimeprobe-MlGachaPanel, reason: not valid java name */
    /* synthetic */ void m205lambda$request$4$orgefootballrevivalruntimeprobeMlGachaPanel(DialogInterface dialogInterface, int i) {
        closePanel();
    }

    /* renamed from: lambda$request$5$org-efootballrevival-runtimeprobe-MlGachaPanel, reason: not valid java name */
    /* synthetic */ void m206lambda$request$5$orgefootballrevivalruntimeprobeMlGachaPanel(JSONObject jSONObject, String str) {
        MlPanelKit.dismiss(this.loadingDialog);
        if (this.closed || this.activity.isDestroyed()) {
            return;
        }
        this.busy = false;
        if (!"NOERR".equals(jSONObject.optString("result"))) {
            if (this.state == null) {
                notice(jSONObject.optString("message", "读取失败，请稍后重试"));
                closePanel();
                return;
            } else {
                render();
                notice(jSONObject.optString("message", "操作未完成，请刷新后重试"));
                return;
            }
        }
        if ("reset".equals(str)) {
            showDialog(new AlertDialog.Builder(this.activity, android.R.style.Theme.Material.Light.Dialog.Alert).setTitle("联赛已重置").setMessage("请退出大师联赛后重新进入。").setCancelable(false).setPositiveButton("知道了", new DialogInterface.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.MlGachaPanel$$ExternalSyntheticLambda4
                @Override // android.content.DialogInterface.OnClickListener
                public final void onClick(DialogInterface dialogInterface, int i) {
                    MlGachaPanel.this.m205lambda$request$4$orgefootballrevivalruntimeprobeMlGachaPanel(dialogInterface, i);
                }
            }));
            return;
        }
        this.state = jSONObject;
        JSONArray optJSONArray = jSONObject.optJSONArray("drawn");
        if (optJSONArray != null && optJSONArray.length() > 0) {
            if (optJSONArray.length() == 1) {
                this.resultCard = optJSONArray.optJSONObject(0);
                this.resultTurned = false;
                this.tenCards = null;
            } else {
                this.tenCards = optJSONArray;
                this.tenTurned = new boolean[optJSONArray.length()];
            }
        }
        ensureWindows();
        render();
    }

    /* renamed from: lambda$request$6$org-efootballrevival-runtimeprobe-MlGachaPanel, reason: not valid java name */
    /* synthetic */ void m207lambda$request$6$orgefootballrevivalruntimeprobeMlGachaPanel(String str, JSONObject jSONObject, DialogInterface dialogInterface, int i) {
        request(str, jSONObject);
    }

    /* renamed from: lambda$request$7$org-efootballrevival-runtimeprobe-MlGachaPanel, reason: not valid java name */
    /* synthetic */ void m208lambda$request$7$orgefootballrevivalruntimeprobeMlGachaPanel(DialogInterface dialogInterface, int i) {
        request("list", new JSONObject());
    }

    /* renamed from: lambda$request$8$org-efootballrevival-runtimeprobe-MlGachaPanel, reason: not valid java name */
    /* synthetic */ void m209lambda$request$8$orgefootballrevivalruntimeprobeMlGachaPanel(final String str, final JSONObject jSONObject) {
        MlPanelKit.dismiss(this.loadingDialog);
        if (this.closed || this.activity.isDestroyed()) {
            return;
        }
        this.busy = false;
        if (this.windowsReady) {
            render();
        }
        showDialog(new AlertDialog.Builder(this.activity, android.R.style.Theme.Material.Light.Dialog.Alert).setTitle("操作结果待确认").setMessage("请重试读取本次结果，重复请求不会再次扣点。").setPositiveButton("重试", new DialogInterface.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.MlGachaPanel$$ExternalSyntheticLambda27
            @Override // android.content.DialogInterface.OnClickListener
            public final void onClick(DialogInterface dialogInterface, int i) {
                MlGachaPanel.this.m207lambda$request$6$orgefootballrevivalruntimeprobeMlGachaPanel(str, jSONObject, dialogInterface, i);
            }
        }).setNegativeButton("刷新名单", new DialogInterface.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.MlGachaPanel$$ExternalSyntheticLambda28
            @Override // android.content.DialogInterface.OnClickListener
            public final void onClick(DialogInterface dialogInterface, int i) {
                MlGachaPanel.this.m208lambda$request$7$orgefootballrevivalruntimeprobeMlGachaPanel(dialogInterface, i);
            }
        }));
    }

    /* renamed from: lambda$request$9$org-efootballrevival-runtimeprobe-MlGachaPanel, reason: not valid java name */
    /* synthetic */ void m210lambda$request$9$orgefootballrevivalruntimeprobeMlGachaPanel(long j, final String str, final JSONObject jSONObject) {
        if (this.closed || !pageSession.accepts(j)) {
            main.post(new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlGachaPanel$$ExternalSyntheticLambda20
                @Override // java.lang.Runnable
                public final void run() {
                    MlGachaPanel.this.m204lambda$request$3$orgefootballrevivalruntimeprobeMlGachaPanel();
                }
            });
            return;
        }
        try {
            final JSONObject jSONObject2 = new JSONObject(EmbeddedGateway.manage(this.activity, "ml_gacha_" + str, jSONObject.toString()));
            main.post(new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlGachaPanel$$ExternalSyntheticLambda21
                @Override // java.lang.Runnable
                public final void run() {
                    MlGachaPanel.this.m206lambda$request$5$orgefootballrevivalruntimeprobeMlGachaPanel(jSONObject2, str);
                }
            });
        } catch (Exception e) {
            Log.e("ML_GACHA_UI", "request failed", e);
            main.post(new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlGachaPanel$$ExternalSyntheticLambda22
                @Override // java.lang.Runnable
                public final void run() {
                    MlGachaPanel.this.m209lambda$request$8$orgefootballrevivalruntimeprobeMlGachaPanel(str, jSONObject);
                }
            });
        }
    }

    /* renamed from: lambda$showDialog$27$org-efootballrevival-runtimeprobe-MlGachaPanel, reason: not valid java name */
    /* synthetic */ void m211x35c20938(AlertDialog alertDialog, DialogInterface dialogInterface) {
        this.childDialogs.remove(alertDialog);
    }

    /* renamed from: lambda$tenOverlay$20$org-efootballrevival-runtimeprobe-MlGachaPanel, reason: not valid java name */
    /* synthetic */ void m212x9a196b6d(int i) {
        this.tenTurned[i] = true;
    }

    /* renamed from: lambda$tenOverlay$22$org-efootballrevival-runtimeprobe-MlGachaPanel, reason: not valid java name */
    /* synthetic */ void m213xdaeaf2b(View view) {
        this.tenCards = null;
        this.tenTurned = null;
        render();
    }
}
