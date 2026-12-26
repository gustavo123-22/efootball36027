package org.efootballrevival.runtimeprobe;

import android.app.Activity;
import android.app.Fragment;
import android.app.FragmentManager;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.util.Log;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import org.efootballrevival.runtimeprobe.MlSaveTransfer;
import org.json.JSONObject;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
final class MlSaveTransfer {
    private static final String FRAGMENT = "ml-save-transfer";
    private static final long LIMIT = 67108864;
    private static final int REQ_EXPORT = 7361;
    private static final int REQ_IMPORT = 7362;
    private static final String TAG = "ML_SAVES";

    public static final class Picker extends Fragment {
        private void finish(String str, String str2) {
            remove();
            MlSaveTransfer.done(str, str2);
        }

        static /* synthetic */ void lambda$onActivityResult$0(int i, String str, Activity activity, Uri uri, String str2, String str3) {
            String str4;
            FileInputStream fileInputStream;
            OutputStream openOutputStream;
            if (i == MlSaveTransfer.REQ_EXPORT) {
                try {
                    fileInputStream = new FileInputStream(new File(str));
                    try {
                        openOutputStream = activity.getContentResolver().openOutputStream(uri, "wt");
                        try {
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
                } catch (IOException | RuntimeException e) {
                    Log.w(MlSaveTransfer.TAG, "export copy failed", e);
                    str4 = "{\"error\":\"导出没有完成，请重试\",\"reason\":\"write-failed\"}";
                }
                if (openOutputStream == null) {
                    throw new IOException("no output");
                }
                MlSaveTransfer.copy(fileInputStream, openOutputStream, MlSaveTransfer.LIMIT);
                str4 = "{\"ok\":true}";
                if (openOutputStream != null) {
                    openOutputStream.close();
                }
                fileInputStream.close();
                new File(str).delete();
            } else {
                JSONObject call = MlSaveTransfer.call(activity, "/api/saves/import_target", str2);
                String optString = call.optString("path", "");
                if (call.has("error") || optString.isEmpty()) {
                    str4 = call.toString();
                } else {
                    try {
                        InputStream openInputStream = activity.getContentResolver().openInputStream(uri);
                        try {
                            FileOutputStream fileOutputStream = new FileOutputStream(optString);
                            try {
                                if (openInputStream == null) {
                                    throw new IOException("no input");
                                }
                                MlSaveTransfer.copy(openInputStream, fileOutputStream, MlSaveTransfer.LIMIT);
                                String jSONObject = MlSaveTransfer.call(activity, "/api/saves/import", str2).toString();
                                fileOutputStream.close();
                                if (openInputStream != null) {
                                    openInputStream.close();
                                }
                                str4 = jSONObject;
                            } finally {
                            }
                        } catch (Throwable th3) {
                            if (openInputStream != null) {
                                try {
                                    openInputStream.close();
                                } catch (Throwable th4) {
                                    th3.addSuppressed(th4);
                                }
                            }
                            throw th3;
                        }
                    } catch (IOException | RuntimeException e2) {
                        Log.w(MlSaveTransfer.TAG, "import copy failed", e2);
                        new File(optString).delete();
                        str4 = "too-large".equals(e2.getMessage()) ? "{\"error\":\"存档文件太大\",\"reason\":\"too-large\"}" : "{\"error\":\"没能读取这个文件\",\"reason\":\"read-failed\"}";
                    }
                }
            }
            MlSaveTransfer.done(str3, str4);
        }

        private void remove() {
            try {
                if (getFragmentManager() != null) {
                    getFragmentManager().beginTransaction().remove(this).commitAllowingStateLoss();
                }
            } catch (RuntimeException unused) {
            }
        }

        @Override // android.app.Fragment
        public void onActivityResult(final int i, int i2, Intent intent) {
            Bundle arguments = getArguments();
            final String string = arguments.getString("kind");
            final String string2 = arguments.getString("slot");
            final String string3 = arguments.getString("path");
            final Uri data = (i2 != -1 || intent == null) ? null : intent.getData();
            if (data == null) {
                finish(string, "{\"cancelled\":true}");
                return;
            }
            final Activity activity = getActivity();
            if (activity == null) {
                MlSaveTransfer.done(string, "{\"error\":\"操作没有完成，请重试\",\"reason\":\"exception\"}");
                return;
            }
            remove();
            Thread thread = new Thread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlSaveTransfer$Picker$$ExternalSyntheticLambda0
                @Override // java.lang.Runnable
                public final void run() {
                    MlSaveTransfer.Picker.lambda$onActivityResult$0(i, string3, activity, data, string2, string);
                }
            }, "ml-save-copy");
            thread.setDaemon(true);
            thread.start();
        }

