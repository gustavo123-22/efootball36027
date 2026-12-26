package org.efootballrevival.runtimeprobe;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.Dialog;
import android.content.Context;
import android.content.DialogInterface;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.ColorFilter;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.SystemClock;
import android.text.SpannableString;
import android.text.TextUtils;
import android.text.style.ForegroundColorSpan;
import android.text.style.RelativeSizeSpan;
import android.util.DisplayMetrics;
import android.util.Log;
import android.util.LruCache;
import android.view.MotionEvent;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.HorizontalScrollView;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.lang.ref.WeakReference;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.FutureTask;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
public final class CupTournamentPanel {
    private static final String BACKDROP_4X3_ASSET = "cup-bg/ucl_bg_0403.jpg";
    private static final String BACKDROP_ASSET = "cup-bg/ucl_bg.jpg";
    private static final String BACKDROP_WIDE_ASSET = "cup-bg/ucl_bg_wide.jpg";
    private static final int BG_BOTTOM = -15057440;
    private static final int BG_TOP = -16116400;
    private static final int BLUE = -16108033;
    private static final int BLUE_DARK = -15785072;
    private static final int CARD = -586346208;
    private static final int CHIP = 872415231;
    private static final String CREST_ASSET = "cup-crests/crests.bin";
    private static final float DESIGN_H = 1126.0f;
    private static final int EDGE = 872415231;
    private static final Map<String, String> EN;
    private static final int GOLD_BOTTOM = -2517478;
    private static final int GOLD_TOP = -5750;
    private static final int GREEN = -13703798;
    private static final int LINE = 587202559;
    private static final int MUTED = -5655338;
    private static final int PLATE_BOTTOM = -300936417;
    private static final int PLATE_TOP = -299225017;
    private static final String[] ROUND_LABELS;
    private static final int WHITE = -1;
    private static final int YELLOW = -7862;
    private static Bitmap backdropCache;
    private static String backdropName;
    private static Map<Integer, int[]> crestIndex;
    private static byte[] crestPack;
    private static volatile long openRequestedAt;
    private static volatile FutureTask<JSONObject> prefetch;
    private final Activity activity;
    private int barHeightPx;
    private int barTopPx;
    private boolean celebrationDismissed;
    private boolean celebrationForced;
    private boolean closed;
    private boolean closing;
    private final LinearLayout content;
    private AlertDialog dialog;
    private boolean english;
    private int eventId;
    private int holeRightPx;
    private int holeTopPx;
    private int knockoutAvailPx;
    private final boolean landscape;
    private LinearLayout legacy;
    private InputPad padRight;
    private InputPad padTop;
    private PanelRoot panelRoot;
    private WindowManager panelWm;
    private long refreshGeneration;
    private long resetArmedAt;
    private boolean roomyRows;
    private FrameLayout rootHost;
    private int safeLeftPx;
    private int safeRightPx;
    private int sceneH;
    private int sceneW;
    private boolean showKnockout;
    private JSONObject snapshot;
    private Dialog strip;
    private FrameLayout stripHost;
    private Dialog stripLeft;
    private final TextView subtitle;
    private final LinearLayout tabs;
    private Context uiContext;
    private static final Handler MAIN = new Handler(Looper.getMainLooper());
    private static WeakReference<CupTournamentPanel> current = new WeakReference<>(null);
    private static final LruCache<Integer, Bitmap> CRESTS = new LruCache<>(96);
    private static final int[] MATCH_MINUTES = {3, 5, 8, 10, 15, 20};
    private int bracketCrestDp = 24;
    private int selectedGroup = WHITE;
    private String celebrationCup = "";

    private final class BracketBoard extends FrameLayout {
        private final int[] COUNT;
        private final int[] FIRST;
        private final int[] ROUND;
        private final View[][] cards;
        private final int fixedHeight;
        private final int gap;
        private final int headerHeight;
        private final Paint linePaint;
        private final int rowHeight;

        BracketBoard(Context context, JSONArray jSONArray, boolean z, int i, int i2) {
            super(context);
            this.ROUND = new int[]{0, 1, 2, 3, 2, 1, 0};
            this.FIRST = new int[]{0, 0, 0, 0, 1, 2, 4};
            this.COUNT = new int[]{4, 2, 1, 1, 1, 2, 4};
            Paint paint = new Paint(1);
            this.linePaint = paint;
            this.headerHeight = CupTournamentPanel.this.dp(24);
            this.gap = CupTournamentPanel.this.dp(16);
            this.cards = new View[7][];
            this.rowHeight = i;
            this.fixedHeight = i2;
            setWillNotDraw(false);
            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeWidth(Math.max(2.0f, CupTournamentPanel.this.dp(1)));
            paint.setColor(-1711276033);
            int i3 = 0;
            while (i3 < 7) {
                JSONObject optJSONObject = jSONArray.optJSONObject(this.ROUND[i3]);
                JSONArray optJSONArray = optJSONObject == null ? null : optJSONObject.optJSONArray("matches");
                this.cards[i3] = new View[this.COUNT[i3]];
                TextView text = CupTournamentPanel.this.text(CupTournamentPanel.this.s(CupTournamentPanel.ROUND_LABELS[this.ROUND[i3]]), 14, i3 == 3 ? CupTournamentPanel.YELLOW : CupTournamentPanel.WHITE, true);
                text.setGravity(17);
                text.setBackground(CupTournamentPanel.this.rounded(1090519039, 8));
                text.setTag("title" + i3);
                addView(text, new FrameLayout.LayoutParams(-2, this.headerHeight));
                for (int i4 = 0; i4 < this.COUNT[i3]; i4++) {
                    JSONObject optJSONObject2 = optJSONArray == null ? null : optJSONArray.optJSONObject(this.FIRST[i3] + i4);
                    if (optJSONObject2 != null) {
                        View bracketCard = CupTournamentPanel.this.bracketCard(optJSONObject2);
                        if (i3 == 3 && z) {
                            bracketCard.setBackground(CupTournamentPanel.this.rounded(-2053846, 12));
                        }
                        this.cards[i3][i4] = bracketCard;
                        addView(bracketCard, new FrameLayout.LayoutParams(0, 0));
                    }
                }
                i3++;
            }
        }

        private float centre(int i, int i2, int i3) {
            return this.headerHeight + CupTournamentPanel.this.dp(6) + ((((i3 - this.headerHeight) - CupTournamentPanel.this.dp(6)) / this.COUNT[i]) * (i2 + 0.5f));
        }

        private int columnWidth(int i) {
            return (i - (this.gap * 6)) / 7;
        }

        private void connect(Canvas canvas, int i, int i2, int i3, int i4) {
            int height = getHeight();
            int i5 = this.gap;
            float f = i3 > 0 ? ((i5 + i4) * i) + i4 : (i4 + i5) * i;
            int i6 = this.gap;
            float f2 = ((i3 * i6) / 2.0f) + f;
            float f3 = (i3 * i6) + f;
            Path path = new Path();
            for (int i7 = 0; i7 < this.COUNT[i2]; i7++) {
                float centre = centre(i2, i7, height);
                int[] iArr = this.COUNT;
                if (iArr[i] == iArr[i2] * 2) {
                    int i8 = i7 * 2;
                    float centre2 = centre(i, i8, height);
                    float centre3 = centre(i, i8 + 1, height);
                    path.moveTo(f, centre2);
                    path.lineTo(f2, centre2);
                    path.lineTo(f2, centre3);
                    path.lineTo(f, centre3);
                    path.moveTo(f2, centre);
                    path.lineTo(f3, centre);
                } else {
                    float centre4 = centre(i, i7, height);
                    path.moveTo(f, centre4);
                    path.lineTo(f3, centre4);
                }
            }
            canvas.drawPath(path, this.linePaint);
        }

        @Override // android.view.View
        protected void onDraw(Canvas canvas) {
            int columnWidth = columnWidth(getWidth());
            int i = 0;
            while (i < 3) {
                int i2 = i + 1;
                connect(canvas, i, i2, 1, columnWidth);
                i = i2;
            }
            for (int i3 = 6; i3 > 3; i3 += CupTournamentPanel.WHITE) {
                connect(canvas, i3, i3 + CupTournamentPanel.WHITE, CupTournamentPanel.WHITE, columnWidth);
            }
        }

        @Override // android.widget.FrameLayout, android.view.ViewGroup, android.view.View
        protected void onLayout(boolean z, int i, int i2, int i3, int i4) {
            int i5 = i4 - i2;
            int columnWidth = columnWidth(i3 - i);
            for (int i6 = 0; i6 < 7; i6++) {
                int i7 = (this.gap + columnWidth) * i6;
                for (int i8 = 0; i8 < getChildCount(); i8++) {
                    View childAt = getChildAt(i8);
                    if (("title" + i6).equals(childAt.getTag())) {
                        childAt.measure(View.MeasureSpec.makeMeasureSpec(columnWidth, 1073741824), View.MeasureSpec.makeMeasureSpec(this.headerHeight, 1073741824));
                        childAt.layout(i7, 0, i7 + columnWidth, this.headerHeight);
                    }
                }
                for (int i9 = 0; i9 < this.COUNT[i6]; i9++) {
                    View view = this.cards[i6][i9];
                    if (view != null) {
                        int round = Math.round(centre(i6, i9, i5));
                        int min = Math.min(this.rowHeight, Math.round((i5 - this.headerHeight) / this.COUNT[i6]) - CupTournamentPanel.this.dp(6));
                        view.measure(View.MeasureSpec.makeMeasureSpec(columnWidth, 1073741824), View.MeasureSpec.makeMeasureSpec(min, 1073741824));
                        int i10 = min / 2;
                        view.layout(i7, round - i10, i7 + columnWidth, round + i10);
                    }
                }
            }
        }

        @Override // android.widget.FrameLayout, android.view.View
        protected void onMeasure(int i, int i2) {
            setMeasuredDimension(View.MeasureSpec.getSize(i), View.MeasureSpec.getMode(i2) == 1073741824 ? View.MeasureSpec.getSize(i2) : totalHeight());
        }

        int totalHeight() {
            int i = this.fixedHeight;
            return i > 0 ? i : this.headerHeight + CupTournamentPanel.this.dp(6) + ((this.rowHeight + CupTournamentPanel.this.dp(6)) * 4);
        }
    }

    private final class InputPad extends View {
        private int originX;
        private int originY;

        InputPad(Context context) {
            super(context);
        }

        @Override // android.view.View
        public boolean onTouchEvent(MotionEvent motionEvent) {
            if (motionEvent.getActionMasked() == 4) {
                PanelRoot panelRoot = CupTournamentPanel.this.panelRoot;
                if (panelRoot != null) {
                    panelRoot.getLocationOnScreen(new int[2]);
                    if (panelRoot.inHole(motionEvent.getRawX() - r3[0], motionEvent.getRawY() - r3[1])) {
                        CupTournamentPanel.this.closeAnimated();
                    }
                }
                return false;
            }
            PanelRoot panelRoot2 = CupTournamentPanel.this.panelRoot;
            if (panelRoot2 == null || CupTournamentPanel.this.closing) {
                return true;
            }
            MotionEvent obtain = MotionEvent.obtain(motionEvent);
            try {
                obtain.offsetLocation(this.originX, this.originY);
                panelRoot2.dispatchTouchEvent(obtain);
                return true;
            } finally {
                obtain.recycle();
            }
        }

        void setOrigin(int i, int i2) {
            this.originX = i;
            this.originY = i2;
        }
    }

    private final class PanelRoot extends FrameLayout {
        private final Bitmap backdrop;
        private final Rect hole;
        private final Paint paint;

        PanelRoot(Context context, Bitmap bitmap) {
            super(context);
            this.hole = new Rect();
            this.paint = new Paint(2);
            this.backdrop = bitmap;
            setWillNotDraw(false);
        }

        boolean inHole(float f, float f2) {
            return this.hole.contains(Math.round(f), Math.round(f2));
        }

        @Override // android.view.View
        protected void onDraw(Canvas canvas) {
            canvas.save();
            canvas.clipOutRect(this.hole);
            if (this.backdrop != null) {
                float max = Math.max(getWidth() / this.backdrop.getWidth(), getHeight() / this.backdrop.getHeight());
                int round = Math.round(this.backdrop.getWidth() * max);
                int round2 = Math.round(this.backdrop.getHeight() * max);
                int width = (getWidth() - round) / 2;
                int height = (getHeight() - round2) / 2;
                canvas.drawBitmap(this.backdrop, (Rect) null, new Rect(width, height, round + width, round2 + height), this.paint);
            } else {
                canvas.drawColor(-16115090);
            }
            canvas.restore();
        }

        @Override // android.view.View
        protected void onSizeChanged(int i, int i2, int i3, int i4) {
            super.onSizeChanged(i, i2, i3, i4);
            CupTournamentPanel.this.applyWindowGeometry(i, i2);
        }

        void setHole(int i, int i2, int i3, int i4) {
            this.hole.set(i, i2, i3, i4);
            invalidate();
        }
    }

    private static final class ScreenBackdrop extends Drawable {
        private final Bitmap bitmap;
        private final Paint paint;
        private final Rect target;

        ScreenBackdrop(Bitmap bitmap, int i, int i2) {
            this(bitmap, i, i2, 0, 0);
        }

        ScreenBackdrop(Bitmap bitmap, int i, int i2, int i3, int i4) {
            this.paint = new Paint(2);
            this.bitmap = bitmap;
            float max = Math.max(i / bitmap.getWidth(), i2 / bitmap.getHeight());
            int round = Math.round(bitmap.getWidth() * max);
            int round2 = Math.round(bitmap.getHeight() * max);
            int i5 = ((i - round) / 2) - i3;
            int i6 = ((i2 - round2) / 2) - i4;
            this.target = new Rect(i5, i6, round + i5, round2 + i6);
        }

        @Override // android.graphics.drawable.Drawable
        public void draw(Canvas canvas) {
            Rect bounds = getBounds();
            canvas.save();
            canvas.clipRect(bounds);
            canvas.drawBitmap(this.bitmap, (Rect) null, this.target, this.paint);
            canvas.restore();
        }

        @Override // android.graphics.drawable.Drawable
        public int getOpacity() {
            return CupTournamentPanel.WHITE;
        }

        @Override // android.graphics.drawable.Drawable
        public void setAlpha(int i) {
            this.paint.setAlpha(i);
        }

        @Override // android.graphics.drawable.Drawable
        public void setColorFilter(ColorFilter colorFilter) {
            this.paint.setColorFilter(colorFilter);
        }
    }

    private static final class StarBadge extends View {
        private final Paint paint;

        StarBadge(Context context) {
            super(context);
            this.paint = new Paint(1);
        }

        @Override // android.view.View
        protected void onDraw(Canvas canvas) {
            float width = getWidth() / 2.0f;
            float height = getHeight() / 2.0f;
            float min = Math.min(width, height) - 1.0f;
            this.paint.setStyle(Paint.Style.STROKE);
            float f = 0.09f * min;
            this.paint.setStrokeWidth(f);
            this.paint.setColor(CupTournamentPanel.YELLOW);
            canvas.drawCircle(width, height, min * 0.92f, this.paint);
            this.paint.setStyle(Paint.Style.FILL);
            for (int i = 0; i < 8; i++) {
                double d = (i * 6.283185307179586d) / 8.0d;
                canvas.drawCircle((((float) Math.cos(d)) * min * 0.92f) + width, (((float) Math.sin(d)) * min * 0.92f) + height, f, this.paint);
            }
            Path path = new Path();
            for (int i2 = 0; i2 < 10; i2++) {
                double d2 = ((i2 * 3.141592653589793d) / 5.0d) - 1.5707963267948966d;
                float f2 = (i2 % 2 == 0 ? 0.55f : 0.23f) * min;
                float cos = (((float) Math.cos(d2)) * f2) + width;
                float sin = (((float) Math.sin(d2)) * f2) + height;
                if (i2 == 0) {
                    path.moveTo(cos, sin);
                } else {
                    path.lineTo(cos, sin);
                }
            }
            path.close();
            canvas.drawPath(path, this.paint);
        }
    }

    private static final class Stripes extends Drawable {
        private final Path clip;
        private final Paint paint;
        private final float radius;
        private final float step;

        Stripes(int i, float f, float f2, float f3) {
            Paint paint = new Paint(1);
            this.paint = paint;
            this.clip = new Path();
            paint.setColor(i);
            paint.setStrokeWidth(f);
            this.step = Math.max(8.0f, f2 + f);
            this.radius = f3;
        }

