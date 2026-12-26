package org.efootballrevival.runtimeprobe;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.graphics.drawable.StateListDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.util.Log;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;
import android.window.OnBackInvokedCallback;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Date;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.concurrent.CancellationException;
import org.efootballrevival.runtimeprobe.ApkUpdater;
import org.efootballrevival.runtimeprobe.LauncherWeb;
import org.efootballrevival.runtimeprobe.OnlineChannel;
import org.efootballrevival.runtimeprobe.ResourceInstaller;
import org.json.JSONArray;
import org.json.JSONObject;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
public final class GatewayBootActivity extends Activity {
    private static final int BACKGROUND = -15132123;
    private static final int FOREGROUND = -1644304;
    static final String INSTALL_PERMISSION_TEXT = "第一次在 App 里更新，需要允许 73efootball「安装未知应用」。\n点「去设置」打开开关，再返回这里，会自动继续更新，不会重新下载。";
    private static final int MUTED = -4932656;
    private static final int NATIVE_PICK_PACK = 15;
    private static final int PRIMARY = -9154404;
    private static final int SURFACE = -14342600;
    static final String TRACK_TO_BETA = "测试版会比正式版更早收到新功能和新资源，但可能有问题。存档会保留，有问题请导出错误日志反馈。确定切换？";
    static final String TRACK_TO_STABLE = "切回正式版后，只有正式版的版本号超过你现在装的测试版时才会提示更新；在那之前你会继续使用当前版本。确定切换？";
    static volatile boolean gameEntered;
    private Runnable afterInstallPermission;
    private AntiScamGate antiScam;
    private Object backCallback;
    private volatile boolean busy;
    private final ArrayList<Button> buttons = new ArrayList<>();
    private volatile boolean cancelled;
    private LinearLayout content;
    private DiagnosticExport diagnostics;
    private File exported;
    private LauncherWeb launcherWeb;
    private boolean manager;
    private volatile boolean patchCancelled;
    private int pickerRequest;
    private TextView progress;
    private int renderEpoch;
    private TextView status;
    private TelegramMembershipGate telegramMembership;

    /* JADX INFO: Access modifiers changed from: private */
    static final class BackHook {
        private BackHook() {
        }

