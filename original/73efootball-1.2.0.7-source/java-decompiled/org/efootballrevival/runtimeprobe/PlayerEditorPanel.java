package org.efootballrevival.runtimeprobe;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.ProgressDialog;
import android.content.DialogInterface;
import android.content.res.ColorStateList;
import android.content.res.Resources;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Typeface;
import android.graphics.drawable.BitmapDrawable;
import android.graphics.drawable.ClipDrawable;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.LayerDrawable;
import android.graphics.drawable.RippleDrawable;
import android.text.Editable;
import android.text.TextWatcher;
import android.util.Base64;
import android.util.LruCache;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.widget.AdapterView;
import android.widget.ArrayAdapter;
import android.widget.BaseAdapter;
import android.widget.Button;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ListAdapter;
import android.widget.ListView;
import android.widget.ScrollView;
import android.widget.SeekBar;
import android.widget.Spinner;
import android.widget.SpinnerAdapter;
import android.widget.TextView;
import android.widget.Toast;
import fi.iki.elonen.NanoHTTPD;
import java.io.IOException;
import java.io.InputStream;
import java.lang.ref.WeakReference;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.IdentityHashMap;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.TreeSet;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ThreadFactory;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import org.efootballrevival.runtimeprobe.PlayerEditorPanel;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
public final class PlayerEditorPanel {
    private static final int ACCENT = -2570497;
    private static final int BACKGROUND = -15132123;
    private static final int GOLD = -1193097;
    private static final int INK = -1644304;
    private static final int MUTED = -4932656;
    private static final int SURFACE = -14342600;
    private static final LruCache<String, Bitmap> images = new LruCache<String, Bitmap>(8388608) { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel.1
        /* JADX INFO: Access modifiers changed from: protected */
        @Override // android.util.LruCache
        public int sizeOf(String str, Bitmap bitmap) {
            return bitmap.getByteCount();
        }
    };
    private static final ThreadPoolExecutor portraitQueue = new ThreadPoolExecutor(1, 1, 10, TimeUnit.SECONDS, new ArrayBlockingQueue(64), new ThreadFactory() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$$ExternalSyntheticLambda23
        @Override // java.util.concurrent.ThreadFactory
        public final Thread newThread(Runnable runnable) {
            return PlayerEditorPanel.lambda$static$0(runnable);
        }
    }, new ThreadPoolExecutor.DiscardPolicy());

    /* JADX INFO: Access modifiers changed from: private */
    static final class BoosterDraft {
        final LinearLayout view;
        final int[] original = new int[3];
        final int[] remembered = new int[3];
        final boolean[] enabled = new boolean[3];
        final boolean[] touched = new boolean[3];
        final Button[] toggles = new Button[3];
        final Spinner[] choices = new Spinner[3];
        final int[][] ids = new int[3][];
        final TextView[] details = new TextView[3];

        /* JADX WARN: Multi-variable type inference failed */
        BoosterDraft(Activity activity, JSONObject jSONObject, JSONObject jSONObject2) throws Exception {
            LinearLayout column = PlayerEditorPanel.column(activity);
            this.view = column;
            LinearLayout linearLayout = new LinearLayout(activity);
            column.addView(linearLayout);
            JSONArray jSONArray = jSONObject.getJSONArray("boosters");
            JSONArray jSONArray2 = jSONObject2.getJSONArray("boosters");
            JSONArray jSONArray3 = jSONObject2.getJSONArray("editor_booster_limits");
            int i = 0;
            final int i2 = 0;
            for (int i3 = 3; i2 < i3; i3 = 3) {
                this.original[i2] = jSONArray.optInt(i2);
                boolean[] zArr = this.enabled;
                int i4 = this.original[i2];
                zArr[i2] = (i4 == 0 || i4 == 136) ? i : true;
                ArrayList arrayList = new ArrayList();
                ArrayList arrayList2 = new ArrayList();
                for (int i5 = i; i5 < jSONArray2.length(); i5++) {
                    JSONObject jSONObject3 = jSONArray2.getJSONObject(i5);
                    int i6 = jSONObject3.getInt("id");
                    if (i6 <= jSONArray3.getInt(i2)) {
                        arrayList.add(Integer.valueOf(i6));
                        arrayList2.add(jSONObject3.getString("label"));
                    }
                }
                int indexOf = arrayList.indexOf(Integer.valueOf(this.original[i2]));
                if (this.enabled[i2] && indexOf < 0) {
                    arrayList.add(Integer.valueOf(this.original[i2]));
                    arrayList2.add("保留原增能 · ID " + this.original[i2]);
                    indexOf = arrayList.size() - 1;
                }
                indexOf = indexOf < 0 ? i : indexOf;
                this.remembered[i2] = ((Integer) arrayList.get(indexOf)).intValue();
                this.ids[i2] = new int[arrayList.size()];
                for (int i7 = i; i7 < arrayList.size(); i7++) {
                    this.ids[i2][i7] = ((Integer) arrayList.get(i7)).intValue();
                }
                this.toggles[i2] = PlayerEditorPanel.action(activity, "");
                linearLayout.addView(this.toggles[i2], new LinearLayout.LayoutParams(i, PlayerEditorPanel.dp(activity, 64), 1.0f));
                LinearLayout linearLayout2 = this.view;
                StringBuilder sb = new StringBuilder("增能槽 ");
                int i8 = i2 + 1;
                sb.append(i8);
                linearLayout2.addView(PlayerEditorPanel.text(activity, sb.toString(), 13, -4603949));
                this.choices[i2] = PlayerEditorPanel.spinner(activity, (String[]) arrayList2.toArray(new String[0]));
                this.choices[i2].setSelection(indexOf);
                this.view.addView(this.choices[i2]);
                this.details[i2] = PlayerEditorPanel.text(activity, "", 12, -4603949);
                this.view.addView(this.details[i2]);
                final JSONObject jSONObject4 = new JSONObject();
                for (int i9 = 0; i9 < jSONArray2.length(); i9++) {
                    JSONObject jSONObject5 = jSONArray2.getJSONObject(i9);
                    jSONObject4.put(String.valueOf(jSONObject5.getInt("id")), jSONObject5.optString("description"));
                }
                this.details[i2].setText(UiStrings.t(jSONObject4.optString(String.valueOf(this.remembered[i2]), "原增能保持")));
                this.toggles[i2].setOnClickListener(new View.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$BoosterDraft$$ExternalSyntheticLambda0
                    @Override // android.view.View.OnClickListener
                    public final void onClick(View view) {
                        PlayerEditorPanel.BoosterDraft.this.m234xeb4a7c4e(i2, view);
                    }
                });
                this.choices[i2].setOnItemSelectedListener(new AdapterView.OnItemSelectedListener() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel.BoosterDraft.1
                    @Override // android.widget.AdapterView.OnItemSelectedListener
                    public void onItemSelected(AdapterView<?> adapterView, View view, int i10, long j) {
                        int i11 = BoosterDraft.this.ids[i2][i10];
                        if (BoosterDraft.this.remembered[i2] != i11) {
                            BoosterDraft.this.remembered[i2] = i11;
                            BoosterDraft.this.touched[i2] = true;
                        }
                        BoosterDraft.this.details[i2].setText(UiStrings.t(jSONObject4.optString(String.valueOf(i11), "原增能保持")));
                    }

                    @Override // android.widget.AdapterView.OnItemSelectedListener
                    public void onNothingSelected(AdapterView<?> adapterView) {
                    }
                });
                i = 0;
                i2 = i8;
            }
            this.view.addView(PlayerEditorPanel.text(activity, "全部增能目录 · 条件增能满足对应条件才生效。关闭后保留本次选择；再次点击恢复。", 12, -4603949));
            refresh();
        }

        JSONArray changes() throws JSONException {
            int[] iArr = new int[3];
            boolean z = false;
            for (int i = 0; i < 3; i++) {
                int i2 = this.touched[i] ? this.enabled[i] ? this.remembered[i] : 0 : this.original[i];
                iArr[i] = i2;
                z |= i2 != this.original[i];
            }
            if (z) {
                return new JSONArray(iArr);
            }
            return null;
        }

        /* renamed from: lambda$new$0$org-efootballrevival-runtimeprobe-PlayerEditorPanel$BoosterDraft, reason: not valid java name */
        /* synthetic */ void m234xeb4a7c4e(int i, View view) {
            this.enabled[i] = !r4[i];
            this.touched[i] = true;
            refresh();
        }

        void refresh() {
            int i = 0;
            while (i < 3) {
                Button button = this.toggles[i];
                StringBuilder sb = new StringBuilder("增能 ");
                int i2 = i + 1;
                sb.append(i2);
                sb.append(" · ");
                sb.append(this.enabled[i] ? "已启用" : "未启用");
                button.setText(UiStrings.t(sb.toString()));
                this.toggles[i].setSelected(this.enabled[i]);
                this.toggles[i].setBackgroundTintList(ColorStateList.valueOf(this.enabled[i] ? -10468725 : -12696752));
                this.choices[i].setEnabled(this.enabled[i]);
                this.details[i].setVisibility(this.enabled[i] ? 0 : 8);
                i = i2;
            }
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    static final class DevelopmentDraft {
        final Activity a;
        final boolean available;
        final TextView balanceLabel;
        boolean binding;
        final int budget;
        final String cardTypeLabel;
        final TextView[] countLabels;
        final int[] counts;
        final JSONArray groups;
        final int initialLevel;
        final int initialLimit;
        int level;
        final int levelCap;
        final TextView levelLabel;
        int limit;
        final Button limitButton;
        final int limitCap;
        final Button[] minus;
        final JSONObject oldAbilities;
        final int[] original;
        final Button[] plus;
        final SeekBar[] sliders;
        final JSONObject state;
        final TextView summary;
        final Button up;
        final LinearLayout view;
        final Map<Integer, TextView> values = new LinkedHashMap();
        final Map<Integer, TextView> deltas = new LinkedHashMap();

        DevelopmentDraft(Activity activity, JSONObject jSONObject, JSONObject jSONObject2) throws Exception {
            this.a = activity;
            JSONObject optJSONObject = jSONObject.optJSONObject("development");
            this.state = optJSONObject;
            JSONArray jSONArray = jSONObject2.getJSONArray("development_groups");
            this.groups = jSONArray;
            this.oldAbilities = jSONObject.getJSONObject("abilities");
            int i = 1;
            int i2 = 0;
            boolean z = optJSONObject != null && optJSONObject.optBoolean("available") && jSONArray.length() == 10;
            this.available = z;
            int optInt = jSONObject.optInt("level", 1);
            this.initialLevel = optInt;
            this.level = optInt;
            int optInt2 = jSONObject.optInt("level_limit", optInt);
            this.initialLimit = optInt2;
            this.limit = optInt2;
            int optInt3 = jSONObject.optInt("level_cap", 50);
            this.levelCap = optInt3;
            this.limitCap = Math.max(optInt3, optInt2);
            this.cardTypeLabel = jSONObject.optString("card_type_label", jSONObject.optString("card_type", ""));
            this.budget = z ? optJSONObject.getInt("budget") : 0;
            this.counts = new int[jSONArray.length()];
            this.original = new int[jSONArray.length()];
            for (int i3 = 0; i3 < this.groups.length(); i3++) {
                int[] iArr = this.counts;
                int[] iArr2 = this.original;
                int i4 = this.available ? this.state.getJSONObject("counts").getInt(this.groups.getJSONObject(i3).getString("key")) : 0;
                iArr2[i3] = i4;
                iArr[i3] = i4;
            }
            LinearLayout linearLayout = new LinearLayout(this.a);
            this.view = linearLayout;
            linearLayout.setOrientation(1);
            LinearLayout column = PlayerEditorPanel.column(this.a);
            column.setPadding(PlayerEditorPanel.dp(this.a, 10), PlayerEditorPanel.dp(this.a, 10), PlayerEditorPanel.dp(this.a, 10), PlayerEditorPanel.dp(this.a, 10));
            column.setBackground(PlayerEditorPanel.bg(-14277064, 0));
            LinearLayout linearLayout2 = new LinearLayout(this.a);
            int i5 = 16;
            linearLayout2.setGravity(16);
            TextView text = PlayerEditorPanel.text(this.a, "", 16, -1);
            this.levelLabel = text;
            linearLayout2.addView(text, new LinearLayout.LayoutParams(0, -2, 1.0f));
            Button action = PlayerEditorPanel.action(this.a, "一键满级");
            this.up = action;
            linearLayout2.addView(action, new LinearLayout.LayoutParams(PlayerEditorPanel.dp(this.a, 100), PlayerEditorPanel.dp(this.a, 46)));
            column.addView(linearLayout2);
            Button action2 = PlayerEditorPanel.action(this.a, "");
            this.limitButton = action2;
            column.addView(action2, new LinearLayout.LayoutParams(-1, PlayerEditorPanel.dp(this.a, 46)));
            action2.setOnClickListener(new View.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$DevelopmentDraft$$ExternalSyntheticLambda2
                @Override // android.view.View.OnClickListener
                public final void onClick(View view) {
                    PlayerEditorPanel.DevelopmentDraft.this.m236xcaab5041(view);
                }
            });
            TextView text2 = PlayerEditorPanel.text(this.a, "", 14, PlayerEditorPanel.ACCENT);
            this.balanceLabel = text2;
            text2.setAccessibilityLiveRegion(1);
            column.addView(text2);
            TextView text3 = PlayerEditorPanel.text(this.a, "", 12, -3814694);
            this.summary = text3;
            column.addView(text3);
            linearLayout.addView(column);
            final Button action3 = PlayerEditorPanel.action(this.a, "分配培养点 ▾");
            linearLayout.addView(action3, new LinearLayout.LayoutParams(-1, PlayerEditorPanel.dp(this.a, 46)));
            final LinearLayout linearLayout3 = new LinearLayout(this.a);
            linearLayout3.setOrientation(1);
            int i6 = 8;
            linearLayout3.setVisibility(8);
            linearLayout.addView(linearLayout3);
            int[] iArr3 = this.counts;
            this.plus = new Button[iArr3.length];
            this.minus = new Button[iArr3.length];
            this.countLabels = new TextView[iArr3.length];
            this.sliders = new SeekBar[iArr3.length];
            JSONArray jSONArray2 = jSONObject2.getJSONArray("abilities");
            HashMap hashMap = new HashMap();
            for (int i7 = 0; i7 < jSONArray2.length(); i7++) {
                hashMap.put(Integer.valueOf(jSONArray2.getJSONObject(i7).getInt("index")), jSONArray2.getJSONObject(i7).getString("label"));
            }
            final int i8 = 0;
            while (i8 < this.groups.length()) {
                JSONObject jSONObject3 = this.groups.getJSONObject(i8);
                LinearLayout linearLayout4 = new LinearLayout(this.a);
                linearLayout4.setGravity(i5);
                linearLayout4.setPadding(PlayerEditorPanel.dp(this.a, i6), PlayerEditorPanel.dp(this.a, 4), PlayerEditorPanel.dp(this.a, i6), PlayerEditorPanel.dp(this.a, 4));
                linearLayout4.setBackground(PlayerEditorPanel.bg(i8 % 2 == 0 ? -14671567 : -15000535, 0));
                LinearLayout linearLayout5 = new LinearLayout(this.a);
                linearLayout5.setOrientation(i);
                linearLayout5.addView(PlayerEditorPanel.text(this.a, jSONObject3.getString("label"), 14, -1));
                StringBuilder sb = new StringBuilder();
                JSONArray jSONArray3 = jSONObject3.getJSONArray("indices");
                for (int i9 = 0; i9 < jSONArray3.length(); i9++) {
                    if (i9 > 0) {
                        sb.append(" · ");
                    }
                    sb.append((String) hashMap.get(Integer.valueOf(jSONArray3.getInt(i9))));
                }
                linearLayout5.addView(PlayerEditorPanel.text(this.a, sb.toString(), 11, -5327159));
                linearLayout4.addView(linearLayout5, new LinearLayout.LayoutParams(0, -2, 1.0f));
                this.minus[i8] = PlayerEditorPanel.action(this.a, "−");
                this.minus[i8].setContentDescription(UiStrings.t(jSONObject3.getString("label") + "减少一次"));
                linearLayout4.addView(this.minus[i8], new LinearLayout.LayoutParams(PlayerEditorPanel.dp(this.a, 44), PlayerEditorPanel.dp(this.a, 46)));
                this.countLabels[i8] = PlayerEditorPanel.text(this.a, "", 14, -4067510);
                this.countLabels[i8].setGravity(17);
                linearLayout4.addView(this.countLabels[i8], new LinearLayout.LayoutParams(PlayerEditorPanel.dp(this.a, 40), PlayerEditorPanel.dp(this.a, 46)));
                this.plus[i8] = PlayerEditorPanel.action(this.a, "+");
                this.plus[i8].setContentDescription(UiStrings.t(jSONObject3.getString("label") + "增加一次"));
                linearLayout4.addView(this.plus[i8], new LinearLayout.LayoutParams(PlayerEditorPanel.dp(this.a, 44), PlayerEditorPanel.dp(this.a, 46)));
                linearLayout3.addView(linearLayout4);
                this.sliders[i8] = new SeekBar(this.a);
                this.sliders[i8].setMax(1000);
                LayerDrawable layerDrawable = new LayerDrawable(new Drawable[]{PlayerEditorPanel.bg(-13618386, 0), new ClipDrawable(PlayerEditorPanel.bg(-4067510, 0), 3, 1)});
                layerDrawable.setId(0, android.R.id.background);
                layerDrawable.setId(1, android.R.id.progress);
                int i10 = 0;
                for (int i11 = 2; i10 < i11; i11 = 2) {
                    layerDrawable.setLayerHeight(i10, PlayerEditorPanel.dp(this.a, 12));
                    layerDrawable.setLayerGravity(i10, 16);
                    i10++;
                }
                this.sliders[i8].setProgressDrawable(layerDrawable);
                this.sliders[i8].setSplitTrack(false);
                GradientDrawable bg = PlayerEditorPanel.bg(-15657212, -4067510);
                bg.setShape(1);
                bg.setSize(PlayerEditorPanel.dp(this.a, 28), PlayerEditorPanel.dp(this.a, 28));
                bg.setStroke(PlayerEditorPanel.dp(this.a, 3), -4067510);
                this.sliders[i8].setThumb(bg);
                this.sliders[i8].setContentDescription(UiStrings.t(jSONObject3.getString("label") + "培养分配"));
                linearLayout3.addView(this.sliders[i8], new LinearLayout.LayoutParams(-1, PlayerEditorPanel.dp(this.a, 44)));
                this.sliders[i8].setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel.DevelopmentDraft.1
                    @Override // android.widget.SeekBar.OnSeekBarChangeListener
                    public void onProgressChanged(SeekBar seekBar, int i12, boolean z2) {
                        if (z2 && !DevelopmentDraft.this.binding && DevelopmentDraft.this.available) {
                            DevelopmentDraft.this.setCount(i8, i12);
                            DevelopmentDraft.this.refresh();
                        }
                    }

                    @Override // android.widget.SeekBar.OnSeekBarChangeListener
                    public void onStartTrackingTouch(SeekBar seekBar) {
                    }

                    @Override // android.widget.SeekBar.OnSeekBarChangeListener
                    public void onStopTrackingTouch(SeekBar seekBar) {
                    }
                });
                this.minus[i8].setOnClickListener(new View.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$DevelopmentDraft$$ExternalSyntheticLambda3
                    @Override // android.view.View.OnClickListener
                    public final void onClick(View view) {
                        PlayerEditorPanel.DevelopmentDraft.this.m237x38bb0e0(i8, view);
                    }
                });
                this.plus[i8].setOnClickListener(new View.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$DevelopmentDraft$$ExternalSyntheticLambda4
                    @Override // android.view.View.OnClickListener
                    public final void onClick(View view) {
                        PlayerEditorPanel.DevelopmentDraft.this.m238x3c6c117f(i8, view);
                    }
                });
                i8++;
                i5 = 16;
                i = 1;
                i6 = 8;
            }
            this.up.setOnClickListener(new View.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$DevelopmentDraft$$ExternalSyntheticLambda5
                @Override // android.view.View.OnClickListener
                public final void onClick(View view) {
                    PlayerEditorPanel.DevelopmentDraft.this.m239x754c721e(view);
                }
            });
            action3.setEnabled(this.available);
            action3.setOnClickListener(new View.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$DevelopmentDraft$$ExternalSyntheticLambda6
                @Override // android.view.View.OnClickListener
                public final void onClick(View view) {
                    PlayerEditorPanel.DevelopmentDraft.lambda$new$6(linearLayout3, action3, view);
                }
            });
            this.view.addView(PlayerEditorPanel.text(this.a, "能力值 · 不含增能 · 只读预览 · 加点最高105", 12, -5327159));
            int[] iArr4 = {14, 18, 17, 19, 21, 22, 20, 23, 27, 28, 40, 16, 30, 32};
            int[] iArr5 = {15, 24, 25, 26, 34, 38, 37, 39, 35, 36, -1, 29, 31, -1};
            int i12 = 0;
            for (int i13 = 14; i12 < i13; i13 = 14) {
                LinearLayout linearLayout6 = new LinearLayout(this.a);
                linearLayout6.setBackground(PlayerEditorPanel.bg(i12 % 2 == 0 ? -14671567 : -15000535, i2));
                int[] iArr6 = {iArr4[i12], iArr5[i12]};
                int i14 = i2;
                while (i14 < 2) {
                    int i15 = iArr6[i14];
                    LinearLayout linearLayout7 = new LinearLayout(this.a);
                    linearLayout7.setGravity(16);
                    linearLayout7.setPadding(PlayerEditorPanel.dp(this.a, 8), PlayerEditorPanel.dp(this.a, 7), PlayerEditorPanel.dp(this.a, 8), PlayerEditorPanel.dp(this.a, 7));
                    if (i15 >= 0) {
                        linearLayout7.addView(PlayerEditorPanel.text(this.a, (String) hashMap.get(Integer.valueOf(i15)), 13, -2828056), new LinearLayout.LayoutParams(0, -2, 1.0f));
                        TextView text4 = PlayerEditorPanel.text(this.a, "", 11, -5327159);
                        this.deltas.put(Integer.valueOf(i15), text4);
                        linearLayout7.addView(text4);
                        TextView text5 = PlayerEditorPanel.text(this.a, "", 14, -15392469);
                        text5.setGravity(17);
                        text5.setTypeface(Typeface.DEFAULT, 1);
                        text5.setPadding(0, 0, 0, 0);
                        LinearLayout.LayoutParams layoutParams = new LinearLayout.LayoutParams(PlayerEditorPanel.dp(this.a, 38), PlayerEditorPanel.dp(this.a, 36));
                        layoutParams.leftMargin = PlayerEditorPanel.dp(this.a, 5);
                        linearLayout7.addView(text5, layoutParams);
                        this.values.put(Integer.valueOf(i15), text5);
                    }
                    linearLayout6.addView(linearLayout7, new LinearLayout.LayoutParams(0, PlayerEditorPanel.dp(this.a, 56), 1.0f));
                    i14++;
                    i2 = 0;
                }
                this.view.addView(linearLayout6);
                i12++;
            }
            Button action4 = PlayerEditorPanel.action(this.a, "恢复本次培养草稿");
            action4.setOnClickListener(new View.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$DevelopmentDraft$$ExternalSyntheticLambda7
                @Override // android.view.View.OnClickListener
                public final void onClick(View view) {
                    PlayerEditorPanel.DevelopmentDraft.this.m240xe70d335c(view);
                }
            });
            this.view.addView(action4);
            refresh();
        }

        static /* synthetic */ void lambda$new$6(LinearLayout linearLayout, Button button, View view) {
            boolean z = linearLayout.getVisibility() != 0;
            linearLayout.setVisibility(z ? 0 : 8);
            button.setText(UiStrings.t(z ? "收起培养项目 ▴" : "分配培养点 ▾"));
        }

        int ability(int i) {
            if (!this.available) {
                return this.oldAbilities.optInt(String.valueOf(i));
            }
            int optInt = this.state.optJSONObject("base").optInt(String.valueOf(i));
            int i2 = 0;
            for (int i3 = 0; i3 < this.groups.length(); i3++) {
                JSONArray optJSONArray = this.groups.optJSONObject(i3).optJSONArray("indices");
                for (int i4 = 0; i4 < optJSONArray.length(); i4++) {
                    if (optJSONArray.optInt(i4) == i) {
                        i2 += this.counts[i3];
                    }
                }
            }
            return EditorForm.developmentAbility(optInt, this.oldAbilities.optInt(String.valueOf(i)), i2);
        }

        int balance() {
            if (this.available) {
                return EditorForm.remaining(this.budget, this.initialLevel, this.level, this.limit, this.counts);
            }
            return 0;
        }

        boolean canIncrease(int i) {
            if (this.available && this.counts[i] < 1000) {
                JSONArray optJSONArray = this.groups.optJSONObject(i).optJSONArray("indices");
                for (int i2 = 0; i2 < optJSONArray.length(); i2++) {
                    int optInt = optJSONArray.optInt(i2);
                    int ability = ability(optInt);
                    int[] iArr = this.counts;
                    iArr[i] = iArr[i] + 1;
                    try {
                        if (ability(optInt) > ability) {
                            return true;
                        }
                    } finally {
                        int[] iArr2 = this.counts;
                        iArr2[i] = iArr2[i] - 1;
                    }
                }
            }
            return false;
        }

        JSONObject changes() throws Exception {
            if (!this.available) {
                return null;
            }
            if (this.level == this.initialLevel && this.limit == this.initialLimit && Arrays.equals(this.counts, this.original)) {
                return null;
            }
            JSONObject jSONObject = new JSONObject();
            for (int i = 0; i < this.counts.length; i++) {
                jSONObject.put(this.groups.getJSONObject(i).getString("key"), this.counts[i]);
            }
            JSONObject put = new JSONObject().put("level", this.level).put("allocation", jSONObject);
            int i2 = this.limit;
            if (i2 != this.initialLimit) {
                put.put("level_limit", i2);
            }
            return put;
        }

        /* renamed from: lambda$new$1$org-efootballrevival-runtimeprobe-PlayerEditorPanel$DevelopmentDraft, reason: not valid java name */
        /* synthetic */ void m235x91caefa2(EditText editText, AlertDialog alertDialog, View view) {
            try {
                this.limit = EditorForm.levelLimit(editText.getText().toString(), this.level, this.levelCap, this.initialLimit);
                refresh();
                alertDialog.dismiss();
            } catch (IllegalArgumentException e) {
                editText.setError(e.getMessage());
            }
        }

        /* renamed from: lambda$new$2$org-efootballrevival-runtimeprobe-PlayerEditorPanel$DevelopmentDraft, reason: not valid java name */
        /* synthetic */ void m236xcaab5041(View view) {
            LinearLayout column = PlayerEditorPanel.column(this.a);
            column.setBackgroundColor(PlayerEditorPanel.SURFACE);
            final EditText editText = new EditText(this.a);
            editText.setSingleLine(true);
            editText.setTextColor(PlayerEditorPanel.INK);
            editText.setBackgroundTintList(ColorStateList.valueOf(-5671184));
            editText.setInputType(2);
            editText.setText(String.valueOf(this.limit));
            editText.selectAll();
            column.addView(editText);
            String str = "；" + (this.cardTypeLabel.isEmpty() ? "普通卡" : this.cardTypeLabel) + "上限 " + this.levelCap + " 级";
            if (this.initialLimit > this.levelCap) {
                str = str + "（该卡原上限 " + this.initialLimit + " 已保留）";
            }
            column.addView(PlayerEditorPanel.text(this.a, "只调整上限，不直接升级、不赠送培养点。范围 " + this.level + "～" + this.limitCap + str, 13, PlayerEditorPanel.MUTED));
            LinearLayout linearLayout = new LinearLayout(this.a);
            int[] iArr = this.levelCap <= 10 ? new int[]{5, 8, 10} : new int[]{30, 40, 50};
            int length = iArr.length;
            for (int i = 0; i < length; i++) {
                final int i2 = iArr[i];
                Button action = PlayerEditorPanel.action(this.a, String.valueOf(i2));
                action.setEnabled(i2 >= this.level);
                action.setOnClickListener(new View.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$DevelopmentDraft$$ExternalSyntheticLambda0
                    @Override // android.view.View.OnClickListener
                    public final void onClick(View view2) {
                        editText.setText(String.valueOf(i2));
                    }
                });
                linearLayout.addView(action, new LinearLayout.LayoutParams(0, PlayerEditorPanel.dp(this.a, 46), 1.0f));
            }
            column.addView(linearLayout);
            final AlertDialog create = PlayerEditorPanel.editorDialog(this.a, "修改等级上限").setView(column).setNegativeButton(UiStrings.t("取消"), (DialogInterface.OnClickListener) null).setPositiveButton(UiStrings.t("应用到草稿"), (DialogInterface.OnClickListener) null).create();
            PlayerEditorPanel.modal(this.a, create);
            create.getButton(-1).setOnClickListener(new View.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$DevelopmentDraft$$ExternalSyntheticLambda1
                @Override // android.view.View.OnClickListener
                public final void onClick(View view2) {
                    PlayerEditorPanel.DevelopmentDraft.this.m235x91caefa2(editText, create, view2);
                }
            });
        }

        /* renamed from: lambda$new$3$org-efootballrevival-runtimeprobe-PlayerEditorPanel$DevelopmentDraft, reason: not valid java name */
        /* synthetic */ void m237x38bb0e0(int i, View view) {
            int[] iArr;
            int i2;
            if (!this.available || (i2 = (iArr = this.counts)[i]) <= 0) {
                return;
            }
            iArr[i] = i2 - 1;
            refresh();
        }

        /* renamed from: lambda$new$4$org-efootballrevival-runtimeprobe-PlayerEditorPanel$DevelopmentDraft, reason: not valid java name */
        /* synthetic */ void m238x3c6c117f(int i, View view) {
            if (!this.available || this.counts[i] >= 1000 || !canIncrease(i) || balance() < EditorForm.careerCost(this.counts[i] + 1) - EditorForm.careerCost(this.counts[i])) {
                return;
            }
            int[] iArr = this.counts;
            iArr[i] = iArr[i] + 1;
            refresh();
        }

        /* renamed from: lambda$new$5$org-efootballrevival-runtimeprobe-PlayerEditorPanel$DevelopmentDraft, reason: not valid java name */
        /* synthetic */ void m239x754c721e(View view) {
            if (this.available) {
                this.level = Math.max(this.initialLevel, Math.min(this.limit, this.levelCap));
                refresh();
            }
        }

        /* renamed from: lambda$new$7$org-efootballrevival-runtimeprobe-PlayerEditorPanel$DevelopmentDraft, reason: not valid java name */
        /* synthetic */ void m240xe70d335c(View view) {
            this.level = this.initialLevel;
            this.limit = this.initialLimit;
            int[] iArr = this.original;
            int[] iArr2 = this.counts;
            System.arraycopy(iArr, 0, iArr2, 0, iArr2.length);
            refresh();
        }

        int maximum(int i) {
            if (!this.available) {
                return this.counts[i];
            }
            JSONArray optJSONArray = this.groups.optJSONObject(i).optJSONArray("indices");
            int i2 = 0;
            for (int i3 = 0; i3 < optJSONArray.length(); i3++) {
                int optInt = optJSONArray.optInt(i3);
                i2 = Math.max(i2, Math.max(105, this.oldAbilities.optInt(String.valueOf(optInt))) - this.state.optJSONObject("base").optInt(String.valueOf(optInt)));
            }
            return EditorForm.allocationMaximum(this.counts[i], this.budget + ((this.level - this.initialLevel) * 2), Math.max(0, i2));
        }

        void refresh() {
            String optString;
            String str;
            String str2;
            String str3;
            String str4;
            String str5;
            String str6;
            String str7;
            String str8;
            String str9;
            String str10;
            String valueOf;
            this.binding = true;
            this.levelLabel.setText(UiStrings.t("Lv. " + this.level + " / " + this.limit + "  ·  " + (this.cardTypeLabel.isEmpty() ? "上限 " : this.cardTypeLabel + "上限 ") + this.levelCap));
            this.up.setEnabled(this.available && this.level < Math.min(this.limit, this.levelCap));
            Button button = this.up;
            button.setAlpha(button.isEnabled() ? 1.0f : 0.4f);
            this.limitButton.setText(UiStrings.t("等级上限  " + this.limit + "  · 修改"));
            this.limitButton.setEnabled(this.available && this.level <= this.limitCap);
            TextView textView = this.balanceLabel;
            if (this.available) {
                optString = "可用培养点  " + balance() + "  · 每级 +2 点";
            } else {
                JSONObject jSONObject = this.state;
                optString = jSONObject == null ? "培养数据缺失" : jSONObject.optString("error", "培养数据待核对");
            }
            textView.setText(UiStrings.t(optString));
            if (UiStrings.isEnglish()) {
                str = "Sht";
                str2 = "Pas";
                str3 = "Dri";
                str4 = "Dex";
                str5 = "Leg";
                str6 = "Air";
                str7 = "Def";
                str8 = "GK1";
                str9 = "GK2";
                str10 = "GK3";
            } else {
                str = "射";
                str2 = "传";
                str3 = "盘";
                str4 = "灵";
                str5 = "肢";
                str6 = "空";
                str7 = "防";
                str8 = "门1";
                str9 = "门2";
                str10 = "门3";
            }
            String[] strArr = {str, str2, str3, str4, str5, str6, str7, str8, str9, str10};
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < this.counts.length; i++) {
                if (i > 0) {
                    sb.append("  ");
                }
                sb.append(UiStrings.t(strArr[i]));
                sb.append(this.counts[i]);
                this.sliders[i].setMax(maximum(i));
                this.sliders[i].setProgress(this.counts[i]);
                this.sliders[i].setEnabled(this.available);
                this.countLabels[i].setText(UiStrings.t(String.valueOf(this.counts[i])));
                this.minus[i].setEnabled(this.available && this.counts[i] > 0);
                this.plus[i].setEnabled(this.available && this.counts[i] < 1000 && canIncrease(i) && balance() >= EditorForm.careerCost(this.counts[i] + 1) - EditorForm.careerCost(this.counts[i]));
                Button button2 = this.plus[i];
                float f = 0.35f;
                button2.setAlpha(button2.isEnabled() ? 1.0f : 0.35f);
                Button button3 = this.minus[i];
                if (button3.isEnabled()) {
                    f = 1.0f;
                }
                button3.setAlpha(f);
                this.plus[i].setContentDescription(UiStrings.t(this.groups.optJSONObject(i).optString("label") + "增加一次，消耗" + ((this.counts[i] / 4) + 1) + "点"));
            }
            this.binding = false;
            this.summary.setText(UiStrings.t(sb.toString()));
            for (Map.Entry<Integer, TextView> entry : this.values.entrySet()) {
                int intValue = entry.getKey().intValue();
                int ability = ability(intValue);
                int optInt = ability - this.oldAbilities.optInt(String.valueOf(intValue));
                TextView value = entry.getValue();
                value.setText(UiStrings.t(String.valueOf(ability)));
                value.setBackground(PlayerEditorPanel.bg(EditorForm.abilityColor(ability), 0));
                TextView textView2 = this.deltas.get(Integer.valueOf(intValue));
                if (optInt == 0) {
                    valueOf = "";
                } else if (optInt > 0) {
                    valueOf = "+" + optInt;
                } else {
                    valueOf = String.valueOf(optInt);
                }
                textView2.setText(UiStrings.t(valueOf));
            }
        }

        void setCount(int i, int i2) {
            int allocationTarget = EditorForm.allocationTarget(this.counts[i], i2, balance());
            int[] iArr = this.counts;
            if (allocationTarget < iArr[i]) {
                iArr[i] = Math.max(0, allocationTarget);
                return;
            }
            while (this.counts[i] < Math.min(1000, allocationTarget) && canIncrease(i) && balance() >= EditorForm.careerCost(this.counts[i] + 1) - EditorForm.careerCost(this.counts[i])) {
                int[] iArr2 = this.counts;
                iArr2[i] = iArr2[i] + 1;
            }
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    static final class PositionDraft {
        final Activity a;
        int main;
        final JSONArray names;
        final LinearLayout view;
        final int[] values = new int[13];
        final Button[] tiles = new Button[13];

        PositionDraft(Activity activity, JSONObject jSONObject, JSONArray jSONArray) throws Exception {
            this.a = activity;
            this.names = jSONArray;
            this.main = jSONObject.getInt("position");
            JSONArray jSONArray2 = jSONObject.getJSONArray("aptitudes");
            for (int i = 0; i < 13; i++) {
                this.values[i] = jSONArray2.getInt(i);
            }
            this.values[EditorForm.aptitudeIndexForPosition(this.main)] = 2;
            LinearLayout linearLayout = new LinearLayout(this.a);
            this.view = linearLayout;
            linearLayout.setOrientation(1);
            linearLayout.setPadding(PlayerEditorPanel.dp(this.a, 5), PlayerEditorPanel.dp(this.a, 5), PlayerEditorPanel.dp(this.a, 5), PlayerEditorPanel.dp(this.a, 5));
            linearLayout.setBackground(PlayerEditorPanel.bg(-15590620, -13155758));
            band(new int[][]{new int[]{2}, new int[]{0, 1}, new int[]{3}}, 116);
            band(new int[][]{new int[]{7}, new int[]{4, 6, 5}, new int[]{8}}, 174);
            band(new int[][]{new int[]{10}, new int[]{9, 12}, new int[]{11}}, 116);
            refresh();
        }

        /* JADX WARN: Multi-variable type inference failed */
        /* JADX WARN: Type inference failed for: r4v10 */
        /* JADX WARN: Type inference failed for: r4v2, types: [boolean, int] */
        /* JADX WARN: Type inference failed for: r4v8 */
        void band(int[][] iArr, int i) {
            int[][] iArr2 = iArr;
            LinearLayout linearLayout = new LinearLayout(this.a);
            int length = iArr2.length;
            boolean z = false;
            int i2 = 0;
            while (i2 < length) {
                int[] iArr3 = iArr2[i2];
                LinearLayout linearLayout2 = new LinearLayout(this.a);
                linearLayout2.setOrientation(1);
                int length2 = iArr3.length;
                int i3 = z ? 1 : 0;
                ?? r4 = z;
                while (i3 < length2) {
                    final int i4 = iArr3[i3];
                    Button button = new Button(this.a);
                    this.tiles[i4] = button;
                    button.setTextSize(13.0f);
                    button.setAllCaps(r4);
                    button.setGravity(17);
                    button.setMinWidth(r4);
                    button.setMinimumWidth(r4);
                    button.setMinHeight(r4);
                    button.setMinimumHeight(r4);
                    button.setPadding(r4, r4, r4, r4);
                    LinearLayout.LayoutParams layoutParams = new LinearLayout.LayoutParams(-1, r4, 1.0f);
                    layoutParams.setMargins(PlayerEditorPanel.dp(this.a, 3), PlayerEditorPanel.dp(this.a, 3), PlayerEditorPanel.dp(this.a, 3), PlayerEditorPanel.dp(this.a, 3));
                    linearLayout2.addView(button, layoutParams);
                    button.setOnClickListener(new View.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$PositionDraft$$ExternalSyntheticLambda0
                        @Override // android.view.View.OnClickListener
                        public final void onClick(View view) {
                            PlayerEditorPanel.PositionDraft.this.m241x82a97f6a(i4, view);
                        }
                    });
                    i3++;
                    r4 = 0;
                }
                linearLayout.addView(linearLayout2, new LinearLayout.LayoutParams(0, PlayerEditorPanel.dp(this.a, i), 1.0f));
                i2++;
                iArr2 = iArr;
                z = false;
            }
            this.view.addView(linearLayout);
        }

        /* renamed from: lambda$band$0$org-efootballrevival-runtimeprobe-PlayerEditorPanel$PositionDraft, reason: not valid java name */
        /* synthetic */ void m241x82a97f6a(int i, View view) {
            boolean z = i == EditorForm.aptitudeIndexForPosition(this.main);
            int[] iArr = this.values;
            iArr[i] = EditorForm.nextAptitude(iArr[i], z);
            refresh();
            if (z) {
                Toast.makeText(this.a, UiStrings.t("主位置保持完全熟练"), 0).show();
            }
        }

        void refresh() {
            String str;
            String[] strArr = {"不熟练", "部分熟练", "完全熟练"};
            int[] iArr = {-14539213, -15249090, -10433636};
            int i = 0;
            while (i < 13) {
                boolean z = i == EditorForm.aptitudeIndexForPosition(this.main);
                int i2 = this.values[i];
                Button button = this.tiles[i];
                StringBuilder sb = new StringBuilder();
                sb.append(this.names.optString(i));
                sb.append("\n");
                sb.append(strArr[i2]);
                sb.append(z ? " · 主" : "");
                button.setText(UiStrings.t(sb.toString()));
                button.setTextColor(i2 == 2 ? -15717340 : -2629653);
                button.setBackground(PlayerEditorPanel.bg(iArr[i2], z ? -1056094 : -13090477));
                StringBuilder sb2 = new StringBuilder();
                sb2.append(this.names.optString(i));
                sb2.append("，");
                sb2.append(strArr[i2]);
                if (z) {
                    str = "，主位置保持完全熟练";
                } else {
                    str = "，点按切换为" + strArr[(i2 + 1) % 3];
                }
                sb2.append(str);
                button.setContentDescription(UiStrings.t(sb2.toString()));
                i++;
            }
        }

        void setMain(int i) {
            this.main = i;
            this.values[EditorForm.aptitudeIndexForPosition(i)] = 2;
        }
    }

    interface Result {
        void accept(JSONObject jSONObject) throws Exception;
    }

    /* JADX INFO: Access modifiers changed from: private */
    static final class Selection {
        int order;
        String query;
        int scope;

        private Selection() {
            this.query = "";
            this.scope = 0;
            this.order = 0;
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    static final class StyleChoice {
        final int[] ids;
        final Spinner view;

        StyleChoice(Activity activity, JSONArray jSONArray, int i) {
            int i2 = 0;
            for (int i3 = 0; i3 < jSONArray.length(); i3++) {
                if (jSONArray.optJSONObject(i3).optInt("id") == i) {
                    i2 = 1;
                }
            }
            int length = jSONArray.length();
            int[] iArr = new int[(i2 ^ 1) + length];
            this.ids = iArr;
            String[] strArr = new String[iArr.length];
            int i4 = 0;
            for (int i5 = 0; i5 < length; i5++) {
                JSONObject optJSONObject = jSONArray.optJSONObject(i5);
                this.ids[i5] = optJSONObject.optInt("id");
                strArr[i5] = optJSONObject.optString("label") + " · ID " + this.ids[i5];
                if (this.ids[i5] == i) {
                    i4 = i5;
                }
            }
            if (i2 == 0) {
                this.ids[length] = i;
                strArr[length] = "保留原风格 · ID " + i;
            } else {
                length = i4;
            }
            Spinner spinner = PlayerEditorPanel.spinner(activity, strArr);
            this.view = spinner;
            spinner.setSelection(length);
        }

        int value() {
            return this.ids[this.view.getSelectedItemPosition()];
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static Button action(Activity activity, String str) {
        Button button = new Button(activity);
        button.setText(UiStrings.t(str));
        button.setTextColor(-1);
        button.setTextSize(13.0f);
        button.setMinWidth(0);
        button.setMinimumWidth(0);
        button.setPadding(dp(activity, 8), 0, dp(activity, 8), 0);
        ColorStateList colorStateList = new ColorStateList(new int[][]{new int[]{-16842910}, new int[]{android.R.attr.state_pressed}, new int[0]}, new int[]{-12696752, -9154404, -10468725});
        button.setBackground(new RippleDrawable(ColorStateList.valueOf(1155057407), bg(-10468725, 0), null));
        button.setBackgroundTintList(colorStateList);
        return button;
    }

    private static Bitmap assetBitmap(Activity activity, String str) {
        try {
            InputStream open = activity.getAssets().open("player-editor/" + str);
            try {
                Bitmap decodeStream = BitmapFactory.decodeStream(open);
                if (open != null) {
                    open.close();
                }
                return decodeStream;
            } finally {
            }
        } catch (IOException unused) {
            return null;
        }
    }

    private static void banner(Activity activity, LinearLayout linearLayout, String str, String str2) {
        LinearLayout column = column(activity);
        boolean z = activity.getResources().getConfiguration().orientation == 2;
        if (z) {
            column.setPadding(dp(activity, 12), dp(activity, 4), dp(activity, 12), dp(activity, 4));
        }
        GradientDrawable gradientDrawable = new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[]{-11263124, -13623224});
        gradientDrawable.setCornerRadius(dp(activity, 14));
        column.setBackground(gradientDrawable);
        TextView text = text(activity, str, 21, INK);
        text.setTypeface(Typeface.DEFAULT, 1);
        if (!z) {
            column.addView(text);
        }
        column.addView(text(activity, str2, 12, ACCENT));
        LinearLayout.LayoutParams layoutParams = new LinearLayout.LayoutParams(-1, -2);
        layoutParams.bottomMargin = dp(activity, 8);
        linearLayout.addView(column, layoutParams);
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static GradientDrawable bg(int i, int i2) {
        GradientDrawable gradientDrawable = new GradientDrawable();
        gradientDrawable.setColor(i);
        gradientDrawable.setCornerRadius(Resources.getSystem().getDisplayMetrics().density * 16.0f);
        if (i2 != 0) {
            gradientDrawable.setStroke(2, i2);
        }
        return gradientDrawable;
    }

    private static LinearLayout boosterView(Activity activity, JSONArray jSONArray, JSONArray jSONArray2, String str) {
        String optString;
        LinearLayout linearLayout = new LinearLayout(activity);
        linearLayout.setOrientation(1);
        linearLayout.addView(text(activity, str, 12, MUTED));
        LinearLayout linearLayout2 = new LinearLayout(activity);
        for (int i = 0; i < 3; i++) {
            int optInt = jSONArray == null ? 0 : jSONArray.optInt(i, 0);
            LinearLayout linearLayout3 = new LinearLayout(activity);
            linearLayout3.setOrientation(1);
            linearLayout3.setGravity(17);
            linearLayout3.setBackground(bg(optInt > 0 ? -12306663 : -15389893, optInt > 0 ? -1786542 : -10129277));
            if (jSONArray2 != null) {
                optString = jSONArray2.optString(i);
            } else if (optInt == 0) {
                optString = "未启用";
            } else if (optInt == 136) {
                optString = "待制作（空槽）";
            } else {
                optString = "原增能 · 编号 " + optInt;
            }
            linearLayout3.addView(text(activity, optString, 10, optInt > 0 ? -3662 : -4339494));
            LinearLayout.LayoutParams layoutParams = new LinearLayout.LayoutParams(0, dp(activity, 58), 1.0f);
            layoutParams.setMargins(dp(activity, 3), 0, dp(activity, 3), 0);
            linearLayout2.addView(linearLayout3, layoutParams);
        }
        linearLayout.addView(linearLayout2);
        return linearLayout;
    }

    private static void call(Activity activity, String str, String str2, Result result) {
        call(activity, str, str2, result, new Runnable() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$$ExternalSyntheticLambda24
            @Override // java.lang.Runnable
            public final void run() {
                PlayerEditorPanel.lambda$call$3();
            }
        });
    }

    private static void call(final Activity activity, final String str, final String str2, final Result result, final Runnable runnable) {
        final ProgressDialog progressDialog = new ProgressDialog(activity, android.R.style.Theme.Material.Dialog.Alert);
        progressDialog.setMessage(UiStrings.t(str.equals("editor_apply") ? "正在备份并保存…" : str.equals("editor_preview") ? "正在核对修改…" : str.equals("editor_undo") ? "正在恢复上次编辑…" : str.equals("editor_catalog") ? "正在读取全数据库…" : str.equals("editor_add") ? "正在加入仓库…" : "正在读取本地存档…"));
        progressDialog.setCancelable(false);
        progressDialog.show();
        new Thread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$$ExternalSyntheticLambda27
            @Override // java.lang.Runnable
            public final void run() {
                PlayerEditorPanel.lambda$call$6(activity, str, str2, progressDialog, result, runnable);
            }
        }, "player-editor").start();
    }

    private static LinearLayout card(Activity activity, JSONObject jSONObject) {
        LinearLayout column = column(activity);
        column.setGravity(17);
        Bitmap assetBitmap = assetBitmap(activity, "game-card-frame.png");
        Bitmap assetBitmap2 = assetBitmap(activity, "stadium-preview-background.png");
        if (assetBitmap != null) {
            BitmapDrawable bitmapDrawable = new BitmapDrawable(activity.getResources(), assetBitmap);
            bitmapDrawable.setGravity(119);
            Drawable colorDrawable = assetBitmap2 == null ? new ColorDrawable(-16115664) : new BitmapDrawable(activity.getResources(), assetBitmap2);
            if (colorDrawable instanceof BitmapDrawable) {
                ((BitmapDrawable) colorDrawable).setGravity(119);
            }
            column.setBackground(new LayerDrawable(new Drawable[]{colorDrawable, bitmapDrawable}));
        } else {
            column.setBackground(assetBitmap2 == null ? bg(-16115664, GOLD) : new BitmapDrawable(activity.getResources(), assetBitmap2));
        }
        column.setPadding(dp(activity, 10), dp(activity, 10), dp(activity, 10), dp(activity, 58));
        column.addView(portrait(activity, jSONObject, 104));
        TextView text = text(activity, jSONObject.optString("name"), 18, -1);
        text.setGravity(17);
        column.addView(text);
        column.addView(text(activity, "Lv. " + jSONObject.optInt("level", 1) + " / " + jSONObject.optInt("level_limit", 1), 12, GOLD));
        column.addView(text(activity, details(jSONObject), 10, -4142633));
        if (jSONObject.optString("portrait").isEmpty()) {
            column.addView(text(activity, "头像尚未提取", 11, -4142633));
        }
        LinearLayout boosterView = boosterView(activity, jSONObject.optJSONArray("boosters"), jSONObject.optJSONArray("booster_labels"), "");
        boosterView.setBackgroundColor(0);
        LinearLayout.LayoutParams layoutParams = new LinearLayout.LayoutParams(-1, dp(activity, 62));
        layoutParams.gravity = 80;
        column.addView(boosterView, layoutParams);
        return column;
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static void catalog(final Activity activity, final JSONObject jSONObject, final Selection selection) {
        call(activity, "editor_catalog", "", new Result() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$$ExternalSyntheticLambda9
            @Override // org.efootballrevival.runtimeprobe.PlayerEditorPanel.Result
            public final void accept(JSONObject jSONObject2) {
                PlayerEditorPanel.lambda$catalog$29(activity, jSONObject, selection, jSONObject2);
            }
        });
    }

    /* JADX INFO: Access modifiers changed from: private */
    /* JADX WARN: Removed duplicated region for block: B:119:0x057a  */
    /* JADX WARN: Removed duplicated region for block: B:138:0x061f  */
    /* JADX WARN: Removed duplicated region for block: B:164:0x0743  */
    /* JADX WARN: Removed duplicated region for block: B:188:0x07ba  */
    /* JADX WARN: Removed duplicated region for block: B:191:0x07c1  */
    /* JADX WARN: Removed duplicated region for block: B:212:0x0829  */
    /* JADX WARN: Removed duplicated region for block: B:218:0x0859  */
    /* JADX WARN: Removed duplicated region for block: B:237:0x07bc  */
    /* JADX WARN: Removed duplicated region for block: B:239:0x0621  */
    /* JADX WARN: Removed duplicated region for block: B:240:0x05c7  */
    /* JADX WARN: Removed duplicated region for block: B:241:0x0547  */
    /* JADX WARN: Removed duplicated region for block: B:242:0x04e2  */
    /* JADX WARN: Removed duplicated region for block: B:243:0x04d8  */
    /* JADX WARN: Removed duplicated region for block: B:244:0x0494  */
    /* JADX WARN: Removed duplicated region for block: B:245:0x035e  */
    /* JADX WARN: Removed duplicated region for block: B:246:0x02f6 A[SYNTHETIC] */
    /* JADX WARN: Removed duplicated region for block: B:42:0x02d3  */
    /* JADX WARN: Removed duplicated region for block: B:58:0x030c  */
    /* JADX WARN: Removed duplicated region for block: B:75:0x0456  */
    /* JADX WARN: Removed duplicated region for block: B:92:0x04d6  */
    /* JADX WARN: Removed duplicated region for block: B:94:0x04e0  */
    /* JADX WARN: Removed duplicated region for block: B:97:0x0501  */
    /*
        Code decompiled incorrectly, please refer to instructions dump.
        To view partially-correct add '--show-bad-code' argument
    */
    public static void choose(final android.app.Activity r49, final org.json.JSONObject r50, final org.json.JSONObject r51, final org.efootballrevival.runtimeprobe.PlayerEditorPanel.Selection r52) throws java.lang.Exception {
        /*
            Method dump skipped, instructions count: 2368
            To view this dump add '--comments-level debug' option
        */
        throw new UnsupportedOperationException("Method not decompiled: org.efootballrevival.runtimeprobe.PlayerEditorPanel.choose(android.app.Activity, org.json.JSONObject, org.json.JSONObject, org.efootballrevival.runtimeprobe.PlayerEditorPanel$Selection):void");
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static LinearLayout column(Activity activity) {
        LinearLayout linearLayout = new LinearLayout(activity);
        linearLayout.setOrientation(1);
        linearLayout.setPadding(dp(activity, 16), dp(activity, 12), dp(activity, 16), dp(activity, 12));
        return linearLayout;
    }

    private static void confirmAdd(final Activity activity, final JSONObject jSONObject, JSONObject jSONObject2, final Selection selection, JSONObject jSONObject3, final AlertDialog alertDialog) {
        LinearLayout column = column(activity);
        column.setGravity(17);
        column.setBackgroundColor(BACKGROUND);
        column.addView(portrait(activity, jSONObject, 104));
        column.addView(text(activity, jSONObject.optString("name"), 21, -1));
        int optInt = jSONObject.optInt("position", -1);
        JSONArray optJSONArray = jSONObject2.optJSONArray("positions");
        StringBuilder sb = new StringBuilder();
        sb.append(jSONObject.optString("id"));
        sb.append(" · ");
        sb.append(optJSONArray == null ? "" : optJSONArray.optString(optInt));
        sb.append(" · 总评 ");
        sb.append(jSONObject.optInt("overall"));
        sb.append(" · ");
        sb.append(jSONObject.optString("card_type_label"));
        column.addView(text(activity, sb.toString(), 12, MUTED));
        column.addView(text(activity, "等级上限 " + jSONObject.optInt("level_limit") + " · 已持有 " + jSONObject.optInt("owned") + " 张", 12, MUTED));
        if (jSONObject3 != null) {
            jSONObject3.optInt("free_slots", 0);
        }
        boolean optBoolean = jSONObject.optBoolean("editable");
        column.addView(text(activity, "目标：仓库（普通持有球员名单）", 14, ACCENT));
        column.addView(text(activity, "新建一张持有卡，自动升至等级上限并按推荐方案加点，加入仓库；比赛计划保持原样。写入前自动备份。", 13, MUTED));
        ScrollView scrollView = new ScrollView(activity);
        scrollView.addView(column);
        final AlertDialog create = editorDialog(activity, "确认加入仓库").setView(scrollView).setNegativeButton(UiStrings.t("取消"), (DialogInterface.OnClickListener) null).setPositiveButton(UiStrings.t("满级加入仓库"), (DialogInterface.OnClickListener) null).create();
        modal(activity, create);
        create.getButton(-1).setEnabled(optBoolean);
        create.getButton(-1).setOnClickListener(new View.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$$ExternalSyntheticLambda2
            @Override // android.view.View.OnClickListener
            public final void onClick(View view) {
                PlayerEditorPanel.lambda$confirmAdd$33(create, jSONObject, activity, alertDialog, selection, view);
            }
        });
    }

    private static String details(JSONObject jSONObject) {
        return "综合 " + jSONObject.optInt("overall", 0) + " · 球队ID " + jSONObject.optInt("team_id", 0) + "\n技能 " + skills(jSONObject) + " 项 · 比赛风格 " + style(jSONObject);
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static String diffValue(String str, Object obj, JSONObject jSONObject) {
        String str2;
        if (str.equals("boosters") && (obj instanceof JSONArray)) {
            JSONArray jSONArray = (JSONArray) obj;
            JSONArray optJSONArray = jSONObject.optJSONArray("boosters");
            StringBuilder sb = new StringBuilder();
            int i = 0;
            while (i < jSONArray.length()) {
                int optInt = jSONArray.optInt(i);
                if (optInt == 0) {
                    str2 = "未启用";
                } else if (optInt == 136) {
                    str2 = "待制作（空槽）";
                } else {
                    str2 = "保留原增能 · 编号 " + optInt;
                }
                if (optJSONArray != null) {
                    for (int i2 = 0; i2 < optJSONArray.length(); i2++) {
                        JSONObject optJSONObject = optJSONArray.optJSONObject(i2);
                        if (optJSONObject.optInt("id") == optInt) {
                            str2 = optJSONObject.optString("label");
                        }
                    }
                }
                if (i > 0) {
                    sb.append(" / ");
                }
                sb.append("槽");
                i++;
                sb.append(i);
                sb.append("：");
                sb.append(str2);
            }
            return sb.toString();
        }
        if (str.equals("play_style") && (obj instanceof JSONArray)) {
            JSONArray jSONArray2 = (JSONArray) obj;
            JSONObject optJSONObject2 = jSONObject.optJSONObject("play_styles");
            StringBuilder sb2 = new StringBuilder();
            int i3 = 0;
            while (i3 < 2) {
                int optInt2 = jSONArray2.optInt(i3);
                String str3 = "保留原风格 · ID " + optInt2;
                JSONArray optJSONArray2 = optJSONObject2 == null ? null : optJSONObject2.optJSONArray(i3 == 0 ? "attack" : "defense");
                if (optJSONArray2 != null) {
                    for (int i4 = 0; i4 < optJSONArray2.length(); i4++) {
                        JSONObject optJSONObject3 = optJSONArray2.optJSONObject(i4);
                        if (optJSONObject3.optInt("id") == optInt2) {
                            str3 = optJSONObject3.optString("label");
                        }
                    }
                }
                if (i3 > 0) {
                    sb2.append(" / ");
                }
                sb2.append(i3 == 0 ? "进攻：" : "防守：");
                sb2.append(str3);
                i3++;
            }
            return sb2.toString();
        }
        if (!str.equals("skills") || !(obj instanceof JSONArray)) {
            if (str.startsWith("aptitude:") && (obj instanceof Number)) {
                int intValue = ((Number) obj).intValue();
                return (intValue < 0 || intValue > 2) ? String.valueOf(obj) : new String[]{"不熟练", "部分熟练", "完全熟练"}[intValue];
            }
            if (!str.equals("condition") || !(obj instanceof Number)) {
                return String.valueOf(obj);
            }
            int intValue2 = ((Number) obj).intValue();
            String[] strArr = {"E", "D", "C", "B", "A"};
            if (intValue2 >= 0 && intValue2 <= 4) {
                return strArr[intValue2];
            }
            if (intValue2 == -1) {
                return "跟随游戏";
            }
            return "原状态值 " + intValue2;
        }
        JSONArray jSONArray3 = (JSONArray) obj;
        JSONArray optJSONArray3 = jSONObject.optJSONArray("skills");
        StringBuilder sb3 = new StringBuilder();
        for (int i5 = 0; i5 < jSONArray3.length(); i5++) {
            String str4 = "ID " + jSONArray3.optInt(i5);
            if (optJSONArray3 != null) {
                for (int i6 = 0; i6 < optJSONArray3.length(); i6++) {
                    JSONObject optJSONObject4 = optJSONArray3.optJSONObject(i6);
                    if (optJSONObject4.optInt("id") == jSONArray3.optInt(i5)) {
                        str4 = optJSONObject4.optString("label");
                    }
                }
            }
            if (sb3.length() > 0) {
                sb3.append("、");
            }
            sb3.append(str4);
        }
        return sb3.length() == 0 ? "无" : sb3.toString();
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static int dp(Activity activity, int i) {
        return (int) (i * activity.getResources().getDisplayMetrics().density);
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static AlertDialog.Builder editorDialog(Activity activity, String str) {
        TextView text = text(activity, str, 20, -1);
        text.setTypeface(Typeface.DEFAULT, 1);
        text.setPadding(dp(activity, 20), dp(activity, 16), dp(activity, 20), dp(activity, 12));
        text.setBackgroundColor(BACKGROUND);
        return new AlertDialog.Builder(activity, android.R.style.Theme.Material.Dialog.Alert).setCustomTitle(text);
    }

    private static void error(Activity activity, Exception exc) {
        modal(activity, editorDialog(activity, "编辑未完成").setMessage(UiStrings.t(exc.getMessage())).setPositiveButton(UiStrings.t("知道了"), (DialogInterface.OnClickListener) null).create());
    }

    private static String[] labels(JSONArray jSONArray) {
        int length = jSONArray.length();
        String[] strArr = new String[length];
        for (int i = 0; i < length; i++) {
            strArr[i] = jSONArray.optString(i);
        }
        return strArr;
    }

    static /* synthetic */ void lambda$call$3() {
    }

    static /* synthetic */ void lambda$call$4(Activity activity, ProgressDialog progressDialog, Result result, JSONObject jSONObject, Runnable runnable) {
        if (activity.isFinishing() || activity.isDestroyed()) {
            return;
        }
        progressDialog.dismiss();
        try {
            result.accept(jSONObject);
        } catch (Exception e) {
            runnable.run();
            error(activity, e);
        }
    }

    static /* synthetic */ void lambda$call$5(Activity activity, ProgressDialog progressDialog, Runnable runnable, Exception exc) {
        if (activity.isFinishing() || activity.isDestroyed()) {
            return;
        }
        progressDialog.dismiss();
        runnable.run();
        error(activity, exc);
    }

    static /* synthetic */ void lambda$call$6(final Activity activity, String str, String str2, final ProgressDialog progressDialog, final Result result, final Runnable runnable) {
        try {
            final JSONObject jSONObject = new JSONObject(EmbeddedGateway.manage(activity, str, str2));
            activity.runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$$ExternalSyntheticLambda44
                @Override // java.lang.Runnable
                public final void run() {
                    PlayerEditorPanel.lambda$call$4(activity, progressDialog, result, jSONObject, runnable);
                }
            });
        } catch (Exception e) {
            activity.runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$$ExternalSyntheticLambda45
                @Override // java.lang.Runnable
                public final void run() {
                    PlayerEditorPanel.lambda$call$5(activity, progressDialog, runnable, e);
                }
            });
        }
    }

    /* JADX WARN: Removed duplicated region for block: B:11:? A[RETURN, SYNTHETIC] */
    /* JADX WARN: Removed duplicated region for block: B:6:0x0028  */
    /* JADX WARN: Removed duplicated region for block: B:8:0x0038  */
    /*
        Code decompiled incorrectly, please refer to instructions dump.
        To view partially-correct add '--show-bad-code' argument
    */
    static /* synthetic */ int lambda$catalog$24(int r1, org.json.JSONObject r2, org.json.JSONObject r3) {
        /*
            if (r1 != 0) goto L11
            java.lang.String r1 = "overall"
        L4:
            int r0 = r3.optInt(r1)
            int r1 = r2.optInt(r1)
        Lc:
            int r1 = java.lang.Integer.compare(r0, r1)
            goto L26
        L11:
            r0 = 2
            if (r1 != r0) goto L17
            java.lang.String r1 = "level_limit"
            goto L4
        L17:
            r0 = 3
            if (r1 != r0) goto L25
            java.lang.String r1 = "owned"
            int r0 = r2.optInt(r1)
            int r1 = r3.optInt(r1)
            goto Lc
        L25:
            r1 = 0
        L26:
            if (r1 != 0) goto L36
            java.lang.String r1 = "name"
            java.lang.String r0 = r2.optString(r1)
            java.lang.String r1 = r3.optString(r1)
            int r1 = r0.compareTo(r1)
        L36:
            if (r1 != 0) goto L46
            java.lang.String r1 = "id"
            java.lang.String r2 = r2.optString(r1)
            java.lang.String r1 = r3.optString(r1)
            int r1 = r2.compareTo(r1)
        L46:
            return r1
        */
        throw new UnsupportedOperationException("Method not decompiled: org.efootballrevival.runtimeprobe.PlayerEditorPanel.lambda$catalog$24(int, org.json.JSONObject, org.json.JSONObject):int");
    }

    static /* synthetic */ void lambda$catalog$25(ArrayList arrayList, EditText editText, JSONArray jSONArray, JSONArray jSONArray2, Spinner spinner, Spinner spinner2, ArrayList arrayList2, Spinner spinner3, BaseAdapter baseAdapter, TextView textView) {
        arrayList.clear();
        String lowerCase = editText.getText().toString().trim().toLowerCase(Locale.ROOT);
        for (int i = 0; i < jSONArray.length(); i++) {
            JSONObject optJSONObject = jSONArray.optJSONObject(i);
            if (optJSONObject != null) {
                int optInt = optJSONObject.optInt("position", -1);
                String optString = optJSONObject.optString("card_type_label");
                StringBuilder sb = new StringBuilder();
                sb.append(optJSONObject.optString("name"));
                sb.append(" ");
                sb.append(optJSONObject.optString("name_en"));
                sb.append(" ");
                sb.append(optJSONObject.optString("id"));
                sb.append(" ");
                sb.append(optString);
                sb.append(" ");
                sb.append(UiStrings.t(optString));
                sb.append(" ");
                sb.append(jSONArray2 == null ? "" : jSONArray2.optString(optInt));
                if (EditorSearch.catalogMatches(lowerCase, sb.toString(), spinner.getSelectedItemPosition() - 1, optInt, spinner2.getSelectedItemPosition() > 0 ? (String) arrayList2.get(spinner2.getSelectedItemPosition()) : "", optString)) {
                    arrayList.add(optJSONObject);
                }
            }
        }
        final int selectedItemPosition = spinner3.getSelectedItemPosition();
        Collections.sort(arrayList, new Comparator() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$$ExternalSyntheticLambda25
            @Override // java.util.Comparator
            public final int compare(Object obj, Object obj2) {
                return PlayerEditorPanel.lambda$catalog$24(selectedItemPosition, (JSONObject) obj, (JSONObject) obj2);
            }
        });
        baseAdapter.notifyDataSetChanged();
        textView.setText(UiStrings.t(arrayList.isEmpty() ? "未找到卡片，请调整关键词" : "显示 " + arrayList.size() + " / " + jSONArray.length() + " 张 · 点按加入仓库"));
    }

    static /* synthetic */ void lambda$catalog$27(ArrayList arrayList, Activity activity, JSONObject jSONObject, Selection selection, JSONObject jSONObject2, AlertDialog alertDialog, AdapterView adapterView, View view, int i, long j) {
        if (i < 0 || i >= arrayList.size()) {
            return;
        }
        confirmAdd(activity, (JSONObject) arrayList.get(i), jSONObject, selection, jSONObject2, alertDialog);
    }

    static /* synthetic */ void lambda$catalog$29(final Activity activity, final JSONObject jSONObject, final Selection selection, JSONObject jSONObject2) throws Exception {
        JSONArray optJSONArray = jSONObject2.optJSONArray("cards");
        if (optJSONArray == null) {
            optJSONArray = new JSONArray();
        }
        final JSONObject optJSONObject = jSONObject2.optJSONObject("squad");
        LinearLayout column = column(activity);
        column.setBackgroundColor(BACKGROUND);
        banner(activity, column, "发现球员", optJSONObject == null ? "当前没有可用的比赛计划" : "目标计划：" + optJSONObject.optString("name") + " · 剩余 " + optJSONObject.optInt("free_slots") + " 个空位");
        final EditText editText = new EditText(activity);
        editText.setHint(UiStrings.t("名字 / 卡片ID / 位置 / 卡型"));
        editText.setSingleLine(true);
        editText.setTextColor(INK);
        editText.setHintTextColor(MUTED);
        editText.setBackgroundTintList(ColorStateList.valueOf(-5671184));
        column.addView(editText);
        final TextView text = text(activity, "", 12, MUTED);
        column.addView(text);
        ListView listView = new ListView(activity);
        column.addView(listView, new LinearLayout.LayoutParams(-1, 0, 1.0f));
        final ArrayList arrayList = new ArrayList();
        final JSONArray optJSONArray2 = jSONObject.optJSONArray("positions");
        int length = (optJSONArray2 == null ? 0 : optJSONArray2.length()) + 1;
        String[] strArr = new String[length];
        strArr[0] = "全部位置";
        for (int i = 1; i < length; i++) {
            strArr[i] = optJSONArray2.optString(i - 1);
        }
        TreeSet treeSet = new TreeSet();
        for (int i2 = 0; i2 < optJSONArray.length(); i2++) {
            JSONObject optJSONObject2 = optJSONArray.optJSONObject(i2);
            if (optJSONObject2 != null && !optJSONObject2.optString("card_type_label").isEmpty()) {
                treeSet.add(optJSONObject2.optString("card_type_label"));
            }
        }
        final ArrayList arrayList2 = new ArrayList();
        arrayList2.add("全部卡型");
        arrayList2.addAll(treeSet);
        LinearLayout linearLayout = new LinearLayout(activity);
        final Spinner spinner = spinner(activity, strArr);
        final Spinner spinner2 = spinner(activity, (String[]) arrayList2.toArray(new String[0]));
        linearLayout.addView(spinner, new LinearLayout.LayoutParams(0, -2, 1.0f));
        linearLayout.addView(spinner2, new LinearLayout.LayoutParams(0, -2, 1.0f));
        column.addView(linearLayout, 2);
        final Spinner spinner3 = spinner(activity, new String[]{"总评降序", "名称顺序", "等级上限降序", "优先未持有"});
        linearLayout.addView(spinner3, new LinearLayout.LayoutParams(0, -2, 1.0f));
        final BaseAdapter baseAdapter = new BaseAdapter() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel.7
            @Override // android.widget.Adapter
            public int getCount() {
                return arrayList.size();
            }

            @Override // android.widget.Adapter
            public Object getItem(int i3) {
                return arrayList.get(i3);
            }

            @Override // android.widget.Adapter
            public long getItemId(int i3) {
                return i3;
            }

            @Override // android.widget.Adapter
            public View getView(int i3, View view, ViewGroup viewGroup) {
                JSONObject jSONObject3 = (JSONObject) arrayList.get(i3);
                LinearLayout linearLayout2 = new LinearLayout(activity);
                linearLayout2.setGravity(16);
                linearLayout2.setPadding(0, PlayerEditorPanel.dp(activity, 8), 0, PlayerEditorPanel.dp(activity, 8));
                linearLayout2.setBackgroundColor(i3 % 2 == 0 ? -14671567 : -15000535);
                linearLayout2.addView(PlayerEditorPanel.portrait(activity, jSONObject3, 48));
                LinearLayout column2 = PlayerEditorPanel.column(activity);
                column2.addView(PlayerEditorPanel.text(activity, jSONObject3.optString("name"), 16, PlayerEditorPanel.INK));
                column2.addView(PlayerEditorPanel.text(activity, jSONObject3.optString("id") + " · 总评 " + jSONObject3.optInt("overall") + " · " + jSONObject3.optString("card_type_label"), 11, PlayerEditorPanel.MUTED));
                int optInt = jSONObject3.optInt("position", -1);
                Activity activity2 = activity;
                StringBuilder sb = new StringBuilder();
                JSONArray jSONArray = optJSONArray2;
                sb.append(jSONArray == null ? "" : jSONArray.optString(optInt));
                sb.append(" · 等级上限 ");
                sb.append(jSONObject3.optInt("level_limit"));
                sb.append(" · 已持有 ");
                sb.append(jSONObject3.optInt("owned"));
                sb.append(" 张");
                column2.addView(PlayerEditorPanel.text(activity2, sb.toString(), 12, PlayerEditorPanel.MUTED));
                linearLayout2.addView(column2, new LinearLayout.LayoutParams(0, -2, 1.0f));
                return linearLayout2;
            }
        };
        listView.setAdapter((ListAdapter) baseAdapter);
        final JSONArray jSONArray = optJSONArray;
        final Runnable runnable = new Runnable() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$$ExternalSyntheticLambda5
            @Override // java.lang.Runnable
            public final void run() {
                PlayerEditorPanel.lambda$catalog$25(arrayList, editText, jSONArray, optJSONArray2, spinner, spinner2, arrayList2, spinner3, baseAdapter, text);
            }
        };
        editText.addTextChangedListener(new TextWatcher() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel.8
            @Override // android.text.TextWatcher
            public void afterTextChanged(Editable editable) {
            }

            @Override // android.text.TextWatcher
            public void beforeTextChanged(CharSequence charSequence, int i3, int i4, int i5) {
            }

            @Override // android.text.TextWatcher
            public void onTextChanged(CharSequence charSequence, int i3, int i4, int i5) {
                runnable.run();
            }
        });
        AdapterView.OnItemSelectedListener onItemSelectedListener = new AdapterView.OnItemSelectedListener() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel.9
            @Override // android.widget.AdapterView.OnItemSelectedListener
            public void onItemSelected(AdapterView<?> adapterView, View view, int i3, long j) {
                runnable.run();
            }

            @Override // android.widget.AdapterView.OnItemSelectedListener
            public void onNothingSelected(AdapterView<?> adapterView) {
            }
        };
        spinner.setOnItemSelectedListener(onItemSelectedListener);
        spinner2.setOnItemSelectedListener(onItemSelectedListener);
        spinner3.setOnItemSelectedListener(onItemSelectedListener);
        runnable.run();
        final AlertDialog create = editorDialog(activity, "全数据库选人 · " + optJSONArray.length() + " 张").setView(column).setNegativeButton(UiStrings.t("返回"), new DialogInterface.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$$ExternalSyntheticLambda6
            @Override // android.content.DialogInterface.OnClickListener
            public final void onClick(DialogInterface dialogInterface, int i3) {
                PlayerEditorPanel.show(activity, selection);
            }
        }).create();
        listView.setOnItemClickListener(new AdapterView.OnItemClickListener() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$$ExternalSyntheticLambda7
            @Override // android.widget.AdapterView.OnItemClickListener
            public final void onItemClick(AdapterView adapterView, View view, int i3, long j) {
                PlayerEditorPanel.lambda$catalog$27(arrayList, activity, jSONObject, selection, optJSONObject, create, adapterView, view, i3, j);
            }
        });
        create.setOnCancelListener(new DialogInterface.OnCancelListener() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$$ExternalSyntheticLambda8
            @Override // android.content.DialogInterface.OnCancelListener
            public final void onCancel(DialogInterface dialogInterface) {
                PlayerEditorPanel.show(activity, selection);
            }
        });
        create.show();
        size(activity, create);
    }

    static /* synthetic */ void lambda$choose$34(LinearLayout[] linearLayoutArr, int i, Button[] buttonArr, View view) {
        int i2 = 0;
        while (i2 < linearLayoutArr.length) {
            linearLayoutArr[i2].setVisibility(i2 == i ? 0 : 8);
            buttonArr[i2].setSelected(i2 == i);
            buttonArr[i2].setAlpha(i2 == i ? 1.0f : 0.55f);
            i2++;
        }
    }

    static /* synthetic */ void lambda$choose$35(int[] iArr, int[] iArr2, int i, Button[] buttonArr, TextView textView, String[] strArr, View view) {
        int i2 = iArr2[i];
        iArr[0] = i2;
        paintCondition(buttonArr, iArr2, i2);
        textView.setText(UiStrings.t("待保存状态：" + strArr[i]));
    }

    /* JADX WARN: Multi-variable type inference failed */
    /* JADX WARN: Type inference failed for: r2v1, types: [org.json.JSONObject] */
    /* JADX WARN: Type inference failed for: r2v2, types: [java.lang.Object] */
    /* JADX WARN: Type inference failed for: r2v6, types: [java.lang.Integer] */
    static /* synthetic */ void lambda$choose$36(boolean[] zArr, ArrayList arrayList, ArrayList arrayList2, int i, JSONObject jSONObject, Spinner spinner, Activity activity, boolean[] zArr2, JSONObject jSONObject2) throws Exception {
        zArr[0] = false;
        JSONArray optJSONArray = jSONObject2.optJSONArray("choices");
        if (optJSONArray == null) {
            return;
        }
        arrayList.clear();
        arrayList2.clear();
        arrayList.add("保持当前");
        arrayList2.add(Integer.valueOf(i));
        for (int i2 = 0; i2 < optJSONArray.length(); i2++) {
            JSONObject optJSONObject = optJSONArray.optJSONObject(i2);
            if (optJSONObject != null) {
                ?? optJSONObject2 = optJSONObject.optJSONObject("value");
                JSONObject optJSONObject3 = jSONObject.optJSONObject("celebration_pair");
                if (optJSONObject2 == 0 || optJSONObject3 == null || optJSONObject2.optInt("goal_performance") != optJSONObject3.optInt("goal_performance") || optJSONObject2.optInt("memorial_celebration") != i) {
                    if (optJSONObject2 == 0) {
                        optJSONObject2 = Integer.valueOf(optJSONObject.optInt("id"));
                    }
                    arrayList2.add(optJSONObject2);
                    arrayList.add(optJSONObject.optString("label"));
                }
            }
        }
        spinner.setAdapter(spinner(activity, (String[]) arrayList.toArray(new String[0])).getAdapter());
        spinner.setEnabled(arrayList2.size() > 1);
        zArr2[0] = true;
    }

    static /* synthetic */ void lambda$choose$37(boolean[] zArr) {
        zArr[0] = false;
    }

    static /* synthetic */ void lambda$choose$38(LinearLayout[] linearLayoutArr, Button[] buttonArr, final boolean[] zArr, final boolean[] zArr2, boolean z, final Activity activity, final ArrayList arrayList, final ArrayList arrayList2, final int i, final JSONObject jSONObject, final Spinner spinner, View view) {
        int i2 = 0;
        while (true) {
            if (i2 >= linearLayoutArr.length) {
                break;
            }
            linearLayoutArr[i2].setVisibility(i2 == 4 ? 0 : 8);
            buttonArr[i2].setSelected(i2 == 4);
            buttonArr[i2].setAlpha(i2 == 4 ? 1.0f : 0.55f);
            i2++;
        }
        if (zArr[0] || zArr2[0] || !z) {
            return;
        }
        zArr2[0] = true;
        call(activity, "editor_celebrations", "{}", new Result() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$$ExternalSyntheticLambda42
            @Override // org.efootballrevival.runtimeprobe.PlayerEditorPanel.Result
            public final void accept(JSONObject jSONObject2) {
                PlayerEditorPanel.lambda$choose$36(zArr2, arrayList, arrayList2, i, jSONObject, spinner, activity, zArr, jSONObject2);
            }
        }, new Runnable() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$$ExternalSyntheticLambda43
            @Override // java.lang.Runnable
            public final void run() {
                PlayerEditorPanel.lambda$choose$37(zArr2);
            }
        });
    }

    static /* synthetic */ void lambda$choose$39(Spinner[] spinnerArr, View view) {
        for (Spinner spinner : spinnerArr) {
            spinner.setSelection(0);
        }
    }

    static /* synthetic */ void lambda$choose$44(final Activity activity, JSONObject jSONObject, AlertDialog alertDialog, AlertDialog alertDialog2, final Selection selection, JSONObject jSONObject2) throws Exception {
        if (jSONObject2.getBoolean("changed")) {
            activity.getSharedPreferences("player-editor", 0).edit().putString("undo", jSONObject2.getString("undo")).commit();
        }
        JSONObject optJSONObject = jSONObject2.optJSONObject("live_condition_runtime");
        String str = jSONObject2.getBoolean("changed") ? "已备份并保存，进入游戏检查效果。" : "数据相同，无需修改。";
        if (jSONObject.has("condition") && optJSONObject != null && !"installed".equals(optJSONObject.optString("status"))) {
            str = "已备份并保存；实时状态尚待激活，请重启游戏后检查。";
        }
        alertDialog.dismiss();
        alertDialog2.dismiss();
        modal(activity, editorDialog(activity, "保存完成").setMessage(UiStrings.t(str)).setPositiveButton(UiStrings.t("返回列表"), new DialogInterface.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$$ExternalSyntheticLambda26
            @Override // android.content.DialogInterface.OnClickListener
            public final void onClick(DialogInterface dialogInterface, int i) {
                PlayerEditorPanel.show(activity, selection);
            }
        }).setCancelable(false).create());
    }

    static /* synthetic */ void lambda$choose$46(final AlertDialog alertDialog, final Activity activity, JSONObject jSONObject, final JSONObject jSONObject2, final AlertDialog alertDialog2, final Selection selection, View view) {
        alertDialog.getButton(-1).setEnabled(false);
        call(activity, "editor_apply", jSONObject.toString(), new Result() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$$ExternalSyntheticLambda46
            @Override // org.efootballrevival.runtimeprobe.PlayerEditorPanel.Result
            public final void accept(JSONObject jSONObject3) {
                PlayerEditorPanel.lambda$choose$44(activity, jSONObject2, alertDialog, alertDialog2, selection, jSONObject3);
            }
        }, new Runnable() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$$ExternalSyntheticLambda47
            @Override // java.lang.Runnable
            public final void run() {
                alertDialog.getButton(-1).setEnabled(true);
            }
        });
    }

    static /* synthetic */ void lambda$choose$47(final JSONObject jSONObject, final Activity activity, JSONObject jSONObject2, JSONObject jSONObject3, final AlertDialog alertDialog, final JSONObject jSONObject4, final Selection selection, JSONObject jSONObject5) throws Exception {
        jSONObject.put("token", jSONObject5.getString("token"));
        if (!jSONObject5.getBoolean("changed")) {
            Toast.makeText(activity, UiStrings.t("数据相同，无需修改"), 0).show();
            return;
        }
        LinearLayout column = column(activity);
        column.setBackgroundColor(-15263705);
        column.addView(text(activity, jSONObject2.optString("name") + " · " + jSONObject2.optString("id") + " / " + jSONObject2.optInt("serial"), 15, -1));
        JSONArray jSONArray = jSONObject5.getJSONArray("diff");
        for (int i = 0; i < jSONArray.length(); i++) {
            JSONObject jSONObject6 = jSONArray.getJSONObject(i);
            String string = jSONObject6.getString("field");
            column.addView(text(activity, jSONObject6.getString("label") + "\n" + diffValue(string, jSONObject6.get("before"), jSONObject3) + "  →  " + diffValue(string, jSONObject6.get("after"), jSONObject3), 15, -1));
        }
        column.addView(text(activity, "保存前自动备份；等级、培养点与培养记录一起保存；比赛统计和比赛计划保持。参考总评不在编辑器内重算，以游戏内计算为准。", 12, -4603949));
        ScrollView scrollView = new ScrollView(activity);
        scrollView.addView(column);
        final AlertDialog create = editorDialog(activity, "确认 " + jSONArray.length() + " 项修改").setView(scrollView).setNegativeButton(UiStrings.t("返回编辑"), (DialogInterface.OnClickListener) null).setPositiveButton(UiStrings.t("备份并保存"), (DialogInterface.OnClickListener) null).create();
        create.show();
        size(activity, create);
        alertDialog.getButton(-1).setEnabled(false);
        create.setOnDismissListener(new DialogInterface.OnDismissListener() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$$ExternalSyntheticLambda10
            @Override // android.content.DialogInterface.OnDismissListener
            public final void onDismiss(DialogInterface dialogInterface) {
                alertDialog.getButton(-1).setEnabled(true);
            }
        });
        create.getButton(-1).setOnClickListener(new View.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$$ExternalSyntheticLambda11
            @Override // android.view.View.OnClickListener
            public final void onClick(View view) {
                PlayerEditorPanel.lambda$choose$46(create, activity, jSONObject, jSONObject4, alertDialog, selection, view);
            }
        });
    }

    static /* synthetic */ void lambda$choose$48(DevelopmentDraft developmentDraft, Spinner spinner, final JSONObject jSONObject, PositionDraft positionDraft, JSONArray jSONArray, int[] iArr, int i, boolean z, StyleChoice[] styleChoiceArr, JSONArray jSONArray2, boolean z2, Spinner spinner2, ArrayList arrayList, Spinner spinner3, int i2, ArrayList arrayList2, Spinner spinner4, int i3, Spinner spinner5, int i4, ArrayList arrayList3, ArrayList arrayList4, JSONObject jSONObject2, boolean z3, Spinner[] spinnerArr, int[] iArr2, JSONArray jSONArray3, BoosterDraft boosterDraft, final Activity activity, final JSONObject jSONObject3, final AlertDialog alertDialog, final Selection selection, View view) {
        try {
            final JSONObject jSONObject4 = new JSONObject();
            JSONObject jSONObject5 = new JSONObject();
            JSONObject changes = developmentDraft.changes();
            if (changes != null) {
                jSONObject4.put("development", changes);
            }
            if (spinner.getSelectedItemPosition() != jSONObject.optInt("position")) {
                jSONObject4.put("position", spinner.getSelectedItemPosition());
            }
            for (int i5 = 0; i5 < positionDraft.values.length; i5++) {
                if (positionDraft.values[i5] != jSONArray.optInt(i5)) {
                    jSONObject5.put(String.valueOf(i5 + 1), positionDraft.values[i5]);
                }
            }
            if (jSONObject5.length() > 0) {
                jSONObject4.put("aptitudes", jSONObject5);
            }
            int i6 = iArr[0];
            if (i6 != i) {
                jSONObject4.put("condition", i6);
            }
            if (z && (styleChoiceArr[0].value() != jSONArray2.optInt(0) || styleChoiceArr[1].value() != jSONArray2.optInt(1))) {
                jSONObject4.put("play_style", new JSONArray((Collection) Arrays.asList(Integer.valueOf(styleChoiceArr[0].value()), Integer.valueOf(styleChoiceArr[1].value()))));
            }
            if (z2 && spinner2.getSelectedItemPosition() > 0) {
                jSONObject4.put("celebration", arrayList.get(spinner2.getSelectedItemPosition()));
            }
            if (spinner3.getSelectedItemPosition() != i2 && spinner3.getSelectedItemPosition() > 0) {
                jSONObject4.put("motion_profile", arrayList2.get(spinner3.getSelectedItemPosition()));
            }
            if (spinner4.getSelectedItemPosition() != i3 || spinner5.getSelectedItemPosition() != i4) {
                int intValue = ((Integer) arrayList3.get(spinner4.getSelectedItemPosition())).intValue();
                JSONObject put = new JSONObject().put("boots_id", intValue < 0 ? JSONObject.NULL : Integer.valueOf(intValue)).put("sleeve", arrayList4.get(spinner5.getSelectedItemPosition()));
                if (jSONObject2 != null && jSONObject2.optLong("base_player_id", 0L) > 0) {
                    put.put("base_player_id", jSONObject2.optLong("base_player_id"));
                }
                jSONObject4.put("appearance", put);
            }
            if (z3) {
                int[] iArr3 = new int[spinnerArr.length];
                for (int i7 = 0; i7 < spinnerArr.length; i7++) {
                    iArr3[i7] = spinnerArr[i7].getSelectedItemPosition();
                }
                JSONArray jSONArray4 = new JSONArray(EditorForm.skills(iArr3, iArr2));
                if (!jSONArray4.toString().equals(jSONArray3.toString())) {
                    jSONObject4.put("skills", jSONArray4);
                }
            }
            final JSONObject put2 = new JSONObject().put("id", jSONObject.getString("id")).put("serial", jSONObject.getInt("serial")).put("changes", jSONObject4);
            JSONArray changes2 = boosterDraft.changes();
            if (changes2 != null) {
                put2.put("boosters", changes2);
            }
            if (jSONObject4.length() == 0 && changes2 == null) {
                Toast.makeText(activity, UiStrings.t("尚未修改任何字段"), 0).show();
            } else {
                call(activity, "editor_preview", put2.toString(), new Result() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$$ExternalSyntheticLambda1
                    @Override // org.efootballrevival.runtimeprobe.PlayerEditorPanel.Result
                    public final void accept(JSONObject jSONObject6) {
                        PlayerEditorPanel.lambda$choose$47(put2, activity, jSONObject, jSONObject3, alertDialog, jSONObject4, selection, jSONObject6);
                    }
                });
            }
        } catch (Exception e) {
            error(activity, e);
        }
    }

    static /* synthetic */ void lambda$confirmAdd$31(AlertDialog alertDialog, AlertDialog alertDialog2, JSONObject jSONObject, final Activity activity, final Selection selection, JSONObject jSONObject2) throws Exception {
        JSONObject optJSONObject = jSONObject2.optJSONObject("player");
        jSONObject2.optJSONObject("squad");
        alertDialog.dismiss();
        alertDialog2.dismiss();
        StringBuilder sb = new StringBuilder();
        sb.append(optJSONObject == null ? jSONObject.optString("name") : optJSONObject.optString("name"));
        sb.append(" · Lv. ");
        sb.append(optJSONObject == null ? jSONObject.optInt("level_limit") : optJSONObject.optInt("level"));
        sb.append(" / ");
        sb.append(optJSONObject == null ? jSONObject.optInt("level_limit") : optJSONObject.optInt("level_limit"));
        modal(activity, editorDialog(activity, "加入完成").setMessage(UiStrings.t("已加入仓库：\n" + sb.toString())).setPositiveButton(UiStrings.t("返回列表"), new DialogInterface.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$$ExternalSyntheticLambda3
            @Override // android.content.DialogInterface.OnClickListener
            public final void onClick(DialogInterface dialogInterface, int i) {
                PlayerEditorPanel.show(activity, selection);
            }
        }).setCancelable(false).create());
    }

    static /* synthetic */ void lambda$confirmAdd$33(final AlertDialog alertDialog, final JSONObject jSONObject, final Activity activity, final AlertDialog alertDialog2, final Selection selection, View view) {
        alertDialog.getButton(-1).setEnabled(false);
        try {
            JSONObject put = new JSONObject().put("card_id", Long.parseLong(jSONObject.getString("id")));
            put.put("destination", "inventory");
            call(activity, "editor_add", put.toString(), new Result() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$$ExternalSyntheticLambda20
                @Override // org.efootballrevival.runtimeprobe.PlayerEditorPanel.Result
                public final void accept(JSONObject jSONObject2) {
                    PlayerEditorPanel.lambda$confirmAdd$31(alertDialog, alertDialog2, jSONObject, activity, selection, jSONObject2);
                }
            }, new Runnable() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$$ExternalSyntheticLambda21
                @Override // java.lang.Runnable
                public final void run() {
                    alertDialog.getButton(-1).setEnabled(true);
                }
            });
        } catch (Exception e) {
            alertDialog.getButton(-1).setEnabled(true);
            error(activity, e);
        }
    }

    static /* synthetic */ void lambda$portrait$1(WeakReference weakReference, Activity activity, String str, Bitmap bitmap, JSONObject jSONObject) {
        ImageView imageView = (ImageView) weakReference.get();
        if (imageView == null || activity.isFinishing() || activity.isDestroyed() || !str.equals(imageView.getTag())) {
            return;
        }
        if (bitmap == null) {
            imageView.setContentDescription(UiStrings.t("资源包中暂无球员图片"));
            return;
        }
        imageView.setImageBitmap(bitmap);
        imageView.setContentDescription(UiStrings.t(jSONObject.optString("name") + "头像"));
    }

    static /* synthetic */ void lambda$portrait$2(final Activity activity, final WeakReference weakReference, final String str, final JSONObject jSONObject, String str2) {
        if (activity.isFinishing() || activity.isDestroyed() || weakReference.get() == null) {
            return;
        }
        LruCache<String, Bitmap> lruCache = images;
        Bitmap bitmap = lruCache.get(str);
        if (bitmap == null) {
            try {
                if (jSONObject.has("portrait_revision")) {
                    JSONObject jSONObject2 = new JSONObject(EmbeddedGateway.manage(activity, "editor_portrait", new JSONObject().put("id", str2).toString()));
                    if (jSONObject2.optBoolean("found")) {
                        byte[] decode = Base64.decode(jSONObject2.getString("png"), 0);
                        bitmap = BitmapFactory.decodeByteArray(decode, 0, decode.length);
                    }
                } else {
                    String optString = jSONObject.optString("portrait");
                    if (optString.matches("[0-9]{1,18}")) {
                        InputStream open = activity.getAssets().open("player-editor/" + optString + ".png");
                        try {
                            bitmap = BitmapFactory.decodeStream(open);
                            if (open != null) {
                                open.close();
                            }
                        } finally {
                        }
                    }
                }
                if (bitmap != null) {
                    lruCache.put(str, bitmap);
                }
            } catch (Exception unused) {
            }
        }
        final Bitmap bitmap2 = bitmap;
        activity.runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$$ExternalSyntheticLambda40
            @Override // java.lang.Runnable
            public final void run() {
                PlayerEditorPanel.lambda$portrait$1(weakReference, activity, str, bitmap2, jSONObject);
            }
        });
    }

    /* JADX WARN: Removed duplicated region for block: B:10:0x003b  */
    /* JADX WARN: Removed duplicated region for block: B:13:? A[RETURN, SYNTHETIC] */
    /* JADX WARN: Removed duplicated region for block: B:6:0x001b  */
    /* JADX WARN: Removed duplicated region for block: B:8:0x002b  */
    /*
        Code decompiled incorrectly, please refer to instructions dump.
        To view partially-correct add '--show-bad-code' argument
    */
    static /* synthetic */ int lambda$show$10(int r1, org.json.JSONObject r2, org.json.JSONObject r3) {
        /*
            r0 = 1
            if (r1 != r0) goto L12
            java.lang.String r1 = "overall"
        L5:
            int r0 = r3.optInt(r1)
            int r1 = r2.optInt(r1)
            int r1 = java.lang.Integer.compare(r0, r1)
            goto L19
        L12:
            r0 = 2
            if (r1 != r0) goto L18
            java.lang.String r1 = "level"
            goto L5
        L18:
            r1 = 0
        L19:
            if (r1 != 0) goto L29
            java.lang.String r1 = "name"
            java.lang.String r0 = r2.optString(r1)
            java.lang.String r1 = r3.optString(r1)
            int r1 = r0.compareTo(r1)
        L29:
            if (r1 != 0) goto L39
            java.lang.String r1 = "id"
            java.lang.String r0 = r2.optString(r1)
            java.lang.String r1 = r3.optString(r1)
            int r1 = r0.compareTo(r1)
        L39:
            if (r1 != 0) goto L49
            java.lang.String r1 = "serial"
            int r2 = r2.optInt(r1)
            int r1 = r3.optInt(r1)
            int r1 = java.lang.Integer.compare(r2, r1)
        L49:
            return r1
        */
        throw new UnsupportedOperationException("Method not decompiled: org.efootballrevival.runtimeprobe.PlayerEditorPanel.lambda$show$10(int, org.json.JSONObject, org.json.JSONObject):int");
    }

    static /* synthetic */ void lambda$show$11(int i, AtomicInteger atomicInteger, ExecutorService executorService, Activity activity, ArrayList arrayList, ArrayList arrayList2, BaseAdapter baseAdapter, TextView textView, JSONArray jSONArray) {
        String str;
        if (i != atomicInteger.get() || executorService.isShutdown() || activity.isFinishing() || activity.isDestroyed()) {
            return;
        }
        arrayList.clear();
        arrayList.addAll(arrayList2);
        baseAdapter.notifyDataSetChanged();
        if (arrayList.isEmpty()) {
            str = "未找到球员，请调整关键词或筛选";
        } else {
            str = "显示 " + arrayList.size() + " / " + jSONArray.length() + " 人 · 按卡片实例区分";
        }
        textView.setText(UiStrings.t(str));
    }

    static /* synthetic */ void lambda$show$12(final int i, final AtomicInteger atomicInteger, final JSONArray jSONArray, Map map, String str, int i2, final int i3, final Activity activity, final ExecutorService executorService, final ArrayList arrayList, final BaseAdapter baseAdapter, final TextView textView) {
        if (i != atomicInteger.get()) {
            return;
        }
        final ArrayList arrayList2 = new ArrayList();
        for (int i4 = 0; i4 < jSONArray.length(); i4++) {
            if (i != atomicInteger.get() || Thread.currentThread().isInterrupted()) {
                return;
            }
            JSONObject optJSONObject = jSONArray.optJSONObject(i4);
            String str2 = (String) map.get(optJSONObject);
            if (str2 == null) {
                str2 = optJSONObject.optString("name") + " " + optJSONObject.optString("name_en") + " " + optJSONObject.optString("id") + " " + optJSONObject.optInt("serial") + " " + plans(optJSONObject);
                map.put(optJSONObject, str2);
            }
            if (EditorSearch.matches(str, str2, i2, optJSONObject.optBoolean("current_squad"), optJSONObject.optBoolean("in_squad"), optJSONObject.optBoolean("warehouse"))) {
                arrayList2.add(optJSONObject);
            }
        }
        Collections.sort(arrayList2, new Comparator() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$$ExternalSyntheticLambda31
            @Override // java.util.Comparator
            public final int compare(Object obj, Object obj2) {
                return PlayerEditorPanel.lambda$show$10(i3, (JSONObject) obj, (JSONObject) obj2);
            }
        });
        activity.runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$$ExternalSyntheticLambda32
            @Override // java.lang.Runnable
            public final void run() {
                PlayerEditorPanel.lambda$show$11(i, atomicInteger, executorService, activity, arrayList, arrayList2, baseAdapter, textView, jSONArray);
            }
        });
    }

    static /* synthetic */ void lambda$show$13(EditText editText, Selection selection, Spinner spinner, Spinner spinner2, String[] strArr, final ExecutorService executorService, final AtomicInteger atomicInteger, final JSONArray jSONArray, final Map map, final Activity activity, final ArrayList arrayList, final BaseAdapter baseAdapter, final TextView textView) {
        final String lowerCase = editText.getText().toString().trim().toLowerCase(Locale.ROOT);
        selection.query = editText.getText().toString();
        selection.scope = spinner.getSelectedItemPosition();
        selection.order = spinner2.getSelectedItemPosition();
        final int i = selection.scope;
        final int i2 = selection.order;
        String str = lowerCase + "\n" + i + "/" + i2;
        if (str.equals(strArr[0]) || executorService.isShutdown()) {
            return;
        }
        strArr[0] = str;
        final int incrementAndGet = atomicInteger.incrementAndGet();
        executorService.execute(new Runnable() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$$ExternalSyntheticLambda22
            @Override // java.lang.Runnable
            public final void run() {
                PlayerEditorPanel.lambda$show$12(incrementAndGet, atomicInteger, jSONArray, map, lowerCase, i, i2, activity, executorService, arrayList, baseAdapter, textView);
            }
        });
    }

    static /* synthetic */ void lambda$show$16(Activity activity, Selection selection, JSONObject jSONObject) throws Exception {
        activity.getSharedPreferences("player-editor", 0).edit().remove("undo").commit();
        show(activity, selection);
    }

    static /* synthetic */ void lambda$show$17(final Activity activity, String str, final Selection selection, DialogInterface dialogInterface, int i) {
        try {
            call(activity, "editor_undo", new JSONObject().put("undo", str).toString(), new Result() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$$ExternalSyntheticLambda48
                @Override // org.efootballrevival.runtimeprobe.PlayerEditorPanel.Result
                public final void accept(JSONObject jSONObject) {
                    PlayerEditorPanel.lambda$show$16(activity, selection, jSONObject);
                }
            });
        } catch (Exception e) {
            error(activity, e);
        }
    }

    static /* synthetic */ void lambda$show$19(final Activity activity, final Selection selection, DialogInterface dialogInterface, int i) {
        final String string = activity.getSharedPreferences("player-editor", 0).getString("undo", "");
        if (string.isEmpty()) {
            Toast.makeText(activity, UiStrings.t("暂无可撤销记录"), 0).show();
            show(activity, selection);
        } else {
            AlertDialog create = editorDialog(activity, "撤销上次编辑？").setMessage(UiStrings.t("仅恢复上次编辑的球员实例；编辑后的新比赛进度会触发保护。")).setNegativeButton(UiStrings.t("取消"), new DialogInterface.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$$ExternalSyntheticLambda28
                @Override // android.content.DialogInterface.OnClickListener
                public final void onClick(DialogInterface dialogInterface2, int i2) {
                    PlayerEditorPanel.show(activity, selection);
                }
            }).setPositiveButton(UiStrings.t("确认撤销"), new DialogInterface.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$$ExternalSyntheticLambda29
                @Override // android.content.DialogInterface.OnClickListener
                public final void onClick(DialogInterface dialogInterface2, int i2) {
                    PlayerEditorPanel.lambda$show$17(activity, string, selection, dialogInterface2, i2);
                }
            }).create();
            create.setOnCancelListener(new DialogInterface.OnCancelListener() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$$ExternalSyntheticLambda30
                @Override // android.content.DialogInterface.OnCancelListener
                public final void onCancel(DialogInterface dialogInterface2) {
                    PlayerEditorPanel.show(activity, selection);
                }
            });
            modal(activity, create);
        }
    }

    static /* synthetic */ void lambda$show$20(AtomicInteger atomicInteger, ExecutorService executorService, DialogInterface dialogInterface) {
        atomicInteger.incrementAndGet();
        executorService.shutdownNow();
    }

    static /* synthetic */ void lambda$show$21(Activity activity, JSONObject jSONObject, Selection selection, AlertDialog alertDialog, JSONObject jSONObject2) throws Exception {
        choose(activity, jSONObject2.getJSONObject("player"), jSONObject, selection);
        alertDialog.dismiss();
    }

    static /* synthetic */ void lambda$show$22(ArrayList arrayList, final Activity activity, final JSONObject jSONObject, final Selection selection, final AlertDialog alertDialog, AdapterView adapterView, View view, int i, long j) {
        if (i < 0 || i >= arrayList.size()) {
            return;
        }
        JSONObject jSONObject2 = (JSONObject) arrayList.get(i);
        if (!jSONObject2.optBoolean("editable")) {
            Toast.makeText(activity, UiStrings.t("此球员参数格式暂未支持，已保留原数据"), 0).show();
            return;
        }
        try {
            call(activity, "editor_detail", new JSONObject().put("id", jSONObject2.getString("id")).put("serial", jSONObject2.getInt("serial")).toString(), new Result() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$$ExternalSyntheticLambda41
                @Override // org.efootballrevival.runtimeprobe.PlayerEditorPanel.Result
                public final void accept(JSONObject jSONObject3) {
                    PlayerEditorPanel.lambda$show$21(activity, jSONObject, selection, alertDialog, jSONObject3);
                }
            });
        } catch (Exception e) {
            error(activity, e);
        }
    }

    static /* synthetic */ void lambda$show$23(final Activity activity, final Selection selection, JSONObject jSONObject) throws Exception {
        final JSONArray jSONArray = jSONObject.getJSONArray("players");
        final JSONObject jSONObject2 = jSONObject.getJSONObject("schema");
        LinearLayout column = column(activity);
        column.setBackgroundColor(BACKGROUND);
        banner(activity, column, "我的球员", "选择一张持有卡，编辑培养、状态、位置、技能与增能。");
        final EditText editText = new EditText(activity);
        editText.setHint(UiStrings.t("名字 / 卡片ID / 比赛计划（空格组合搜索）"));
        editText.setSingleLine(true);
        editText.setTextColor(INK);
        editText.setHintTextColor(MUTED);
        editText.setBackgroundTintList(ColorStateList.valueOf(-5671184));
        column.addView(editText);
        editText.setText(selection.query);
        final Spinner spinner = spinner(activity, new String[]{"全部持有", "当前比赛计划", "所有比赛计划内", "储备球员", "未编入计划"});
        column.addView(spinner);
        spinner.setSelection(selection.scope);
        final Spinner spinner2 = spinner(activity, new String[]{"按名称排序", "按参考总评降序", "按等级降序"});
        column.addView(spinner2);
        spinner2.setSelection(selection.order);
        final TextView text = text(activity, "", 12, MUTED);
        column.addView(text);
        ListView listView = new ListView(activity);
        column.addView(listView, new LinearLayout.LayoutParams(-1, 0, 1.0f));
        final ArrayList arrayList = new ArrayList();
        final BaseAdapter baseAdapter = new BaseAdapter() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel.3
            @Override // android.widget.Adapter
            public int getCount() {
                return arrayList.size();
            }

            @Override // android.widget.Adapter
            public Object getItem(int i) {
                return arrayList.get(i);
            }

            @Override // android.widget.Adapter
            public long getItemId(int i) {
                return i;
            }

            @Override // android.widget.Adapter
            public View getView(int i, View view, ViewGroup viewGroup) {
                JSONObject jSONObject3 = (JSONObject) arrayList.get(i);
                LinearLayout linearLayout = new LinearLayout(activity);
                linearLayout.setGravity(16);
                linearLayout.setPadding(PlayerEditorPanel.dp(activity, 10), PlayerEditorPanel.dp(activity, 8), PlayerEditorPanel.dp(activity, 10), PlayerEditorPanel.dp(activity, 8));
                linearLayout.setBackground(PlayerEditorPanel.bg(i % 2 == 0 ? -14671567 : -15000535, 0));
                linearLayout.addView(PlayerEditorPanel.portrait(activity, jSONObject3, 48));
                LinearLayout column2 = PlayerEditorPanel.column(activity);
                column2.addView(PlayerEditorPanel.text(activity, jSONObject3.optString("name"), 16, PlayerEditorPanel.INK));
                column2.addView(PlayerEditorPanel.text(activity, jSONObject3.optString("id") + " · 实例 " + jSONObject3.optInt("serial"), 11, PlayerEditorPanel.MUTED));
                column2.addView(PlayerEditorPanel.text(activity, PlayerEditorPanel.plans(jSONObject3), 12, PlayerEditorPanel.MUTED));
                int optInt = jSONObject3.optInt("position", -1);
                JSONArray optJSONArray = jSONObject2.optJSONArray("positions");
                Activity activity2 = activity;
                StringBuilder sb = new StringBuilder();
                sb.append(optJSONArray == null ? "" : optJSONArray.optString(optInt));
                sb.append(" · Lv. ");
                sb.append(jSONObject3.optInt("level", 1));
                sb.append(" · 参考总评 ");
                sb.append(jSONObject3.optInt("overall"));
                column2.addView(PlayerEditorPanel.text(activity2, sb.toString(), 12, PlayerEditorPanel.MUTED));
                JSONArray optJSONArray2 = jSONObject3.optJSONArray("additional_skills");
                Activity activity3 = activity;
                StringBuilder sb2 = new StringBuilder("附加技能 ");
                sb2.append(optJSONArray2 == null ? 0 : optJSONArray2.length());
                sb2.append(" / 10 · 增能 ");
                sb2.append(PlayerEditorPanel.diffValue("boosters", jSONObject3.optJSONArray("boosters"), jSONObject2));
                column2.addView(PlayerEditorPanel.text(activity3, sb2.toString(), 11, PlayerEditorPanel.MUTED));
                linearLayout.addView(column2, new LinearLayout.LayoutParams(0, -2, 1.0f));
                return linearLayout;
            }
        };
        listView.setDivider(new ColorDrawable(BACKGROUND));
        listView.setDividerHeight(dp(activity, 8));
        listView.setAdapter((ListAdapter) baseAdapter);
        final ExecutorService newSingleThreadExecutor = Executors.newSingleThreadExecutor(new ThreadFactory() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$$ExternalSyntheticLambda34
            @Override // java.util.concurrent.ThreadFactory
            public final Thread newThread(Runnable runnable) {
                return PlayerEditorPanel.lambda$show$9(runnable);
            }
        });
        final AtomicInteger atomicInteger = new AtomicInteger();
        final IdentityHashMap identityHashMap = new IdentityHashMap();
        final String[] strArr = {null};
        final Runnable runnable = new Runnable() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$$ExternalSyntheticLambda35
            @Override // java.lang.Runnable
            public final void run() {
                PlayerEditorPanel.lambda$show$13(editText, selection, spinner, spinner2, strArr, newSingleThreadExecutor, atomicInteger, jSONArray, identityHashMap, activity, arrayList, baseAdapter, text);
            }
        };
        runnable.run();
        spinner.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel.4
            @Override // android.widget.AdapterView.OnItemSelectedListener
            public void onItemSelected(AdapterView<?> adapterView, View view, int i, long j) {
                runnable.run();
            }

            @Override // android.widget.AdapterView.OnItemSelectedListener
            public void onNothingSelected(AdapterView<?> adapterView) {
            }
        });
        spinner2.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel.5
            @Override // android.widget.AdapterView.OnItemSelectedListener
            public void onItemSelected(AdapterView<?> adapterView, View view, int i, long j) {
                runnable.run();
            }

            @Override // android.widget.AdapterView.OnItemSelectedListener
            public void onNothingSelected(AdapterView<?> adapterView) {
            }
        });
        editText.addTextChangedListener(new TextWatcher() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel.6
            @Override // android.text.TextWatcher
            public void afterTextChanged(Editable editable) {
            }

            @Override // android.text.TextWatcher
            public void beforeTextChanged(CharSequence charSequence, int i, int i2, int i3) {
            }

            @Override // android.text.TextWatcher
            public void onTextChanged(CharSequence charSequence, int i, int i2, int i3) {
                runnable.run();
            }
        });
        final AlertDialog create = editorDialog(activity, "球员编辑器 · " + jSONArray.length() + " 人").setView(column).setNegativeButton(UiStrings.t("返回"), (DialogInterface.OnClickListener) null).setPositiveButton(UiStrings.t("全数据库选人"), new DialogInterface.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$$ExternalSyntheticLambda36
            @Override // android.content.DialogInterface.OnClickListener
            public final void onClick(DialogInterface dialogInterface, int i) {
                PlayerEditorPanel.catalog(activity, jSONObject2, selection);
            }
        }).setNeutralButton(UiStrings.t("撤销上次编辑"), new DialogInterface.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$$ExternalSyntheticLambda37
            @Override // android.content.DialogInterface.OnClickListener
            public final void onClick(DialogInterface dialogInterface, int i) {
                PlayerEditorPanel.lambda$show$19(activity, selection, dialogInterface, i);
            }
        }).create();
        create.setOnDismissListener(new DialogInterface.OnDismissListener() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$$ExternalSyntheticLambda38
            @Override // android.content.DialogInterface.OnDismissListener
            public final void onDismiss(DialogInterface dialogInterface) {
                PlayerEditorPanel.lambda$show$20(atomicInteger, newSingleThreadExecutor, dialogInterface);
            }
        });
        listView.setOnItemClickListener(new AdapterView.OnItemClickListener() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$$ExternalSyntheticLambda39
            @Override // android.widget.AdapterView.OnItemClickListener
            public final void onItemClick(AdapterView adapterView, View view, int i, long j) {
                PlayerEditorPanel.lambda$show$22(arrayList, activity, jSONObject2, selection, create, adapterView, view, i, j);
            }
        });
        create.show();
        size(activity, create);
    }

    static /* synthetic */ Thread lambda$show$9(Runnable runnable) {
        Thread thread = new Thread(runnable, "editor-filter");
        thread.setDaemon(true);
        return thread;
    }

    static /* synthetic */ void lambda$showAdvanced$8(boolean z, final Activity activity, String str, JSONObject jSONObject) throws Exception {
        final JSONObject jSONObject2 = jSONObject.getJSONObject("schema");
        if (z) {
            catalog(activity, jSONObject2, new Selection());
        } else {
            call(activity, "editor_detail", str, new Result() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$$ExternalSyntheticLambda4
                @Override // org.efootballrevival.runtimeprobe.PlayerEditorPanel.Result
                public final void accept(JSONObject jSONObject3) {
                    PlayerEditorPanel.choose(activity, jSONObject3.getJSONObject("player"), jSONObject2, new PlayerEditorPanel.Selection());
                }
            });
        }
    }

    static /* synthetic */ Thread lambda$static$0(Runnable runnable) {
        Thread thread = new Thread(runnable, "editor-portraits");
        thread.setDaemon(true);
        return thread;
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static void modal(Activity activity, AlertDialog alertDialog) {
        alertDialog.show();
        Window window = alertDialog.getWindow();
        if (window != null) {
            window.setBackgroundDrawable(bg(SURFACE, -11979937));
            window.setLayout(Math.min(dp(activity, 560), activity.getResources().getDisplayMetrics().widthPixels - dp(activity, 32)), -2);
        }
        TextView textView = (TextView) alertDialog.findViewById(android.R.id.message);
        if (textView != null) {
            textView.setTextColor(INK);
        }
        int[] iArr = {-1, -2, -3};
        for (int i = 0; i < 3; i++) {
            Button button = alertDialog.getButton(iArr[i]);
            if (button != null) {
                button.setTextColor(new ColorStateList(new int[][]{new int[]{android.R.attr.state_enabled}, new int[0]}, new int[]{ACCENT, -8946288}));
            }
        }
    }

    private static void paintCondition(Button[] buttonArr, int[] iArr, int i) {
        for (int i2 = 0; i2 < buttonArr.length; i2++) {
            boolean z = iArr[i2] == i;
            buttonArr[i2].setBackgroundTintList(ColorStateList.valueOf(z ? -10468725 : -12696752));
            buttonArr[i2].setSelected(z);
            Button button = buttonArr[i2];
            StringBuilder sb = new StringBuilder();
            sb.append((Object) buttonArr[i2].getText());
            sb.append(" 状态");
            sb.append(z ? "，已选" : "");
            button.setContentDescription(UiStrings.t(sb.toString()));
            buttonArr[i2].setAlpha(i == 0 ? 0.8f : 1.0f);
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static String plans(JSONObject jSONObject) {
        JSONArray optJSONArray = jSONObject.optJSONArray("plans");
        StringBuilder sb = new StringBuilder();
        if (optJSONArray != null) {
            for (int i = 0; i < optJSONArray.length(); i++) {
                if (sb.length() > 0) {
                    sb.append(" · ");
                }
                JSONObject optJSONObject = optJSONArray.optJSONObject(i);
                sb.append(optJSONObject.optString("name"));
                if (optJSONObject.optBoolean("current")) {
                    sb.append("（当前）");
                }
            }
        }
        if (sb.length() == 0) {
            sb.append(jSONObject.optBoolean("warehouse") ? "储备球员" : "未编入比赛计划");
        }
        return sb.toString();
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static ImageView portrait(final Activity activity, final JSONObject jSONObject, int i) {
        ImageView imageView = new ImageView(activity);
        imageView.setScaleType(ImageView.ScaleType.FIT_CENTER);
        imageView.setLayoutParams(new LinearLayout.LayoutParams(dp(activity, i), dp(activity, i)));
        final String optString = jSONObject.optString("id");
        final String str = optString + "/" + jSONObject.optString("portrait_revision");
        imageView.setTag(str);
        Bitmap bitmap = images.get(str);
        if (bitmap != null) {
            imageView.setImageBitmap(bitmap);
            imageView.setContentDescription(UiStrings.t(jSONObject.optString("name") + "头像"));
        } else {
            imageView.setImageResource(android.R.drawable.ic_menu_myplaces);
            imageView.setContentDescription(UiStrings.t("正在读取球员图片"));
            if (optString.matches("[0-9]{1,18}")) {
                final WeakReference weakReference = new WeakReference(imageView);
                portraitQueue.execute(new Runnable() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$$ExternalSyntheticLambda33
                    @Override // java.lang.Runnable
                    public final void run() {
                        PlayerEditorPanel.lambda$portrait$2(activity, weakReference, str, jSONObject, optString);
                    }
                });
            }
        }
        return imageView;
    }

    public static void show(Activity activity) {
        show(activity, new Selection());
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static void show(final Activity activity, final Selection selection) {
        call(activity, "editor_list", "{\"summary\":true}", new Result() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$$ExternalSyntheticLambda0
            @Override // org.efootballrevival.runtimeprobe.PlayerEditorPanel.Result
            public final void accept(JSONObject jSONObject) {
                PlayerEditorPanel.lambda$show$23(activity, selection, jSONObject);
            }
        });
    }

    static void showAdvanced(final Activity activity, final String str, final boolean z) {
        call(activity, "editor_list", "{\"summary\":true}", new Result() { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel$$ExternalSyntheticLambda19
            @Override // org.efootballrevival.runtimeprobe.PlayerEditorPanel.Result
            public final void accept(JSONObject jSONObject) {
                PlayerEditorPanel.lambda$showAdvanced$8(z, activity, str, jSONObject);
            }
        });
    }

    static void showClassic(Activity activity) {
        show(activity, new Selection());
    }

    private static void size(Activity activity, AlertDialog alertDialog) {
        Window window = alertDialog.getWindow();
        if (window == null) {
            return;
        }
        window.getDecorView().setLayoutDirection(UiStrings.isRtl() ? 1 : 0);
        window.setBackgroundDrawable(new ColorDrawable(BACKGROUND));
        window.setSoftInputMode(19);
        window.addFlags(NanoHTTPD.HTTPSession.MAX_HEADER_SIZE);
        window.clearFlags(2);
        window.getDecorView().setSystemUiVisibility(4102);
        window.setLayout(-1, -1);
        String[] strArr = {"parentPanel", "topPanel", "buttonPanel", "customPanel"};
        for (int i = 0; i < 4; i++) {
            View findViewById = window.findViewById(activity.getResources().getIdentifier(strArr[i], "id", "android"));
            if (findViewById != null) {
                findViewById.setBackgroundColor(BACKGROUND);
            }
        }
        int[] iArr = {-1, -2, -3};
        for (int i2 = 0; i2 < 3; i2++) {
            Button button = alertDialog.getButton(iArr[i2]);
            if (button != null) {
                button.setTextColor(ACCENT);
            }
        }
    }

    private static String skills(JSONObject jSONObject) {
        JSONArray optJSONArray = jSONObject.optJSONArray("skills");
        return optJSONArray == null ? "0" : String.valueOf(optJSONArray.length());
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static Spinner spinner(final Activity activity, String[] strArr) {
        Spinner spinner = new Spinner(activity);
        spinner.setAdapter((SpinnerAdapter) new ArrayAdapter<String>(activity, android.R.layout.simple_spinner_dropdown_item, UiStrings.labels(strArr)) { // from class: org.efootballrevival.runtimeprobe.PlayerEditorPanel.2
            private View style(View view) {
                TextView textView = (TextView) view;
                textView.setTextColor(-1);
                textView.setTextSize(14.0f);
                textView.setBackground(PlayerEditorPanel.bg(PlayerEditorPanel.SURFACE, -11979937));
                textView.setPadding(PlayerEditorPanel.dp(activity, 12), PlayerEditorPanel.dp(activity, 10), PlayerEditorPanel.dp(activity, 12), PlayerEditorPanel.dp(activity, 10));
                return textView;
            }

            @Override // android.widget.ArrayAdapter, android.widget.BaseAdapter, android.widget.SpinnerAdapter
            public View getDropDownView(int i, View view, ViewGroup viewGroup) {
                return style(super.getDropDownView(i, view, viewGroup));
            }

            @Override // android.widget.ArrayAdapter, android.widget.Adapter
            public View getView(int i, View view, ViewGroup viewGroup) {
                return style(super.getView(i, view, viewGroup));
            }
        });
        return spinner;
    }

    private static String style(JSONObject jSONObject) {
        JSONArray optJSONArray = jSONObject.optJSONArray("play_style");
        return optJSONArray == null ? "—" : optJSONArray.toString();
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static TextView text(Activity activity, String str, int i, int i2) {
        TextView textView = new TextView(activity);
        textView.setText(UiStrings.t(str));
        textView.setTextSize(i);
        textView.setTextColor(i2);
        textView.setPadding(0, dp(activity, 5), 0, dp(activity, 5));
        return textView;
    }
}
