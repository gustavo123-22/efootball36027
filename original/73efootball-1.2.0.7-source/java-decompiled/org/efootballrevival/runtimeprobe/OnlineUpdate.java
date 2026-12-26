package org.efootballrevival.runtimeprobe;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Log;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.HashMap;
import java.util.Map;
import org.efootballrevival.runtimeprobe.OnlineBundle;
import org.efootballrevival.runtimeprobe.OnlineChannel;
import org.efootballrevival.runtimeprobe.ResourceInstaller;
import org.json.JSONException;
import org.json.JSONObject;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
public final class OnlineUpdate {
    static final String BOOTSTRAP_ASSET = "resource-bootstrap/online.txt";
    private static final String PREFS = "online-update";
    private static final Map<String, OnlineChannel.Channel> cached = new HashMap();

    interface Pick<T> {
        T from(OnlineChannel.Channel channel) throws IOException;
    }

    private OnlineUpdate() {
    }

    public static String apkRoute(Context context) {
        String string = context.getSharedPreferences(PREFS, 0).getString("apkRoute", "");
        if (!string.isEmpty()) {
            return string;
        }
        String route = route(context);
        return route.isEmpty() ? "" : ApkUpdater.host(route);
    }

    public static boolean betaAvailable(Context context) {
        if (!enabled(context)) {
            return false;
        }
        try {
            return bootstrap(context).has(OnlineChannel.BETA);
        } catch (IOException unused) {
            return false;
        }
    }

