package org.efootballrevival.runtimeprobe;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PorterDuff;
import android.graphics.PorterDuffXfermode;
import android.graphics.RadialGradient;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.os.SystemClock;
import android.view.View;
import java.io.InputStream;
import java.util.Random;
import org.json.JSONArray;
import org.json.JSONObject;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
public final class CupCelebration extends View {
    private static final float SKETCH_H = 410.0f;
    private static final float SKETCH_W = 900.0f;
    public static volatile long startMs = SystemClock.elapsedRealtime();
    private static Bitmap trophyUcl;
    private static Bitmap trophyWorld;
    private final int championId;
    private final String championName;
    private final int draws;
    private final boolean english;
    private final int goalsAgainst;
    private final int goalsFor;
    private final int gold;
    private final int goldHi;
    private final String[] label;
    private final int line;
    private final int muted;
    private final String[] note;
    private final String[] opponent;
    private final int[] opponentId;
    private final Paint paint;
    private final Path path;
    private final int played;
    private final RectF rect;
    private final String[] result;
    private final int rows;
    private final String[] score;
    private final String[] section;
    private final float[][] specks;
    private final Paint text;
    private final String title;
    private final Bitmap trophy;
    private final int wins;
    private final boolean worldCup;

    public CupCelebration(Context context, JSONObject jSONObject, boolean z, boolean z2, String str) {
        super(context);
        this.paint = new Paint(3);
        this.text = new Paint(1);
        this.path = new Path();
        this.rect = new RectF();
        this.worldCup = z;
        this.english = z2;
        this.title = str;
        this.gold = z ? -2509734 : -6309633;
        this.goldHi = z ? -597087 : -1905665;
        this.muted = z ? -1544756019 : -1495867137;
        this.line = z ? 953791578 : 1033877759;
        this.championName = jSONObject.optString("championName", "");
        this.championId = jSONObject.optInt("championId");
        this.played = jSONObject.optInt("played");
        this.wins = jSONObject.optInt("win");
        this.draws = jSONObject.optInt("draw");
        this.goalsFor = jSONObject.optInt("goalsFor");
        this.goalsAgainst = jSONObject.optInt("goalsAgainst");
        JSONArray optJSONArray = jSONObject.optJSONArray("rows");
        int length = optJSONArray == null ? 0 : optJSONArray.length();
        this.rows = length;
        this.section = new String[length];
        this.label = new String[length];
        this.opponent = new String[length];
        this.opponentId = new int[length];
        this.score = new String[length];
        this.result = new String[length];
        this.note = new String[length];
        for (int i = 0; i < this.rows; i++) {
            JSONObject optJSONObject = optJSONArray.optJSONObject(i);
            this.section[i] = optJSONObject.optString("section");
            this.label[i] = optJSONObject.optString("label");
            this.opponent[i] = optJSONObject.optString("opponent");
            this.opponentId[i] = optJSONObject.optInt("opponentId");
            this.score[i] = optJSONObject.optInt("goalsFor") + " – " + optJSONObject.optInt("goalsAgainst");
            this.result[i] = optJSONObject.optString("result", "W");
            this.note[i] = optJSONObject.optString("note");
        }
        this.trophy = trophyFor(context, z);
        Random random = new Random(20261104L);
        this.specks = new float[46][];
        int i2 = 0;
        while (true) {
            float[][] fArr = this.specks;
            if (i2 >= fArr.length) {
                return;
            }
            fArr[i2] = new float[]{(random.nextFloat() * 250.0f) + 70.0f, (random.nextFloat() * 320.0f) + 60.0f, (random.nextFloat() * 1.4f) + 0.4f, (random.nextFloat() * 0.18f) + 0.05f, (random.nextFloat() - 0.5f) * 0.12f, random.nextFloat() * 6.28f, (random.nextFloat() * 0.02f) + 0.008f};
            i2++;
        }
    }

    private int alpha(int i, float f) {
        return (i & 16777215) | (Math.round(((i >>> 24) & 255) * clamp01(f)) << 24);
    }

    private static float clamp01(float f) {
        float f2 = 0.0f;
        if (f >= 0.0f) {
            f2 = 1.0f;
            if (f <= 1.0f) {
                return f;
            }
        }
        return f2;
    }