        @Override // android.app.Fragment
        public void onCreate(Bundle bundle) {
            super.onCreate(bundle);
            if (bundle != null) {
                return;
            }
            Bundle arguments = getArguments();
            String string = arguments.getString("kind");
            Intent intent = new Intent("export".equals(string) ? "android.intent.action.CREATE_DOCUMENT" : "android.intent.action.OPEN_DOCUMENT");
            intent.addCategory("android.intent.category.OPENABLE");
            if ("export".equals(string)) {
                intent.setType("application/octet-stream");
                intent.putExtra("android.intent.extra.TITLE", arguments.getString("name"));
            } else {
                intent.setType("*/*");
            }
            try {
                startActivityForResult(intent, "export".equals(string) ? MlSaveTransfer.REQ_EXPORT : MlSaveTransfer.REQ_IMPORT);
            } catch (RuntimeException e) {
                Log.w(MlSaveTransfer.TAG, "no document picker", e);
                finish(string, "{\"error\":\"请启用系统文件管理器后重试\",\"reason\":\"no-picker\"}");
            }
        }
    }

    private MlSaveTransfer() {
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static void attach(Activity activity, String str, String str2, String str3, String str4) {
        try {
            FragmentManager fragmentManager = activity.getFragmentManager();
            Fragment findFragmentByTag = fragmentManager.findFragmentByTag(FRAGMENT);
            if (findFragmentByTag != null) {
                fragmentManager.beginTransaction().remove(findFragmentByTag).commitAllowingStateLoss();
            }
            Picker picker = new Picker();
            Bundle bundle = new Bundle();
            bundle.putString("kind", str);
            bundle.putString("slot", str2);
            bundle.putString("path", str3);
            bundle.putString("name", str4);
            picker.setArguments(bundle);
            fragmentManager.beginTransaction().add(picker, FRAGMENT).commitAllowingStateLoss();
        } catch (RuntimeException e) {
            Log.w(TAG, "picker fragment failed", e);
            done(str, "{\"error\":\"系统文件选择器打不开\",\"reason\":\"no-picker\"}");
        }
    }

    static JSONObject call(Activity activity, String str, String str2) {
        try {
            return new JSONObject(EmbeddedGateway.manage(activity, "iml_api", new JSONObject().put("method", "POST").put("path", str).put("body", new JSONObject().put("slot", str2).toString()).toString()));
        } catch (Exception e) {
            Log.w(TAG, str + " failed", e);
            try {
                return new JSONObject().put("error", "数据暂时不可用").put("reason", "exception");
            } catch (Exception unused) {
                return new JSONObject();
            }
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static long copy(InputStream inputStream, OutputStream outputStream, long j) throws IOException {
        byte[] bArr = new byte[65536];
        long j2 = 0;
        while (true) {
            int read = inputStream.read(bArr);
            if (read <= 0) {
                outputStream.flush();
                return j2;
            }
            j2 += read;
            if (j2 > j) {
                throw new IOException("too-large");
            }
            outputStream.write(bArr, 0, read);
        }
    }

    static void done(String str, String str2) {
        MlLeaguePanel.saveTransferDone(str, str2);
    }

    static /* synthetic */ void lambda$start$2(final Activity activity, final String str, final String str2) {
        JSONObject call = call(activity, "/api/saves/export", str);
        final String optString = call.optString("path", "");
        final String optString2 = call.optString("name", "");
        if (call.has("error") || optString.isEmpty()) {
            done(str2, call.toString());
        } else {
            activity.runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlSaveTransfer$$ExternalSyntheticLambda2
                @Override // java.lang.Runnable
                public final void run() {
                    MlSaveTransfer.attach(activity, str2, str, optString, optString2);
                }
            });
        }
    }

    static boolean start(final Activity activity, final String str, final String str2) {
        if (activity == null || str2 == null) {
            return false;
        }
        if (!"export".equals(str) && !"import".equals(str)) {
            return false;
        }
        if ("import".equals(str)) {
            activity.runOnUiThread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlSaveTransfer$$ExternalSyntheticLambda0
                @Override // java.lang.Runnable
                public final void run() {
                    MlSaveTransfer.attach(activity, str, str2, null, null);
                }
            });
            return true;
        }
        Thread thread = new Thread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.MlSaveTransfer$$ExternalSyntheticLambda1
            @Override // java.lang.Runnable
            public final void run() {
                MlSaveTransfer.lambda$start$2(activity, str2, str);
            }
        }, "ml-save-export");
        thread.setDaemon(true);
        thread.start();
        return true;
    }
}