    static OnlineChannel.Bootstrap bootstrap(Context context) throws IOException {
        InputStream open = context.getAssets().open(BOOTSTRAP_ASSET);
        try {
            OnlineChannel.Bootstrap parseBootstrap = OnlineChannel.parseBootstrap(open);
            if (open != null) {
                open.close();
            }
            return parseBootstrap;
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
    }

    public static JSONObject changelog(Context context) throws IOException {
        try {
            return new JSONObject(new String(OnlineChannel.fetchFirst(OnlineChannel.siblingUrls(bootstrap(context), OnlineChannel.STABLE, "changelog.json"), quickFetcher(), 1048576), StandardCharsets.UTF_8));
        } catch (JSONException e) {
            throw new IOException("changelog unreadable", e);
        }
    }

    public static OnlineChannel.Channel channel(Context context) throws IOException {
        OnlineChannel.Bootstrap bootstrap = bootstrap(context);
        String track = track(context);
        if (!bootstrap.has(track)) {
            track = OnlineChannel.STABLE;
        }
        return channel(context, bootstrap, track);
    }

    private static synchronized OnlineChannel.Channel channel(Context context, OnlineChannel.Bootstrap bootstrap, String str) throws IOException {
        synchronized (OnlineUpdate.class) {
            Map<String, OnlineChannel.Channel> map = cached;
            OnlineChannel.Channel channel = map.get(str);
            if (channel != null) {
                return channel;
            }
            SharedPreferences sharedPreferences = context.getSharedPreferences(PREFS, 0);
            OnlineChannel.Channel fetch = OnlineChannel.fetch(bootstrap, str, quickFetcher(), sharedPreferences.getLong("serial." + str, 0L));
            sharedPreferences.edit().putLong("serial." + str, fetch.serial).apply();
            map.put(str, fetch);
            return fetch;
        }
    }

    public static boolean enabled(Context context) {
        try {
            String[] list = context.getAssets().list("resource-bootstrap");
            if (list != null) {
                return Arrays.asList(list).contains("online.txt");
            }
            return false;
        } catch (IOException unused) {
            return false;
        }
    }

    static OnlineChannel.Fetcher fetcher() {
        return new OnlineChannel.Http(15000, 30000);
    }

    private static <T> T firstAnswer(Context context, Pick<T> pick) throws IOException {
        IOException e;
        OnlineChannel.Bootstrap bootstrap = bootstrap(context);
        if (OnlineChannel.BETA.equals(track(context)) && bootstrap.has(OnlineChannel.BETA)) {
            try {
                T from = pick.from(channel(context, bootstrap, OnlineChannel.BETA));
                if (from != null) {
                    return from;
                }
            } catch (IOException e2) {
                e = e2;
            }
        }
        e = null;
        try {
            return pick.from(channel(context, bootstrap, OnlineChannel.STABLE));
        } catch (IOException e3) {
            if (e != null) {
                e3.addSuppressed(e);
            }
            throw e3;
        }
    }

    static /* synthetic */ OnlineChannel.Bundle lambda$resources$1(Context context, final String str) throws IOException {
        OnlineChannel.Bundle bundle = (OnlineChannel.Bundle) firstAnswer(context, new Pick() { // from class: org.efootballrevival.runtimeprobe.OnlineUpdate$$ExternalSyntheticLambda0
            @Override // org.efootballrevival.runtimeprobe.OnlineUpdate.Pick
            public final Object from(OnlineChannel.Channel channel) {
                OnlineChannel.Bundle bundle2;
                bundle2 = channel.bundles.get(str);
                return bundle2;
            }
        });
        if (bundle != null) {
            return bundle.withRouteFirst(route(context));
        }
        throw new IOException("RESOURCE_NOT_PUBLISHED " + str);
    }

    public static OnlineChannel.App newerApp(Context context) {
        if (!enabled(context)) {
            return null;
        }
        try {
            OnlineChannel.App app = channel(context).app;
            long longVersionCode = context.getPackageManager().getPackageInfo(context.getPackageName(), 0).getLongVersionCode();
            if (app == null || app.versionCode <= longVersionCode) {
                return null;
            }
            if (app.urls.isEmpty()) {
                return null;
            }
            return app;
        } catch (Exception e) {
            Log.w("V9_UPDATE", "update check skipped", e);
            return null;
        }
    }

    static byte[] newerManifest(Context context, final long j, String str) throws IOException {
        OnlineChannel.Bundle bundle = (OnlineChannel.Bundle) firstAnswer(context.getApplicationContext(), new Pick() { // from class: org.efootballrevival.runtimeprobe.OnlineUpdate$$ExternalSyntheticLambda1
            @Override // org.efootballrevival.runtimeprobe.OnlineUpdate.Pick
            public final Object from(OnlineChannel.Channel channel) {
                OnlineChannel.Bundle resourcesFor;
                resourcesFor = channel.resourcesFor(j);
                return resourcesFor;
            }
        });
        if (bundle == null || bundle.manifestSha256.equals(str)) {
            return null;
        }
        return OnlineChannel.fetchObject(bundle, bundle.manifestSha256, 8388608, quickFetcher());
    }

    public static OnlineChannel.Bundle published(Context context, final String str) throws IOException {
        return (OnlineChannel.Bundle) firstAnswer(context.getApplicationContext(), new Pick() { // from class: org.efootballrevival.runtimeprobe.OnlineUpdate$$ExternalSyntheticLambda3
            @Override // org.efootballrevival.runtimeprobe.OnlineUpdate.Pick
            public final Object from(OnlineChannel.Channel channel) {
                OnlineChannel.Bundle bundle;
                bundle = channel.bundles.get(str);
                return bundle;
            }
        });
    }

    static OnlineChannel.Fetcher quickFetcher() {
        return new OnlineChannel.Http(6000, 10000);
    }

    public static synchronized void refresh() {
        synchronized (OnlineUpdate.class) {
            cached.clear();
        }
    }

    public static boolean required(Context context, OnlineChannel.App app) {
        try {
            return app.minVersionCode > context.getPackageManager().getPackageInfo(context.getPackageName(), 0).getLongVersionCode();
        } catch (Exception unused) {
            return false;
        }
    }

    public static ResourceInstaller.Source resources(Context context, final String str) {
        final Context applicationContext = context.getApplicationContext();
        DownloadRoutes.attach(applicationContext.getFilesDir());
        return new OnlineBundle(new OnlineBundle.Lookup() { // from class: org.efootballrevival.runtimeprobe.OnlineUpdate$$ExternalSyntheticLambda2
            @Override // org.efootballrevival.runtimeprobe.OnlineBundle.Lookup
            public final OnlineChannel.Bundle bundle() {
                return OnlineUpdate.lambda$resources$1(applicationContext, str);
            }
        }, fetcher(), 3).withOldFiles(OnlineBundle.installedFiles(applicationContext.getFilesDir())).withPinnedRoute(!route(applicationContext).isEmpty());
    }

    public static String route(Context context) {
        return context.getSharedPreferences(PREFS, 0).getString("route", "");
    }

    public static void setApkRoute(Context context, String str) {
        SharedPreferences.Editor edit = context.getSharedPreferences(PREFS, 0).edit();
        if (str == null) {
            str = "";
        }
        edit.putString("apkRoute", str).apply();
    }

    public static void setRoute(Context context, String str) {
        SharedPreferences.Editor edit = context.getSharedPreferences(PREFS, 0).edit();
        if (str == null) {
            str = "";
        }
        edit.putString("route", str).apply();
    }

    public static synchronized void setTrack(Context context, String str) {
        synchronized (OnlineUpdate.class) {
            context.getSharedPreferences(PREFS, 0).edit().putString("track", OnlineChannel.BETA.equals(str) ? OnlineChannel.BETA : OnlineChannel.STABLE).apply();
        }
    }

    public static boolean shouldPrompt(Context context, OnlineChannel.App app, boolean z) {
        return z || context.getSharedPreferences(PREFS, 0).getLong("skip.app", 0L) != app.versionCode;
    }

    public static void skip(Context context, long j) {
        context.getSharedPreferences(PREFS, 0).edit().putLong("skip.app", j).apply();
    }

    public static String track(Context context) {
        String string = context.getSharedPreferences(PREFS, 0).getString("track", OnlineChannel.STABLE);
        return OnlineChannel.BETA.equals(string) ? string : OnlineChannel.STABLE;
    }
}