    private void drawBackdrop(Canvas canvas, float f, float f2, float f3, float f4, float f5) {
        this.paint.setShader(new RadialGradient(f4 + (216.0f * f3), f2 * 0.5f, Math.max(f, f2) * 0.78f, this.worldCup ? new int[]{-15775188, -16307688, -16576759} : new int[]{-14992728, -16115102, -16578784}, new float[]{0.0f, 0.45f, 1.0f}, Shader.TileMode.CLAMP));
        canvas.drawRect(0.0f, 0.0f, f, f2, this.paint);
        this.paint.setShader(null);
        float easeOut = easeOut(ramp(f5, 0.3f, 2.0f));
        if (easeOut > 0.0f) {
            float f6 = f2 * 0.9f;
            this.paint.setShader(new LinearGradient(0.0f, 0.0f, 0.0f, f6, alpha(-4950, easeOut * 0.15f), 16772266, Shader.TileMode.CLAMP));
            this.path.reset();
            float f7 = f4 + (f3 * 175.0f);
            float f8 = 22.0f * f3;
            this.path.moveTo(f7 - f8, 0.0f);
            this.path.lineTo(f8 + f7, 0.0f);
            float f9 = 150.0f * f3;
            this.path.lineTo(f7 + f9, f6);
            this.path.lineTo(f7 - f9, f6);
            this.path.close();
            canvas.drawPath(this.path, this.paint);
            this.paint.setShader(null);
        }
        float easeOut2 = easeOut(ramp(f5, 0.4f, 2.0f));
        if (easeOut2 > 0.0f) {
            float f10 = f4 + (f3 * 175.0f);
            float f11 = 170.0f * f3;
            float f12 = 130.0f * f3;
            this.paint.setShader(new RadialGradient(f10, f11, f12, alpha(this.goldHi, easeOut2 * 0.34f), 16777215, Shader.TileMode.CLAMP));
            canvas.drawCircle(f10, f11, f12, this.paint);
            this.paint.setShader(null);
        }
        this.paint.setShader(new RadialGradient(f / 2.0f, f2 / 2.0f, Math.max(f, f2) * 0.62f, new int[]{0, 0, -1946157056}, new float[]{0.0f, 0.55f, 1.0f}, Shader.TileMode.CLAMP));
        canvas.drawRect(0.0f, 0.0f, f, f2, this.paint);
        this.paint.setShader(null);
    }