        static Object register(final GatewayBootActivity gatewayBootActivity) {
            Objects.requireNonNull(gatewayBootActivity);
            OnBackInvokedCallback onBackInvokedCallback = new OnBackInvokedCallback() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$BackHook$$ExternalSyntheticLambda0
                @Override // android.window.OnBackInvokedCallback
                public final void onBackInvoked() {
                    GatewayBootActivity.this.handleBack();
                }
            };
            gatewayBootActivity.getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0, onBackInvokedCallback);
            return onBackInvokedCallback;
        }

        static void unregister(GatewayBootActivity gatewayBootActivity, Object obj) {
            gatewayBootActivity.getOnBackInvokedDispatcher().unregisterOnBackInvokedCallback((OnBackInvokedCallback) obj);
        }
    }

    interface Work {
        String run() throws Exception;
    }

    private Button button(String str, boolean z, final Runnable runnable) {
        Button button = new Button(this);
        button.setText(UiStrings.t(str));
        button.setTextSize(16.0f);
        button.setAllCaps(false);
        button.setTextColor(new ColorStateList(new int[][]{new int[]{android.R.attr.state_enabled}, new int[0]}, new int[]{FOREGROUND, -8946288}));
        StateListDrawable stateListDrawable = new StateListDrawable();
        stateListDrawable.addState(new int[]{-16842910}, surface(-13618877));
        stateListDrawable.addState(new int[0], surface(z ? PRIMARY : -13618877));
        button.setBackground(new RippleDrawable(ColorStateList.valueOf(863855275), stateListDrawable, surface(-1)));
        button.setPadding(dp(12), dp(8), dp(12), dp(8));
        button.setMinimumHeight(dp(54));
        LinearLayout.LayoutParams layoutParams = new LinearLayout.LayoutParams(-1, -2);
        layoutParams.topMargin = dp(10);
        this.content.addView(button, layoutParams);
        this.buttons.add(button);
        button.setOnClickListener(new View.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda87
            @Override // android.view.View.OnClickListener
            public final void onClick(View view) {
                GatewayBootActivity.this.m54x2b3ec884(runnable, view);
            }
        });
        return button;
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void chooseDrawCount() {
        if (this.busy || gameEntered) {
            return;
        }
        new AlertDialog.Builder(this).setTitle(UiStrings.t("普通卡池抽数")).setSingleChoiceItems(new String[]{"10 / 73", "20 / 73", "30 / 73"}, (drawCount(this) / 10) - 1, new DialogInterface.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda56
            @Override // android.content.DialogInterface.OnClickListener
            public final void onClick(DialogInterface dialogInterface, int i) {
                GatewayBootActivity.this.m60xa535860d(dialogInterface, i);
            }
        }).setNegativeButton(UiStrings.t("取消"), (DialogInterface.OnClickListener) null).show();
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void chooseLanguage() {
        if (this.busy || this.pickerRequest != 0) {
            return;
        }
        showDialog(dialog().setTitle("语言 / Language").setSingleChoiceItems(UiStrings.languageLabels(), Arrays.asList(UiStrings.languageCodes()).indexOf(UiStrings.language()), new DialogInterface.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda88
            @Override // android.content.DialogInterface.OnClickListener
            public final void onClick(DialogInterface dialogInterface, int i) {
                GatewayBootActivity.this.m61x7daa0621(dialogInterface, i);
            }
        }).setNegativeButton(UiStrings.t("取消"), (DialogInterface.OnClickListener) null).create());
    }

    static boolean cnNames(Context context) {
        return context.getSharedPreferences("launcher-prefs", 0).getBoolean("cn-player-names", false);
    }

    private void confirm(String str, String str2, final Runnable runnable) {
        showDialog(dialog().setTitle(UiStrings.t(str)).setMessage(UiStrings.t(str2)).setNegativeButton(UiStrings.t("取消"), (DialogInterface.OnClickListener) null).setPositiveButton(UiStrings.t("确认"), new DialogInterface.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda46
            @Override // android.content.DialogInterface.OnClickListener
            public final void onClick(DialogInterface dialogInterface, int i) {
                runnable.run();
            }
        }).create());
    }

    private static void copy(InputStream inputStream, OutputStream outputStream, long j) throws IOException {
        byte[] bArr = new byte[65536];
        long j2 = 0;
        while (true) {
            int read = inputStream.read(bArr);
            if (read == -1) {
                outputStream.flush();
                return;
            }
            j2 += read;
            if (j2 > j) {
                throw new IOException("存档文件过大");
            }
            outputStream.write(bArr, 0, read);
        }
    }

    private AlertDialog.Builder dialog() {
        return new AlertDialog.Builder(this, android.R.style.Theme.Material.Dialog.Alert);
    }

    private int dp(int i) {
        return (int) (i * getResources().getDisplayMetrics().density);
    }

    static int drawCount(Context context) {
        int i = context.getSharedPreferences("launcher-prefs", 0).getInt("ordinary-draw-count", 30);
        if (i == 10 || i == 20 || i == 30) {
            return i;
        }
        return 30;
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void exportSave() {
        task(new Work() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda81
            @Override // org.efootballrevival.runtimeprobe.GatewayBootActivity.Work
            public final String run() {
                return GatewayBootActivity.this.m63xd79bce19();
            }
        });
    }

    private String friendly(Exception exc) {
        String message = exc.getMessage();
        return message == null ? "请重试。" : message.length() > 220 ? message.substring(0, 220) : message;
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void handleBack() {
        LauncherWeb launcherWeb = this.launcherWeb;
        if (launcherWeb != null) {
            launcherWeb.back(new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda58
                @Override // java.lang.Runnable
                public final void run() {
                    GatewayBootActivity.this.m64x4becf2fa();
                }
            });
            return;
        }
        if (this.busy) {
            Toast.makeText(this, UiStrings.t("正在处理，请稍候"), 0).show();
        } else if (this.manager) {
            render(false);
        } else {
            super.onBackPressed();
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    /* renamed from: importPack, reason: merged with bridge method [inline-methods] */
    public void m69x129e9e0(final List<Uri> list) {
        if (this.busy) {
            return;
        }
        this.busy = true;
        setEnabled(false);
        getWindow().addFlags(128);
        this.progress.setText(UiStrings.t("正在校验资源包…"));
        new Thread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda10
            @Override // java.lang.Runnable
            public final void run() {
                GatewayBootActivity.this.m68x45d40309(list);
            }
        }, "resource-pack-import").start();
    }

    static /* synthetic */ void lambda$patchUpdate$33(AlertDialog alertDialog, String str, long j, long j2) {
        StringBuilder sb = new StringBuilder();
        sb.append(str);
        sb.append(" · ");
        sb.append(j == 0 ? 100 : (int) ((j2 * 100.0d) / j));
        sb.append("%");
        alertDialog.setMessage(sb.toString());
    }

    static /* synthetic */ void lambda$previewStorage$48(boolean[] zArr, DialogInterface dialogInterface, int i, boolean z) {
        zArr[i] = z;
    }

    /* JADX INFO: Access modifiers changed from: private */
    /* renamed from: message, reason: merged with bridge method [inline-methods] */
    public void m80xc4349fba(String str) {
        if (this.cancelled) {
            return;
        }
        showDialog(dialog().setTitle(UiStrings.t("73efootball")).setMessage(UiStrings.t(str)).setPositiveButton(UiStrings.t("知道了"), (DialogInterface.OnClickListener) null).create());
    }

    private LinearLayout panel(LinearLayout linearLayout, String str, boolean z) {
        LinearLayout linearLayout2 = new LinearLayout(this);
        linearLayout2.setOrientation(1);
        linearLayout2.setPadding(dp(18), dp(14), dp(18), dp(14));
        if (z) {
            GradientDrawable gradientDrawable = new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[]{-11263124, -13623224});
            gradientDrawable.setCornerRadius(dp(16));
            linearLayout2.setBackground(gradientDrawable);
        } else {
            linearLayout2.setBackground(surface(SURFACE));
        }
        LinearLayout.LayoutParams layoutParams = new LinearLayout.LayoutParams(-1, -2);
        layoutParams.bottomMargin = dp(14);
        linearLayout.addView(linearLayout2, layoutParams);
        if (!str.isEmpty()) {
            TextView textView = new TextView(this);
            textView.setText(UiStrings.t(str));
            textView.setTextSize(13.0f);
            textView.setTextColor(MUTED);
            textView.setPadding(0, 0, 0, dp(6));
            linearLayout2.addView(textView);
        }
        return linearLayout2;
    }

    private void patchFailed(final OnlineChannel.App app, final boolean z, Exception exc) {
        showDialog(dialog().setTitle(UiStrings.t("更新没有完成")).setMessage(UiStrings.t(ApkUpdater.failureText(exc, app))).setPositiveButton(UiStrings.t("下载完整安装包"), new DialogInterface.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda51
            @Override // android.content.DialogInterface.OnClickListener
            public final void onClick(DialogInterface dialogInterface, int i) {
                GatewayBootActivity.this.m74x89ea1ca1(app, z, dialogInterface, i);
            }
        }).setNegativeButton(UiStrings.t(z ? "退出" : "稍后"), new DialogInterface.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda52
            @Override // android.content.DialogInterface.OnClickListener
            public final void onClick(DialogInterface dialogInterface, int i) {
                GatewayBootActivity.this.m75xb33e71e2(z, dialogInterface, i);
            }
        }).create());
    }

    /* JADX INFO: Access modifiers changed from: private */
    /* renamed from: patchUpdate, reason: merged with bridge method [inline-methods] */
    public void m76xcc3aa034(final OnlineChannel.App app, final List<OnlineChannel.Delta> list, final boolean z) {
        if (!ApkUpdater.canInstall(this)) {
            showDialog(dialog().setTitle(UiStrings.t("允许安装更新")).setMessage(UiStrings.t(INSTALL_PERMISSION_TEXT)).setNegativeButton(UiStrings.t("取消"), (DialogInterface.OnClickListener) null).setPositiveButton(UiStrings.t("去设置"), new DialogInterface.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda12
                @Override // android.content.DialogInterface.OnClickListener
                public final void onClick(DialogInterface dialogInterface, int i) {
                    GatewayBootActivity.this.m77xf58ef575(app, list, z, dialogInterface, i);
                }
            }).create());
            return;
        }
        this.patchCancelled = false;
        final AlertDialog create = dialog().setTitle(UiStrings.t("正在更新")).setMessage(UiStrings.t("正在下载更新包…")).setCancelable(false).setNegativeButton(UiStrings.t("取消"), new DialogInterface.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda13
            @Override // android.content.DialogInterface.OnClickListener
            public final void onClick(DialogInterface dialogInterface, int i) {
                GatewayBootActivity.this.m78x1ee34ab6(dialogInterface, i);
            }
        }).create();
        showDialog(create);
        getWindow().addFlags(128);
        new Thread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda14
            @Override // java.lang.Runnable
            public final void run() {
                GatewayBootActivity.this.m85xf6c54854(app, list, create, z);
            }
        }, "apk-patch").start();
    }

    private void prepare(final boolean z) {
        if (this.busy) {
            return;
        }
        this.busy = true;
        setEnabled(false);
        getWindow().addFlags(128);
        this.progress.setText(UiStrings.t("正在检查本地资源…"));
        new Thread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda68
            @Override // java.lang.Runnable
            public final void run() {
                GatewayBootActivity.this.m96x64eda67b(z);
            }
        }, "v9-bootstrap").start();
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void previewDuplicatePlayers() {
        task(new Work() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda90
            @Override // org.efootballrevival.runtimeprobe.GatewayBootActivity.Work
            public final String run() {
                return GatewayBootActivity.this.m100xc780b033();
            }
        });
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void previewStorage() {
        if (gameEntered) {
            m80xc4349fba("请完全退出游戏并重新打开，在进入游戏前清理。");
        } else {
            final int i = this.renderEpoch;
            task(new Work() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda71
                @Override // org.efootballrevival.runtimeprobe.GatewayBootActivity.Work
                public final String run() {
                    return GatewayBootActivity.this.m108xac02a6f9(i);
                }
            });
        }
    }

    private void render(boolean z) {
        getWindow().getDecorView().setLayoutDirection(UiStrings.isRtl() ? 1 : 0);
        this.manager = z;
        this.buttons.clear();
        final int i = this.renderEpoch + 1;
        this.renderEpoch = i;
        ScrollView scrollView = new ScrollView(this);
        scrollView.setFillViewport(true);
        scrollView.setBackgroundColor(BACKGROUND);
        LinearLayout linearLayout = new LinearLayout(this);
        linearLayout.setGravity(49);
        linearLayout.setPadding(dp(16), dp(20), dp(16), dp(20));
        scrollView.addView(linearLayout);
        LinearLayout linearLayout2 = new LinearLayout(this);
        this.content = linearLayout2;
        linearLayout2.setOrientation(1);
        linearLayout.addView(this.content, new LinearLayout.LayoutParams(Math.min(dp(560), getResources().getDisplayMetrics().widthPixels - dp(32)), -2));
        setContentView(scrollView);
        LinearLayout linearLayout3 = this.content;
        this.content = panel(linearLayout3, "", true);
        text(versionLabel(), 13, -2834977);
        text(z ? "存档管理器" : "73efootball", 28, FOREGROUND).setTypeface(null, 1);
        text(z ? "管理本机进度。导入前会保留备份。" : "UI ideas by @berwtproxy", 14, -2834977);
        button("语言 / Language", false, new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda22
            @Override // java.lang.Runnable
            public final void run() {
                GatewayBootActivity.this.chooseLanguage();
            }
        });
        this.content = panel(linearLayout3, "本地状态", false);
        this.status = text(z ? "正在读取存档…" : "正在检查本地资源…", NATIVE_PICK_PACK, FOREGROUND);
        this.progress = text("", 13, MUTED);
        this.content = panel(linearLayout3, z ? "存档操作" : "开始与管理", false);
        if (z) {
            button("未满级球员一键升级并加点", true, new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda33
                @Override // java.lang.Runnable
                public final void run() {
                    GatewayBootActivity.this.m125x52b6bbec();
                }
            });
            button("清理未满级重复球员", false, new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda34
                @Override // java.lang.Runnable
                public final void run() {
                    GatewayBootActivity.this.previewDuplicatePlayers();
                }
            });
            button("导出存档", false, new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda35
                @Override // java.lang.Runnable
                public final void run() {
                    GatewayBootActivity.this.exportSave();
                }
            });
            button("导入存档", false, new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda36
                @Override // java.lang.Runnable
                public final void run() {
                    GatewayBootActivity.this.m126x7c0b112d();
                }
            });
            text("导入将替换当前进度；只接受本程序导出的 .efsave 文件。\n进入游戏后，请关闭游戏并重新打开，再管理存档。", 13, MUTED);
            button("返回", false, new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda37
                @Override // java.lang.Runnable
                public final void run() {
                    GatewayBootActivity.this.m127xa55f666e();
                }
            });
            if (gameEntered) {
                this.status.setText(UiStrings.t("游戏已经进入，请先关闭游戏并重新打开。"));
                setEnabled(false);
                ArrayList<Button> arrayList = this.buttons;
                arrayList.get(arrayList.size() - 1).setEnabled(true);
            } else if (this.pickerRequest != 0) {
                this.status.setText(UiStrings.t("正在选择存档文件或保存位置…"));
            } else {
                task(new Work() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda38
                    @Override // org.efootballrevival.runtimeprobe.GatewayBootActivity.Work
                    public final String run() {
                        return GatewayBootActivity.this.m128xceb3bbaf();
                    }
                }, true);
            }
        } else {
            button("进入游戏", true, new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda39
                @Override // java.lang.Runnable
                public final void run() {
                    GatewayBootActivity.this.m109x82b15817();
                }
            });
            button("存档管理器", false, new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda40
                @Override // java.lang.Runnable
                public final void run() {
                    GatewayBootActivity.this.m110xac05ad58();
                }
            });
            button("球员编辑器 · 培养与阵容", false, new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda41
                @Override // java.lang.Runnable
                public final void run() {
                    GatewayBootActivity.this.m111xd55a0299();
                }
            });
            text("培养加点 / 状态 ABCD / 技能与增能 / 全数据库选人", 13, MUTED);
            button("DIY 制卡（背景与卡面）", false, new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda23
                @Override // java.lang.Runnable
                public final void run() {
                    GatewayBootActivity.this.m112xfeae57da();
                }
            });
            button("存储管理 · 扫描与清理", false, new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda24
                @Override // java.lang.Runnable
                public final void run() {
                    GatewayBootActivity.this.previewStorage();
                }
            });
            button("重新检查并修复资源", false, new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda25
                @Override // java.lang.Runnable
                public final void run() {
                    GatewayBootActivity.this.m114x5157025c();
                }
            });
            if (OnlineUpdate.betaAvailable(this)) {
                final boolean equals = OnlineChannel.BETA.equals(OnlineUpdate.track(this));
                StringBuilder sb = new StringBuilder();
                sb.append(UiStrings.t("更新通道："));
                sb.append(UiStrings.t(equals ? "测试版" : "正式版"));
                button(sb.toString(), false, new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda26
                    @Override // java.lang.Runnable
                    public final void run() {
                        GatewayBootActivity.this.m116xa3ffacde(equals);
                    }
                });
            }
            button("导入资源包（网盘 / QQ 下载）", false, new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda27
                @Override // java.lang.Runnable
                public final void run() {
                    GatewayBootActivity.this.m117xcd54021f();
                }
            });
            button(UiStrings.t("普通卡池抽数") + " · " + drawCount(this) + " / 73", false, new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda28
                @Override // java.lang.Runnable
                public final void run() {
                    GatewayBootActivity.this.chooseDrawCount();
                }
            });
            StringBuilder sb2 = new StringBuilder();
            sb2.append(UiStrings.t("球员中文名"));
            sb2.append(" · ");
            sb2.append(UiStrings.t(cnNames(this) ? "开" : "关"));
            button(sb2.toString(), false, new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda29
                @Override // java.lang.Runnable
                public final void run() {
                    GatewayBootActivity.this.m118xf6a85760();
                }
            });
            this.content = panel(linearLayout3, "使用提示", false);
            text("资源缺失：安装离线资源包后进入游戏，自动导入。\n资源完整：直接进入。覆盖更新保留资源与存档；请勿清除数据或卸载主游戏。", 13, MUTED);
            text("如果遇到载入资源卡住的情况，请切一下到资源安装包到前台再切回去。\n如果游戏进入黑屏退出再进一次即可", 14, FOREGROUND);
            new Thread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda30
                @Override // java.lang.Runnable
                public final void run() {
                    GatewayBootActivity.this.m121xd6905578(i);
                }
            }, "resource-status").start();
        }
        this.content = panel(linearLayout3, "联系", false);
        button("导出错误日志", false, new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda31
            @Override // java.lang.Runnable
            public final void run() {
                GatewayBootActivity.this.exportDiagnostics();
            }
        });
        text("只包含版本、设备和本应用近期错误，不包含存档或球员数据。导出后可直接发给开发者。", 13, MUTED);
        text("TG  t.me/efootball_73  ↗", 13, -2570497).setOnClickListener(new View.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda32
            @Override // android.view.View.OnClickListener
            public final void onClick(View view) {
                GatewayBootActivity.this.m122xffe4aab9(view);
            }
        });
        this.content = linearLayout3;
    }

    /* JADX INFO: Access modifiers changed from: private */
    /* renamed from: runStorageClean, reason: merged with bridge method [inline-methods] */
    public void m104xa2c653a0(final JSONObject jSONObject, final JSONArray jSONArray, final boolean[] zArr, int i) {
        if (this.cancelled || gameEntered || i != this.renderEpoch) {
            return;
        }
        task(new Work() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda82
            @Override // org.efootballrevival.runtimeprobe.GatewayBootActivity.Work
            public final String run() {
                return GatewayBootActivity.this.m130xf83d9dee(zArr, jSONArray, jSONObject);
            }
        });
    }

    static void saveCnNames(Context context, boolean z) throws IOException {
        if (!context.getSharedPreferences("launcher-prefs", 0).edit().putBoolean("cn-player-names", z).commit()) {
            throw new IOException("Name setting was not saved");
        }
    }

    static void saveDrawCount(Context context, int i) throws IOException {
        if (i != 10 && i != 20 && i != 30) {
            throw new IOException("Invalid draw count");
        }
        if (!context.getSharedPreferences("launcher-prefs", 0).edit().putInt("ordinary-draw-count", i).commit()) {
            throw new IOException("Draw setting was not saved");
        }
    }

    private void setEnabled(boolean z) {
        Iterator<Button> it = this.buttons.iterator();
        while (it.hasNext()) {
            it.next().setEnabled(z);
        }
    }

    private void showDialog(AlertDialog alertDialog) {
        alertDialog.show();
        styleDialog(alertDialog);
    }

    private String storageSize(long j) {
        Locale locale = Locale.ROOT;
        String str = j >= 1073741824 ? "%.2f GiB" : "%.1f MiB";
        Object[] objArr = new Object[1];
        objArr[0] = Double.valueOf(j / (j >= 1073741824 ? 1.073741824E9d : 1048576.0d));
        return String.format(locale, str, objArr);
    }

    private void styleDialog(AlertDialog alertDialog) {
        if (alertDialog.getWindow() != null) {
            alertDialog.getWindow().getDecorView().setLayoutDirection(UiStrings.isRtl() ? 1 : 0);
        }
        if (alertDialog.getWindow() != null) {
            alertDialog.getWindow().setBackgroundDrawable(surface(SURFACE));
        }
        TextView textView = (TextView) alertDialog.findViewById(android.R.id.message);
        if (textView != null) {
            textView.setTextColor(FOREGROUND);
        }
        int[] iArr = {-1, -2, -3};
        for (int i = 0; i < 3; i++) {
            Button button = alertDialog.getButton(iArr[i]);
            if (button != null) {
                button.setTextColor(new ColorStateList(new int[][]{new int[]{android.R.attr.state_enabled}, new int[0]}, new int[]{-2570497, -8946288}));
            }
        }
    }

    private GradientDrawable surface(int i) {
        GradientDrawable gradientDrawable = new GradientDrawable();
        gradientDrawable.setColor(i);
        gradientDrawable.setCornerRadius(dp(14));
        return gradientDrawable;
    }

    static void syncCnNames(Context context) {
        try {
            Log.i("CN_NAMES", EmbeddedGateway.manage(context, "cn_names", new JSONObject().put("enabled", cnNames(context)).toString()));
        } catch (Exception e) {
            Log.w("CN_NAMES", "switch not applied", e);
        }
    }

    static void syncDrawCount(Context context) throws Exception {
        EmbeddedGateway.manage(context, "gacha_settings", new JSONObject().put("count", drawCount(context)).toString());
    }

    private void task(Work work) {
        task(work, false);
    }

    private void task(final Work work, final boolean z) {
        if (this.busy) {
            return;
        }
        this.busy = true;
        setEnabled(false);
        this.progress.setText(UiStrings.t("正在处理，请稍候…"));
        getWindow().addFlags(128);
        new Thread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda63
            @Override // java.lang.Runnable
            public final void run() {
                GatewayBootActivity.this.m132xc63b12ca(work, z);
            }
        }, "v9-save-manager").start();
    }

    private TextView text(String str, int i, int i2) {
        TextView textView = new TextView(this);
        textView.setText(UiStrings.t(str));
        textView.setTextSize(i);
        textView.setTextColor(i2);
        textView.setPadding(0, dp(8), 0, dp(8));
        this.content.addView(textView);
        return textView;
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void useNativeLauncher(String str) {
        if (this.cancelled || isFinishing() || gameEntered) {
            return;
        }
        LauncherWeb launcherWeb = this.launcherWeb;
        this.launcherWeb = null;
        if (launcherWeb != null) {
            launcherWeb.destroy();
        }
        render(false);
        Toast.makeText(this, "已切换到兼容界面", 0).show();
    }

    private String versionLabel() {
        return EmbeddedResources.versionLabel(this);
    }

    void checkForUpdate() {
        if (OnlineUpdate.enabled(this)) {
            new Thread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda11
                @Override // java.lang.Runnable
                public final void run() {
                    GatewayBootActivity.this.m59xba63508b();
                }
            }, "update-check").start();
        }
    }

    void exportDiagnostics() {
        this.diagnostics.start();
    }

    /* renamed from: lambda$button$2$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m54x2b3ec884(Runnable runnable, View view) {
        if (this.busy || EmbeddedGateway.storageBusy()) {
            return;
        }
        runnable.run();
    }

    /* renamed from: lambda$checkForUpdate$25$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m55x1511fb87(List list, OnlineChannel.App app, boolean z, DialogInterface dialogInterface, int i) {
        if (list.isEmpty()) {
            openFullApk(app, z);
        } else {
            m76xcc3aa034(app, list, z);
        }
    }

    /* renamed from: lambda$checkForUpdate$26$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m56x3e6650c8(DialogInterface dialogInterface, int i) {
        finish();
    }

    /* renamed from: lambda$checkForUpdate$27$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m57x67baa609(OnlineChannel.App app, DialogInterface dialogInterface, int i) {
        OnlineUpdate.skip(this, app.versionCode);
    }

    /* renamed from: lambda$checkForUpdate$28$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m58x910efb4a(final OnlineChannel.App app, final List list, final boolean z, boolean z2, boolean z3) {
        String str;
        if (this.cancelled || isFinishing() || gameEntered) {
            return;
        }
        LauncherWeb launcherWeb = this.launcherWeb;
        if (launcherWeb != null) {
            launcherWeb.offerAppUpdate(app, list, z, z2, z3);
            return;
        }
        if (z3) {
            long j = list.isEmpty() ? app.bytes : ((OnlineChannel.Delta) list.get(0)).bytes;
            if (j > 0) {
                StringBuilder sb = new StringBuilder("\n\n");
                sb.append(UiStrings.t(list.isEmpty() ? "安装包大小：" : "更新包大小："));
                sb.append(Math.max(1L, j >> 20));
                sb.append(" MB");
                str = sb.toString();
            } else {
                str = "";
            }
            AlertDialog.Builder dialog = dialog();
            StringBuilder sb2 = new StringBuilder();
            sb2.append(UiStrings.t(z2 ? "发现新测试版 " : "发现新版本 "));
            sb2.append(app.versionName);
            AlertDialog.Builder title = dialog.setTitle(sb2.toString());
            StringBuilder sb3 = new StringBuilder();
            sb3.append(app.notesFor(UiStrings.language()).isEmpty() ? UiStrings.t("有新版本可以更新。") : app.notesFor(UiStrings.language()));
            sb3.append(str);
            sb3.append("\n\n");
            sb3.append(UiStrings.t("覆盖安装即可，存档与已下载的资源都会保留。"));
            AlertDialog.Builder positiveButton = title.setMessage(sb3.toString()).setPositiveButton(UiStrings.t(list.isEmpty() ? "下载更新" : "立即更新"), new DialogInterface.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda43
                @Override // android.content.DialogInterface.OnClickListener
                public final void onClick(DialogInterface dialogInterface, int i) {
                    GatewayBootActivity.this.m55x1511fb87(list, app, z, dialogInterface, i);
                }
            });
            if (z) {
                positiveButton.setCancelable(false).setNegativeButton(UiStrings.t("退出"), new DialogInterface.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda44
                    @Override // android.content.DialogInterface.OnClickListener
                    public final void onClick(DialogInterface dialogInterface, int i) {
                        GatewayBootActivity.this.m56x3e6650c8(dialogInterface, i);
                    }
                });
            } else {
                positiveButton.setNegativeButton(UiStrings.t("稍后"), (DialogInterface.OnClickListener) null).setNeutralButton(UiStrings.t("此版本不再提示"), new DialogInterface.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda45
                    @Override // android.content.DialogInterface.OnClickListener
                    public final void onClick(DialogInterface dialogInterface, int i) {
                        GatewayBootActivity.this.m57x67baa609(app, dialogInterface, i);
                    }
                });
            }
            showDialog(positiveButton.create());
        }
    }

    /* renamed from: lambda$checkForUpdate$29$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m59xba63508b() {
        final OnlineChannel.App newerApp = OnlineUpdate.newerApp(this);
        final List arrayList = newerApp == null ? new ArrayList() : ApkUpdater.deltas(this);
        ApkUpdater.cleanup(this, newerApp, arrayList);
        if (newerApp == null) {
            return;
        }
        final boolean required = OnlineUpdate.required(this, newerApp);
        final boolean equals = OnlineChannel.BETA.equals(OnlineUpdate.track(this));
        final boolean shouldPrompt = OnlineUpdate.shouldPrompt(this, newerApp, required);
        runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda91
            @Override // java.lang.Runnable
            public final void run() {
                GatewayBootActivity.this.m58x910efb4a(newerApp, arrayList, required, equals, shouldPrompt);
            }
        });
    }

    /* renamed from: lambda$chooseDrawCount$3$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m60xa535860d(DialogInterface dialogInterface, int i) {
        try {
            saveDrawCount(this, (i + 1) * 10);
            dialogInterface.dismiss();
            render(false);
        } catch (IOException e) {
            m80xc4349fba(e.getMessage());
        }
    }

    /* renamed from: lambda$chooseLanguage$24$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m61x7daa0621(DialogInterface dialogInterface, int i) {
        String str = UiStrings.languageCodes()[i];
        if (!getSharedPreferences("ui-language", 0).edit().putString("language", str).commit()) {
            Toast.makeText(this, UiStrings.t("语言选择保存未完成，请重试。"), 0).show();
            return;
        }
        UiStrings.setLanguage(str);
        dialogInterface.dismiss();
        render(this.manager);
    }

    /* renamed from: lambda$exportSave$61$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m62xae4778d8() {
        Intent intent = new Intent("android.intent.action.CREATE_DOCUMENT");
        intent.setType("application/octet-stream");
        intent.addCategory("android.intent.category.OPENABLE");
        intent.putExtra("android.intent.extra.TITLE", "73efootball-V9-" + new SimpleDateFormat("yyyyMMdd-HHmmss", Locale.ROOT).format(new Date()) + ".efsave");
        try {
            this.pickerRequest = 11;
            startActivityForResult(intent, 11);
        } catch (ActivityNotFoundException unused) {
            this.pickerRequest = 0;
            m80xc4349fba("请启用系统文件管理器。");
        }
    }

    /* renamed from: lambda$exportSave$62$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ String m63xd79bce19() throws Exception {
        File file = new File(getCacheDir(), "export-" + System.nanoTime() + ".efsave");
        EmbeddedGateway.manage(this, "export", file.getAbsolutePath());
        File file2 = this.exported;
        if (file2 != null) {
            file2.delete();
        }
        this.exported = file;
        runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda59
            @Override // java.lang.Runnable
            public final void run() {
                GatewayBootActivity.this.m62xae4778d8();
            }
        });
        return "请选择存档保存位置。";
    }

    /* renamed from: lambda$handleBack$83$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m64x4becf2fa() {
        super.onBackPressed();
    }

    /* renamed from: lambda$importPack$67$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m65x65ec04f1(String str, long j, long j2) {
        if (this.cancelled) {
            return;
        }
        TextView textView = this.progress;
        StringBuilder sb = new StringBuilder();
        sb.append(str);
        sb.append(" · ");
        sb.append(j == 0 ? 100 : (int) ((j2 * 100.0d) / j));
        sb.append("%");
        textView.setText(UiStrings.t(sb.toString()));
    }

    /* renamed from: lambda$importPack$68$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m66x8f405a32(long[] jArr, String str, final long j, final long j2) {
        if (this.cancelled) {
            throw new CancellationException();
        }
        long elapsedRealtime = SystemClock.elapsedRealtime();
        if (elapsedRealtime - jArr[0] >= 150 || j == j2) {
            jArr[0] = elapsedRealtime;
            final String phaseLabel = EmbeddedResources.phaseLabel(str);
            runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda73
                @Override // java.lang.Runnable
                public final void run() {
                    GatewayBootActivity.this.m65x65ec04f1(phaseLabel, j2, j);
                }
            });
        }
    }

    /* renamed from: lambda$importPack$69$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m67xb894af73(String str) {
        this.busy = false;
        if (this.cancelled) {
            return;
        }
        setEnabled(true);
        getWindow().clearFlags(128);
        this.progress.setText(UiStrings.t(str));
    }

    /* renamed from: lambda$importPack$70$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m68x45d40309(List list) {
        final String failureText;
        try {
            final long[] jArr = {0};
            failureText = EmbeddedResources.importDoneText(this, EmbeddedResources.importPack(this, list, new ResourceInstaller.Progress() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda84
                @Override // org.efootballrevival.runtimeprobe.ResourceInstaller.Progress
                public final void update(String str, long j, long j2) {
                    GatewayBootActivity.this.m66x8f405a32(jArr, str, j, j2);
                }
            }));
        } catch (Exception e) {
            Log.e("V9_BOOT", "resource pack import failed", e);
            failureText = EmbeddedResources.failureText(e, friendly(e));
        }
        runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda85
            @Override // java.lang.Runnable
            public final void run() {
                GatewayBootActivity.this.m67xb894af73(failureText);
            }
        });
    }

    /* renamed from: lambda$onActivityResult$64$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ String m70x2a7e3f21(Uri uri) throws Exception {
        File file = this.exported;
        if (file == null || !file.isFile()) {
            throw new IOException("导出缓存已失效，请重新点击导出存档。");
        }
        FileInputStream fileInputStream = new FileInputStream(this.exported);
        try {
            OutputStream openOutputStream = getContentResolver().openOutputStream(uri, "wt");
            try {
                if (openOutputStream == null) {
                    throw new IOException("保存位置不可写");
                }
                copy(fileInputStream, openOutputStream, 629145600L);
                if (openOutputStream != null) {
                    openOutputStream.close();
                }
                fileInputStream.close();
                this.exported.delete();
                this.exported = null;
                return "存档已导出，请妥善保存。";
            } finally {
            }
        } catch (Throwable th) {
            try {
                fileInputStream.close();
            } catch (Throwable th2) {
                th.addSuppressed(th2);
            }
            throw th;
        }
    }

    /* renamed from: lambda$onActivityResult$65$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ String m71x53d29462(Uri uri) throws Exception {
        File file = new File(getCacheDir(), "save-import-" + System.nanoTime() + ".efsave");
        try {
            InputStream openInputStream = getContentResolver().openInputStream(uri);
            try {
                FileOutputStream fileOutputStream = new FileOutputStream(file);
                try {
                    if (openInputStream == null) {
                        throw new IOException("文件不可读");
                    }
                    copy(openInputStream, fileOutputStream, 629145600L);
                    fileOutputStream.close();
                    if (openInputStream != null) {
                        openInputStream.close();
                    }
                    return "存档已导入 · " + new JSONObject(EmbeddedGateway.manage(this, "import", file.getAbsolutePath())).getInt("players") + " 名球员。原进度已自动备份。";
                } finally {
                }
            } finally {
            }
        } finally {
            file.delete();
        }
    }

    /* renamed from: lambda$onActivityResult$66$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m72x7d26e9a3(final Uri uri) {
        task(new Work() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda0
            @Override // org.efootballrevival.runtimeprobe.GatewayBootActivity.Work
            public final String run() {
                return GatewayBootActivity.this.m71x53d29462(uri);
            }
        });
    }

    /* renamed from: lambda$onCreate$1$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m73x63d3698c() {
        if (this.cancelled || isFinishing() || gameEntered) {
            return;
        }
        if (this.antiScam == null) {
            this.antiScam = new AntiScamGate(this);
        }
        this.antiScam.request(new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda47
            @Override // java.lang.Runnable
            public final void run() {
                GatewayBootActivity.this.checkForUpdate();
            }
        });
    }

    /* renamed from: lambda$patchFailed$42$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m74x89ea1ca1(OnlineChannel.App app, boolean z, DialogInterface dialogInterface, int i) {
        openFullApk(app, z);
    }

    /* renamed from: lambda$patchFailed$43$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m75xb33e71e2(boolean z, DialogInterface dialogInterface, int i) {
        if (z) {
            finish();
        }
    }

    /* renamed from: lambda$patchUpdate$31$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m77xf58ef575(final OnlineChannel.App app, final List list, final boolean z, DialogInterface dialogInterface, int i) {
        this.afterInstallPermission = new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda53
            @Override // java.lang.Runnable
            public final void run() {
                GatewayBootActivity.this.m76xcc3aa034(app, list, z);
            }
        };
        ApkUpdater.openInstallSettings(this);
    }

    /* renamed from: lambda$patchUpdate$32$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m78x1ee34ab6(DialogInterface dialogInterface, int i) {
        this.patchCancelled = true;
    }

    /* renamed from: lambda$patchUpdate$34$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m79x718bf538(long[] jArr, final AlertDialog alertDialog, String str, final long j, final long j2) {
        if (this.patchCancelled || this.cancelled) {
            throw new CancellationException();
        }
        long elapsedRealtime = SystemClock.elapsedRealtime();
        if (elapsedRealtime - jArr[0] >= 200 || j == j2) {
            jArr[0] = elapsedRealtime;
            final String t = UiStrings.t(str.equals("download") ? "下载更新包" : "生成新版本");
            runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda54
                @Override // java.lang.Runnable
                public final void run() {
                    GatewayBootActivity.lambda$patchUpdate$33(alertDialog, t, j2, j);
                }
            });
        }
    }

    /* renamed from: lambda$patchUpdate$37$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m81xed88f4fb(final String str, boolean z) {
        runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda83
            @Override // java.lang.Runnable
            public final void run() {
                GatewayBootActivity.this.m80xc4349fba(str);
            }
        });
    }

    /* renamed from: lambda$patchUpdate$38$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m82x16dd4a3c(AlertDialog alertDialog, boolean z, OnlineChannel.App app, List list, boolean z2) {
        alertDialog.dismiss();
        getWindow().clearFlags(128);
        if (z) {
            return;
        }
        m76xcc3aa034(app, list, z2);
    }

    /* renamed from: lambda$patchUpdate$39$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m83x40319f7d(AlertDialog alertDialog) {
        alertDialog.dismiss();
        getWindow().clearFlags(128);
        m80xc4349fba("已取消。已下载的部分会保留，下次继续。");
    }

    /* renamed from: lambda$patchUpdate$40$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m84xcd70f313(AlertDialog alertDialog, OnlineChannel.App app, boolean z, Exception exc) {
        alertDialog.dismiss();
        getWindow().clearFlags(128);
        patchFailed(app, z, exc);
    }

    /* renamed from: lambda$patchUpdate$41$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m85xf6c54854(final OnlineChannel.App app, final List list, final AlertDialog alertDialog, final boolean z) {
        try {
            final long[] jArr = {0};
            File prepare = ApkUpdater.prepare(this, app, list, new ResourceInstaller.Progress() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda16
                @Override // org.efootballrevival.runtimeprobe.ResourceInstaller.Progress
                public final void update(String str, long j, long j2) {
                    GatewayBootActivity.this.m79x718bf538(jArr, alertDialog, str, j, j2);
                }
            });
            runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda17
                @Override // java.lang.Runnable
                public final void run() {
                    alertDialog.setMessage(UiStrings.t("正在交给系统安装…"));
                }
            });
            final boolean install = ApkUpdater.install(this, prepare, new ApkUpdater.Listener() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda18
                @Override // org.efootballrevival.runtimeprobe.ApkUpdater.Listener
                public final void message(String str, boolean z2) {
                    GatewayBootActivity.this.m81xed88f4fb(str, z2);
                }
            });
            runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda19
                @Override // java.lang.Runnable
                public final void run() {
                    GatewayBootActivity.this.m82x16dd4a3c(alertDialog, install, app, list, z);
                }
            });
        } catch (CancellationException unused) {
            runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda20
                @Override // java.lang.Runnable
                public final void run() {
                    GatewayBootActivity.this.m83x40319f7d(alertDialog);
                }
            });
        } catch (Exception e) {
            Log.e("V9_UPDATE", "patch update failed", e);
            runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda21
                @Override // java.lang.Runnable
                public final void run() {
                    GatewayBootActivity.this.m84xcd70f313(alertDialog, app, z, e);
                }
            });
        }
    }

    /* renamed from: lambda$prepare$71$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m86x3a62fe5b(String str, long j, long j2) {
        if (this.cancelled) {
            return;
        }
        TextView textView = this.progress;
        StringBuilder sb = new StringBuilder();
        sb.append(str);
        sb.append(" · ");
        sb.append(j == 0 ? 100 : (int) ((j2 * 100.0d) / j));
        sb.append("%");
        textView.setText(UiStrings.t(sb.toString()));
    }

    /* renamed from: lambda$prepare$72$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m87x63b7539c(long[] jArr, String str, final long j, final long j2) {
        if (this.cancelled) {
            throw new CancellationException();
        }
        long elapsedRealtime = SystemClock.elapsedRealtime();
        if (elapsedRealtime - jArr[0] >= 150 || j == j2) {
            jArr[0] = elapsedRealtime;
            final String phaseLabel = EmbeddedResources.phaseLabel(str);
            runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda76
                @Override // java.lang.Runnable
                public final void run() {
                    GatewayBootActivity.this.m86x3a62fe5b(phaseLabel, j2, j);
                }
            });
        }
    }

    /* renamed from: lambda$prepare$73$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m88x8d0ba8dd() {
        if (this.cancelled) {
            return;
        }
        this.progress.setText(UiStrings.t("正在启动本地服务…"));
    }

    /* renamed from: lambda$prepare$74$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m89xb65ffe1e(String str) {
        if (this.cancelled) {
            return;
        }
        this.progress.setText(UiStrings.t(str));
    }

    /* renamed from: lambda$prepare$75$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m90xdfb4535f(long[] jArr, String str, long j, long j2) {
        final String sb;
        long elapsedRealtime = SystemClock.elapsedRealtime();
        boolean equals = "start".equals(str);
        if (equals || elapsedRealtime - jArr[0] >= 150 || j == j2) {
            jArr[0] = elapsedRealtime;
            if (equals) {
                sb = "正在启动本地服务…";
            } else {
                StringBuilder sb2 = new StringBuilder();
                sb2.append(EmbeddedResources.phaseLabel(str));
                sb2.append(" · ");
                sb2.append(j2 == 0 ? 100 : (int) ((j * 100.0d) / j2));
                sb2.append("%");
                sb = sb2.toString();
            }
            runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda75
                @Override // java.lang.Runnable
                public final void run() {
                    GatewayBootActivity.this.m89xb65ffe1e(sb);
                }
            });
        }
    }

    /* renamed from: lambda$prepare$76$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m91x908a8a0() {
        gameEntered = true;
        Intent intent = new Intent();
        intent.setClassName(getPackageName(), "com.epicgames.ue4.SplashActivity");
        startActivity(intent);
        finish();
    }

    /* renamed from: lambda$prepare$77$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m92x325cfde1() {
        requestGameLaunch(new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda89
            @Override // java.lang.Runnable
            public final void run() {
                GatewayBootActivity.this.m91x908a8a0();
            }
        });
    }

    /* renamed from: lambda$prepare$79$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m93x8505a863(DialogInterface dialogInterface, int i) {
        render(false);
    }

    /* renamed from: lambda$prepare$80$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m94x1244fbf9(String str) {
        if (this.cancelled) {
            return;
        }
        this.busy = false;
        setEnabled(true);
        getWindow().clearFlags(128);
        final Runnable runnable = new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda7
            @Override // java.lang.Runnable
            public final void run() {
                GatewayBootActivity.this.m92x325cfde1();
            }
        };
        if (str.equals("INSTALLED")) {
            showDialog(dialog().setTitle(UiStrings.t("资源导入完成")).setMessage(UiStrings.t(OnlineUpdate.enabled(this) ? "资源已下载并保存到主游戏，后续覆盖更新只下载有变化的部分。请保留主游戏数据。" : "资源已保存到主游戏，后续覆盖更新无需再次下载。现在可以卸载“73efootball离线资源”；请保留主游戏数据。")).setPositiveButton(UiStrings.t("进入游戏"), new DialogInterface.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda8
                @Override // android.content.DialogInterface.OnClickListener
                public final void onClick(DialogInterface dialogInterface, int i) {
                    runnable.run();
                }
            }).setNegativeButton(UiStrings.t("稍后"), new DialogInterface.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda9
                @Override // android.content.DialogInterface.OnClickListener
                public final void onClick(DialogInterface dialogInterface, int i) {
                    GatewayBootActivity.this.m93x8505a863(dialogInterface, i);
                }
            }).create());
        } else {
            runnable.run();
        }
    }

    /* renamed from: lambda$prepare$81$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m95x3b99513a(Exception exc) {
        this.busy = false;
        if (this.cancelled) {
            return;
        }
        setEnabled(true);
        getWindow().clearFlags(128);
        this.progress.setText(UiStrings.t(EmbeddedResources.failureText(exc, friendly(exc))));
    }

    /* renamed from: lambda$prepare$82$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m96x64eda67b(boolean z) {
        try {
            final long[] jArr = {0};
            final String prepare = EmbeddedResources.prepare(this, new ResourceInstaller.Progress() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda1
                @Override // org.efootballrevival.runtimeprobe.ResourceInstaller.Progress
                public final void update(String str, long j, long j2) {
                    GatewayBootActivity.this.m87x63b7539c(jArr, str, j, j2);
                }
            }, z);
            runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda2
                @Override // java.lang.Runnable
                public final void run() {
                    GatewayBootActivity.this.m88x8d0ba8dd();
                }
            });
            EmbeddedGateway.ensureStarted(this, new ResourceInstaller.Progress() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda3
                @Override // org.efootballrevival.runtimeprobe.ResourceInstaller.Progress
                public final void update(String str, long j, long j2) {
                    GatewayBootActivity.this.m90xdfb4535f(jArr, str, j, j2);
                }
            });
            syncDrawCount(this);
            syncCnNames(this);
            File[] fileArr = {getFilesDir(), getExternalFilesDir(null)};
            for (int i = 0; i < 2; i++) {
                File file = fileArr[i];
                if (file != null) {
                    File file2 = new File(file, "UE4Game/PesMobile/PesMobile.uproject");
                    file2.getParentFile().mkdirs();
                    InputStream open = getAssets().open("UE4Game/PesMobile/PesMobile.uproject");
                    try {
                        FileOutputStream fileOutputStream = new FileOutputStream(file2);
                        try {
                            copy(open, fileOutputStream, 1048576L);
                            fileOutputStream.close();
                            if (open != null) {
                                open.close();
                            }
                        } catch (Throwable th) {
                            try {
                                fileOutputStream.close();
                            } catch (Throwable th2) {
                                th.addSuppressed(th2);
                            }
                            throw th;
                        }
                    } finally {
                    }
                }
            }
            runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda4
                @Override // java.lang.Runnable
                public final void run() {
                    GatewayBootActivity.this.m94x1244fbf9(prepare);
                }
            });
        } catch (Exception e) {
            Log.e("V9_BOOT", "startup failed", e);
            runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda5
                @Override // java.lang.Runnable
                public final void run() {
                    GatewayBootActivity.this.m95x3b99513a(e);
                }
            });
        }
    }

    /* renamed from: lambda$previewDuplicatePlayers$57$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ String m97xe798b21b(String str) throws Exception {
        if (this.cancelled || !this.manager || gameEntered) {
            throw new IOException("页面已切换，请重新扫描。");
        }
        JSONObject jSONObject = new JSONObject();
        jSONObject.put("token", str);
        JSONObject jSONObject2 = new JSONObject(EmbeddedGateway.manage(this, "duplicate_delete", jSONObject.toString()));
        return "已清理 " + jSONObject2.getInt("deleted") + " 张未满级重复球员，剩余 " + jSONObject2.getInt("total") + " 张。原存档已自动备份。";
    }

    /* renamed from: lambda$previewDuplicatePlayers$58$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m98x10ed075c(final String str) {
        task(new Work() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda60
            @Override // org.efootballrevival.runtimeprobe.GatewayBootActivity.Work
            public final String run() {
                return GatewayBootActivity.this.m97xe798b21b(str);
            }
        });
    }

    /* renamed from: lambda$previewDuplicatePlayers$59$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m99x3a415c9d(String str, final String str2) {
        if (this.cancelled || !this.manager || gameEntered) {
            return;
        }
        confirm("清理重复球员预览", str, new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda79
            @Override // java.lang.Runnable
            public final void run() {
                GatewayBootActivity.this.m98x10ed075c(str2);
            }
        });
    }

    /* renamed from: lambda$previewDuplicatePlayers$60$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ String m100xc780b033() throws Exception {
        JSONObject jSONObject = new JSONObject(EmbeddedGateway.manage(this, "duplicate_preview", ""));
        int i = jSONObject.getInt("delete_count");
        if (i == 0) {
            return UiStrings.t("没有可清理的未满级重复球员。满级、锁定、阵容内及租借球员均保留。");
        }
        final String string = jSONObject.getString("token");
        final String t = UiStrings.t("发现 " + jSONObject.getInt("duplicate_ids") + " 组同卡ID球员，预计删除 " + i + " 张未满级重复卡（含储备）。\n\n满级卡全部保留；没有满级卡时至少保留等级最高的一张。锁定、任意阵容内和租借球员跳过，不按同名合并不同版本卡。\n\n保留满级卡 " + jSONObject.getInt("full_kept") + " 张，受保护未满级卡 " + jSONObject.getInt("protected_kept") + " 张，异常组跳过 " + jSONObject.getInt("invalid_groups") + " 组。\n\n删除前自动备份，不增加GP或其他奖励。确认清理？");
        runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda15
            @Override // java.lang.Runnable
            public final void run() {
                GatewayBootActivity.this.m99x3a415c9d(t, string);
            }
        });
        return "扫描完成，预计清理 " + i + " 张，等待确认。";
    }

    /* renamed from: lambda$previewStorage$45$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ String m101xfd74fe9c() throws Exception {
        return new JSONObject(EmbeddedGateway.storage(this, "recover", "{}")).getString("message");
    }

    /* renamed from: lambda$previewStorage$46$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m102x26c953dd() {
        task(new Work() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda86
            @Override // org.efootballrevival.runtimeprobe.GatewayBootActivity.Work
            public final String run() {
                return GatewayBootActivity.this.m101xfd74fe9c();
            }
        });
    }

    /* renamed from: lambda$previewStorage$47$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m103x501da91e(int i) {
        if (this.cancelled || gameEntered || i != this.renderEpoch) {
            return;
        }
        confirm("恢复中断的清理", "上次清理未结束。将恢复尚未确认删除的暂存数据，或完成上次已确认的删除，再重新扫描。", new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda57
            @Override // java.lang.Runnable
            public final void run() {
                GatewayBootActivity.this.m102x26c953dd();
            }
        });
    }

    /* renamed from: lambda$previewStorage$50$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m105x3005a736(final int i, final boolean[] zArr, final JSONArray jSONArray, final JSONObject jSONObject, DialogInterface dialogInterface, int i2) {
        if (this.cancelled || gameEntered || i != this.renderEpoch) {
            return;
        }
        boolean z = false;
        for (int i3 = 0; i3 < zArr.length; i3++) {
            JSONObject optJSONObject = jSONArray.optJSONObject(i3);
            if (zArr[i3] && optJSONObject != null && "backups".equals(optJSONObject.optString("id"))) {
                z = true;
            }
        }
        Runnable runnable = new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda42
            @Override // java.lang.Runnable
            public final void run() {
                GatewayBootActivity.this.m104xa2c653a0(jSONObject, jSONArray, zArr, i);
            }
        };
        if (z) {
            confirm("永久删除全部历史备份？", "将删除全部历史发布备份（包括最新一份）及已确认闲置的恢复副本。之后不能用这些备份回滚；当前发布资源、作品和存档保留。此操作不可撤销。", runnable);
        } else {
            runnable.run();
        }
    }

    /* renamed from: lambda$previewStorage$51$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m106x5959fc77(String[] strArr, final boolean[] zArr, final int i, final JSONArray jSONArray, final JSONObject jSONObject, DialogInterface dialogInterface, int i2) {
        showDialog(dialog().setTitle(UiStrings.t("选择清理项目")).setMultiChoiceItems(strArr, zArr, new DialogInterface.OnMultiChoiceClickListener() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda69
            @Override // android.content.DialogInterface.OnMultiChoiceClickListener
            public final void onClick(DialogInterface dialogInterface2, int i3, boolean z) {
                GatewayBootActivity.lambda$previewStorage$48(zArr, dialogInterface2, i3, z);
            }
        }).setNegativeButton(UiStrings.t("取消"), (DialogInterface.OnClickListener) null).setPositiveButton(UiStrings.t("确认清理"), new DialogInterface.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda70
            @Override // android.content.DialogInterface.OnClickListener
            public final void onClick(DialogInterface dialogInterface2, int i3) {
                GatewayBootActivity.this.m105x3005a736(i, zArr, jSONArray, jSONObject, dialogInterface2, i3);
            }
        }).create());
    }

    /* renamed from: lambda$previewStorage$52$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m107x82ae51b8(final int i, String str, final String[] strArr, final boolean[] zArr, final JSONArray jSONArray, final JSONObject jSONObject) {
        if (this.cancelled || gameEntered || i != this.renderEpoch) {
            return;
        }
        showDialog(dialog().setTitle(UiStrings.t("存储占用与清理预览")).setMessage(str).setNegativeButton(UiStrings.t("返回"), (DialogInterface.OnClickListener) null).setPositiveButton(UiStrings.t("选择清理项目"), new DialogInterface.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda78
            @Override // android.content.DialogInterface.OnClickListener
            public final void onClick(DialogInterface dialogInterface, int i2) {
                GatewayBootActivity.this.m106x5959fc77(strArr, zArr, i, jSONArray, jSONObject, dialogInterface, i2);
            }
        }).create());
    }

    /* renamed from: lambda$previewStorage$53$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ String m108xac02a6f9(final int i) throws Exception {
        final JSONObject jSONObject = new JSONObject(EmbeddedGateway.storage(this, "preview", "{}"));
        if (jSONObject.optBoolean("recoveryRequired")) {
            runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda61
                @Override // java.lang.Runnable
                public final void run() {
                    GatewayBootActivity.this.m103x501da91e(i);
                }
            });
            return "发现中断的清理，请先恢复。";
        }
        JSONArray jSONArray = jSONObject.getJSONArray("usage");
        final JSONArray jSONArray2 = jSONObject.getJSONArray("groups");
        StringBuilder sb = new StringBuilder("旧作品接入缓存可单独清理：保留作品、球员与存档，再次使用时重新生成。当前使用和待恢复的资源保留。占用按独立文件统计，共享硬链接不重复计数。若勾选历史备份，将永久删除全部发布备份及已确认闲置的恢复副本。\n\n");
        for (int i2 = 0; i2 < jSONArray.length(); i2++) {
            JSONObject jSONObject2 = jSONArray.getJSONObject(i2);
            sb.append(jSONObject2.getString("label"));
            sb.append("：");
            sb.append(storageSize(jSONObject2.getLong("bytes")));
            sb.append("\n");
        }
        int length = jSONObject.getJSONArray("skipped").length();
        sb.append("\n保留无法确认冗余的项目：");
        sb.append(length);
        sb.append(" 项。\n勾选要清理的类别，执行前会重新核验。");
        for (int i3 = 0; i3 < Math.min(length, 3); i3++) {
            sb.append("\n");
            sb.append(jSONObject.getJSONArray("skipped").getString(i3));
        }
        final String[] strArr = new String[jSONArray2.length()];
        final boolean[] zArr = new boolean[jSONArray2.length()];
        long j = 0;
        for (int i4 = 0; i4 < jSONArray2.length(); i4++) {
            JSONObject jSONObject3 = jSONArray2.getJSONObject(i4);
            j += jSONObject3.getLong("bytes");
            strArr[i4] = jSONObject3.getString("label") + " · " + jSONObject3.getInt("count") + " 项 · 约 " + storageSize(jSONObject3.getLong("bytes"));
            zArr[i4] = (jSONObject3.getString("id").equals("duplicates") || jSONObject3.getString("id").equals("diy_cache")) && jSONObject3.getInt("count") > 0;
        }
        final String sb2 = sb.toString();
        runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda62
            @Override // java.lang.Runnable
            public final void run() {
                GatewayBootActivity.this.m107x82ae51b8(i, sb2, strArr, zArr, jSONArray2, jSONObject);
            }
        });
        return "扫描完成，可回收约 " + storageSize(j) + "；等待选择和确认。";
    }

    /* renamed from: lambda$render$10$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m109x82b15817() {
        prepare(false);
    }

    /* renamed from: lambda$render$11$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m110xac05ad58() {
        render(true);
    }

    /* renamed from: lambda$render$12$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m111xd55a0299() {
        if (gameEntered) {
            m80xc4349fba("请关闭游戏并重新打开，再编辑球员。");
        } else {
            PlayerEditorPanel.show(this);
        }
    }

    /* renamed from: lambda$render$13$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m112xfeae57da() {
        if (gameEntered) {
            m80xc4349fba("请关闭游戏并重新打开，再使用制卡器。");
        } else {
            CardDesignerPanel.show(this);
        }
    }

    /* renamed from: lambda$render$14$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m113x2802ad1b() {
        prepare(true);
    }

    /* renamed from: lambda$render$15$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m114x5157025c() {
        confirm("修复资源", "仅在资源异常时使用，将完整校验并修复资源。存档保留；缺失文件可能需要离线资源包。", new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda77
            @Override // java.lang.Runnable
            public final void run() {
                GatewayBootActivity.this.m113x2802ad1b();
            }
        });
    }

    /* renamed from: lambda$render$16$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m115x7aab579d(boolean z) {
        OnlineUpdate.setTrack(this, z ? OnlineChannel.STABLE : OnlineChannel.BETA);
        render(false);
        checkForUpdate();
    }

    /* renamed from: lambda$render$17$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m116xa3ffacde(final boolean z) {
        confirm(z ? "切换到正式版" : "切换到测试版", z ? TRACK_TO_STABLE : TRACK_TO_BETA, new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda55
            @Override // java.lang.Runnable
            public final void run() {
                GatewayBootActivity.this.m115x7aab579d(z);
            }
        });
    }

    /* renamed from: lambda$render$18$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m117xcd54021f() {
        if (gameEntered) {
            m80xc4349fba("请关闭游戏并重新打开，再导入资源包。");
            return;
        }
        try {
            startActivityForResult(EmbeddedResources.packPicker(), NATIVE_PICK_PACK);
        } catch (ActivityNotFoundException unused) {
            m80xc4349fba("请启用系统文件管理器后重试。");
        }
    }

    /* renamed from: lambda$render$19$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m118xf6a85760() {
        try {
            saveCnNames(this, !cnNames(this));
            render(false);
        } catch (IOException e) {
            m80xc4349fba(e.getMessage());
        }
    }

    /* renamed from: lambda$render$20$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m119x83e7aaf6(int i, String str) {
        if (i != this.renderEpoch || this.cancelled || this.manager) {
            return;
        }
        this.status.setText(UiStrings.t(str));
    }

    /* renamed from: lambda$render$21$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m120xad3c0037(int i) {
        if (i != this.renderEpoch || this.cancelled || this.manager) {
            return;
        }
        this.status.setText(UiStrings.t("资源缺失 · 请安装配套离线资源包后重试。"));
    }

    /* renamed from: lambda$render$22$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m121xd6905578(final int i) {
        try {
            final String inspect = EmbeddedResources.inspect(this);
            runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda66
                @Override // java.lang.Runnable
                public final void run() {
                    GatewayBootActivity.this.m119x83e7aaf6(i, inspect);
                }
            });
        } catch (Exception unused) {
            runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda67
                @Override // java.lang.Runnable
                public final void run() {
                    GatewayBootActivity.this.m120xad3c0037(i);
                }
            });
        }
    }

    /* renamed from: lambda$render$23$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m122xffe4aab9(View view) {
        try {
            startActivity(new Intent("android.intent.action.VIEW", Uri.parse("https://t.me/efootball_73")));
        } catch (ActivityNotFoundException unused) {
            m80xc4349fba("请通过浏览器访问 t.me/efootball_73");
        }
    }

    /* renamed from: lambda$render$4$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ String m123xe116a() throws Exception {
        JSONObject jSONObject = new JSONObject(EmbeddedGateway.manage(this, "max_level", ""));
        return "已升级 " + jSONObject.getInt("changed") + " 名球员，自动加点 " + jSONObject.getInt("allocated") + " 名。";
    }

    /* renamed from: lambda$render$5$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m124x296266ab() {
        task(new Work() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda72
            @Override // org.efootballrevival.runtimeprobe.GatewayBootActivity.Work
            public final String run() {
                return GatewayBootActivity.this.m123xe116a();
            }
        });
    }

    /* renamed from: lambda$render$6$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m125x52b6bbec() {
        confirm("未满级球员升级并加点", "仅将未满级的已持有球员（含储备）升至等级上限，并按位置重新自动分配能力点，覆盖这些球员原有手动加点；已满级球员完全跳过，保留现有加点和剩余点数。技能、增能与阵容保留。操作前自动备份。", new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda74
            @Override // java.lang.Runnable
            public final void run() {
                GatewayBootActivity.this.m124x296266ab();
            }
        });
    }

    /* renamed from: lambda$render$7$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m126x7c0b112d() {
        Intent intent = new Intent("android.intent.action.OPEN_DOCUMENT");
        intent.addCategory("android.intent.category.OPENABLE");
        intent.setType("*/*");
        try {
            this.pickerRequest = 12;
            startActivityForResult(intent, 12);
        } catch (ActivityNotFoundException unused) {
            this.pickerRequest = 0;
            m80xc4349fba("请启用系统文件管理器后重试。");
        }
    }

    /* renamed from: lambda$render$8$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m127xa55f666e() {
        render(false);
    }

    /* renamed from: lambda$render$9$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ String m128xceb3bbaf() throws Exception {
        JSONObject jSONObject = new JSONObject(EmbeddedGateway.manage(this, "summary", ""));
        return UiStrings.t("已持有 " + jSONObject.getInt("players") + " 名球员 · " + jSONObject.getInt("squads") + " 套阵容");
    }

    /* renamed from: lambda$requestGameLaunch$0$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m129x7b0e3dea(Runnable runnable) {
        if (this.telegramMembership == null) {
            this.telegramMembership = new TelegramMembershipGate(this);
        }
        this.telegramMembership.request(runnable);
    }

    /* renamed from: lambda$runStorageClean$54$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ String m130xf83d9dee(boolean[] zArr, JSONArray jSONArray, JSONObject jSONObject) throws Exception {
        JSONArray jSONArray2 = new JSONArray();
        for (int i = 0; i < zArr.length; i++) {
            if (zArr[i] && jSONArray.getJSONObject(i).getInt("count") > 0) {
                jSONArray2.put(jSONArray.getJSONObject(i).getString("id"));
            }
        }
        if (jSONArray2.length() == 0) {
            return "没有选中可清理项目。";
        }
        JSONObject jSONObject2 = new JSONObject();
        jSONObject2.put("token", jSONObject.getString("token"));
        jSONObject2.put("categories", jSONArray2);
        JSONObject jSONObject3 = new JSONObject(EmbeddedGateway.storage(this, "clean", jSONObject2.toString()));
        return "已清理 " + jSONObject3.getInt("removed") + " 项，预计释放 " + storageSize(jSONObject3.getLong("releasedBytes")) + "。\n作品、存档和当前资源保留；系统存储统计可能延迟刷新。";
    }

    /* renamed from: lambda$task$55$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m131x9ce6bd89(boolean z, boolean z2, String str) {
        this.busy = false;
        if (this.cancelled) {
            return;
        }
        setEnabled(true);
        if (z) {
            this.status.setText(UiStrings.t(z2 ? str : "存档读取未完成，请返回后重试。"));
        }
        TextView textView = this.progress;
        if (z && z2) {
            str = "";
        }
        textView.setText(UiStrings.t(str));
        getWindow().clearFlags(128);
    }

    /* renamed from: lambda$task$56$org-efootballrevival-runtimeprobe-GatewayBootActivity, reason: not valid java name */
    /* synthetic */ void m132xc63b12ca(Work work, final boolean z) {
        final String str;
        final boolean z2;
        try {
            str = work.run();
            z2 = true;
        } catch (Exception e) {
            Log.e("V9_SAVE", "operation failed", e);
            DiagnosticLog.record(this, "native-action", "operation failed", e);
            str = UiStrings.t("操作未完成，请重试。\n") + friendly(e);
            z2 = false;
        }
        runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda80
            @Override // java.lang.Runnable
            public final void run() {
                GatewayBootActivity.this.m131x9ce6bd89(z, z2, str);
            }
        });
    }

    @Override // android.app.Activity
    protected void onActivityResult(int i, int i2, Intent intent) {
        File file;
        super.onActivityResult(i, i2, intent);
        if (this.diagnostics.onActivityResult(i, i2, intent)) {
            return;
        }
        LauncherWeb launcherWeb = this.launcherWeb;
        if ((launcherWeb == null || !launcherWeb.onActivityResult(i, i2, intent)) && !CardDesignerPanel.onActivityResult(this, i, i2, intent)) {
            if (i == NATIVE_PICK_PACK) {
                if (i2 != -1) {
                    return;
                }
                final List<Uri> pickedParts = EmbeddedResources.pickedParts(this, intent);
                if (pickedParts.isEmpty()) {
                    return;
                }
                confirm("导入资源包", "已选择 " + pickedParts.size() + " 个文件。将逐个校验后导入资源，约需几分钟；存档不受影响。分卷资源包请确认已全部选上。", new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda48
                    @Override // java.lang.Runnable
                    public final void run() {
                        GatewayBootActivity.this.m69x129e9e0(pickedParts);
                    }
                });
                return;
            }
            if (i == 11 || i == 12) {
                this.pickerRequest = 0;
                if (i2 != -1 || intent == null || intent.getData() == null) {
                    if (i != 11 || (file = this.exported) == null) {
                        return;
                    }
                    file.delete();
                    return;
                }
                final Uri data = intent.getData();
                if (i == 11) {
                    task(new Work() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda49
                        @Override // org.efootballrevival.runtimeprobe.GatewayBootActivity.Work
                        public final String run() {
                            return GatewayBootActivity.this.m70x2a7e3f21(data);
                        }
                    });
                }
                if (i == 12) {
                    confirm("导入存档", "将替换当前进度，导入前自动备份；资源文件保留。确定导入？", new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda50
                        @Override // java.lang.Runnable
                        public final void run() {
                            GatewayBootActivity.this.m72x7d26e9a3(data);
                        }
                    });
                }
            }
        }
    }

    @Override // android.app.Activity
    public void onBackPressed() {
        handleBack();
    }

    @Override // android.app.Activity
    public void onCreate(Bundle bundle) {
        setTheme(android.R.style.Theme.Material.NoActionBar);
        super.onCreate(bundle);
        DiagnosticLog.install(this);
        this.diagnostics = new DiagnosticExport(this, bundle);
        boolean z = false;
        UiStrings.setLanguage(getSharedPreferences("ui-language", 0).getString("language", "zh-CN"));
        getWindow().setStatusBarColor(BACKGROUND);
        getWindow().setNavigationBarColor(BACKGROUND);
        getWindow().getDecorView().setSystemUiVisibility(0);
        if (bundle != null) {
            this.pickerRequest = bundle.getInt("save-picker", 0);
            String string = bundle.getString("save-export", "");
            if (string.matches("export-[0-9]+\\.efsave")) {
                File file = new File(getCacheDir(), string);
                if (file.isFile()) {
                    this.exported = file;
                }
            }
        }
        try {
            this.launcherWeb = new LauncherWeb(this, new LauncherWeb.Fallback() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda64
                @Override // org.efootballrevival.runtimeprobe.LauncherWeb.Fallback
                public final void show(String str) {
                    GatewayBootActivity.this.useNativeLauncher(str);
                }
            });
        } catch (RuntimeException e) {
            Log.w("V9_BOOT", "HTML launcher unavailable, using native screen", e);
            this.launcherWeb = null;
            if (bundle != null && bundle.getBoolean("save-manager", false)) {
                z = true;
            }
            render(z);
        }
        if (Build.VERSION.SDK_INT >= 33) {
            try {
                this.backCallback = BackHook.register(this);
            } catch (RuntimeException e2) {
                Log.w("V9_BOOT", "back callback unavailable", e2);
                this.backCallback = null;
            }
        }
        getWindow().getDecorView().post(new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda65
            @Override // java.lang.Runnable
            public final void run() {
                GatewayBootActivity.this.m73x63d3698c();
            }
        });
    }

    @Override // android.app.Activity
    protected void onDestroy() {
        if (this.backCallback != null && Build.VERSION.SDK_INT >= 33) {
            try {
                BackHook.unregister(this, this.backCallback);
            } catch (RuntimeException unused) {
            }
            this.backCallback = null;
        }
        AntiScamGate antiScamGate = this.antiScam;
        if (antiScamGate != null) {
            antiScamGate.destroy();
        }
        TelegramMembershipGate telegramMembershipGate = this.telegramMembership;
        if (telegramMembershipGate != null) {
            telegramMembershipGate.destroy();
        }
        LauncherWeb launcherWeb = this.launcherWeb;
        if (launcherWeb != null) {
            launcherWeb.destroy();
        }
        CardDesignerPanel.destroy(this);
        this.cancelled = true;
        super.onDestroy();
    }

    @Override // android.app.Activity
    protected void onPause() {
        ApkUpdater.activityPaused(this);
        TelegramMembershipGate telegramMembershipGate = this.telegramMembership;
        if (telegramMembershipGate != null) {
            telegramMembershipGate.pause();
        }
        super.onPause();
    }

    @Override // android.app.Activity
    protected void onResume() {
        super.onResume();
        TelegramMembershipGate telegramMembershipGate = this.telegramMembership;
        if (telegramMembershipGate != null) {
            telegramMembershipGate.resume();
        }
        ApkUpdater.activityResumed(this);
        LauncherWeb launcherWeb = this.launcherWeb;
        if (launcherWeb != null) {
            launcherWeb.resumed();
        }
        Runnable runnable = this.afterInstallPermission;
        this.afterInstallPermission = null;
        if (runnable == null || !ApkUpdater.canInstall(this)) {
            return;
        }
        runnable.run();
    }

    @Override // android.app.Activity
    protected void onSaveInstanceState(Bundle bundle) {
        bundle.putBoolean("save-manager", this.manager);
        bundle.putInt("save-picker", this.pickerRequest);
        File file = this.exported;
        if (file != null) {
            bundle.putString("save-export", file.getName());
        }
        this.diagnostics.saveState(bundle);
        super.onSaveInstanceState(bundle);
    }

    void openFullApk(OnlineChannel.App app, boolean z) {
        try {
            startActivity(new Intent("android.intent.action.VIEW", Uri.parse(app.urls.get(0))));
        } catch (ActivityNotFoundException unused) {
            m80xc4349fba("请安装浏览器后重试。");
        }
        if (z) {
            finish();
        }
    }

    void requestGameLaunch(final Runnable runnable) {
        if (this.antiScam == null) {
            this.antiScam = new AntiScamGate(this);
        }
        this.antiScam.request(new Runnable() { // from class: org.efootballrevival.runtimeprobe.GatewayBootActivity$$ExternalSyntheticLambda6
            @Override // java.lang.Runnable
            public final void run() {
                GatewayBootActivity.this.m129x7b0e3dea(runnable);
            }
        });
    }
}
