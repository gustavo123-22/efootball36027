package org.efootballrevival.runtimeprobe;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.res.Resources;
import android.net.Uri;
import android.util.AtomicFile;
import android.view.View;
import fi.iki.elonen.NanoHTTPD;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import org.efootballrevival.runtimeprobe.TelegramVerification;
import org.json.JSONObject;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
final class TelegramMembershipGate {
    private static final String GROUP_URL = "https://t.me/efootball_73";
    private final AtomicFile accepted;
    private final Activity activity;
    private boolean closed;
    private Runnable continuation;
    private AlertDialog dialog;
    private boolean enabled;
    private String epoch;
    private final TelegramVerification.JoinFlow flow = new TelegramVerification.JoinFlow();
    private boolean paused;
    private String version;
    private boolean versionKnown;

    TelegramMembershipGate(Activity activity) {
        this.epoch = "1";
        this.version = "";
        this.enabled = true;
        this.activity = activity;
        this.accepted = new AtomicFile(new File(activity.getNoBackupFilesDir(), "tg-membership.json"));
        try {
            InputStream open = activity.getAssets().open("telegram-membership.json");
            try {
                JSONObject jSONObject = new JSONObject(read(open));
                this.enabled = jSONObject.getBoolean("enabled");
                this.epoch = jSONObject.optString("epoch", "1");
                if (open != null) {
                    open.close();
                }
            } finally {
            }
        } catch (Exception unused) {
        }
        try {
            PackageInfo packageInfo = activity.getPackageManager().getPackageInfo(activity.getPackageName(), 0);
            this.version = TelegramVerification.versionKey("local-confirmation/" + this.epoch, packageInfo.versionCode, packageInfo.versionName, packageInfo.lastUpdateTime);
            this.versionKnown = true;
        } catch (Exception unused2) {
        }
    }

    private void confirm() {
        if (this.closed || this.paused || this.dialog == null || !this.flow.canConfirm()) {
            return;
        }
        FileOutputStream fileOutputStream = null;
        if (this.versionKnown) {
            try {
                FileOutputStream startWrite = this.accepted.startWrite();
                try {
                    startWrite.write(new JSONObject().put("version", this.version).toString().getBytes(StandardCharsets.UTF_8));
                    this.accepted.finishWrite(startWrite);
                } catch (Exception unused) {
                    fileOutputStream = startWrite;
                    if (fileOutputStream != null) {
                        this.accepted.failWrite(fileOutputStream);
                    }
                    this.dialog.setMessage("Could not save your confirmation. Please retry.");
                    return;
                }
            } catch (Exception unused2) {
            }
        }
        Runnable runnable = this.continuation;
        this.continuation = null;
        AlertDialog alertDialog = this.dialog;
        this.dialog = null;
        this.flow.reset();
        alertDialog.dismiss();
        if (runnable == null || this.activity.isFinishing()) {
            return;
        }
        runnable.run();
    }

    static /* synthetic */ void lambda$request$0(DialogInterface dialogInterface, int i) {
    }

    static /* synthetic */ void lambda$request$1(DialogInterface dialogInterface, int i) {
    }

    private void openGroup() {
        if (this.closed || this.paused || this.dialog == null) {
            return;
        }
        try {
            this.activity.startActivity(new Intent("android.intent.action.VIEW", Uri.parse(GROUP_URL)));
            this.flow.opened();
        } catch (RuntimeException unused) {
            this.dialog.setMessage("Could not open the group link. Install Telegram or enable a browser, then try again.");
        }
    }

    private static String read(InputStream inputStream) throws IOException {
        ByteArrayOutputStream byteArrayOutputStream = new ByteArrayOutputStream();
        byte[] bArr = new byte[NanoHTTPD.HTTPSession.MAX_HEADER_SIZE];
        while (true) {
            int read = inputStream.read(bArr);
            if (read == -1) {
                return new String(byteArrayOutputStream.toByteArray(), StandardCharsets.UTF_8);
            }
            if (byteArrayOutputStream.size() + read > 8192) {
                throw new IOException("Record too large");
            }
            byteArrayOutputStream.write(bArr, 0, read);
        }
    }