        @Override // android.graphics.drawable.Drawable
        public void draw(Canvas canvas) {
            Rect bounds = getBounds();
            if (bounds.isEmpty()) {
                return;
            }
            this.clip.reset();
            Path path = this.clip;
            RectF rectF = new RectF(bounds);
            float f = this.radius;
            path.addRoundRect(rectF, f, f, Path.Direction.CW);
            canvas.save();
            canvas.clipPath(this.clip);
            float height = bounds.left - bounds.height();
            while (height < bounds.right) {
                canvas.drawLine(height, bounds.bottom, height + bounds.height(), bounds.top, this.paint);
                height += this.step;
            }
            canvas.restore();
        }

        @Override // android.graphics.drawable.Drawable
        public int getOpacity() {
            return -3;
        }

        @Override // android.graphics.drawable.Drawable
        public void setAlpha(int i) {
            this.paint.setAlpha(i);
        }

        @Override // android.graphics.drawable.Drawable
        public void setColorFilter(ColorFilter colorFilter) {
            this.paint.setColorFilter(colorFilter);
        }
    }

    static {
        HashMap hashMap = new HashMap();
        EN = hashMap;
        hashMap.put("小组概况", "Group Overview");
        hashMap.put("欧洲", "Europe");
        hashMap.put("非洲", "Africa");
        hashMap.put("中北美", "N. America");
        hashMap.put("南美", "S. America");
        hashMap.put("亚洲", "Asia");
        hashMap.put("欧冠 · 冠军之路", "UCL · Road to the trophy");
        hashMap.put("冠军之路", "Road to the trophy");
        hashMap.put("设置", "Settings");
        hashMap.put("比赛时长", "Match length");
        hashMap.put("分钟", " min");
        hashMap.put("重置赛事", "Reset Cup");
        hashMap.put("再点一次确认", "Tap again to confirm");
        hashMap.put("正在重置赛事…", "Resetting the cup…");
        hashMap.put("欧冠小组赛", "UCL Group Stage");
        hashMap.put("刷新", "Refresh");
        hashMap.put("正在读取赛事进度…", "Loading cup progress…");
        hashMap.put("尚未建立本届赛事，请返回后重新进入。", "No cup yet. Go back and enter again.");
        hashMap.put("小组赛", "Group Stage");
        hashMap.put("淘汰赛", "Knockout");
        hashMap.put("欧冠淘汰赛 · ", "UCL Knockout · ");
        hashMap.put("欧冠小组赛 · 我的小组 ", "UCL Group Stage · My Group ");
        hashMap.put("小组赛之路", "Group Stage Road");
        hashMap.put("比赛日 ", "Matchday ");
        hashMap.put("待赛", "To play");
        hashMap.put("胜 ", "W ");
        hashMap.put("负 ", "L ");
        hashMap.put("平 ", "D ");
        hashMap.put("小组赛结束 · 小组第 ", "Group stage over · Rank ");
        hashMap.put(" 名 · 积分 ", " · Points ");
        hashMap.put("已晋级16强 · 返回活动列表进入「欧冠淘汰赛」", "Qualified for the Round of 16 · Back to the event list and enter “UCL Knockout”");
        hashMap.put("未能晋级 · 本届欧冠到此结束", "Eliminated · This UCL run is over");
        hashMap.put("本组赛程已完成", "All group matches played");
        hashMap.put("下一场比赛 · 比赛日 ", "Next match · Matchday ");
        hashMap.put("对手评分", "Opponent rating");
        hashMap.put("小组 ", "Group ");
        hashMap.put(" 积分榜", " Standings");
        hashMap.put("晋级16强淘汰赛", "Qualify for Round of 16");
        hashMap.put("小组淘汰", "Eliminated");
        hashMap.put("同分依次比净胜球、进球数", "Tie-break: goal difference, then goals scored");
        hashMap.put("我的小组赛之路", "My Group Stage Road");
        hashMap.put("球队", "Team");
        hashMap.put("赛", "P");
        hashMap.put("胜", "W");
        hashMap.put("平", "D");
        hashMap.put("负", "L");
        hashMap.put("进/失", "GF/GA");
        hashMap.put("净", "GD");
        hashMap.put("分", "Pts");
        hashMap.put("已晋级16强", "Qualified for the Round of 16");
        hashMap.put("未能晋级", "Eliminated");
        hashMap.put("返回活动列表，进入「欧冠淘汰赛」继续", "Back to the event list and enter “UCL Knockout” to continue");
        hashMap.put("未进入小组前二，本届欧冠到此结束", "Finished outside the top two. This UCL run is over.");
        hashMap.put("下一场 · 比赛日 ", "Next · Matchday ");
        hashMap.put("淘汰赛 · ", "Knockout · ");
        hashMap.put("已完成 ", "Played ");
        hashMap.put(" 场", "");
        hashMap.put("🏆 冠军 · ", "🏆 Champion · ");
        hashMap.put("晋级路径正在生成", "Preparing the road…");
        hashMap.put("下一场 · ", "Next · ");
        hashMap.put(" 赛程", " Fixtures");
        hashMap.put("16强", "Round of 16");
        hashMap.put("8强", "Quarter-finals");
        hashMap.put("半决赛", "Semi-finals");
        hashMap.put("决赛", "Final");
        hashMap.put("轮次概览", "Round Overview");
        hashMap.put("冠军 · ", "Champion · ");
        hashMap.put("淘汰赛止步 · 本届欧冠到此结束", "Knocked out · This UCL run is over");
        hashMap.put("晋级路径生成中", "Preparing the road…");
        hashMap.put("下一场比赛 · ", "Next match · ");
        hashMap.put(" · 已完成 ", " · Played ");
        hashMap.put("欧冠淘汰赛 · 已完成 ", "UCL Knockout · Played ");
        hashMap.put("淘汰赛止步", "Knocked out");
        hashMap.put("下一场 · VS  ", "Next · VS  ");
        hashMap.put("待定", "TBD");
        hashMap.put("赛事数据暂时不可用。", "Cup data is unavailable right now.");
        hashMap.put("重试", "Retry");
        ROUND_LABELS = new String[]{"16强", "8强", "半决赛", "决赛"};
    }

    /* JADX WARN: Removed duplicated region for block: B:18:0x00f3  */
    /* JADX WARN: Removed duplicated region for block: B:20:0x0100  */
    /* JADX WARN: Removed duplicated region for block: B:23:0x0144  */
    /* JADX WARN: Removed duplicated region for block: B:26:0x0155  */
    /* JADX WARN: Removed duplicated region for block: B:32:0x02c6  */
    /* JADX WARN: Removed duplicated region for block: B:35:0x033b  */
    /* JADX WARN: Removed duplicated region for block: B:38:0x0370  */
    /* JADX WARN: Removed duplicated region for block: B:44:0x03d8  */
    /* JADX WARN: Removed duplicated region for block: B:59:0x0489  */
    /* JADX WARN: Removed duplicated region for block: B:62:0x04aa  */
    /* JADX WARN: Removed duplicated region for block: B:64:? A[RETURN, SYNTHETIC] */
    /* JADX WARN: Removed duplicated region for block: B:65:0x04a5  */
    /* JADX WARN: Removed duplicated region for block: B:69:0x0484  */
    /* JADX WARN: Removed duplicated region for block: B:70:0x033e  */
    /* JADX WARN: Removed duplicated region for block: B:71:0x0165  */
    /* JADX WARN: Removed duplicated region for block: B:72:0x0146  */
    /* JADX WARN: Removed duplicated region for block: B:73:0x0102  */
    /* JADX WARN: Removed duplicated region for block: B:74:0x00f5  */
    /*
        Code decompiled incorrectly, please refer to instructions dump.
        To view partially-correct add '--show-bad-code' argument
    */
    private CupTournamentPanel(android.app.Activity r20, int r21) {
        /*
            Method dump skipped, instructions count: 1237
            To view this dump add '--comments-level debug' option
        */
        throw new UnsupportedOperationException("Method not decompiled: org.efootballrevival.runtimeprobe.CupTournamentPanel.<init>(android.app.Activity, int):void");
    }

    /* JADX INFO: Access modifiers changed from: private */
    /* JADX WARN: Removed duplicated region for block: B:19:0x0099  */
    /* JADX WARN: Removed duplicated region for block: B:22:0x00a7  */
    /* JADX WARN: Removed duplicated region for block: B:24:? A[RETURN, SYNTHETIC] */
    /*
        Code decompiled incorrectly, please refer to instructions dump.
        To view partially-correct add '--show-bad-code' argument
    */
    public void applyWindowGeometry(int r13, int r14) {
        /*
            r12 = this;
            if (r13 <= 0) goto Lb1
            if (r14 <= 0) goto Lb1
            int r0 = r12.sceneW
            if (r13 != r0) goto Le
            int r0 = r12.sceneH
            if (r14 != r0) goto Le
            goto Lb1
        Le:
            r0 = 0
            android.app.Activity r1 = r12.activity     // Catch: java.lang.Exception -> L33
            android.view.WindowManager r1 = r1.getWindowManager()     // Catch: java.lang.Exception -> L33
            android.view.WindowMetrics r1 = r1.getCurrentWindowMetrics()     // Catch: java.lang.Exception -> L33
            android.view.WindowInsets r1 = r1.getWindowInsets()     // Catch: java.lang.Exception -> L33
            int r2 = android.view.WindowInsets.Type.systemBars()     // Catch: java.lang.Exception -> L33
            int r3 = android.view.WindowInsets.Type.displayCutout()     // Catch: java.lang.Exception -> L33
            r2 = r2 | r3
            android.graphics.Insets r1 = r1.getInsetsIgnoringVisibility(r2)     // Catch: java.lang.Exception -> L33
            int r2 = r1.left     // Catch: java.lang.Exception -> L33
            int r3 = r1.right     // Catch: java.lang.Exception -> L31
            int r1 = r1.bottom     // Catch: java.lang.Exception -> L35
            goto L36
        L31:
            r3 = r0
            goto L35
        L33:
            r2 = r0
            r3 = r2
        L35:
            r1 = r0
        L36:
            float r4 = (float) r14
            r5 = 1149698048(0x44870000, float:1080.0)
            float r5 = r4 / r5
            double r6 = (double) r5
            r8 = 4597454643604897137(0x3fcd70a3d70a3d71, double:0.23)
            double r8 = java.lang.Math.pow(r6, r8)
            r10 = 4636033603912859648(0x4056800000000000, double:90.0)
            double r8 = r8 * r10
            float r8 = (float) r8
            r9 = 1099956224(0x41900000, float:18.0)
            float r9 = r9 * r5
            r10 = 1058977874(0x3f1eb852, float:0.62)
            float r1 = (float) r1
            float r1 = r1 * r10
            float r9 = r9 + r1
            float r4 = r4 - r9
            float r4 = r4 - r8
            float r1 = (float) r2
            r9 = 1111490560(0x42400000, float:48.0)
            float r9 = r9 * r5
            float r1 = r1 + r9
            r9 = 4605831338911806259(0x3feb333333333333, double:0.85)
            double r6 = java.lang.Math.pow(r6, r9)
            r9 = 4645867635911688192(0x4079700000000000, double:407.0)
            double r6 = r6 * r9
            float r6 = (float) r6
            float r1 = r1 + r6
            r12.safeLeftPx = r2
            r12.safeRightPx = r3
            int r2 = java.lang.Math.round(r4)
            r12.barTopPx = r2
            int r2 = java.lang.Math.round(r8)
            r12.barHeightPx = r2
            r2 = 1096810496(0x41600000, float:14.0)
            float r2 = r2 * r5
            float r1 = r1 + r2
            int r1 = java.lang.Math.round(r1)
            r12.holeRightPx = r1
            r1 = 1094713344(0x41400000, float:12.0)
            float r5 = r5 * r1
            float r4 = r4 - r5
            int r1 = java.lang.Math.round(r4)
            r12.holeTopPx = r1
            r12.sceneW = r13
            r12.sceneH = r14
            org.efootballrevival.runtimeprobe.CupTournamentPanel$PanelRoot r13 = r12.panelRoot
            if (r13 == 0) goto La0
            int r14 = r12.holeRightPx
            r2 = 20000(0x4e20, float:2.8026E-41)
            r13.setHole(r0, r1, r14, r2)
        La0:
            r12.layoutPads()
            org.json.JSONObject r13 = r12.snapshot
            if (r13 == 0) goto Lb1
            android.os.Handler r13 = org.efootballrevival.runtimeprobe.CupTournamentPanel.MAIN
            org.efootballrevival.runtimeprobe.CupTournamentPanel$$ExternalSyntheticLambda11 r14 = new org.efootballrevival.runtimeprobe.CupTournamentPanel$$ExternalSyntheticLambda11
            r14.<init>()
            r13.post(r14)
        Lb1:
            return
        */
        throw new UnsupportedOperationException("Method not decompiled: org.efootballrevival.runtimeprobe.CupTournamentPanel.applyWindowGeometry(int, int):void");
    }

