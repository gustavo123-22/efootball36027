package org.efootballrevival.runtimeprobe;

import java.util.ArrayList;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
public final class EditorForm {
    public static final int DEFAULT_LEVEL_CAP = 50;

    private EditorForm() {
    }

    public static int abilityColor(int i) {
        if (i < 70) {
            return -2606277;
        }
        if (i < 80) {
            return -1861109;
        }
        if (i < 90) {
            return -5907848;
        }
        return i < 100 ? -12202277 : -5671184;
    }

    public static int allocationMaximum(int i, int i2, int i3) {
        if (i < 0 || i > 1000 || i2 < 0 || i3 < 0) {
            throw new IllegalArgumentException("培养刻度格式异常");
        }
        int min = Math.min(1000, i3);
        int i4 = 0;
        while (i4 < min) {
            int i5 = i4 + 1;
            if (careerCost(i5) > i2) {
                break;
            }
            i4 = i5;
        }
        return Math.max(i, i4);
    }

    public static int allocationTarget(int i, int i2, int i3) {
        if (i < 0 || i > 1000 || i3 < 0) {
            throw new IllegalArgumentException("培养草稿格式异常");
        }
        int max = Math.max(0, Math.min(1000, i2));
        if (max <= i) {
            return max;
        }
        int careerCost = careerCost(i) + i3;
        while (max > i && careerCost(max) > careerCost) {
            max--;
        }
        return max;
    }

    public static int aptitudeIndexForPosition(int i) {
        if (i < 0 || i > 12) {
            throw new IllegalArgumentException("主位置超出范围");
        }
        return new int[]{12, 9, 10, 11, 5, 6, 7, 8, 4, 2, 3, 1, 0}[i];
    }

    public static String boosterPreset(int i) {
        if (i < 0 || i > 3) {
            throw new IllegalArgumentException("增能选择已变化");
        }
        return new String[]{null, "epic", "epic101", "none"}[i];
    }

    public static int careerCost(int i) {
        if (i < 0 || i > 1000) {
            throw new IllegalArgumentException("培养次数超出范围");
        }
        int i2 = i / 4;
        int i3 = i2 * 2;
        int i4 = i2 + 1;
        return (i3 * i4) + ((i % 4) * i4);
    }

    public static int developmentAbility(int i, int i2, int i3) {
        if (i < 0 || i > 127 || i2 < 0 || i2 > 127 || i3 < 0) {
            throw new IllegalArgumentException("培养能力格式异常");
        }
        return Math.min(Math.max(105, Math.max(i, i2)), i + i3);
    }

    public static int levelLimit(String str, int i) {
        return levelLimit(str, i, 50, i);
    }

    public static int levelLimit(String str, int i, int i2) {
        return levelLimit(str, i, i2, i);
    }

    public static int levelLimit(String str, int i, int i2, int i3) {
        String trim = str.trim();
        if (!trim.matches("[0-9]{1,4}")) {
            throw new IllegalArgumentException("等级上限请输入整数");
        }
        int parseInt = Integer.parseInt(trim);
        if (i2 < 1 || i < 1 || i3 < i) {
            throw new IllegalArgumentException("等级上限类型异常");
        }
        int max = Math.max(i2, i3);
        if (parseInt < i || parseInt > max) {
            throw new IllegalArgumentException("等级上限范围为 " + i + "～" + max);
        }
        if (parseInt <= i2 || parseInt == i3) {
            return parseInt;
        }
        throw new IllegalArgumentException("该卡类型等级上限为 " + i2 + " 级");
    }

    public static int nextAptitude(int i, boolean z) {
        if (i < 0 || i > 2) {
            throw new IllegalArgumentException("熟练状态超出范围");
        }
        if (z) {
            return 2;
        }
        return (i + 1) % 3;
    }

    public static int nextLevel(int i, int i2) {
        if (i < 1 || i > i2 || i2 > 1000) {
            throw new IllegalArgumentException("等级格式异常");
        }
        return Math.min(i2, i + 1);
    }

    public static int number(String str, int i, int i2, String str2) {
        String trim = str.trim();
        if (!trim.matches("[0-9]{1,3}")) {
            throw new IllegalArgumentException(str2 + "请输入整数");
        }
        int parseInt = Integer.parseInt(trim);
        if (parseInt >= i && parseInt <= i2) {
            return parseInt;
        }
        throw new IllegalArgumentException(str2 + "范围为 " + i + "～" + i2);
    }

    public static int remaining(int i, int i2, int i3, int i4, int[] iArr) {
        if (i < 0 || i2 < 1 || i3 < i2 || i3 > i4 || i4 > 1000 || iArr.length != 10) {
            throw new IllegalArgumentException("培养草稿格式异常");
        }
        int i5 = i + ((i3 - i2) * 2);
        for (int i6 : iArr) {
            i5 -= careerCost(i6);
        }
        return i5;
    }

    public static int shift(String str, int i) {
        return (int) Math.max(0L, Math.min(127L, number(str, 0, 127, "能力") + i));
    }

    public static int[] skills(int[] iArr, int[] iArr2) {
        if (iArr.length > 10) {
            throw new IllegalArgumentException("附加技能最多10项");
        }
        ArrayList arrayList = new ArrayList();
        for (int i : iArr) {
            if (i != 0) {
                if (i < 0 || i > iArr2.length) {
                    throw new IllegalArgumentException("技能选择已变化");
                }
                int i2 = iArr2[i - 1];
                if (arrayList.contains(Integer.valueOf(i2))) {
                    throw new IllegalArgumentException("附加技能重复，请为每槽选择不同技能");
                }
                arrayList.add(Integer.valueOf(i2));
            }
        }
        int size = arrayList.size();
        int[] iArr3 = new int[size];
        for (int i3 = 0; i3 < size; i3++) {
            iArr3[i3] = ((Integer) arrayList.get(i3)).intValue();
        }
        return iArr3;
    }
}