    void destroy() {
        this.closed = true;
        this.continuation = null;
        this.flow.reset();
        AlertDialog alertDialog = this.dialog;
        this.dialog = null;
        if (alertDialog != null) {
            alertDialog.dismiss();
        }
    }

    /* renamed from: lambda$request$2$org-efootballrevival-runtimeprobe-TelegramMembershipGate, reason: not valid java name */
    /* synthetic */ void m246xc31d92e0(AlertDialog alertDialog, DialogInterface dialogInterface) {
        if (this.dialog == alertDialog) {
            this.dialog = null;
            this.continuation = null;
            this.flow.reset();
        }
    }

    /* renamed from: lambda$request$3$org-efootballrevival-runtimeprobe-TelegramMembershipGate, reason: not valid java name */
    /* synthetic */ void m247x500aa9ff(View view) {
        confirm();
    }

    /* renamed from: lambda$request$4$org-efootballrevival-runtimeprobe-TelegramMembershipGate, reason: not valid java name */
    /* synthetic */ void m248xdcf7c11e(View view) {
        openGroup();
    }

    void pause() {
        this.paused = true;
        this.flow.pause();
    }

    void request(Runnable runnable) {
        if (this.closed || this.activity.isFinishing() || this.dialog != null) {
            return;
        }
        String str = "";
        if (this.versionKnown) {
            try {
                FileInputStream openRead = this.accepted.openRead();
                try {
                    str = new JSONObject(read(openRead)).getString("version");
                    if (openRead != null) {
                        openRead.close();
                    }
                } finally {
                }
            } catch (Exception unused) {
            }
        }
        if (!TelegramVerification.needsVerification(this.enabled, Resources.getSystem().getConfiguration().getLocales().get(0).getLanguage(), this.version, str)) {
            runnable.run();
            return;
        }
        this.continuation = runnable;
        this.flow.reset();
        final AlertDialog create = new AlertDialog.Builder(this.activity).setTitle("Join our Telegram group").setMessage("Open our group, then return here and tap 'I have joined'. This is your confirmation; the game does not check your Telegram membership.").setPositiveButton("I have joined", (DialogInterface.OnClickListener) null).setNeutralButton("Join group", new DialogInterface.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.TelegramMembershipGate$$ExternalSyntheticLambda0
            @Override // android.content.DialogInterface.OnClickListener
            public final void onClick(DialogInterface dialogInterface, int i) {
                TelegramMembershipGate.lambda$request$0(dialogInterface, i);
            }
        }).setNegativeButton("Later", new DialogInterface.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.TelegramMembershipGate$$ExternalSyntheticLambda1
            @Override // android.content.DialogInterface.OnClickListener
            public final void onClick(DialogInterface dialogInterface, int i) {
                TelegramMembershipGate.lambda$request$1(dialogInterface, i);
            }
        }).create();
        this.dialog = create;
        create.setOnDismissListener(new DialogInterface.OnDismissListener() { // from class: org.efootballrevival.runtimeprobe.TelegramMembershipGate$$ExternalSyntheticLambda2
            @Override // android.content.DialogInterface.OnDismissListener
            public final void onDismiss(DialogInterface dialogInterface) {
                TelegramMembershipGate.this.m246xc31d92e0(create, dialogInterface);
            }
        });
        create.show();
        create.getButton(-1).setEnabled(false);
        create.getButton(-1).setOnClickListener(new View.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.TelegramMembershipGate$$ExternalSyntheticLambda3
            @Override // android.view.View.OnClickListener
            public final void onClick(View view) {
                TelegramMembershipGate.this.m247x500aa9ff(view);
            }
        });
        create.getButton(-3).setOnClickListener(new View.OnClickListener() { // from class: org.efootballrevival.runtimeprobe.TelegramMembershipGate$$ExternalSyntheticLambda4
            @Override // android.view.View.OnClickListener
            public final void onClick(View view) {
                TelegramMembershipGate.this.m248xdcf7c11e(view);
            }
        });
    }

    void resume() {
        this.paused = false;
        this.flow.resume();
        AlertDialog alertDialog = this.dialog;
        if (alertDialog != null) {
            alertDialog.getButton(-1).setEnabled(this.flow.canConfirm());
        }
    }
}