    static synchronized Bitmap backdropBitmap(Activity activity) {
        Bitmap bitmap;
        synchronized (CupTournamentPanel.class) {
            DisplayMetrics displayMetrics = activity.getResources().getDisplayMetrics();
            float max = Math.max(displayMetrics.widthPixels, displayMetrics.heightPixels) / Math.max(1, Math.min(displayMetrics.widthPixels, displayMetrics.heightPixels));
            String str = max >= 1.95f ? BACKDROP_WIDE_ASSET : max >= 1.55f ? BACKDROP_ASSET : BACKDROP_4X3_ASSET;
            if (backdropCache == null || !str.equals(backdropName)) {
                try {
                    InputStream open = activity.getAssets().open(str);
                    try {
                        backdropCache = BitmapFactory.decodeStream(open);
                        backdropName = str;
                        if (open != null) {
                            open.close();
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
                } catch (Exception e) {
                    Log.w("E112_CUP_UI", "backdrop unavailable", e);
                }
            }
            bitmap = backdropCache;
        }
        return bitmap;
    }

    private LinearLayout.LayoutParams badgeParams() {
        LinearLayout.LayoutParams layoutParams = new LinearLayout.LayoutParams(dp(38), dp(38));
        layoutParams.leftMargin = dp(12);
        return layoutParams;
    }

    /* JADX INFO: Access modifiers changed from: private */
    public View bracketCard(JSONObject jSONObject) {
        boolean optBoolean = jSONObject.optBoolean("isPlayer");
        String optString = jSONObject.isNull("winner") ? "" : jSONObject.optString("winner", "");
        LinearLayout linearLayout = new LinearLayout(ui());
        linearLayout.setOrientation(1);
        if (optBoolean) {
            GradientDrawable glass = glass(th(-12952321, -14708907), th(BLUE_DARK, -16036566), 12, th(-1432372993, -1432360768));
            glass.setOrientation(GradientDrawable.Orientation.LEFT_RIGHT);
            linearLayout.setBackground(glass);
        } else {
            linearLayout.setBackground(rounded(-435021781, 12));
        }
        linearLayout.addView(bracketRow(jSONObject, "home", "HOME".equals(optString), "AWAY".equals(optString)), new LinearLayout.LayoutParams(WHITE, 0, 1.0f));
        View view = new View(ui());
        view.setBackgroundColor(352321535);
        linearLayout.addView(view, new LinearLayout.LayoutParams(WHITE, 1));
        linearLayout.addView(bracketRow(jSONObject, "away", "AWAY".equals(optString), "HOME".equals(optString)), new LinearLayout.LayoutParams(WHITE, 0, 1.0f));
        return linearLayout;
    }

    private View bracketRow(JSONObject jSONObject, String str, boolean z, boolean z2) {
        LinearLayout linearLayout = new LinearLayout(ui());
        linearLayout.setGravity(16);
        linearLayout.setPadding(dp(6), 0, dp(6), 0);
        if (z) {
            linearLayout.setBackground(hgrad(-434135714, -871409096, 10));
        } else if (z2) {
            linearLayout.setBackground(hgrad(-427416776, -867559898, 10));
            linearLayout.setAlpha(0.8f);
        }
        int optInt = jSONObject.optInt(str + "TeamId");
        String optString = jSONObject.optString(str + "Team");
        boolean z3 = optInt > 0 && !optString.isEmpty();
        if (z3) {
            View plateCrest = plateCrest(optInt, optString, this.bracketCrestDp);
            ((LinearLayout.LayoutParams) plateCrest.getLayoutParams()).rightMargin = dp(6);
            linearLayout.addView(plateCrest);
        } else {
            View view = new View(ui());
            view.setBackground(glass(872415231, 301989887, 20, LINE));
            LinearLayout.LayoutParams layoutParams = new LinearLayout.LayoutParams(dp(this.bracketCrestDp), dp(this.bracketCrestDp));
            layoutParams.rightMargin = dp(6);
            linearLayout.addView(view, layoutParams);
        }
        int i = !z3 ? -9471320 : z2 ? -2630673 : WHITE;
        if (!z3) {
            optString = s("待定");
        }
        linearLayout.addView(text(optString, 13, i, z3 && !z2), new LinearLayout.LayoutParams(0, WHITE, 1.0f));
        String valueOf = jSONObject.isNull(str + "Score") ? "" : String.valueOf(jSONObject.optInt(str + "Score"));
        JSONArray optJSONArray = jSONObject.optJSONArray(str + "Legs");
        if (optJSONArray == null || optJSONArray.length() <= 0) {
            if (!valueOf.isEmpty()) {
                if (!jSONObject.isNull(str + "Pk")) {
                    StringBuilder sb = new StringBuilder();
                    sb.append(valueOf);
                    sb.append("(");
                    sb.append(jSONObject.optInt(str + "Pk"));
                    sb.append(")");
                    valueOf = sb.toString();
                }
            }
            TextView text = text(valueOf, 17, WHITE, true);
            text.setGravity(17);
            linearLayout.addView(text, new LinearLayout.LayoutParams(dp(40), WHITE));
            return linearLayout;
        }
        StringBuilder sb2 = new StringBuilder();
        int i2 = 0;
        for (int i3 = 0; i3 < optJSONArray.length(); i3++) {
            i2 += optJSONArray.optInt(i3);
            if (i3 > 0) {
                sb2.append("  ");
            }
            sb2.append(optJSONArray.optInt(i3));
        }
        if (valueOf.isEmpty()) {
            valueOf = String.valueOf(i2);
        } else {
            if (!jSONObject.isNull(str + "Pk")) {
                StringBuilder sb3 = new StringBuilder();
                sb3.append(valueOf);
                sb3.append("(");
                sb3.append(jSONObject.optInt(str + "Pk"));
                sb3.append(")");
                valueOf = sb3.toString();
            }
        }
        TextView text2 = text(sb2.toString(), 12, -4603162, false);
        text2.setGravity(8388629);
        linearLayout.addView(text2, new LinearLayout.LayoutParams(dp(34), WHITE));
        TextView text3 = text(valueOf, 17, WHITE, true);
        text3.setGravity(17);
        linearLayout.addView(text3, new LinearLayout.LayoutParams(dp(40), WHITE));
        return linearLayout;
    }

    private FrameLayout buildScene(JSONArray jSONArray, JSONArray jSONArray2, JSONArray jSONArray3, String str, int i, boolean z, int i2, int i3, int i4, int i5, int i6, int i7, int i8) {
        JSONArray jSONArray4;
        FrameLayout frameLayout = new FrameLayout(ui());
        float f = (i2 - i5) - i6;
        int i9 = (int) (0.0175f * f);
        int i10 = i5 + i9;
        float f2 = i3;
        int i11 = (i2 - i10) - (i6 + i9);
        put(frameLayout, sceneHeader(), i10, (int) (0.022f * f2), i11, dp(44));
        LinearLayout linearLayout = new LinearLayout(ui());
        linearLayout.setGravity(16);
        boolean z2 = false;
        if (z) {
            linearLayout.addView(modeChip(s("小组赛"), true, false));
            linearLayout.addView(modeChip(s("淘汰赛"), false, true));
            View view = new View(ui());
            view.setLayoutParams(new LinearLayout.LayoutParams(dp(14), 1));
            linearLayout.addView(view);
        }
        if (jSONArray != null) {
            int i12 = 0;
            while (i12 < jSONArray.length()) {
                JSONObject optJSONObject = jSONArray.optJSONObject(i12);
                if (optJSONObject != null) {
                    linearLayout.addView(groupTab(optJSONObject.optString("group"), i12 == this.selectedGroup, optJSONObject.optBoolean("isOwn"), i12));
                }
                i12++;
            }
        }
        put(frameLayout, linearLayout, i10, (int) (0.107f * f2), i11, dp(38));
        int i13 = (int) (0.5225f * f);
        int i14 = (int) (0.18f * f2);
        if (this.selectedGroup == i) {
            jSONArray4 = jSONArray2;
            z2 = true;
        } else {
            jSONArray4 = jSONArray2;
        }
        put(frameLayout, standingsCard(jSONArray4, str, z2), i10, i14, i13, (i7 - dp(12)) - i14);
        int i15 = i5 + ((int) (0.555f * f));
        int i16 = (int) (f * 0.425f);
        put(frameLayout, roadCard(this.snapshot.optJSONArray("matchdays"), this.snapshot.optJSONArray("standings")), i15, i14, i16, -2);
        put(frameLayout, fixturesCard(jSONArray3, str), i15, (int) (f2 * 0.325f), i16, -2);
        int dp = i4 + dp(8);
        put(frameLayout, nextMatchBar(), dp, i7, (i10 + i13) - dp, i8);
        return frameLayout;
    }

    private String c(String str) {
        String str2;
        String str3;
        String s = s(str);
        if (!worldCup()) {
            return s;
        }
        if (this.english) {
            str2 = "UCL";
            str3 = "World Cup";
        } else {
            str2 = "欧冠";
            str3 = "世界杯";
        }
        return s.replace(str2, str3);
    }

    private LinearLayout card() {
        LinearLayout linearLayout = new LinearLayout(ui());
        linearLayout.setOrientation(1);
        linearLayout.setPadding(dp(16), dp(12), dp(16), dp(12));
        linearLayout.setBackground(glass(PLATE_TOP, PLATE_BOTTOM, 16, 872415231));
        return linearLayout;
    }

    private boolean celebrationDue() {
        JSONObject jSONObject = this.snapshot;
        JSONObject optJSONObject = jSONObject == null ? null : jSONObject.optJSONObject("celebration");
        if (optJSONObject != null && !optJSONObject.optString("cupId").equals(this.celebrationCup)) {
            this.celebrationCup = optJSONObject.optString("cupId");
            this.celebrationDismissed = false;
            this.celebrationForced = false;
        }
        if (this.landscape && this.showKnockout && optJSONObject != null) {
            return this.celebrationForced || !(optJSONObject.optBoolean("celebrated") || this.celebrationDismissed);
        }
        return false;
    }

    private TextView celebrationReplayButton() {
        TextView text = text(s("冠军之路"), 13, -14016000, true);
        text.setGravity(17);
        text.setPadding(dp(16), 0, dp(16), 0);
        text.setBackground(glass(-597087, -2509734, 16, -1426063361));
        text.setOnClickListener(new View.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.CupTournamentPanel$$ExternalSyntheticLambda16
            @Override // android.view.View.OnClickListener
            public final void onClick(View view) {
                CupTournamentPanel.this.m23x42aa2a5d(view);
            }
        });
        return text;
    }

    private FrameLayout celebrationScene(JSONObject jSONObject, float f, int i) {
        Configuration configuration = new Configuration(this.activity.getResources().getConfiguration());
        configuration.densityDpi = 288;
        this.uiContext = this.activity.createConfigurationContext(configuration);
        try {
            FrameLayout frameLayout = new FrameLayout(ui());
            frameLayout.addView(new CupCelebration(this.activity, jSONObject, worldCup(), this.english, c("欧冠 · 冠军之路")), new FrameLayout.LayoutParams(i, 1126));
            TextView text = text("✕", 16, WHITE, true);
            text.setGravity(17);
            text.setBackground(glass(1157627903, 419430399, 18, 1442840575));
            text.setOnClickListener(new View.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.CupTournamentPanel$$ExternalSyntheticLambda3
                @Override // android.view.View.OnClickListener
                public final void onClick(View view) {
                    CupTournamentPanel.this.m24x8c1a87a7(view);
                }
            });
            FrameLayout.LayoutParams layoutParams = new FrameLayout.LayoutParams(dp(36), dp(36));
            layoutParams.gravity = 8388659;
            layoutParams.leftMargin = ((i - Math.round(this.safeRightPx / f)) - ((int) (i * 0.0175f))) - dp(36);
            layoutParams.topMargin = 29;
            frameLayout.addView(text, layoutParams);
            frameLayout.setPivotX(0.0f);
            frameLayout.setPivotY(0.0f);
            frameLayout.setScaleX(f);
            frameLayout.setScaleY(f);
            return frameLayout;
        } finally {
            this.uiContext = null;
        }
    }

    private View cell(String str, int i, int i2, boolean z, int i3) {
        TextView text = text(str, i3, i2, z);
        text.setGravity(17);
        text.setLayoutParams(new LinearLayout.LayoutParams(dp(i), WHITE));
        return text;
    }

