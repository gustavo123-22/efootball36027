package org.efootballrevival.runtimeprobe;

import android.app.Activity;
import android.graphics.Insets;
import android.os.Build;
import android.view.DisplayCutout;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import fi.iki.elonen.NanoHTTPD;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
final class InsetsCompat {
    private InsetsCompat() {
    }

    static int[] activitySafe(Activity activity) {
        if (Build.VERSION.SDK_INT >= 30) {
            Insets insetsIgnoringVisibility = activity.getWindowManager().getCurrentWindowMetrics().getWindowInsets().getInsetsIgnoringVisibility(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
            return new int[]{insetsIgnoringVisibility.left, insetsIgnoringVisibility.top, insetsIgnoringVisibility.right, insetsIgnoringVisibility.bottom};
        }
        WindowInsets rootWindowInsets = activity.getWindow().getDecorView().getRootWindowInsets();
        if (rootWindowInsets != null) {
            return safe(rootWindowInsets);
        }
        return new int[4];
    }

    static WindowInsets consumeBars(WindowInsets windowInsets) {
        if (Build.VERSION.SDK_INT >= 30) {
            return new WindowInsets.Builder(windowInsets).setInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout(), Insets.NONE).setDisplayCutout(null).build();
        }
        WindowInsets consumeSystemWindowInsets = windowInsets.consumeSystemWindowInsets();
        return Build.VERSION.SDK_INT >= 28 ? consumeSystemWindowInsets.consumeDisplayCutout() : consumeSystemWindowInsets;
    }

    static void drawBehindBars(Window window) {
        if (window == null) {
            return;
        }
        if (Build.VERSION.SDK_INT >= 30) {
            window.setDecorFitsSystemWindows(false);
        } else {
            window.getDecorView().setSystemUiVisibility(window.getDecorView().getSystemUiVisibility() | 256 | NanoHTTPD.HTTPSession.MAX_HEADER_SIZE | 512);
        }
    }

    static void hideBarsImmersive(Window window) {
        if (window == null) {
            return;
        }
        if (Build.VERSION.SDK_INT < 30) {
            window.getDecorView().setSystemUiVisibility(window.getDecorView().getSystemUiVisibility() | 2 | 4 | 4096);
            return;
        }
        WindowInsetsController insetsController = window.getInsetsController();
        if (insetsController != null) {
            insetsController.hide(WindowInsets.Type.systemBars());
            insetsController.setSystemBarsBehavior(2);
        }
    }

    static int[] safe(WindowInsets windowInsets) {
        DisplayCutout displayCutout;
        if (windowInsets == null) {
            return new int[4];
        }
        if (Build.VERSION.SDK_INT >= 30) {
            Insets insets = windowInsets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
            return new int[]{insets.left, insets.top, insets.right, insets.bottom};
        }
        int systemWindowInsetLeft = windowInsets.getSystemWindowInsetLeft();
        int systemWindowInsetTop = windowInsets.getSystemWindowInsetTop();
        int systemWindowInsetRight = windowInsets.getSystemWindowInsetRight();
        int systemWindowInsetBottom = windowInsets.getSystemWindowInsetBottom();
        if (Build.VERSION.SDK_INT >= 28 && (displayCutout = windowInsets.getDisplayCutout()) != null) {
            systemWindowInsetLeft = Math.max(systemWindowInsetLeft, displayCutout.getSafeInsetLeft());
            systemWindowInsetTop = Math.max(systemWindowInsetTop, displayCutout.getSafeInsetTop());
            systemWindowInsetRight = Math.max(systemWindowInsetRight, displayCutout.getSafeInsetRight());
            systemWindowInsetBottom = Math.max(systemWindowInsetBottom, displayCutout.getSafeInsetBottom());
        }
        return new int[]{systemWindowInsetLeft, systemWindowInsetTop, systemWindowInsetRight, systemWindowInsetBottom};
    }
}