    private void drawLeft(Canvas canvas, float f, float f2, float f3) {
        float f4 = f2 + (175.0f * f);
        float ramp = ramp(f3, 0.3f, 2.0f);
        float ramp2 = ramp(f3, 0.3f, 1.6f);
        float f5 = 214.0f * f;
        float easeOut = (f * 26.0f) + ((1.0f - easeOut(ramp)) * 26.0f * f);
        if (this.trophy != null && ramp2 > 0.0f) {
            float width = ((r2.getWidth() * f5) / this.trophy.getHeight()) / 2.0f;
            float f6 = f4 - width;
            float f7 = width + f4;
            float f8 = f5 + easeOut;
            this.rect.set(f6, easeOut, f7, f8);
            float f9 = f8 + (60.0f * f);
            int saveLayer = canvas.saveLayer(f6, f8, f7, f9, null);
            canvas.save();
            canvas.scale(1.0f, -1.0f, f4, f8);
            float f10 = ramp2 * 255.0f;
            this.paint.setAlpha(Math.round(f10));
            canvas.drawBitmap(this.trophy, (Rect) null, this.rect, this.paint);
            canvas.restore();
            Paint paint = new Paint();
            paint.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.DST_IN));
            paint.setShader(new LinearGradient(0.0f, f8, 0.0f, f9, 1224736767, 16777215, Shader.TileMode.CLAMP));
            canvas.drawRect(f6, f8, f7, f9, paint);
            canvas.restoreToCount(saveLayer);
            this.paint.setAlpha(Math.round(f10));
            canvas.drawBitmap(this.trophy, (Rect) null, this.rect, this.paint);
            this.paint.setAlpha(255);
        }
        float ramp3 = ramp(f3, 1.2f, 1.2f);
        this.text.setTypeface(Typeface.DEFAULT_BOLD);
        this.text.setTextAlign(Paint.Align.CENTER);
        this.text.setLetterSpacing(0.5f);
        this.text.setTextSize(12.0f * f);
        this.text.setColor(alpha(this.gold, ramp3));
        canvas.drawText("CHAMPIONS", (3.0f * f) + f4, 276.0f * f, this.text);
        this.text.setLetterSpacing(0.0f);
        float ramp4 = ramp(f3, 1.5f, 1.2f);
        this.text.setTypeface(Typeface.create(Typeface.SERIF, 1));
        this.text.setTextSize(32.0f * f);
        this.text.setColor(alpha(this.goldHi, ramp4));
        float measureText = this.text.measureText(this.championName);
        float f11 = 30.0f * f;
        int i = this.championId;
        Bitmap crestBitmap = i > 0 ? CupTournamentPanel.crestBitmap(i) : null;
        float f12 = f4 - ((measureText + (crestBitmap != null ? (f * 10.0f) + f11 : 0.0f)) / 2.0f);
        if (crestBitmap != null) {
            float f13 = f * 296.0f;
            this.rect.set(f12, f13, f12 + f11, f13 + f11);
            this.paint.setAlpha(Math.round(ramp4 * 255.0f));
            canvas.drawBitmap(crestBitmap, (Rect) null, this.rect, this.paint);
            this.paint.setAlpha(255);
            f12 += f11 + (f * 10.0f);
        }
        this.text.setTextAlign(Paint.Align.LEFT);
        canvas.drawText(this.championName, f12, 320.0f * f, this.text);
        float easeOut2 = easeOut(ramp(f3, 1.7f, 1.2f));
        if (easeOut2 > 0.0f) {
            Paint paint2 = this.paint;
            float f14 = 75.0f * f;
            int i2 = this.gold;
            paint2.setShader(new LinearGradient(f4 - f14, 0.0f, f4 + f14, 0.0f, new int[]{i2 & 16777215, i2, 16777215 & i2}, (float[]) null, Shader.TileMode.CLAMP));
            float f15 = f14 * easeOut2;
            canvas.drawRect(f4 - f15, f * 332.0f, f15 + f4, 0.5f + (333.0f * f), this.paint);
            this.paint.setShader(null);
        }
        float ramp5 = ramp(f3, 2.0f, 1.2f);
        String[] strArr = {String.valueOf(this.played), String.valueOf(this.wins), String.valueOf(this.draws), String.valueOf(this.goalsFor)};
        String[] strArr2 = this.english ? new String[]{"PLAYED", "WON", "DRAWN", "GOALS"} : new String[]{"场次", "胜", "平", "进球"};
        float[] fArr = {-66.0f, -22.0f, 22.0f, 66.0f};
        this.text.setTextAlign(Paint.Align.CENTER);
        for (int i3 = 0; i3 < 4; i3++) {
            this.text.setTypeface(Typeface.DEFAULT_BOLD);
            this.text.setTextSize(22.0f * f);
            this.text.setColor(alpha(-1, ramp5));
            canvas.drawText(strArr[i3], (fArr[i3] * f) + f4, 360.0f * f, this.text);
            this.text.setTextSize(11.0f * f);
            this.text.setLetterSpacing(this.english ? 0.12f : 0.2f);
            this.text.setColor(alpha(this.muted, ramp5));
            canvas.drawText(strArr2[i3], (fArr[i3] * f) + f4, 378.0f * f, this.text);
            this.text.setLetterSpacing(0.0f);
        }
    }

    private void drawRight(Canvas canvas, float f, float f2, float f3) {
        int i;
        float f4;
        int i2;
        boolean[] zArr;
        float[] fArr;
        float[] fArr2;
        float f5;
        float f6 = f3;
        this.text.setTextAlign(Paint.Align.LEFT);
        this.text.setTypeface(Typeface.DEFAULT_BOLD);
        this.text.setLetterSpacing(0.3f);
        float f7 = f * 12.0f;
        this.text.setTextSize(f7);
        this.text.setColor(this.gold);
        float f8 = f2 + (372.0f * f);
        float f9 = 54.0f * f;
        canvas.drawText("THE ROAD", f8, f9, this.text);
        float measureText = this.text.measureText("THE ROAD") + f7;
        this.text.setLetterSpacing(0.0f);
        this.text.setTextSize(f * 13.0f);
        this.text.setColor(this.muted);
        canvas.drawText(this.title, measureText + f8, f9, this.text);
        this.paint.setColor(this.line);
        float f10 = f * 62.0f;
        float f11 = f2 + (f * 870.0f);
        float f12 = f * 0.5f;
        canvas.drawRect(f8, f10, f11, f10 + Math.max(1.0f, f12), this.paint);
        int i3 = this.rows;
        float[] fArr3 = new float[i3];
        float[] fArr4 = new float[i3];
        boolean[] zArr2 = new boolean[i3];
        String str = "";
        int i4 = 0;
        float f13 = 62.0f;
        while (true) {
            i = this.rows;
            if (i4 >= i) {
                break;
            }
            if (!this.section[i4].equals(str)) {
                zArr2[i4] = true;
                fArr4[i4] = f13 + 17.0f;
                f13 += 24.0f;
                str = this.section[i4];
            }
            float f14 = i4 == this.rows - 1 ? 52.0f : 39.0f;
            fArr3[i4] = f13 + (f14 / 2.0f);
            f13 += f14;
            i4++;
        }
        float f15 = f2 + (379.0f * f);
        if (i > 0) {
            this.paint.setColor(this.line);
            float f16 = f15 - f;
            float f17 = f15 + f;
            f4 = f15;
            i2 = 0;
            zArr = zArr2;
            fArr = fArr4;
            fArr2 = fArr3;
            canvas.drawRect(f16, (fArr3[0] - 14.0f) * f, f17, fArr3[this.rows - 1] * f, this.paint);
            float f18 = fArr2[0];
            float f19 = f18 - 6.0f;
            float f20 = f18 - 6.0f;
            for (int i5 = 0; i5 < this.rows; i5++) {
                f19 = Math.max(f19, f20 + ((fArr2[i5] - f20) * ramp(f6, (i5 * 0.42f) + 1.4f, 0.5f)));
                f20 = fArr2[i5];
            }
            if (f6 >= 1.4f) {
                float f21 = f19 * f;
                this.paint.setShader(new LinearGradient(0.0f, (fArr2[0] - 6.0f) * f, 0.0f, f21, this.gold, this.goldHi, Shader.TileMode.CLAMP));
                canvas.drawRect(f16, (fArr2[0] - 6.0f) * f, f17, f21, this.paint);
                this.paint.setShader(null);
            }
        } else {
            f4 = f15;
            i2 = 0;
            zArr = zArr2;
            fArr = fArr4;
            fArr2 = fArr3;
        }
        int i6 = i2;
        while (i6 < this.rows) {
            float ramp = ramp(f6, (i6 * 0.42f) + 1.4f, 0.7f);
            float easeOut = easeOut(ramp);
            if (zArr[i6]) {
                this.text.setTypeface(Typeface.DEFAULT_BOLD);
                this.text.setTextSize(f * 10.5f);
                this.text.setLetterSpacing(0.34f);
                this.text.setColor(alpha(this.gold, 0.9f * easeOut));
                canvas.drawText("group".equals(this.section[i6]) ? this.english ? "GROUP STAGE" : "GROUP STAGE · 小组赛" : this.english ? "KNOCKOUT" : "KNOCKOUT · 淘汰赛", f2 + (398.0f * f), fArr[i6] * f, this.text);
                this.text.setLetterSpacing(0.0f);
            }
            int i7 = i6 == this.rows - 1 ? 1 : i2;
            float f22 = (fArr2[i6] + ((1.0f - easeOut) * 10.0f)) * f;
            this.paint.setColor(alpha(this.line, easeOut));
            float f23 = (fArr2[i6] + (i7 != 0 ? 26.0f : 19.5f)) * f;
            float f24 = f2 + (398.0f * f);
            canvas.drawRect(f24, f23, f11, f23 + Math.max(1.0f, f12), this.paint);
            float f25 = (i7 == 0 ? 6.0f : 10.0f) * f;
            float f26 = fArr2[i6] * f;
            boolean z = ramp > 0.05f;
            this.paint.setColor(z ? i7 != 0 ? this.goldHi : this.gold : -16051664);
            float f27 = f4;
            canvas.drawCircle(f27, f26, f25, this.paint);
            if (z) {
                this.paint.setColor(alpha(this.gold, 0.25f));
                canvas.drawCircle(f27, f26, 1.7f * f25, this.paint);
                this.paint.setColor(i7 != 0 ? this.goldHi : this.gold);
                canvas.drawCircle(f27, f26, f25, this.paint);
            } else {
                this.paint.setStyle(Paint.Style.STROKE);
                this.paint.setStrokeWidth(f * 2.0f);
                this.paint.setColor(this.gold);
                canvas.drawCircle(f27, f26, f25 - f, this.paint);
                this.paint.setStyle(Paint.Style.FILL);
            }
            if (i7 != 0 && z) {
                this.text.setTextAlign(Paint.Align.CENTER);
                this.text.setTypeface(Typeface.DEFAULT_BOLD);
                this.text.setTextSize(11.0f * f);
                this.text.setColor(-14016000);
                canvas.drawText("★", f27, f26 + (f * 4.0f), this.text);
                this.text.setTextAlign(Paint.Align.LEFT);
            }
            this.text.setTextAlign(Paint.Align.LEFT);
            this.text.setTypeface(Typeface.DEFAULT_BOLD);
            this.text.setLetterSpacing(0.1f);
            this.text.setTextSize(f7);
            this.text.setColor(alpha(this.muted, easeOut));
            float f28 = (4.0f * f) + f22;
            canvas.drawText(localLabel(this.label[i6]), f24, f28, this.text);
            this.text.setLetterSpacing(0.0f);
            float f29 = (i7 != 0 ? 30.0f : 26.0f) * f;
            float f30 = f2 + (482.0f * f);
            int i8 = this.opponentId[i6];
            Bitmap crestBitmap = i8 > 0 ? CupTournamentPanel.crestBitmap(i8) : null;
            if (crestBitmap != null) {
                float f31 = f29 / 2.0f;
                this.rect.set(f30, f22 - f31, f30 + f29, f31 + f22);
                this.paint.setAlpha(Math.round(255.0f * easeOut));
                canvas.drawBitmap(crestBitmap, (Rect) null, this.rect, this.paint);
                this.paint.setAlpha(255);
            }
            this.text.setTypeface(Typeface.DEFAULT_BOLD);
            this.text.setFakeBoldText(true);
            this.text.setTextSize((i7 != 0 ? 19.0f : 16.0f) * f);
            this.text.setColor(alpha(i7 != 0 ? this.goldHi : -593438, easeOut));
            float f32 = f30 + f29 + f7;
            canvas.drawText(this.opponent[i6], f32, (f * 6.0f) + f22, this.text);
            float measureText2 = f32 + this.text.measureText(this.opponent[i6]);
            this.text.setFakeBoldText(false);
            if (this.note[i6].isEmpty()) {
                f5 = f27;
            } else {
                String localNote = localNote(this.note[i6]);
                this.text.setTextSize(f * 10.5f);
                this.text.setLetterSpacing(0.08f);
                float f33 = measureText2 + f7;
                float f34 = 9.0f * f;
                f5 = f27;
                this.rect.set(f33, f22 - f34, this.text.measureText(localNote) + (f * 16.0f) + f33, f22 + f34);
                this.paint.setStyle(Paint.Style.STROKE);
                this.paint.setStrokeWidth(Math.max(1.0f, f));
                this.paint.setColor(alpha(this.line, easeOut * 2.0f));
                canvas.drawRoundRect(this.rect, f34, f34, this.paint);
                this.paint.setStyle(Paint.Style.FILL);
                this.text.setColor(alpha(this.gold, easeOut));
                canvas.drawText(localNote, this.rect.left + (8.0f * f), f28, this.text);
                this.text.setLetterSpacing(0.0f);
            }
            float f35 = (i7 != 0 ? 15.0f : 12.0f) * f;
            float f36 = f2 + ((870.0f - (f35 / f)) * f);
            int i9 = "W".equals(this.result[i6]) ? this.gold : "D".equals(this.result[i6]) ? this.muted : -2079398;
            if (i7 != 0) {
                this.paint.setColor(alpha(this.gold, easeOut));
                canvas.drawCircle(f36, f22, f35, this.paint);
            } else {
                this.paint.setStyle(Paint.Style.STROKE);
                this.paint.setStrokeWidth(1.5f * f);
                this.paint.setColor(alpha(i9, easeOut));
                canvas.drawCircle(f36, f22, f35 - (0.75f * f), this.paint);
                this.paint.setStyle(Paint.Style.FILL);
            }
            this.text.setTextAlign(Paint.Align.CENTER);
            this.text.setTextSize((i7 != 0 ? 13.0f : 12.0f) * f);
            this.text.setTypeface(Typeface.DEFAULT_BOLD);
            Paint paint = this.text;
            if (i7 != 0) {
                i9 = -15067904;
            }
            paint.setColor(alpha(i9, easeOut));
            canvas.drawText(this.result[i6], f36, (4.3f * f) + f22, this.text);
            this.text.setTextAlign(Paint.Align.RIGHT);
            this.text.setTextSize((i7 != 0 ? 23.0f : 19.0f) * f);
            this.text.setColor(alpha(i7 != 0 ? this.goldHi : -1, easeOut));
            canvas.drawText(this.score[i6], (f36 - f35) - f7, (7.0f * f) + f22, this.text);
            this.text.setTextAlign(Paint.Align.LEFT);
            i6++;
            f6 = f3;
            f4 = f5;
            i2 = 0;
        }
    }

    private void drawSpecks(Canvas canvas, float f, float f2, float f3) {
        int i = this.worldCup ? -597087 : -3877121;
        for (float[] fArr : this.specks) {
            float f4 = (((((fArr[1] - 60.0f) - ((fArr[3] * f3) * 60.0f)) % 330.0f) + 330.0f) % 330.0f) + 60.0f;
            float f5 = fArr[0] + (fArr[4] * f3 * 60.0f);
            this.paint.setColor(alpha(i, (Math.abs((float) Math.sin(fArr[5] + (fArr[6] * f3 * 60.0f))) * 0.55f) + 0.25f));
            canvas.drawCircle((f5 * f) + f2, f4 * f, fArr[2] * f, this.paint);
        }
    }

    private static float easeOut(float f) {
        float clamp01 = 1.0f - clamp01(f);
        return 1.0f - ((clamp01 * clamp01) * clamp01);
    }

    private String localLabel(String str) {
        if (!this.english) {
            return str;
        }
        str.hashCode();
        switch (str) {
            case "八强":
                return "QUARTER-FINAL";
            case "决赛":
                return "FINAL";
            case "十六强":
                return "ROUND OF 16";
            case "半决赛":
                return "SEMI-FINAL";
            default:
                String replaceAll = str.replaceAll("[^0-9]", "");
                if (replaceAll.isEmpty()) {
                    return str;
                }
                return "MATCHDAY " + replaceAll;
        }
    }

    private String localNote(String str) {
        return !this.english ? str : str.replace("点球", "PENS").replace("加时", "AET");
    }

    private static float ramp(float f, float f2, float f3) {
        return clamp01((f - f2) / f3);
    }

    public static void restart() {
        startMs = SystemClock.elapsedRealtime();
    }

    private static synchronized Bitmap trophyFor(Context context, boolean z) {
        synchronized (CupCelebration.class) {
            Bitmap bitmap = z ? trophyWorld : trophyUcl;
            if (bitmap != null) {
                return bitmap;
            }
            try {
                InputStream open = context.getAssets().open("cup-trophy/".concat(z ? "wc.png" : "ucl.png"));
                try {
                    Bitmap decodeStream = BitmapFactory.decodeStream(open);
                    if (z) {
                        trophyWorld = decodeStream;
                    } else {
                        trophyUcl = decodeStream;
                    }
                    if (open != null) {
                        open.close();
                    }
                    return decodeStream;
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
            } catch (Exception unused) {
                return null;
            }
        }
    }

    @Override // android.view.View
    protected void onDraw(Canvas canvas) {
        float width = getWidth();
        float height = getHeight();
        if (width <= 0.0f || height <= 0.0f) {
            return;
        }
        float elapsedRealtime = (SystemClock.elapsedRealtime() - startMs) / 1000.0f;
        float f = height / SKETCH_H;
        float f2 = (width - (SKETCH_W * f)) / 2.0f;
        drawBackdrop(canvas, width, height, f, f2, elapsedRealtime);
        drawSpecks(canvas, f, f2, elapsedRealtime);
        drawLeft(canvas, f, f2, elapsedRealtime);
        drawRight(canvas, f, f2, elapsedRealtime);
        postInvalidateOnAnimation();
    }
}