    private Drawable chipFace(boolean z, int i) {
        return z ? glass(th(-10845953, -12598662), th(BLUE, -15762875), i, th(-1426063361, -1426929332)) : glass(th(1090519039, 1713072959), th(352321535, 856644146), i, 822083583);
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void close() {
        removePads();
        PanelRoot panelRoot = this.panelRoot;
        if (panelRoot != null) {
            try {
                this.panelWm.removeViewImmediate(panelRoot);
            } catch (Exception unused) {
            }
            this.panelRoot = null;
            this.closed = true;
        }
        AlertDialog alertDialog = this.dialog;
        if (alertDialog != null) {
            alertDialog.dismiss();
        }
        Dialog dialog = this.strip;
        if (dialog != null) {
            dialog.dismiss();
        }
        Dialog dialog2 = this.stripLeft;
        if (dialog2 != null) {
            dialog2.dismiss();
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void closeAnimated() {
        if (this.closing || this.closed) {
            return;
        }
        this.closing = true;
        PanelRoot panelRoot = this.panelRoot;
        if (panelRoot != null) {
            panelRoot.animate().alpha(0.0f).setDuration(500L).start();
        }
        Dialog[] dialogArr = {this.dialog, this.strip, this.stripLeft};
        for (int i = 0; i < 3; i++) {
            Dialog dialog = dialogArr[i];
            if (dialog != null && dialog.getWindow() != null) {
                dialog.getWindow().getDecorView().animate().alpha(0.0f).setDuration(500L).start();
            }
        }
        MAIN.postDelayed(new Runnable() { // from class: org.efootballrevival.runtimeprobe.CupTournamentPanel$$ExternalSyntheticLambda14
            @Override // java.lang.Runnable
            public final void run() {
                CupTournamentPanel.this.close();
            }
        }, 520L);
    }

    private void closeCelebration() {
        JSONObject jSONObject = this.snapshot;
        JSONObject optJSONObject = jSONObject == null ? null : jSONObject.optJSONObject("celebration");
        this.celebrationForced = false;
        this.celebrationDismissed = true;
        if (optJSONObject != null) {
            final String optString = optJSONObject.optString("cupId");
            try {
                optJSONObject.put("celebrated", true);
            } catch (JSONException unused) {
            }
            new Thread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.CupTournamentPanel$$ExternalSyntheticLambda6
                @Override // java.lang.Runnable
                public final void run() {
                    CupTournamentPanel.this.m25x5029a9a7(optString);
                }
            }, "e112-cup-celebrated").start();
        }
        render();
    }

    private Dialog coverWindow(Bitmap bitmap, int i, int i2, int i3, int i4, int i5, int i6, final int i7, final int i8, final int i9, boolean z) {
        FrameLayout frameLayout = new FrameLayout(ui());
        if (z) {
            this.stripHost = frameLayout;
        }
        frameLayout.setBackground(bitmap != null ? new ScreenBackdrop(bitmap, i, i2, i3, i4) : rounded(-16115090, 0));
        Dialog dialog = new Dialog(this.activity, android.R.style.Theme.Material.Light.Dialog.Alert) { // from class: org.efootballrevival.runtimeprobe.CupTournamentPanel.2
            @Override // android.app.Dialog
            public boolean onTouchEvent(MotionEvent motionEvent) {
                if (motionEvent.getAction() == 4 && motionEvent.getRawX() >= i7 && motionEvent.getRawX() < i8 && motionEvent.getRawY() >= i9) {
                    CupTournamentPanel.this.closeAnimated();
                }
                return super.onTouchEvent(motionEvent);
            }
        };
        dialog.requestWindowFeature(1);
        dialog.setContentView(frameLayout);
        dialog.setCanceledOnTouchOutside(false);
        dialog.show();
        Window window = dialog.getWindow();
        if (window != null) {
            window.setBackgroundDrawableResource(android.R.color.transparent);
            window.setWindowAnimations(0);
            window.getDecorView().setPadding(0, 0, 0, 0);
            window.setGravity(8388659);
            window.clearFlags(2);
            window.setDimAmount(0.0f);
            window.addFlags(262952);
            WindowManager.LayoutParams attributes = window.getAttributes();
            attributes.layoutInDisplayCutoutMode = 3;
            attributes.x = i3;
            attributes.y = i4;
            attributes.width = i5;
            attributes.height = i6;
            window.setAttributes(attributes);
            window.setLayout(i5, i6);
        }
        return dialog;
    }

    static Bitmap crestBitmap(int i) {
        LruCache<Integer, Bitmap> lruCache = CRESTS;
        Bitmap bitmap = lruCache.get(Integer.valueOf(i));
        if (bitmap != null) {
            return bitmap;
        }
        byte[] bArr = crestPack;
        Map<Integer, int[]> map = crestIndex;
        int[] iArr = map == null ? null : map.get(Integer.valueOf(i));
        if (bArr == null || iArr == null) {
            return null;
        }
        Bitmap decodeByteArray = BitmapFactory.decodeByteArray(bArr, iArr[0], iArr[1]);
        if (decodeByteArray != null) {
            lruCache.put(Integer.valueOf(i), decodeByteArray);
        }
        return decodeByteArray;
    }

    private View crestView(int i, String str, int i2) {
        Bitmap crestBitmap = i > 0 ? crestBitmap(i) : null;
        int dp = dp(i2);
        if (crestBitmap != null) {
            ImageView imageView = new ImageView(ui());
            imageView.setImageBitmap(crestBitmap);
            imageView.setScaleType(ImageView.ScaleType.FIT_CENTER);
            imageView.setLayoutParams(new LinearLayout.LayoutParams(dp, dp));
            return imageView;
        }
        String upperCase = (str == null || str.isEmpty()) ? "?" : str.substring(0, 1).toUpperCase();
        int abs = Math.abs(i * 47) % 360;
        TextView text = text(upperCase, 12, WHITE, true);
        text.setGravity(17);
        text.setBackground(rounded(Color.HSVToColor(new float[]{abs, 0.55f, 0.65f}), i2 / 2));
        text.setLayoutParams(new LinearLayout.LayoutParams(dp, dp));
        return text;
    }

    private float density() {
        return ui().getResources().getDisplayMetrics().density;
    }

    private FrameLayout designScene(JSONArray jSONArray, JSONArray jSONArray2, JSONArray jSONArray3, String str, int i, boolean z, float f, int i2) {
        Context context;
        boolean z2;
        Configuration configuration = new Configuration(this.activity.getResources().getConfiguration());
        configuration.densityDpi = 288;
        this.uiContext = this.activity.createConfigurationContext(configuration);
        this.roomyRows = true;
        try {
            try {
                FrameLayout buildScene = buildScene(jSONArray, jSONArray2, jSONArray3, str, i, z, i2, 1126, Math.round(this.holeRightPx / f), Math.round(this.safeLeftPx / f), Math.round(this.safeRightPx / f), Math.round(this.barTopPx / f), Math.round(this.barHeightPx / f));
                buildScene.setPivotX(0.0f);
                buildScene.setPivotY(0.0f);
                buildScene.setScaleX(f);
                buildScene.setScaleY(f);
                this.uiContext = null;
                this.roomyRows = false;
                return buildScene;
            } catch (Throwable th) {
                th = th;
                context = null;
                z2 = false;
                this.uiContext = context;
                this.roomyRows = z2;
                throw th;
            }
        } catch (Throwable th2) {
            th = th2;
            context = null;
            z2 = false;
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    public int dp(int i) {
        return (int) (i * density());
    }

    private void enterCelebration(JSONObject jSONObject) {
        this.legacy.setVisibility(8);
        float f = this.sceneH / DESIGN_H;
        int round = Math.round(this.sceneW / f);
        CupCelebration.restart();
        this.rootHost.addView(celebrationScene(jSONObject, f, round), new FrameLayout.LayoutParams(round, 1126));
        if (this.stripHost != null) {
            FrameLayout.LayoutParams layoutParams = new FrameLayout.LayoutParams(round, 1126);
            layoutParams.leftMargin = -this.holeRightPx;
            layoutParams.topMargin = -this.holeTopPx;
            this.stripHost.addView(celebrationScene(jSONObject, f, round), layoutParams);
        }
    }

    private void enterKnockoutScene(JSONObject jSONObject) {
        this.legacy.setVisibility(8);
        float f = this.sceneH / DESIGN_H;
        int round = Math.round(this.sceneW / f);
        this.rootHost.addView(knockoutScene(jSONObject, f, round), new FrameLayout.LayoutParams(round, 1126));
        if (this.stripHost != null) {
            FrameLayout.LayoutParams layoutParams = new FrameLayout.LayoutParams(round, 1126);
            layoutParams.leftMargin = -this.holeRightPx;
            layoutParams.topMargin = -this.holeTopPx;
            this.stripHost.addView(knockoutScene(jSONObject, f, round), layoutParams);
        }
    }

    private void enterScene(JSONArray jSONArray, JSONArray jSONArray2, JSONArray jSONArray3, String str, int i, boolean z) {
        this.legacy.setVisibility(8);
        float f = this.sceneH / DESIGN_H;
        int round = Math.round(this.sceneW / f);
        this.rootHost.addView(designScene(jSONArray, jSONArray2, jSONArray3, str, i, z, f, round), new FrameLayout.LayoutParams(round, 1126));
        if (this.stripHost != null) {
            FrameLayout.LayoutParams layoutParams = new FrameLayout.LayoutParams(round, 1126);
            layoutParams.leftMargin = -this.holeRightPx;
            layoutParams.topMargin = -this.holeTopPx;
            this.stripHost.addView(designScene(jSONArray, jSONArray2, jSONArray3, str, i, z, f, round), layoutParams);
        }
    }

    private View fixtureRow(JSONObject jSONObject, boolean z) {
        String str;
        boolean optBoolean = jSONObject.optBoolean("isPlayer");
        boolean optBoolean2 = jSONObject.optBoolean("played");
        LinearLayout linearLayout = new LinearLayout(ui());
        linearLayout.setGravity(16);
        linearLayout.setPadding(dp(8), 0, dp(8), 0);
        GradientDrawable hgrad = optBoolean ? hgrad(1429888255, 571094527, 12) : rounded(150994943, 12);
        if (optBoolean) {
            hgrad.setStroke(dp(1), -864052993);
        }
        linearLayout.setBackground(hgrad);
        TextView text = text(jSONObject.optString("homeTeam"), 13, WHITE, optBoolean);
        text.setGravity(8388629);
        linearLayout.addView(text, new LinearLayout.LayoutParams(0, WHITE, 1.0f));
        View plateCrest = plateCrest(jSONObject.optInt("homeTeamId"), jSONObject.optString("homeTeam"), 30);
        ((LinearLayout.LayoutParams) plateCrest.getLayoutParams()).leftMargin = dp(6);
        linearLayout.addView(plateCrest);
        if (optBoolean2) {
            str = jSONObject.optInt("homeScore") + " - " + jSONObject.optInt("awayScore");
        } else {
            str = "VS";
        }
        TextView text2 = text(str, 14, optBoolean2 ? WHITE : MUTED, true);
        text2.setGravity(17);
        text2.setBackground(optBoolean2 ? glass(-871756520, -869847480, 9, 1442840575) : glass(872415231, 285212671, 9, LINE));
        LinearLayout.LayoutParams layoutParams = new LinearLayout.LayoutParams(dp(62), dp(26));
        layoutParams.leftMargin = dp(8);
        layoutParams.rightMargin = dp(8);
        linearLayout.addView(text2, layoutParams);
        View plateCrest2 = plateCrest(jSONObject.optInt("awayTeamId"), jSONObject.optString("awayTeam"), 30);
        ((LinearLayout.LayoutParams) plateCrest2.getLayoutParams()).rightMargin = dp(6);
        linearLayout.addView(plateCrest2);
        linearLayout.addView(text(jSONObject.optString("awayTeam"), 13, WHITE, optBoolean), new LinearLayout.LayoutParams(0, WHITE, 1.0f));
        LinearLayout.LayoutParams layoutParams2 = new LinearLayout.LayoutParams(WHITE, dp(z ? 34 : 40));
        layoutParams2.topMargin = dp(z ? 2 : 4);
        linearLayout.setLayoutParams(layoutParams2);
        return linearLayout;
    }

    private View fixturesCard(JSONArray jSONArray, String str) {
        return fixturesCard(jSONArray, str, false);
    }

    private View fixturesCard(JSONArray jSONArray, String str, boolean z) {
        LinearLayout card = card();
        card.addView(text(s("小组 ") + str + s(" 赛程"), 17, WHITE, true), new LinearLayout.LayoutParams(WHITE, dp(z ? 26 : 32)));
        if (jSONArray == null) {
            return card;
        }
        for (int i = 0; i < jSONArray.length(); i++) {
            JSONObject optJSONObject = jSONArray.optJSONObject(i);
            if (optJSONObject != null) {
                TextView text = text(s("比赛日 ") + optJSONObject.optInt("round"), 12, WHITE, true);
                text.setGravity(17);
                text.setBackground(glass(1442840575, 536870911, 11, 872415231));
                LinearLayout.LayoutParams layoutParams = new LinearLayout.LayoutParams(dp(78), dp(z ? 18 : 22));
                layoutParams.topMargin = dp(z ? 4 : 8);
                card.addView(text, layoutParams);
                JSONArray optJSONArray = optJSONObject.optJSONArray("fixtures");
                if (optJSONArray != null) {
                    for (int i2 = 0; i2 < optJSONArray.length(); i2++) {
                        JSONObject optJSONObject2 = optJSONArray.optJSONObject(i2);
                        if (optJSONObject2 != null) {
                            card.addView(fixtureRow(optJSONObject2, z));
                        }
                    }
                }
            }
        }
        return card;
    }

    private GradientDrawable glass(int i, int i2, int i3, int i4) {
        GradientDrawable vgrad = vgrad(i, i2, i3);
        if (((i4 >>> 24) & 255) >= 170) {
            vgrad.setStroke(dp(1), i4);
        }
        return vgrad;
    }

    private View groupTab(String str, boolean z, boolean z2, final int i) {
        StringBuilder sb = new StringBuilder();
        sb.append(str);
        sb.append(z2 ? " ●" : "");
        TextView text = text(sb.toString(), 14, z ? WHITE : MUTED, true);
        text.setGravity(17);
        text.setBackground(chipFace(z, 18));
        text.setOnClickListener(new View.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.CupTournamentPanel$$ExternalSyntheticLambda0
            @Override // android.view.View.OnClickListener
            public final void onClick(View view) {
                CupTournamentPanel.this.m26xfbb32ac(i, view);
            }
        });
        LinearLayout.LayoutParams layoutParams = new LinearLayout.LayoutParams(dp(z2 ? 66 : 54), dp(34));
        layoutParams.rightMargin = dp(8);
        text.setLayoutParams(layoutParams);
        return text;
    }

    private GradientDrawable hgrad(int i, int i2, int i3) {
        return vgrad(i, i2, i3);
    }

    private View knockoutBanner(JSONObject jSONObject) {
        String str;
        String str2;
        LinearLayout linearLayout = new LinearLayout(ui());
        linearLayout.setOrientation(1);
        linearLayout.setPadding(dp(16), dp(10), dp(16), dp(10));
        String optString = jSONObject.optString("champion", "");
        boolean optBoolean = jSONObject.optBoolean("eliminated");
        String optString2 = jSONObject.optString("nextOpponent", "");
        GradientDrawable glass = glass(!optString.isEmpty() ? -2053846 : optBoolean ? -6608323 : th(-12952321, -14708907), !optString.isEmpty() ? -8758784 : optBoolean ? -12054501 : th(-16113777, -16040670), 16, -1426063361);
        glass.setOrientation(GradientDrawable.Orientation.LEFT_RIGHT);
        linearLayout.setBackground(striped(glass, 385875967, 16));
        String str3 = c("欧冠淘汰赛 · 已完成 ") + jSONObject.optInt("played") + " / " + jSONObject.optInt("total") + s(" 场");
        if (optString.isEmpty()) {
            if (optBoolean) {
                str2 = "淘汰赛止步";
            } else if (optString2.isEmpty()) {
                str2 = "晋级路径生成中";
            } else {
                str = s("下一场 · VS  ") + optString2;
            }
            str = s(str2);
        } else {
            str = s("冠军 · ") + optString;
        }
        if (!this.landscape) {
            linearLayout.addView(text(str3, 12, -2103553, true), new LinearLayout.LayoutParams(WHITE, dp(20)));
            linearLayout.addView(text(str, 20, WHITE, true), new LinearLayout.LayoutParams(WHITE, dp(32)));
            return linearLayout;
        }
        linearLayout.setOrientation(0);
        linearLayout.setGravity(16);
        linearLayout.setPadding(dp(16), 0, dp(16), 0);
        linearLayout.addView(text(str, 18, WHITE, true), new LinearLayout.LayoutParams(0, -2, 1.0f));
        linearLayout.addView(text(str3, 12, -2103553, true), new LinearLayout.LayoutParams(-2, -2));
        return linearLayout;
    }

    private View knockoutBar(JSONObject jSONObject) {
        String c;
        FrameLayout frameLayout = new FrameLayout(ui());
        String optString = jSONObject.optString("champion", "");
        boolean optBoolean = jSONObject.optBoolean("eliminated");
        String optString2 = jSONObject.optString("nextOpponent", "");
        int optInt = jSONObject.optInt("played");
        int optInt2 = jSONObject.optInt("total", 4);
        String s = s(roundWord(jSONObject.optString("round", "")));
        if (!optString.isEmpty() || optBoolean || optString2.isEmpty()) {
            frameLayout.setBackground(glass(!optString.isEmpty() ? -2053846 : optBoolean ? -6608323 : PLATE_TOP, !optString.isEmpty() ? -8758784 : optBoolean ? -12054501 : PLATE_BOTTOM, 16, -1426063361));
            if (optString.isEmpty()) {
                c = optBoolean ? c("淘汰赛止步 · 本届欧冠到此结束") : s("晋级路径生成中");
            } else {
                c = s("冠军 · ") + optString;
            }
            FrameLayout.LayoutParams layoutParams = new FrameLayout.LayoutParams(-2, -2, 16);
            layoutParams.leftMargin = dp(16);
            frameLayout.addView(text(c, 18, WHITE, true), layoutParams);
            return frameLayout;
        }
        frameLayout.setBackground(rounded(-435021781, 16));
        FrameLayout.LayoutParams layoutParams2 = new FrameLayout.LayoutParams(dp(46), dp(46), 16);
        layoutParams2.leftMargin = dp(8);
        frameLayout.addView(plateCrest(jSONObject.optInt("nextOpponentId"), optString2, 46), layoutParams2);
        LinearLayout linearLayout = new LinearLayout(ui());
        linearLayout.setOrientation(1);
        linearLayout.addView(text(s("下一场比赛 · ") + s + s(" · 已完成 ") + optInt + " / " + optInt2 + s(" 场"), 11, MUTED, true), new LinearLayout.LayoutParams(WHITE, dp(16)));
        linearLayout.addView(text(optString2, 18, WHITE, true), new LinearLayout.LayoutParams(WHITE, dp(26)));
        FrameLayout.LayoutParams layoutParams3 = new FrameLayout.LayoutParams(WHITE, -2, 16);
        layoutParams3.leftMargin = dp(8) + dp(46) + dp(10);
        layoutParams3.rightMargin = dp(96);
        frameLayout.addView(linearLayout, layoutParams3);
        int optInt3 = jSONObject.optInt("nextOpponentStrength");
        LinearLayout linearLayout2 = new LinearLayout(ui());
        linearLayout2.setOrientation(1);
        linearLayout2.setGravity(1);
        linearLayout2.addView(text(s("对手评分"), 11, MUTED, false), new LinearLayout.LayoutParams(dp(80), dp(16)));
        TextView text = text(optInt3 > 0 ? String.valueOf(optInt3) : "--", 24, WHITE, true);
        text.setGravity(17);
        linearLayout2.addView(text, new LinearLayout.LayoutParams(dp(80), dp(30)));
        FrameLayout.LayoutParams layoutParams4 = new FrameLayout.LayoutParams(-2, -2, 8388629);
        layoutParams4.rightMargin = dp(12);
        frameLayout.addView(linearLayout2, layoutParams4);
        return frameLayout;
    }

    private View knockoutCard(JSONObject jSONObject) {
        String str;
        LinearLayout card = card();
        String optString = jSONObject.optString("champion", "");
        String str2 = s("淘汰赛 · ") + jSONObject.optString("round", "R16");
        int i = YELLOW;
        card.addView(text(str2, 16, YELLOW, true), new LinearLayout.LayoutParams(WHITE, dp(30)));
        card.addView(text(s("已完成 ") + jSONObject.optInt("played") + " / " + jSONObject.optInt("total") + s(" 场"), 13, MUTED, false), new LinearLayout.LayoutParams(WHITE, dp(24)));
        String optString2 = jSONObject.optString("nextOpponent", "");
        if (!optString.isEmpty()) {
            str = s("🏆 冠军 · ") + optString;
        } else if (optString2.isEmpty()) {
            str = s("晋级路径正在生成");
        } else {
            str = s("下一场 · ") + optString2;
        }
        if (optString.isEmpty()) {
            i = WHITE;
        }
        card.addView(text(str, 15, i, true), new LinearLayout.LayoutParams(WHITE, dp(30)));
        return card;
    }

    private int knockoutEventId() {
        JSONObject jSONObject = this.snapshot;
        JSONObject optJSONObject = jSONObject == null ? null : jSONObject.optJSONObject("cup");
        if (optJSONObject == null) {
            return 1120007;
        }
        return optJSONObject.optInt("knockoutEventId", 1120007);
    }

    private FrameLayout knockoutScene(JSONObject jSONObject, float f, int i) {
        int i2;
        Configuration configuration = new Configuration(this.activity.getResources().getConfiguration());
        configuration.densityDpi = 288;
        this.uiContext = this.activity.createConfigurationContext(configuration);
        try {
            FrameLayout frameLayout = new FrameLayout(ui());
            int round = Math.round(this.safeLeftPx / f);
            int i3 = (int) (((i - round) - r2) * 0.0175f);
            int i4 = round + i3;
            int round2 = Math.round(this.safeRightPx / f) + i3;
            int i5 = (i - i4) - round2;
            put(frameLayout, sceneHeader(s("轮次概览")), i4, 24, i5, dp(44));
            LinearLayout linearLayout = new LinearLayout(ui());
            linearLayout.setGravity(16);
            linearLayout.addView(modeChip(s("小组赛"), false, false));
            linearLayout.addView(modeChip(s("淘汰赛"), true, true));
            put(frameLayout, linearLayout, i4, 120, i5, dp(38));
            JSONArray optJSONArray = jSONObject.optJSONArray("rounds");
            if (optJSONArray == null || optJSONArray.length() < 4) {
                i2 = 8;
            } else {
                int round3 = (Math.round(this.holeTopPx / f) - 197) - dp(8);
                int min = Math.min(dp(84), Math.round(((round3 - dp(24)) - dp(6)) / 4.0f) - dp(8));
                this.bracketCrestDp = Math.max(18, Math.min(34, Math.round((min / dp(1)) / 2.0f) - 5));
                i2 = 8;
                put(frameLayout, new BracketBoard(ui(), optJSONArray, !jSONObject.optString("champion", "").isEmpty(), min, round3), i4, 197, i5, round3);
            }
            int round4 = Math.round(this.holeRightPx / f) + dp(i2);
            put(frameLayout, knockoutBar(jSONObject), round4, Math.round(this.barTopPx / f), (i - round2) - round4, Math.round(this.barHeightPx / f));
            frameLayout.setPivotX(0.0f);
            frameLayout.setPivotY(0.0f);
            frameLayout.setScaleX(f);
            frameLayout.setScaleY(f);
            return frameLayout;
        } finally {
            this.uiContext = null;
        }
    }

    static /* synthetic */ JSONObject lambda$openFromGateway$0(Activity activity, int i) throws Exception {
        loadCrestPack(activity);
        return new JSONObject(EmbeddedGateway.manage(activity, "ucl_ui_snapshot", "{\"eventId\":" + i + "}"));
    }

    private static boolean launcherIsEnglish(Activity activity) {
        String language = UiStrings.language();
        try {
            language = activity.getSharedPreferences("ui-language", 0).getString("language", language);
        } catch (Exception unused) {
        }
        return (language == null || language.startsWith("zh")) ? false : true;
    }

    private void layoutPads() {
        if (this.padTop == null || this.padRight == null || this.panelWm == null) {
            return;
        }
        int i = this.sceneW;
        int i2 = this.sceneH;
        int max = Math.max(1, Math.min(this.holeTopPx, i2));
        int max2 = Math.max(0, Math.min(this.holeRightPx, i + WHITE));
        try {
            WindowManager.LayoutParams layoutParams = (WindowManager.LayoutParams) this.padTop.getLayoutParams();
            layoutParams.x = 0;
            layoutParams.y = 0;
            layoutParams.width = i;
            layoutParams.height = max;
            this.padTop.setOrigin(0, 0);
            this.panelWm.updateViewLayout(this.padTop, layoutParams);
            WindowManager.LayoutParams layoutParams2 = (WindowManager.LayoutParams) this.padRight.getLayoutParams();
            layoutParams2.x = max2;
            layoutParams2.y = max;
            layoutParams2.width = Math.max(1, i - max2);
            layoutParams2.height = Math.max(1, i2 - max);
            this.padRight.setOrigin(max2, max);
            this.panelWm.updateViewLayout(this.padRight, layoutParams2);
        } catch (Exception e) {
            Log.w("E112_CUP_UI", "pad layout failed", e);
        }
    }

    private void leaveScene() {
        FrameLayout frameLayout = this.rootHost;
        if (frameLayout == null || this.legacy == null) {
            return;
        }
        for (int childCount = frameLayout.getChildCount() + WHITE; childCount >= 0; childCount += WHITE) {
            if (this.rootHost.getChildAt(childCount) != this.legacy) {
                this.rootHost.removeViewAt(childCount);
            }
        }
        this.legacy.setVisibility(0);
        FrameLayout frameLayout2 = this.stripHost;
        if (frameLayout2 != null) {
            frameLayout2.removeAllViews();
        }
    }

    private View legend() {
        LinearLayout linearLayout = new LinearLayout(ui());
        linearLayout.setGravity(16);
        linearLayout.setPadding(dp(8), dp(10), dp(8), dp(2));
        if (!this.roomyRows) {
            linearLayout.addView(legendDot(-15226782), new LinearLayout.LayoutParams(dp(10), dp(10)));
            TextView text = text(s("晋级16强淘汰赛"), 12, MUTED, false);
            LinearLayout.LayoutParams layoutParams = new LinearLayout.LayoutParams(-2, dp(20));
            layoutParams.leftMargin = dp(6);
            layoutParams.rightMargin = dp(16);
            linearLayout.addView(text, layoutParams);
            linearLayout.addView(legendDot(1728053247), new LinearLayout.LayoutParams(dp(10), dp(10)));
            TextView text2 = text(s("小组淘汰"), 12, MUTED, false);
            LinearLayout.LayoutParams layoutParams2 = new LinearLayout.LayoutParams(-2, dp(20));
            layoutParams2.leftMargin = dp(6);
            linearLayout.addView(text2, layoutParams2);
        }
        linearLayout.addView(new View(ui()), new LinearLayout.LayoutParams(0, 1, 1.0f));
        linearLayout.addView(text(s("同分依次比净胜球、进球数"), 11, -8484696, false), new LinearLayout.LayoutParams(-2, dp(20)));
        return linearLayout;
    }

    private View legendDot(int i) {
        View view = new View(ui());
        view.setBackground(vgrad(i, i, 5));
        return view;
    }

    private static synchronized void loadCrestPack(Activity activity) {
        int i;
        synchronized (CupTournamentPanel.class) {
            if (crestIndex != null) {
                return;
            }
            HashMap hashMap = new HashMap();
            try {
                InputStream open = activity.getAssets().open(CREST_ASSET);
                try {
                    ByteArrayOutputStream byteArrayOutputStream = new ByteArrayOutputStream(2097152);
                    byte[] bArr = new byte[65536];
                    while (true) {
                        int read = open.read(bArr);
                        if (read <= 0) {
                            break;
                        } else {
                            byteArrayOutputStream.write(bArr, 0, read);
                        }
                    }
                    byte[] byteArray = byteArrayOutputStream.toByteArray();
                    ByteBuffer order = ByteBuffer.wrap(byteArray).order(ByteOrder.LITTLE_ENDIAN);
                    if (byteArray.length >= 8 && byteArray[0] == 67 && byteArray[1] == 82 && byteArray[2] == 83 && byteArray[3] == 84) {
                        int i2 = order.getInt(4);
                        for (i = 0; i < i2; i++) {
                            int i3 = (i * 12) + 8;
                            int i4 = order.getInt(i3 + 4);
                            int i5 = order.getInt(i3 + 8);
                            if (i4 >= 0 && i5 > 0 && i4 + i5 <= byteArray.length) {
                                hashMap.put(Integer.valueOf(order.getInt(i3)), new int[]{i4, i5});
                            }
                        }
                        crestPack = byteArray;
                    }
                    if (open != null) {
                        open.close();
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
            } catch (Exception e) {
                Log.w("E112_CUP_UI", "crest pack unavailable", e);
            }
            crestIndex = hashMap;
        }
    }

    private static void logPhase(String str) {
        Log.i("E112_CUP_UI", str + " +" + (SystemClock.elapsedRealtime() - openRequestedAt) + "ms");
    }

    private TextView matchTimeButton() {
        final TextView text = text("", 13, WHITE, true);
        text.setGravity(17);
        text.setPadding(dp(14), 0, dp(14), 0);
        text.setBackground(glass(1157627903, 419430399, 16, 1157627903));
        JSONObject jSONObject = this.snapshot;
        int optInt = jSONObject == null ? MATCH_MINUTES[0] : jSONObject.optInt("matchTime", MATCH_MINUTES[0]);
        final int[] iArr = {optInt};
        text.setText(s("设置") + " · " + s("比赛时长") + " " + optInt + s("分钟"));
        text.setOnClickListener(new View.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.CupTournamentPanel$$ExternalSyntheticLambda2
            @Override // android.view.View.OnClickListener
            public final void onClick(View view) {
                CupTournamentPanel.this.m28x8a2bdada(iArr, text, view);
            }
        });
        return text;
    }

    private static int mixColors(int i, int i2) {
        return (((i & 255) + (i2 & 255)) / 2) | (((((i >>> 24) & 255) + ((i2 >>> 24) & 255)) / 2) << 24) | (((((i >> 16) & 255) + ((i2 >> 16) & 255)) / 2) << 16) | (((((i >> 8) & 255) + ((i2 >> 8) & 255)) / 2) << 8);
    }

    private View modeChip(String str, boolean z, final boolean z2) {
        TextView text = text(str, 14, z ? WHITE : MUTED, true);
        text.setGravity(17);
        text.setBackground(chipFace(z, 18));
        text.setOnClickListener(new View.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.CupTournamentPanel$$ExternalSyntheticLambda12
            @Override // android.view.View.OnClickListener
            public final void onClick(View view) {
                CupTournamentPanel.this.m29xf46fde44(z2, view);
            }
        });
        LinearLayout.LayoutParams layoutParams = new LinearLayout.LayoutParams(dp(84), dp(34));
        layoutParams.rightMargin = dp(8);
        text.setLayoutParams(layoutParams);
        return text;
    }

    private View myRunCard(JSONArray jSONArray, JSONArray jSONArray2) {
        int i;
        if (jSONArray2 != null) {
            i = 0;
            for (int i2 = 0; i2 < jSONArray2.length(); i2++) {
                JSONObject optJSONObject = jSONArray2.optJSONObject(i2);
                if (optJSONObject != null && optJSONObject.optBoolean("isPlayer")) {
                    i = optJSONObject.optInt("teamId");
                }
            }
        } else {
            i = 0;
        }
        LinearLayout card = card();
        card.addView(text(s("我的小组赛之路"), 15, WHITE, true), new LinearLayout.LayoutParams(WHITE, dp(28)));
        LinearLayout linearLayout = new LinearLayout(ui());
        linearLayout.setBaselineAligned(false);
        if (jSONArray != null) {
            for (int i3 = 0; i3 < jSONArray.length(); i3++) {
                JSONObject optJSONObject2 = jSONArray.optJSONObject(i3);
                JSONObject jSONObject = null;
                JSONArray optJSONArray = optJSONObject2 == null ? null : optJSONObject2.optJSONArray("fixtures");
                if (optJSONArray != null) {
                    for (int i4 = 0; i4 < optJSONArray.length(); i4++) {
                        JSONObject optJSONObject3 = optJSONArray.optJSONObject(i4);
                        if (optJSONObject3 != null && optJSONObject3.optBoolean("isPlayer")) {
                            jSONObject = optJSONObject3;
                        }
                    }
                }
                if (jSONObject != null) {
                    linearLayout.addView(runTile(optJSONObject2.optInt("round"), jSONObject, i), tileParams(linearLayout.getChildCount() > 0));
                }
            }
        }
        card.addView(linearLayout, new LinearLayout.LayoutParams(WHITE, -2));
        return card;
    }

    private View nextCard() {
        String str;
        String str2;
        LinearLayout linearLayout = new LinearLayout(ui());
        linearLayout.setOrientation(1);
        linearLayout.setPadding(dp(16), dp(12), dp(16), dp(12));
        GradientDrawable glass = glass(th(-12952321, -14708907), th(-16113777, -16040670), 16, th(-1432372993, -1432360768));
        glass.setOrientation(GradientDrawable.Orientation.LEFT_RIGHT);
        linearLayout.setBackground(striped(glass, 385875967, 16));
        String optString = this.snapshot.optString("nextOpponent");
        int optInt = this.snapshot.optInt("played");
        int optInt2 = this.snapshot.optInt("total", 3);
        if (optString.isEmpty() && this.snapshot.optBoolean("groupComplete")) {
            boolean optBoolean = this.snapshot.optBoolean("qualified");
            linearLayout.setBackground(striped(glass(optBoolean ? -15226782 : -6608323, optBoolean ? -16036561 : -12054501, 16, -1996488705), 352321535, 16));
            linearLayout.addView(text(s("小组赛结束 · 小组第 ") + this.snapshot.optInt("ownRank") + s(" 名 · 积分 ") + this.snapshot.optInt("ownPoints"), 12, -2099478, true), new LinearLayout.LayoutParams(WHITE, dp(20)));
            linearLayout.addView(text(s(optBoolean ? "已晋级16强" : "未能晋级"), 20, WHITE, true), new LinearLayout.LayoutParams(WHITE, dp(32)));
            linearLayout.addView(text(c(optBoolean ? "返回活动列表，进入「欧冠淘汰赛」继续" : "未进入小组前二，本届欧冠到此结束"), 13, -2099478, false), new LinearLayout.LayoutParams(WHITE, dp(24)));
            return linearLayout;
        }
        if (optString.isEmpty()) {
            str = s("小组赛");
        } else {
            str = s("下一场 · 比赛日 ") + (optInt + 1) + " / " + optInt2;
        }
        linearLayout.addView(text(str, 12, -3287297, true), new LinearLayout.LayoutParams(WHITE, dp(20)));
        if (optString.isEmpty()) {
            str2 = s("本组赛程已完成");
        } else {
            str2 = "VS  " + optString;
        }
        linearLayout.addView(text(str2, 20, WHITE, true), new LinearLayout.LayoutParams(WHITE, dp(32)));
        return linearLayout;
    }

    private View nextMatchBar() {
        FrameLayout frameLayout = new FrameLayout(ui());
        String optString = this.snapshot.optString("nextOpponent");
        boolean z = optString.isEmpty() && this.snapshot.optBoolean("groupComplete");
        boolean optBoolean = this.snapshot.optBoolean("qualified");
        int optInt = this.snapshot.optInt("played");
        int optInt2 = this.snapshot.optInt("total", 3);
        if (z) {
            frameLayout.setBackground(glass(optBoolean ? -15226782 : -6608323, optBoolean ? -16036561 : -12054501, 16, -1426063361));
            LinearLayout linearLayout = new LinearLayout(ui());
            linearLayout.setOrientation(1);
            linearLayout.addView(text(s("小组赛结束 · 小组第 ") + this.snapshot.optInt("ownRank") + s(" 名 · 积分 ") + this.snapshot.optInt("ownPoints"), 12, -2099478, true), new LinearLayout.LayoutParams(WHITE, dp(18)));
            linearLayout.addView(text(c(optBoolean ? "已晋级16强 · 返回活动列表进入「欧冠淘汰赛」" : "未能晋级 · 本届欧冠到此结束"), 16, WHITE, true), new LinearLayout.LayoutParams(WHITE, dp(24)));
            FrameLayout.LayoutParams layoutParams = new FrameLayout.LayoutParams(WHITE, -2, 16);
            layoutParams.leftMargin = dp(16);
            layoutParams.rightMargin = dp(12);
            frameLayout.addView(linearLayout, layoutParams);
            return frameLayout;
        }
        frameLayout.setBackground(glass(PLATE_TOP, PLATE_BOTTOM, 16, 872415231));
        if (optString.isEmpty()) {
            FrameLayout.LayoutParams layoutParams2 = new FrameLayout.LayoutParams(-2, -2, 16);
            layoutParams2.leftMargin = dp(16);
            frameLayout.addView(text(s("本组赛程已完成"), 18, WHITE, true), layoutParams2);
            return frameLayout;
        }
        FrameLayout.LayoutParams layoutParams3 = new FrameLayout.LayoutParams(dp(46), dp(46), 16);
        layoutParams3.leftMargin = dp(8);
        frameLayout.addView(plateCrest(this.snapshot.optInt("nextOpponentId"), optString, 46), layoutParams3);
        LinearLayout linearLayout2 = new LinearLayout(ui());
        linearLayout2.setOrientation(1);
        linearLayout2.addView(text(s("下一场比赛 · 比赛日 ") + (optInt + 1) + " / " + optInt2, 11, MUTED, true), new LinearLayout.LayoutParams(WHITE, dp(16)));
        linearLayout2.addView(text(optString, 18, WHITE, true), new LinearLayout.LayoutParams(WHITE, dp(26)));
        FrameLayout.LayoutParams layoutParams4 = new FrameLayout.LayoutParams(WHITE, -2, 16);
        layoutParams4.leftMargin = dp(8) + dp(46) + dp(10);
        layoutParams4.rightMargin = dp(96);
        frameLayout.addView(linearLayout2, layoutParams4);
        int optInt3 = this.snapshot.optInt("nextOpponentStrength");
        LinearLayout linearLayout3 = new LinearLayout(ui());
        linearLayout3.setOrientation(1);
        linearLayout3.setGravity(1);
        linearLayout3.addView(text(s("对手评分"), 11, MUTED, false), new LinearLayout.LayoutParams(dp(80), dp(16)));
        TextView text = text(optInt3 > 0 ? String.valueOf(optInt3) : "--", 24, WHITE, true);
        text.setGravity(17);
        linearLayout3.addView(text, new LinearLayout.LayoutParams(dp(80), dp(30)));
        FrameLayout.LayoutParams layoutParams5 = new FrameLayout.LayoutParams(-2, -2, 8388629);
        layoutParams5.rightMargin = dp(12);
        frameLayout.addView(linearLayout3, layoutParams5);
        return frameLayout;
    }

    public static void openFromGateway(final int i) {
        openRequestedAt = SystemClock.elapsedRealtime();
        try {
            Object invoke = Class.forName("com.epicgames.ue4.GameActivity").getMethod("Get", new Class[0]).invoke(null, new Object[0]);
            if (invoke instanceof Activity) {
                final Activity activity = (Activity) invoke;
                FutureTask<JSONObject> futureTask = new FutureTask<>(new Callable() { // from class: org.efootballrevival.runtimeprobe.CupTournamentPanel$$ExternalSyntheticLambda21
                    @Override // java.util.concurrent.Callable
                    public final Object call() {
                        return CupTournamentPanel.lambda$openFromGateway$0(activity, i);
                    }
                });
                prefetch = futureTask;
                new Thread(futureTask, "e112-cup-prefetch").start();
            }
        } catch (Exception e) {
            Log.w("E112_CUP_UI", "prefetch not started", e);
        }
        MAIN.post(new Runnable() { // from class: org.efootballrevival.runtimeprobe.CupTournamentPanel$$ExternalSyntheticLambda22
            @Override // java.lang.Runnable
            public final void run() {
                CupTournamentPanel.openWhenReady(i, 0);
            }
        });
    }

    private boolean openSingleWindow(LinearLayout linearLayout, Bitmap bitmap, int i) {
        try {
            View decorView = this.activity.getWindow().getDecorView();
            if (decorView.getWindowToken() == null) {
                return false;
            }
            PanelRoot panelRoot = new PanelRoot(this.activity, bitmap);
            linearLayout.setBackground(null);
            panelRoot.addView(linearLayout, new FrameLayout.LayoutParams(WHITE, WHITE));
            WindowManager.LayoutParams layoutParams = new WindowManager.LayoutParams(WHITE, WHITE, 1000, 24, -3);
            layoutParams.token = decorView.getWindowToken();
            layoutParams.gravity = 8388659;
            layoutParams.windowAnimations = 0;
            layoutParams.setTitle("E263CupPanel");
            layoutParams.layoutInDisplayCutoutMode = 3;
            this.panelWm = this.activity.getWindowManager();
            this.rootHost = panelRoot;
            this.panelRoot = panelRoot;
            panelRoot.setHole(i, this.holeTopPx, this.holeRightPx, 20000);
            this.panelWm.addView(panelRoot, layoutParams);
            this.padTop = new InputPad(this.activity);
            this.padRight = new InputPad(this.activity);
            this.panelWm.addView(this.padTop, padParams(decorView.getWindowToken()));
            this.panelWm.addView(this.padRight, padParams(decorView.getWindowToken()));
            layoutPads();
            Log.i("E112_CUP_UI", "single window panel + input pads, hole right=" + this.holeRightPx + " top=" + this.holeTopPx);
            return true;
        } catch (Throwable th) {
            Log.w("E112_CUP_UI", "single window unavailable, using dialogs", th);
            try {
                PanelRoot panelRoot2 = this.panelRoot;
                if (panelRoot2 != null) {
                    this.panelWm.removeViewImmediate(panelRoot2);
                }
            } catch (Exception unused) {
            }
            removePads();
            this.panelRoot = null;
            this.rootHost = null;
            return false;
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static void openWhenReady(final int i, final int i2) {
        try {
            Object invoke = Class.forName("com.epicgames.ue4.GameActivity").getMethod("Get", new Class[0]).invoke(null, new Object[0]);
            if (invoke instanceof Activity) {
                Activity activity = (Activity) invoke;
                if (!activity.isFinishing() && !activity.isDestroyed()) {
                    CupTournamentPanel cupTournamentPanel = current.get();
                    if (cupTournamentPanel != null && !cupTournamentPanel.closed && cupTournamentPanel.activity == activity) {
                        cupTournamentPanel.eventId = i;
                        cupTournamentPanel.refresh();
                    } else if (!activity.getWindow().getDecorView().isAttachedToWindow()) {
                        if (i2 < 40) {
                            MAIN.postDelayed(new Runnable() { // from class: org.efootballrevival.runtimeprobe.CupTournamentPanel$$ExternalSyntheticLambda23
                                @Override // java.lang.Runnable
                                public final void run() {
                                    CupTournamentPanel.openWhenReady(i, i2 + 1);
                                }
                            }, 40L);
                        }
                    } else {
                        logPhase("opening windows");
                        CupTournamentPanel cupTournamentPanel2 = new CupTournamentPanel(activity, i);
                        current = new WeakReference<>(cupTournamentPanel2);
                        cupTournamentPanel2.refresh();
                    }
                }
            }
        } catch (Exception e) {
            Log.e("E112_CUP_UI", "open failed", e);
        }
    }

    private WindowManager.LayoutParams padParams(IBinder iBinder) {
        WindowManager.LayoutParams layoutParams = new WindowManager.LayoutParams(1, 1, 1000, 262184, -3);
        layoutParams.token = iBinder;
        layoutParams.gravity = 8388659;
        layoutParams.windowAnimations = 0;
        layoutParams.layoutInDisplayCutoutMode = 3;
        return layoutParams;
    }

    private TextView pillButton(String str, boolean z) {
        TextView text = text(str, 15, WHITE, true);
        text.setGravity(17);
        text.setBackground(z ? glass(th(-10845953, -12598662), th(-16109600, -15762875), 21, -1426063361) : glass(1157627903, 419430399, 21, 1157627903));
        return text;
    }

    private View plateCrest(int i, String str, int i2) {
        FrameLayout frameLayout = new FrameLayout(ui());
        GradientDrawable gradientDrawable = new GradientDrawable();
        gradientDrawable.setShape(1);
        gradientDrawable.setColor(352321535);
        frameLayout.setBackground(gradientDrawable);
        int max = Math.max(12, i2 - 8);
        frameLayout.addView(crestView(i, str, max), new FrameLayout.LayoutParams(dp(max), dp(max), 17));
        frameLayout.setLayoutParams(new LinearLayout.LayoutParams(dp(i2), dp(i2)));
        return frameLayout;
    }

    private void put(FrameLayout frameLayout, View view, int i, int i2, int i3, int i4) {
        FrameLayout.LayoutParams layoutParams = new FrameLayout.LayoutParams(i3, i4);
        layoutParams.gravity = 8388659;
        layoutParams.leftMargin = i;
        layoutParams.topMargin = i2;
        frameLayout.addView(view, layoutParams);
    }

    private void refresh() {
        if (this.closed || this.activity.isFinishing() || this.activity.isDestroyed()) {
            return;
        }
        final long j = this.refreshGeneration + 1;
        this.refreshGeneration = j;
        if (this.snapshot == null) {
            this.content.removeAllViews();
            this.content.addView(text(s("正在读取赛事进度…"), 15, MUTED, false));
        }
        final FutureTask<JSONObject> futureTask = prefetch;
        prefetch = null;
        new Thread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.CupTournamentPanel$$ExternalSyntheticLambda7
            @Override // java.lang.Runnable
            public final void run() {
                CupTournamentPanel.this.m35xe8218229(futureTask, j);
            }
        }, "e112-cup-ui").start();
    }

    private void removePads() {
        View[] viewArr = {this.padTop, this.padRight};
        for (int i = 0; i < 2; i++) {
            View view = viewArr[i];
            if (view != null) {
                try {
                    this.panelWm.removeViewImmediate(view);
                } catch (Exception unused) {
                }
            }
        }
        this.padTop = null;
        this.padRight = null;
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void render() {
        int i;
        String str;
        JSONObject optJSONObject;
        if (this.closed || this.activity.isDestroyed() || this.snapshot == null) {
            return;
        }
        this.content.removeAllViews();
        this.tabs.removeAllViews();
        leaveScene();
        if (!this.snapshot.optBoolean("entered")) {
            this.content.addView(text(s("尚未建立本届赛事，请返回后重新进入。"), 16, WHITE, false));
            return;
        }
        JSONArray optJSONArray = this.snapshot.optJSONArray("groups");
        if (optJSONArray != null) {
            i = 0;
            for (int i2 = 0; i2 < optJSONArray.length(); i2++) {
                JSONObject optJSONObject2 = optJSONArray.optJSONObject(i2);
                if (optJSONObject2 != null && optJSONObject2.optBoolean("isOwn")) {
                    i = i2;
                }
            }
        } else {
            i = 0;
        }
        if (this.selectedGroup < 0) {
            this.selectedGroup = i;
        }
        JSONArray optJSONArray2 = this.snapshot.optJSONArray("standings");
        JSONArray optJSONArray3 = this.snapshot.optJSONArray("matchdays");
        String optString = this.snapshot.optString("group", "A");
        if (optJSONArray != null && this.selectedGroup < optJSONArray.length() && (optJSONObject = optJSONArray.optJSONObject(this.selectedGroup)) != null) {
            optJSONArray2 = optJSONObject.optJSONArray("standings");
            if (optJSONObject.optJSONArray("matchdays") != null) {
                optJSONArray3 = optJSONObject.optJSONArray("matchdays");
            }
            optString = optJSONObject.optString("group", optString);
        }
        JSONObject optJSONObject3 = this.snapshot.optJSONObject("knockout");
        if (optJSONObject3 == null) {
            this.showKnockout = false;
        }
        if (optJSONObject3 != null) {
            str = "knockout";
            this.tabs.addView(modeChip(s("小组赛"), !this.showKnockout, false));
            this.tabs.addView(modeChip(s("淘汰赛"), this.showKnockout, true));
            View view = new View(ui());
            view.setLayoutParams(new LinearLayout.LayoutParams(dp(14), 1));
            this.tabs.addView(view);
        } else {
            str = "knockout";
        }
        if (this.showKnockout) {
            this.subtitle.setText(c("欧冠淘汰赛 · ") + optJSONObject3.optString("round", "R16"));
            if (celebrationDue()) {
                enterCelebration(this.snapshot.optJSONObject("celebration"));
                return;
            } else if (this.landscape) {
                enterKnockoutScene(optJSONObject3);
                return;
            } else {
                renderKnockout(this.content, optJSONObject3);
                return;
            }
        }
        this.subtitle.setText(c("欧冠小组赛 · 我的小组 ") + this.snapshot.optString("group", "A"));
        if (this.landscape) {
            enterScene(optJSONArray, optJSONArray2, optJSONArray3, optString, i, optJSONObject3 != null);
            return;
        }
        if (optJSONArray != null) {
            int i3 = 0;
            while (i3 < optJSONArray.length()) {
                JSONObject optJSONObject4 = optJSONArray.optJSONObject(i3);
                if (optJSONObject4 != null) {
                    this.tabs.addView(groupTab(optJSONObject4.optString("group"), i3 == this.selectedGroup, optJSONObject4.optBoolean("isOwn"), i3));
                }
                i3++;
            }
        }
        LinearLayout standingsCard = standingsCard(optJSONArray2, optString, this.selectedGroup == i);
        LinearLayout linearLayout = new LinearLayout(ui());
        linearLayout.setOrientation(1);
        linearLayout.addView(standingsCard, new LinearLayout.LayoutParams(WHITE, -2));
        linearLayout.addView(spaced(myRunCard(this.snapshot.optJSONArray("matchdays"), this.snapshot.optJSONArray("standings"))));
        LinearLayout linearLayout2 = new LinearLayout(ui());
        linearLayout2.setOrientation(1);
        linearLayout2.addView(nextCard());
        JSONObject optJSONObject5 = this.snapshot.optJSONObject(str);
        if (optJSONObject5 != null) {
            linearLayout2.addView(spaced(knockoutCard(optJSONObject5)));
        }
        linearLayout2.addView(spaced(fixturesCard(optJSONArray3, optString)));
        if (!this.landscape) {
            this.content.addView(linearLayout, new LinearLayout.LayoutParams(WHITE, -2));
            this.content.addView(spaced(linearLayout2));
            return;
        }
        LinearLayout linearLayout3 = new LinearLayout(ui());
        linearLayout3.setBaselineAligned(false);
        linearLayout3.addView(linearLayout, new LinearLayout.LayoutParams(0, -2, 11.0f));
        LinearLayout.LayoutParams layoutParams = new LinearLayout.LayoutParams(0, -2, 9.0f);
        layoutParams.leftMargin = dp(12);
        linearLayout3.addView(linearLayout2, layoutParams);
        this.content.addView(linearLayout3, new LinearLayout.LayoutParams(WHITE, -2));
    }

    private void renderError() {
        if (this.closed || this.activity.isDestroyed()) {
            return;
        }
        this.content.removeAllViews();
        LinearLayout card = card();
        card.addView(text(s("赛事数据暂时不可用。"), 16, WHITE, true), new LinearLayout.LayoutParams(WHITE, dp(36)));
        TextView pillButton = pillButton(s("重试"), true);
        pillButton.setOnClickListener(new View.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.CupTournamentPanel$$ExternalSyntheticLambda13
            @Override // android.view.View.OnClickListener
            public final void onClick(View view) {
                CupTournamentPanel.this.m36xcdc8dcc(view);
            }
        });
        card.addView(pillButton, new LinearLayout.LayoutParams(dp(140), dp(42)));
        this.content.addView(card, new LinearLayout.LayoutParams(WHITE, -2));
    }

    private void renderKnockout(LinearLayout linearLayout, JSONObject jSONObject) {
        int i;
        int i2;
        int i3;
        LinearLayout linearLayout2 = new LinearLayout(ui());
        linearLayout2.setGravity(16);
        linearLayout2.setOrientation(!this.landscape ? 1 : 0);
        linearLayout2.addView(knockoutBanner(jSONObject), this.landscape ? new LinearLayout.LayoutParams(0, WHITE, 1.0f) : new LinearLayout.LayoutParams(WHITE, -2));
        View roundStepper = roundStepper(jSONObject);
        boolean z = this.landscape;
        LinearLayout.LayoutParams layoutParams = new LinearLayout.LayoutParams(z ? -2 : WHITE, z ? -2 : dp(40));
        if (this.landscape) {
            layoutParams.leftMargin = dp(14);
        }
        linearLayout2.addView(roundStepper, layoutParams);
        linearLayout.addView(linearLayout2, new LinearLayout.LayoutParams(WHITE, this.landscape ? dp(44) : -2));
        JSONArray optJSONArray = jSONObject.optJSONArray("rounds");
        if (optJSONArray == null || optJSONArray.length() < 4) {
            return;
        }
        boolean z2 = !jSONObject.optString("champion", "").isEmpty();
        int dp = dp(this.landscape ? 56 : 54);
        this.bracketCrestDp = 24;
        if (!this.landscape || (i3 = this.knockoutAvailPx) <= 0) {
            i = dp;
            i2 = 0;
        } else {
            int dp2 = (i3 - dp(44)) - dp(10);
            int min = Math.min(dp, Math.round(((dp2 - dp(22)) - dp(6)) / 8.0f) - dp(4));
            this.bracketCrestDp = Math.max(14, Math.min(24, Math.round((min / dp(1)) / 2.0f) - 3));
            i = min;
            i2 = dp2;
        }
        BracketBoard bracketBoard = new BracketBoard(ui(), optJSONArray, z2, i, i2);
        if (this.landscape) {
            LinearLayout.LayoutParams layoutParams2 = new LinearLayout.LayoutParams(WHITE, bracketBoard.totalHeight());
            layoutParams2.topMargin = dp(8);
            linearLayout.addView(bracketBoard, layoutParams2);
        } else {
            HorizontalScrollView horizontalScrollView = new HorizontalScrollView(ui());
            horizontalScrollView.setHorizontalScrollBarEnabled(false);
            horizontalScrollView.addView(bracketBoard, new FrameLayout.LayoutParams(dp(760), bracketBoard.totalHeight()));
            LinearLayout.LayoutParams layoutParams3 = new LinearLayout.LayoutParams(WHITE, -2);
            layoutParams3.topMargin = dp(8);
            linearLayout.addView(horizontalScrollView, layoutParams3);
        }
    }

    private TextView resetButton() {
        final TextView text = text(s("重置赛事"), 13, WHITE, true);
        text.setGravity(17);
        text.setPadding(dp(16), 0, dp(16), 0);
        text.setBackground(glass(1157627903, 419430399, 16, 1157627903));
        text.setOnClickListener(new View.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.CupTournamentPanel$$ExternalSyntheticLambda15
            @Override // android.view.View.OnClickListener
            public final void onClick(View view) {
                CupTournamentPanel.this.m38x701503f5(text, view);
            }
        });
        return text;
    }

    private void resetCup() {
        if (this.closed) {
            return;
        }
        this.content.removeAllViews();
        this.content.addView(text(s("正在重置赛事…"), 15, MUTED, false));
        final int i = this.eventId;
        new Thread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.CupTournamentPanel$$ExternalSyntheticLambda1
            @Override // java.lang.Runnable
            public final void run() {
                CupTournamentPanel.this.m40x977a5bdb(i);
            }
        }, "e112-cup-reset").start();
    }

    private View roadCard(JSONArray jSONArray, JSONArray jSONArray2) {
        int i;
        if (jSONArray2 != null) {
            i = 0;
            for (int i2 = 0; i2 < jSONArray2.length(); i2++) {
                JSONObject optJSONObject = jSONArray2.optJSONObject(i2);
                if (optJSONObject != null && optJSONObject.optBoolean("isPlayer")) {
                    i = optJSONObject.optInt("teamId");
                }
            }
        } else {
            i = 0;
        }
        LinearLayout card = card();
        card.setPadding(dp(14), dp(6), dp(14), dp(6));
        card.setBackground(glass(th(-12952321, -14708907), th(-16113777, -16040670), 16, th(-1432372993, -1432360768)));
        card.addView(text(s("小组赛之路"), 15, WHITE, true), new LinearLayout.LayoutParams(WHITE, dp(22)));
        LinearLayout linearLayout = new LinearLayout(ui());
        linearLayout.setBaselineAligned(false);
        if (jSONArray != null) {
            for (int i3 = 0; i3 < jSONArray.length(); i3++) {
                JSONObject optJSONObject2 = jSONArray.optJSONObject(i3);
                JSONObject jSONObject = null;
                JSONArray optJSONArray = optJSONObject2 == null ? null : optJSONObject2.optJSONArray("fixtures");
                if (optJSONArray != null) {
                    for (int i4 = 0; i4 < optJSONArray.length(); i4++) {
                        JSONObject optJSONObject3 = optJSONArray.optJSONObject(i4);
                        if (optJSONObject3 != null && optJSONObject3.optBoolean("isPlayer")) {
                            jSONObject = optJSONObject3;
                        }
                    }
                }
                if (jSONObject != null) {
                    linearLayout.addView(roadTile(optJSONObject2.optInt("round"), jSONObject, i), tileParams(linearLayout.getChildCount() > 0));
                }
            }
        }
        card.addView(linearLayout, new LinearLayout.LayoutParams(WHITE, -2));
        return card;
    }

    private View roadTile(int i, JSONObject jSONObject, int i2) {
        int i3;
        int i4;
        String str;
        int i5;
        int i6;
        boolean z = jSONObject.optInt("homeTeamId") == i2;
        String str2 = z ? "away" : "home";
        boolean optBoolean = jSONObject.optBoolean("played");
        if (optBoolean) {
            i3 = jSONObject.optInt(z ? "homeScore" : "awayScore");
        } else {
            i3 = 0;
        }
        if (optBoolean) {
            i4 = jSONObject.optInt(z ? "awayScore" : "homeScore");
        } else {
            i4 = 0;
        }
        LinearLayout linearLayout = new LinearLayout(ui());
        linearLayout.setGravity(16);
        linearLayout.setPadding(dp(6), dp(4), dp(6), dp(4));
        linearLayout.setBackground(glass(872415231, 218103807, 12, 872415231));
        linearLayout.addView(plateCrest(jSONObject.optInt(str2.concat("TeamId")), jSONObject.optString(str2.concat("Team")), 38));
        LinearLayout linearLayout2 = new LinearLayout(ui());
        linearLayout2.setOrientation(1);
        linearLayout2.setPadding(dp(6), 0, 0, 0);
        linearLayout2.addView(text(s("比赛日 ") + i, 10, MUTED, true), new LinearLayout.LayoutParams(WHITE, dp(14)));
        if (!optBoolean) {
            str = s("待赛");
            i5 = 1442840575;
            i6 = LINE;
        } else if (i3 > i4) {
            str = s("胜 ") + i3 + "-" + i4;
            i5 = -12716640;
            i6 = -15492518;
        } else if (i3 < i4) {
            str = s("负 ") + i3 + "-" + i4;
            i5 = -36990;
            i6 = -6215620;
        } else {
            str = s("平 ") + i3 + "-" + i4;
            i5 = -6641976;
            i6 = -10853242;
        }
        TextView text = text(str, 12, WHITE, true);
        text.setGravity(17);
        text.setBackground(glass(i5, i6, 10, 1728053247));
        linearLayout2.addView(text, new LinearLayout.LayoutParams(dp(66), dp(20)));
        linearLayout.addView(linearLayout2);
        return linearLayout;
    }

    private View roundStepper(JSONObject jSONObject) {
        boolean z = true;
        boolean z2 = false;
        boolean z3 = !jSONObject.optString("champion", "").isEmpty() || "CHAMPION".equals(jSONObject.optString("phase", "R16"));
        boolean optBoolean = jSONObject.optBoolean("eliminated");
        int min = Math.min(jSONObject.optInt("played"), 4);
        LinearLayout linearLayout = new LinearLayout(ui());
        linearLayout.setGravity(17);
        linearLayout.setPadding(0, dp(8), 0, 0);
        int i = 0;
        while (i < 4) {
            boolean z4 = (z3 || i < min) ? z : z2;
            boolean z5 = (z3 || optBoolean || i != min) ? z2 : z;
            boolean z6 = (optBoolean && i == min) ? z : z2;
            StringBuilder sb = new StringBuilder();
            sb.append(z4 ? "✓ " : z6 ? "✕ " : "");
            sb.append(s(ROUND_LABELS[i]));
            TextView text = text(sb.toString(), 12, (z4 || z5 || z6) ? WHITE : MUTED, z);
            text.setGravity(17);
            text.setBackground(z4 ? glass(-12716640, -15492518, 14, 1728053247) : z5 ? glass(th(-10845953, -12598662), th(BLUE, -15762875), 14, -1426063361) : z6 ? glass(-36990, -6215620, 14, 1728053247) : glass(872415231, 218103807, 14, LINE));
            if (z4) {
                text.setTextColor(-16375537);
            }
            linearLayout.addView(text, new LinearLayout.LayoutParams(dp(96), dp(28)));
            if (i < 3) {
                View view = new View(ui());
                view.setBackgroundColor(z4 ? -12716640 : 1157627903);
                linearLayout.addView(view, new LinearLayout.LayoutParams(dp(18), dp(2)));
            }
            i++;
            z = true;
            z2 = false;
        }
        return linearLayout;
    }

    private static String roundWord(String str) {
        return "R16".equals(str) ? "16强" : "QF".equals(str) ? "8强" : "SF".equals(str) ? "半决赛" : "FINAL".equals(str) ? "决赛" : str;
    }

    /* JADX INFO: Access modifiers changed from: private */
    public GradientDrawable rounded(int i, int i2) {
        GradientDrawable gradientDrawable = new GradientDrawable();
        gradientDrawable.setColor(i);
        gradientDrawable.setCornerRadius(dp(i2));
        return gradientDrawable;
    }

    private View runTile(int i, JSONObject jSONObject, int i2) {
        int i3;
        int i4;
        String str;
        int i5;
        int i6;
        boolean z = jSONObject.optInt("homeTeamId") == i2;
        String str2 = z ? "away" : "home";
        boolean optBoolean = jSONObject.optBoolean("played");
        if (optBoolean) {
            i3 = jSONObject.optInt(z ? "homeScore" : "awayScore");
        } else {
            i3 = 0;
        }
        if (optBoolean) {
            i4 = jSONObject.optInt(z ? "awayScore" : "homeScore");
        } else {
            i4 = 0;
        }
        LinearLayout linearLayout = new LinearLayout(ui());
        linearLayout.setOrientation(1);
        linearLayout.setGravity(1);
        linearLayout.setPadding(dp(6), dp(8), dp(6), dp(8));
        linearLayout.setBackground(glass(872415231, 218103807, 14, 872415231));
        TextView text = text(s("比赛日 ") + i, 11, MUTED, true);
        text.setGravity(17);
        linearLayout.addView(text, new LinearLayout.LayoutParams(WHITE, dp(16)));
        View plateCrest = plateCrest(jSONObject.optInt(str2.concat("TeamId")), jSONObject.optString(str2.concat("Team")), 40);
        LinearLayout.LayoutParams layoutParams = (LinearLayout.LayoutParams) plateCrest.getLayoutParams();
        layoutParams.topMargin = dp(4);
        layoutParams.gravity = 1;
        linearLayout.addView(plateCrest);
        TextView text2 = text(jSONObject.optString(str2.concat("Team")), 12, WHITE, false);
        text2.setGravity(17);
        linearLayout.addView(text2, new LinearLayout.LayoutParams(WHITE, dp(22)));
        if (!optBoolean) {
            str = s("待赛");
            i5 = 1442840575;
            i6 = LINE;
        } else if (i3 > i4) {
            str = s("胜 ") + i3 + "-" + i4;
            i5 = -12716640;
            i6 = -15492518;
        } else if (i3 < i4) {
            str = s("负 ") + i3 + "-" + i4;
            i5 = -36990;
            i6 = -6215620;
        } else {
            str = s("平 ") + i3 + "-" + i4;
            i5 = -6641976;
            i6 = -10853242;
        }
        TextView text3 = text(str, 12, WHITE, true);
        text3.setGravity(17);
        text3.setBackground(glass(i5, i6, 11, 1728053247));
        LinearLayout.LayoutParams layoutParams2 = new LinearLayout.LayoutParams(dp(84), dp(24));
        layoutParams2.topMargin = dp(2);
        linearLayout.addView(text3, layoutParams2);
        return linearLayout;
    }

    /* JADX INFO: Access modifiers changed from: private */
    public String s(String str) {
        String str2;
        return (this.english && (str2 = EN.get(str)) != null) ? str2 : str;
    }

    private LinearLayout sceneHeader() {
        return sceneHeader(s("小组概况"));
    }

    private LinearLayout sceneHeader(String str) {
        JSONObject jSONObject;
        LinearLayout linearLayout = new LinearLayout(ui());
        linearLayout.setGravity(16);
        linearLayout.addView(matchTimeButton(), new LinearLayout.LayoutParams(-2, dp(32)));
        linearLayout.addView(new StarBadge(ui()), badgeParams());
        TextView text = text(str, 26, YELLOW, true);
        LinearLayout.LayoutParams layoutParams = new LinearLayout.LayoutParams(-2, -2);
        layoutParams.leftMargin = dp(10);
        linearLayout.addView(text, layoutParams);
        View view = new View(ui());
        view.setBackground(vgrad(GOLD_TOP, GOLD_BOTTOM, 2));
        LinearLayout.LayoutParams layoutParams2 = new LinearLayout.LayoutParams(dp(4), dp(24));
        layoutParams2.leftMargin = dp(12);
        linearLayout.addView(view, layoutParams2);
        linearLayout.addView(new View(ui()), new LinearLayout.LayoutParams(0, 1, 1.0f));
        if (this.showKnockout && (jSONObject = this.snapshot) != null && jSONObject.optJSONObject("celebration") != null) {
            LinearLayout.LayoutParams layoutParams3 = new LinearLayout.LayoutParams(-2, dp(32));
            layoutParams3.rightMargin = dp(10);
            linearLayout.addView(celebrationReplayButton(), layoutParams3);
        }
        TextView text2 = text(s("刷新"), 13, WHITE, true);
        text2.setGravity(17);
        text2.setPadding(dp(16), 0, dp(16), 0);
        text2.setBackground(glass(1157627903, 419430399, 16, 1157627903));
        text2.setOnClickListener(new View.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.CupTournamentPanel$$ExternalSyntheticLambda4
            @Override // android.view.View.OnClickListener
            public final void onClick(View view2) {
                CupTournamentPanel.this.m41x49fab7b2(view2);
            }
        });
        linearLayout.addView(text2, new LinearLayout.LayoutParams(-2, dp(32)));
        LinearLayout.LayoutParams layoutParams4 = new LinearLayout.LayoutParams(-2, dp(32));
        layoutParams4.leftMargin = dp(10);
        linearLayout.addView(resetButton(), layoutParams4);
        TextView text3 = text("✕", 16, WHITE, true);
        text3.setGravity(17);
        text3.setBackground(glass(1157627903, 419430399, 18, 1442840575));
        text3.setOnClickListener(new View.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.CupTournamentPanel$$ExternalSyntheticLambda5
            @Override // android.view.View.OnClickListener
            public final void onClick(View view2) {
                CupTournamentPanel.this.m42x64163651(view2);
            }
        });
        LinearLayout.LayoutParams layoutParams5 = new LinearLayout.LayoutParams(dp(36), dp(36));
        layoutParams5.leftMargin = dp(10);
        linearLayout.addView(text3, layoutParams5);
        return linearLayout;
    }

    private View spaced(View view) {
        LinearLayout linearLayout = new LinearLayout(ui());
        linearLayout.setOrientation(1);
        linearLayout.setPadding(0, dp(12), 0, 0);
        linearLayout.addView(view, new LinearLayout.LayoutParams(WHITE, -2));
        return linearLayout;
    }

    private LinearLayout standingsCard(JSONArray jSONArray, String str, boolean z) {
        LinearLayout card = card();
        LinearLayout linearLayout = new LinearLayout(ui());
        linearLayout.setGravity(16);
        linearLayout.addView(text(s("小组 ") + str + s(" 积分榜"), 17, WHITE, true), new LinearLayout.LayoutParams(0, dp(32), 1.0f));
        if (this.roomyRows) {
            linearLayout.addView(legendDot(-15226782), new LinearLayout.LayoutParams(dp(10), dp(10)));
            TextView text = text(s("晋级16强淘汰赛"), 12, MUTED, false);
            LinearLayout.LayoutParams layoutParams = new LinearLayout.LayoutParams(-2, dp(32));
            layoutParams.leftMargin = dp(6);
            layoutParams.rightMargin = dp(16);
            linearLayout.addView(text, layoutParams);
            linearLayout.addView(legendDot(1728053247), new LinearLayout.LayoutParams(dp(10), dp(10)));
            TextView text2 = text(s("小组淘汰"), 12, MUTED, false);
            LinearLayout.LayoutParams layoutParams2 = new LinearLayout.LayoutParams(-2, dp(32));
            layoutParams2.leftMargin = dp(6);
            linearLayout.addView(text2, layoutParams2);
        }
        card.addView(linearLayout);
        card.addView(tableHeader());
        if (jSONArray != null) {
            for (int i = 0; i < jSONArray.length(); i++) {
                JSONObject optJSONObject = jSONArray.optJSONObject(i);
                if (optJSONObject != null) {
                    card.addView(tableRow(optJSONObject, i));
                }
            }
        }
        card.addView(legend());
        return card;
    }

    private Drawable striped(Drawable drawable, int i, int i2) {
        return drawable;
    }

    private View tableHeader() {
        LinearLayout linearLayout = new LinearLayout(ui());
        linearLayout.setGravity(16);
        linearLayout.setPadding(dp(8), 0, dp(8), 0);
        linearLayout.addView(cell("#", 34, MUTED, true, 12));
        linearLayout.addView(text(s("球队"), 12, MUTED, true), new LinearLayout.LayoutParams(0, WHITE, 1.0f));
        linearLayout.addView(cell(s("赛"), 30, MUTED, true, 12));
        if (this.landscape) {
            linearLayout.addView(cell(s("胜"), 30, MUTED, true, 12));
            linearLayout.addView(cell(s("平"), 30, MUTED, true, 12));
            linearLayout.addView(cell(s("负"), 30, MUTED, true, 12));
            linearLayout.addView(cell(s("进/失"), 58, MUTED, true, 12));
        }
        linearLayout.addView(cell(s("净"), 38, MUTED, true, 12));
        linearLayout.addView(cell(s("分"), 44, MUTED, true, 12));
        linearLayout.setLayoutParams(new LinearLayout.LayoutParams(WHITE, dp(28)));
        return linearLayout;
    }

    private View tableRow(JSONObject jSONObject, int i) {
        String valueOf;
        boolean optBoolean = jSONObject.optBoolean("isPlayer");
        LinearLayout linearLayout = new LinearLayout(ui());
        linearLayout.setGravity(16);
        linearLayout.setPadding(dp(8), 0, dp(8), 0);
        int optInt = jSONObject.optInt("rank", i + 1);
        if (optBoolean) {
            GradientDrawable glass = glass(th(-12952321, -14708907), th(BLUE_DARK, -16036566), 12, th(-1432372993, -1432360768));
            glass.setOrientation(GradientDrawable.Orientation.LEFT_RIGHT);
            linearLayout.setBackground(striped(glass, 318767103, 12));
        } else if (optInt <= 2) {
            GradientDrawable hgrad = hgrad(808510858, 137422218, 12);
            hgrad.setStroke(dp(1), 573629834);
            linearLayout.setBackground(hgrad);
        } else {
            linearLayout.setBackground(rounded(i % 2 != 0 ? 117440511 : 318767103, 12));
        }
        TextView text = text(String.valueOf(optInt), 13, optInt <= 2 ? -16375537 : WHITE, true);
        text.setGravity(17);
        text.setBackground(optInt <= 2 ? glass(-9568325, -15226782, 13, 1728053247) : glass(1728053247, LINE, 13, 872415231));
        LinearLayout.LayoutParams layoutParams = new LinearLayout.LayoutParams(dp(26), dp(26));
        layoutParams.leftMargin = dp(4);
        layoutParams.rightMargin = dp(6);
        linearLayout.addView(text, layoutParams);
        View plateCrest = plateCrest(jSONObject.optInt("teamId"), jSONObject.optString("team"), this.roomyRows ? 52 : 40);
        ((LinearLayout.LayoutParams) plateCrest.getLayoutParams()).rightMargin = dp(10);
        linearLayout.addView(plateCrest);
        TextView text2 = text(jSONObject.optString("team"), this.roomyRows ? 19 : 16, WHITE, optBoolean);
        String optString = jSONObject.isNull("region") ? "" : jSONObject.optString("region", "");
        if (!optString.isEmpty()) {
            String optString2 = jSONObject.optString("team");
            SpannableString spannableString = new SpannableString(optString2 + "  " + s(optString));
            spannableString.setSpan(new RelativeSizeSpan(0.62f), optString2.length() + 2, spannableString.length(), 0);
            spannableString.setSpan(new ForegroundColorSpan(-865972), optString2.length() + 2, spannableString.length(), 0);
            text2.setText(spannableString);
        }
        linearLayout.addView(text2, new LinearLayout.LayoutParams(0, WHITE, 1.0f));
        linearLayout.addView(cell(String.valueOf(jSONObject.optInt("played")), 30, WHITE, false, 14));
        if (this.landscape) {
            linearLayout.addView(cell(String.valueOf(jSONObject.optInt("win")), 30, WHITE, false, 14));
            linearLayout.addView(cell(String.valueOf(jSONObject.optInt("draw")), 30, WHITE, false, 14));
            linearLayout.addView(cell(String.valueOf(jSONObject.optInt("lose")), 30, WHITE, false, 14));
            linearLayout.addView(cell(jSONObject.optInt("goalsFor") + "/" + jSONObject.optInt("goalsAgainst"), 58, MUTED, false, 13));
        }
        int optInt2 = jSONObject.optInt("goalDifference");
        if (optInt2 > 0) {
            valueOf = "+" + optInt2;
        } else {
            valueOf = String.valueOf(optInt2);
        }
        linearLayout.addView(cell(valueOf, 38, optInt2 > 0 ? GREEN : optInt2 < 0 ? -34171 : MUTED, false, 14));
        TextView text3 = text(String.valueOf(jSONObject.optInt("points")), 18, YELLOW, true);
        text3.setGravity(17);
        text3.setBackground(glass(-868597150, -871032276, 10, 1157620042));
        LinearLayout.LayoutParams layoutParams2 = new LinearLayout.LayoutParams(dp(42), dp(32));
        layoutParams2.leftMargin = dp(2);
        linearLayout.addView(text3, layoutParams2);
        LinearLayout.LayoutParams layoutParams3 = this.roomyRows ? new LinearLayout.LayoutParams(WHITE, 0, 1.0f) : new LinearLayout.LayoutParams(WHITE, dp(54));
        layoutParams3.topMargin = dp(this.roomyRows ? 6 : 4);
        linearLayout.setLayoutParams(layoutParams3);
        return linearLayout;
    }

    /* JADX INFO: Access modifiers changed from: private */
    public TextView text(String str, int i, int i2, boolean z) {
        TextView textView = new TextView(ui());
        textView.setText(str);
        textView.setTextSize(i);
        textView.setTextColor(i2);
        if (z) {
            textView.setTypeface(null, 1);
        }
        textView.setGravity(16);
        textView.setSingleLine(true);
        textView.setEllipsize(TextUtils.TruncateAt.END);
        return textView;
    }

    private int th(int i, int i2) {
        return worldCup() ? i2 : i;
    }

    private LinearLayout.LayoutParams tileParams(boolean z) {
        LinearLayout.LayoutParams layoutParams = new LinearLayout.LayoutParams(0, -2, 1.0f);
        if (z) {
            layoutParams.leftMargin = dp(8);
        }
        return layoutParams;
    }

    private Context ui() {
        Context context = this.uiContext;
        return context != null ? context : this.activity;
    }

    private GradientDrawable vgrad(int i, int i2, int i3) {
        GradientDrawable gradientDrawable = new GradientDrawable();
        gradientDrawable.setColor(mixColors(i, i2));
        gradientDrawable.setCornerRadius(dp(i3));
        return gradientDrawable;
    }

    private boolean worldCup() {
        JSONObject jSONObject = this.snapshot;
        JSONObject optJSONObject = jSONObject == null ? null : jSONObject.optJSONObject("cup");
        return optJSONObject != null && "wc".equals(optJSONObject.optString("key"));
    }

    /* renamed from: lambda$celebrationReplayButton$11$org-efootballrevival-runtimeprobe-CupTournamentPanel, reason: not valid java name */
    /* synthetic */ void m23x42aa2a5d(View view) {
        this.celebrationForced = true;
        render();
    }

    /* renamed from: lambda$celebrationScene$9$org-efootballrevival-runtimeprobe-CupTournamentPanel, reason: not valid java name */
    /* synthetic */ void m24x8c1a87a7(View view) {
        closeCelebration();
    }

    /* renamed from: lambda$closeCelebration$10$org-efootballrevival-runtimeprobe-CupTournamentPanel, reason: not valid java name */
    /* synthetic */ void m25x5029a9a7(String str) {
        try {
            EmbeddedGateway.manage(this.activity, "cup_celebrated", "{\"cupId\":\"" + str + "\"}");
        } catch (Exception e) {
            Log.e("E112_CUP_UI", "celebration mark failed", e);
        }
    }

    /* renamed from: lambda$groupTab$20$org-efootballrevival-runtimeprobe-CupTournamentPanel, reason: not valid java name */
    /* synthetic */ void m26xfbb32ac(int i, View view) {
        this.selectedGroup = i;
        render();
    }

    /* renamed from: lambda$matchTimeButton$14$org-efootballrevival-runtimeprobe-CupTournamentPanel, reason: not valid java name */
    /* synthetic */ void m27x70105c3b(int i) {
        try {
            EmbeddedGateway.manage(this.activity, "cup_match_time", "{\"matchTime\":" + i + "}");
        } catch (Exception e) {
            Log.e("E112_CUP_UI", "match time save failed", e);
        }
    }

    /* renamed from: lambda$matchTimeButton$15$org-efootballrevival-runtimeprobe-CupTournamentPanel, reason: not valid java name */
    /* synthetic */ void m28x8a2bdada(int[] iArr, TextView textView, View view) {
        final int i = MATCH_MINUTES[0];
        int i2 = 0;
        while (true) {
            int[] iArr2 = MATCH_MINUTES;
            if (i2 >= iArr2.length) {
                break;
            }
            int i3 = iArr2[i2];
            if (i3 > iArr[0]) {
                i = i3;
                break;
            }
            i2++;
        }
        iArr[0] = i;
        textView.setText(s("设置") + " · " + s("比赛时长") + " " + i + s("分钟"));
        JSONObject jSONObject = this.snapshot;
        if (jSONObject != null) {
            try {
                jSONObject.put("matchTime", i);
            } catch (JSONException unused) {
            }
        }
        new Thread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.CupTournamentPanel$$ExternalSyntheticLambda20
            @Override // java.lang.Runnable
            public final void run() {
                CupTournamentPanel.this.m27x70105c3b(i);
            }
        }, "e112-cup-match-time").start();
    }

    /* renamed from: lambda$modeChip$21$org-efootballrevival-runtimeprobe-CupTournamentPanel, reason: not valid java name */
    /* synthetic */ void m29xf46fde44(boolean z, View view) {
        this.showKnockout = z;
        render();
    }

    /* renamed from: lambda$new$3$org-efootballrevival-runtimeprobe-CupTournamentPanel, reason: not valid java name */
    /* synthetic */ void m30xc06fbf29(View view) {
        refresh();
    }

    /* renamed from: lambda$new$4$org-efootballrevival-runtimeprobe-CupTournamentPanel, reason: not valid java name */
    /* synthetic */ void m31xda8b3dc8(View view) {
        close();
    }

    /* renamed from: lambda$new$5$org-efootballrevival-runtimeprobe-CupTournamentPanel, reason: not valid java name */
    /* synthetic */ void m32xf4a6bc67(DialogInterface dialogInterface) {
        this.closed = true;
    }

    /* renamed from: lambda$refresh$6$org-efootballrevival-runtimeprobe-CupTournamentPanel, reason: not valid java name */
    /* synthetic */ void m33xb3ea84eb(long j, JSONObject jSONObject) {
        if (j == this.refreshGeneration) {
            this.snapshot = jSONObject;
            this.selectedGroup = WHITE;
            this.showKnockout = this.eventId == knockoutEventId() && jSONObject.optJSONObject("knockout") != null;
            render();
            logPhase("page drawn");
        }
    }

    /* renamed from: lambda$refresh$7$org-efootballrevival-runtimeprobe-CupTournamentPanel, reason: not valid java name */
    /* synthetic */ void m34xce06038a(long j) {
        if (j == this.refreshGeneration) {
            renderError();
        }
    }

    /* JADX WARN: Removed duplicated region for block: B:6:0x001a A[Catch: Exception -> 0x004f, TryCatch #0 {Exception -> 0x004f, blocks: (B:6:0x001a, B:7:0x003f, B:15:0x0012, B:12:0x0006), top: B:2:0x0004, inners: #1 }] */
    /* renamed from: lambda$refresh$8$org-efootballrevival-runtimeprobe-CupTournamentPanel, reason: not valid java name */
    /*
        Code decompiled incorrectly, please refer to instructions dump.
        To view partially-correct add '--show-bad-code' argument
    */
    /* synthetic */ void m35xe8218229(java.util.concurrent.FutureTask r6, final long r7) {
        /*
            r5 = this;
            java.lang.String r0 = "{\"eventId\":"
            java.lang.String r1 = "E112_CUP_UI"
            if (r6 == 0) goto L17
            java.util.concurrent.TimeUnit r2 = java.util.concurrent.TimeUnit.SECONDS     // Catch: java.lang.Exception -> L11
            r3 = 8
            java.lang.Object r6 = r6.get(r3, r2)     // Catch: java.lang.Exception -> L11
            org.json.JSONObject r6 = (org.json.JSONObject) r6     // Catch: java.lang.Exception -> L11
            goto L18
        L11:
            r6 = move-exception
            java.lang.String r2 = "prefetch unavailable, fetching again"
            android.util.Log.w(r1, r2, r6)     // Catch: java.lang.Exception -> L4f
        L17:
            r6 = 0
        L18:
            if (r6 != 0) goto L3f
            android.app.Activity r6 = r5.activity     // Catch: java.lang.Exception -> L4f
            loadCrestPack(r6)     // Catch: java.lang.Exception -> L4f
            org.json.JSONObject r6 = new org.json.JSONObject     // Catch: java.lang.Exception -> L4f
            android.app.Activity r2 = r5.activity     // Catch: java.lang.Exception -> L4f
            java.lang.String r3 = "ucl_ui_snapshot"
            java.lang.StringBuilder r4 = new java.lang.StringBuilder     // Catch: java.lang.Exception -> L4f
            r4.<init>(r0)     // Catch: java.lang.Exception -> L4f
            int r0 = r5.eventId     // Catch: java.lang.Exception -> L4f
            r4.append(r0)     // Catch: java.lang.Exception -> L4f
            java.lang.String r0 = "}"
            r4.append(r0)     // Catch: java.lang.Exception -> L4f
            java.lang.String r0 = r4.toString()     // Catch: java.lang.Exception -> L4f
            java.lang.String r0 = org.efootballrevival.runtimeprobe.EmbeddedGateway.manage(r2, r3, r0)     // Catch: java.lang.Exception -> L4f
            r6.<init>(r0)     // Catch: java.lang.Exception -> L4f
        L3f:
            java.lang.String r0 = "snapshot ready"
            logPhase(r0)     // Catch: java.lang.Exception -> L4f
            android.os.Handler r0 = org.efootballrevival.runtimeprobe.CupTournamentPanel.MAIN     // Catch: java.lang.Exception -> L4f
            org.efootballrevival.runtimeprobe.CupTournamentPanel$$ExternalSyntheticLambda17 r2 = new org.efootballrevival.runtimeprobe.CupTournamentPanel$$ExternalSyntheticLambda17     // Catch: java.lang.Exception -> L4f
            r2.<init>()     // Catch: java.lang.Exception -> L4f
            r0.post(r2)     // Catch: java.lang.Exception -> L4f
            goto L5f
        L4f:
            r6 = move-exception
            java.lang.String r0 = "snapshot failed"
            android.util.Log.e(r1, r0, r6)
            android.os.Handler r6 = org.efootballrevival.runtimeprobe.CupTournamentPanel.MAIN
            org.efootballrevival.runtimeprobe.CupTournamentPanel$$ExternalSyntheticLambda18 r0 = new org.efootballrevival.runtimeprobe.CupTournamentPanel$$ExternalSyntheticLambda18
            r0.<init>()
            r6.post(r0)
        L5f:
            return
        */
        throw new UnsupportedOperationException("Method not decompiled: org.efootballrevival.runtimeprobe.CupTournamentPanel.m35xe8218229(java.util.concurrent.FutureTask, long):void");
    }

    /* renamed from: lambda$renderError$22$org-efootballrevival-runtimeprobe-CupTournamentPanel, reason: not valid java name */
    /* synthetic */ void m36xcdc8dcc(View view) {
        refresh();
    }

    /* renamed from: lambda$resetButton$16$org-efootballrevival-runtimeprobe-CupTournamentPanel, reason: not valid java name */
    /* synthetic */ void m37x55f98556(long j, TextView textView) {
        if (this.resetArmedAt == j) {
            this.resetArmedAt = 0L;
            textView.setText(s("重置赛事"));
            textView.setBackground(glass(1157627903, 419430399, 16, 1157627903));
        }
    }

    /* renamed from: lambda$resetButton$17$org-efootballrevival-runtimeprobe-CupTournamentPanel, reason: not valid java name */
    /* synthetic */ void m38x701503f5(final TextView textView, View view) {
        final long elapsedRealtime = SystemClock.elapsedRealtime();
        long j = this.resetArmedAt;
        if (j == 0 || elapsedRealtime - j >= 3500) {
            this.resetArmedAt = elapsedRealtime;
            textView.setText(s("再点一次确认"));
            textView.setBackground(glass(-2079398, -7399888, 16, -1426063361));
            MAIN.postDelayed(new Runnable() { // from class: org.efootballrevival.runtimeprobe.CupTournamentPanel$$ExternalSyntheticLambda24
                @Override // java.lang.Runnable
                public final void run() {
                    CupTournamentPanel.this.m37x55f98556(elapsedRealtime, textView);
                }
            }, 3500L);
            return;
        }
        this.resetArmedAt = 0L;
        textView.setText(s("重置赛事"));
        textView.setBackground(glass(1157627903, 419430399, 16, 1157627903));
        resetCup();
    }

    /* renamed from: lambda$resetCup$18$org-efootballrevival-runtimeprobe-CupTournamentPanel, reason: not valid java name */
    /* synthetic */ void m39x7d5edd3c() {
        this.snapshot = null;
        this.showKnockout = false;
        this.selectedGroup = WHITE;
        refresh();
    }

    /* renamed from: lambda$resetCup$19$org-efootballrevival-runtimeprobe-CupTournamentPanel, reason: not valid java name */
    /* synthetic */ void m40x977a5bdb(int i) {
        try {
            EmbeddedGateway.manage(this.activity, "cup_reset", "{\"eventId\":" + i + "}");
        } catch (Exception e) {
            Log.e("E112_CUP_UI", "cup reset failed", e);
        }
        MAIN.post(new Runnable() { // from class: org.efootballrevival.runtimeprobe.CupTournamentPanel$$ExternalSyntheticLambda19
            @Override // java.lang.Runnable
            public final void run() {
                CupTournamentPanel.this.m39x7d5edd3c();
            }
        });
    }

    /* renamed from: lambda$sceneHeader$12$org-efootballrevival-runtimeprobe-CupTournamentPanel, reason: not valid java name */
    /* synthetic */ void m41x49fab7b2(View view) {
        refresh();
    }

    /* renamed from: lambda$sceneHeader$13$org-efootballrevival-runtimeprobe-CupTournamentPanel, reason: not valid java name */
    /* synthetic */ void m42x64163651(View view) {
        closeAnimated();
    }
}
