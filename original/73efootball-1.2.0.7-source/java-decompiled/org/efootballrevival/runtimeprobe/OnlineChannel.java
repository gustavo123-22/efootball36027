package org.efootballrevival.runtimeprobe;

import fi.iki.elonen.NanoHTTPD;
import java.io.ByteArrayOutputStream;
import java.io.Closeable;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.PublicKey;
import java.security.Signature;
import java.security.spec.X509EncodedKeySpec;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Base64;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.TreeMap;
import java.util.function.Function;
import java.util.function.ToIntFunction;
import org.efootballrevival.runtimeprobe.OnlineChannel;
import org.efootballrevival.runtimeprobe.SegmentedDownload;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
public final class OnlineChannel {
    public static final String BETA = "beta";
    public static final int MAX_CHANNEL_BYTES = 262144;
    public static final String STABLE = "stable";

    public static final class App {
        public final long bytes;
        public final long minVersionCode;
        public final String notes;
        public final String notesEn;
        public final String sha256;
        public final List<String> urls;
        public final long versionCode;
        public final String versionName;

        App(long j, long j2, long j3, String str, String str2, String str3, String str4, List<String> list) {
            this.versionCode = j;
            this.minVersionCode = j2;
            this.bytes = j3;
            this.versionName = str;
            this.sha256 = str2;
            this.notes = str3;
            this.notesEn = str4;
            this.urls = list;
        }

        public String notesFor(String str) {
            return ((str == null || !str.startsWith("zh")) && !this.notesEn.isEmpty()) ? this.notesEn : this.notes;
        }
    }

    public static final class Bootstrap {
        public final PublicKey key;
        public final Map<String, List<String>> tracks;

        Bootstrap(Map<String, List<String>> map, PublicKey publicKey) {
            this.tracks = map;
            this.key = publicKey;
        }

        public List<String> channels(String str) {
            return this.tracks.getOrDefault(str, Collections.emptyList());
        }

        public boolean has(String str) {
            return !channels(str).isEmpty();
        }
    }

    public static final class Bundle {
        public final Map<String, List<FileDelta>> fileDeltas;
        public final long manifestBytes;
        public final String manifestSha256;
        public final List<String> objectUrls;
        public final List<PackPart> pack;
        public final Map<String, String> packLinks;

        Bundle(String str, long j, List<String> list) {
            this(str, j, list, Collections.emptyList());
        }

        Bundle(String str, long j, List<String> list, List<PackPart> list2) {
            this(str, j, list, list2, Collections.emptyMap());
        }

        Bundle(String str, long j, List<String> list, List<PackPart> list2, Map<String, String> map) {
            this(str, j, list, list2, map, Collections.emptyMap());
        }

        Bundle(String str, long j, List<String> list, List<PackPart> list2, Map<String, String> map, Map<String, List<FileDelta>> map2) {
            this.manifestSha256 = str;
            this.manifestBytes = j;
            this.objectUrls = list;
            this.pack = list2;
            this.packLinks = map;
            this.fileDeltas = map2;
        }

        public long packBytes() {
            Iterator<PackPart> it = this.pack.iterator();
            long j = 0;
            while (it.hasNext()) {
                j += it.next().bytes;
            }
            return j;
        }

        public List<String> urlsFor(String str) {
            ArrayList arrayList = new ArrayList();
            Iterator<String> it = this.objectUrls.iterator();
            while (it.hasNext()) {
                arrayList.add(it.next().replace("{sha256}", str));
            }
            return arrayList;
        }

        public Bundle withRouteFirst(String str) {
            if (str == null || !this.objectUrls.contains(str) || this.objectUrls.get(0).equals(str)) {
                return this;
            }
            ArrayList arrayList = new ArrayList();
            arrayList.add(str);
            for (String str2 : this.objectUrls) {
                if (!str2.equals(str)) {
                    arrayList.add(str2);
                }
            }
            return new Bundle(this.manifestSha256, this.manifestBytes, Collections.unmodifiableList(arrayList), this.pack, this.packLinks, this.fileDeltas);
        }

        public Bundle withTemplateOrder(int[] iArr) {
            if (iArr.length != this.objectUrls.size()) {
                return this;
            }
            ArrayList arrayList = new ArrayList();
            int i = 0;
            boolean z = true;
            while (i < iArr.length) {
                arrayList.add(this.objectUrls.get(iArr[i]));
                z &= iArr[i] == i;
                i++;
            }
            return z ? this : new Bundle(this.manifestSha256, this.manifestBytes, Collections.unmodifiableList(arrayList), this.pack, this.packLinks, this.fileDeltas);
        }
    }

    public static final class Channel {
        public final App app;
        public final Map<String, Bundle> bundles;
        public final List<Delta> deltas;
        final TreeMap<Long, String> resources;
        public final long serial;
        public final String track;

        Channel(String str, long j, App app, Map<String, Bundle> map, TreeMap<Long, String> treeMap, List<Delta> list) {
            this.track = str;
            this.serial = j;
            this.app = app;
            this.bundles = map;
            this.resources = treeMap;
            this.deltas = list;
        }

        public List<Delta> deltasFrom(long j) {
            ArrayList arrayList = new ArrayList();
            for (Delta delta : this.deltas) {
                if (delta.fromVersionCode == j) {
                    arrayList.add(delta);
                }
            }
            return arrayList;
        }

        public Bundle resourcesFor(long j) {
            Map.Entry<Long, String> floorEntry = this.resources.floorEntry(Long.valueOf(j));
            if (floorEntry == null) {
                return null;
            }
            return this.bundles.get(floorEntry.getValue());
        }
    }

    public static final class Delta {
        public final long bytes;
        public final long fromVersionCode;
        public final String sha256;
        public final String url;

        Delta(long j, long j2, String str, String str2) {
            this.fromVersionCode = j;
            this.bytes = j2;
            this.sha256 = str;
            this.url = str2;
        }
    }

    public interface Fetcher {

        public static final class Response implements Closeable {
            public final InputStream body;
            private final Closeable owner;
            public final boolean partial;

            public Response(InputStream inputStream, boolean z, Closeable closeable) {
                this.body = inputStream;
                this.partial = z;
                this.owner = closeable;
            }

            public void abort() {
                try {
                    Closeable closeable = this.owner;
                    if (closeable != null) {
                        closeable.close();
                    }
                } catch (IOException unused) {
                }
                try {
                    this.body.close();
                } catch (IOException | RuntimeException unused2) {
                }
            }

            @Override // java.io.Closeable, java.lang.AutoCloseable
            public void close() throws IOException {
                try {
                    this.body.close();
                } finally {
                    Closeable closeable = this.owner;
                    if (closeable != null) {
                        closeable.close();
                    }
                }
            }
        }

        Response open(String str, long j) throws IOException;

        default Response open(String str, long j, long j2) throws IOException {
            throw new SegmentedDownload.Unsupported("closed ranges not supported by this fetcher");
        }
    }

    public static final class FileDelta {
        public final String oldSha256;
        public final long patchBytes;
        public final String patchSha256;

        FileDelta(String str, long j, String str2) {
            this.oldSha256 = str;
            this.patchBytes = j;
            this.patchSha256 = str2;
        }
    }

    public static final class Http implements Fetcher {
        final int connectMs;
        final int readMs;

        public Http(int i, int i2) {
            this.connectMs = i;
            this.readMs = i2;
        }

        @Override // org.efootballrevival.runtimeprobe.OnlineChannel.Fetcher
        public Fetcher.Response open(String str, long j) throws IOException {
            HttpURLConnection httpURLConnection = (HttpURLConnection) new URL(str).openConnection();
            httpURLConnection.setConnectTimeout(this.connectMs);
            httpURLConnection.setReadTimeout(this.readMs);
            httpURLConnection.setInstanceFollowRedirects(true);
            httpURLConnection.setRequestProperty("User-Agent", "73efootball-updater/1");
            httpURLConnection.setRequestProperty("Accept-Encoding", "identity");
            if (j > 0) {
                httpURLConnection.setRequestProperty("Range", "bytes=" + j + "-");
            }
            int responseCode = httpURLConnection.getResponseCode();
            if (responseCode == 206 && j > 0) {
                InputStream inputStream = httpURLConnection.getInputStream();
                Objects.requireNonNull(httpURLConnection);
                return new Fetcher.Response(inputStream, true, new OnlineChannel$Http$$ExternalSyntheticLambda0(httpURLConnection));
            }
            if (responseCode == 200) {
                InputStream inputStream2 = httpURLConnection.getInputStream();
                Objects.requireNonNull(httpURLConnection);
                return new Fetcher.Response(inputStream2, false, new OnlineChannel$Http$$ExternalSyntheticLambda0(httpURLConnection));
            }
            httpURLConnection.disconnect();
            throw new IOException("HTTP " + responseCode + " " + str);
        }

        @Override // org.efootballrevival.runtimeprobe.OnlineChannel.Fetcher
        public Fetcher.Response open(String str, long j, long j2) throws IOException {
            if (j < 0 || j2 < j) {
                throw new IOException("bad range");
            }
            HttpURLConnection httpURLConnection = (HttpURLConnection) new URL(str).openConnection();
            httpURLConnection.setConnectTimeout(this.connectMs);
            httpURLConnection.setReadTimeout(this.readMs);
            httpURLConnection.setInstanceFollowRedirects(true);
            httpURLConnection.setRequestProperty("User-Agent", "73efootball-updater/1");
            httpURLConnection.setRequestProperty("Accept-Encoding", "identity");
            httpURLConnection.setRequestProperty("Range", "bytes=" + j + "-" + j2);
            try {
                int responseCode = httpURLConnection.getResponseCode();
                if (responseCode != 206) {
                    if (responseCode == 200) {
                        InputStream inputStream = httpURLConnection.getInputStream();
                        Objects.requireNonNull(httpURLConnection);
                        return new Fetcher.Response(inputStream, false, new OnlineChannel$Http$$ExternalSyntheticLambda0(httpURLConnection));
                    }
                    httpURLConnection.disconnect();
                    throw new IOException("HTTP " + httpURLConnection.getResponseCode() + " " + str);
                }
                String headerField = httpURLConnection.getHeaderField("Content-Range");
                if (headerField != null && headerField.startsWith("bytes ")) {
                    int indexOf = headerField.indexOf(45);
                    int indexOf2 = headerField.indexOf(47);
                    try {
                        long parseLong = Long.parseLong(headerField.substring(6, indexOf).trim());
                        int i = indexOf + 1;
                        if (indexOf2 <= indexOf) {
                            indexOf2 = headerField.length();
                        }
                        long parseLong2 = Long.parseLong(headerField.substring(i, indexOf2).trim());
                        if (parseLong == j && parseLong2 >= parseLong && parseLong2 <= j2) {
                            InputStream inputStream2 = httpURLConnection.getInputStream();
                            Objects.requireNonNull(httpURLConnection);
                            return new Fetcher.Response(inputStream2, true, new OnlineChannel$Http$$ExternalSyntheticLambda0(httpURLConnection));
                        }
                    } catch (RuntimeException unused) {
                    }
                }
                httpURLConnection.disconnect();
                throw new IOException("HTTP 206 with unexpected Content-Range " + str);
            } catch (IOException e) {
                httpURLConnection.disconnect();
                throw e;
            }
        }
    }

    public static final class PackPart {
        public final long bytes;
        public final int index;
        public final String sha256;

        PackPart(int i, long j, String str) {
            this.index = i;
            this.bytes = j;
            this.sha256 = str;
        }
    }

    private static byte[] base64(String str) {
        return Base64.getDecoder().decode(str.trim());
    }

    public static Channel fetch(Bootstrap bootstrap, String str, Fetcher fetcher) throws IOException {
        return fetch(bootstrap, str, fetcher, 0L);
    }

    public static Channel fetch(Bootstrap bootstrap, String str, Fetcher fetcher, long j) throws IOException {
        Fetcher.Response open;
        Channel parseVerified;
        IOException e = null;
        boolean z = false;
        for (String str2 : bootstrap.channels(str)) {
            try {
                open = fetcher.open(str2, 0L);
                try {
                    parseVerified = parseVerified(readLimited(open.body, MAX_CHANNEL_BYTES), bootstrap.key);
                } finally {
                }
            } catch (IOException e2) {
                e = e2;
            }
            if (!parseVerified.track.equals(str)) {
                throw new IOException("channel track mismatch: " + parseVerified.track);
            }
            if (parseVerified.serial >= j) {
                if (open != null) {
                    open.close();
                }
                return parseVerified;
            }
            z = true;
            IOException iOException = new IOException("stale channel copy " + parseVerified.serial + " at " + str2);
            if (open != null) {
                open.close();
            }
            e = iOException;
        }
        throw new IOException(z ? "ONLINE_CHANNEL_ROLLBACK" : "ONLINE_CHANNEL_UNAVAILABLE", e);
    }

    public static byte[] fetchFirst(List<String> list, Fetcher fetcher, int i) throws IOException {
        Iterator<String> it = list.iterator();
        IOException e = null;
        while (it.hasNext()) {
            try {
                Fetcher.Response open = fetcher.open(it.next(), 0L);
                try {
                    continue;
                    byte[] readLimited = readLimited(open.body, i);
                    if (open != null) {
                        open.close();
                    }
                    return readLimited;
                } finally {
                }
            } catch (IOException e2) {
                e = e2;
            }
        }
        throw new IOException("ONLINE_CHANNEL_UNAVAILABLE", e);
    }

    public static byte[] fetchObject(Bundle bundle, String str, int i, Fetcher fetcher) throws IOException {
        Fetcher.Response open;
        byte[] readLimited;
        IOException e = null;
        for (String str2 : bundle.urlsFor(str)) {
            try {
                open = fetcher.open(str2, 0L);
                try {
                    readLimited = readLimited(open.body, i);
                } finally {
                }
            } catch (IOException e2) {
                e = e2;
            }
            if (ResourceInstaller.hex(ResourceInstaller.digest().digest(readLimited)).equals(str)) {
                if (open != null) {
                    open.close();
                }
                return readLimited;
            }
            IOException iOException = new IOException("object hash mismatch " + str2);
            if (open != null) {
                open.close();
            }
            e = iOException;
        }
        throw new IOException("RESOURCE_DOWNLOAD_FAILED object " + str, e);
    }

    static String httpsUrl(String str) throws IOException {
        if (str.startsWith("https://") || str.startsWith("http://127.0.0.1:")) {
            return str;
        }
        throw new IOException("only https urls allowed");
    }

    static /* synthetic */ List lambda$parseBootstrap$0(String str) {
        return new ArrayList();
    }

    static /* synthetic */ Map lambda$parseVerified$1(String str) {
        return new HashMap();
    }

    static /* synthetic */ List lambda$parseVerified$2(String str) {
        return new ArrayList();
    }

    static /* synthetic */ Map lambda$parseVerified$3(String str) {
        return new LinkedHashMap();
    }

    static /* synthetic */ List lambda$parseVerified$4(String str) {
        return new ArrayList();
    }

    static /* synthetic */ List lambda$parseVerified$5(String str) {
        return new ArrayList();
    }

    private static long number(String str) throws IOException {
        try {
            long parseLong = Long.parseLong(str.trim());
            if (parseLong >= 0) {
                return parseLong;
            }
            throw new NumberFormatException();
        } catch (NumberFormatException e) {
            throw new IOException("bad number " + str, e);
        }
    }

    public static Bootstrap parseBootstrap(InputStream inputStream) throws IOException {
        List<String[]> rows = rows(readLimited(inputStream, 65536), "EFR-ONLINE-1");
        LinkedHashMap linkedHashMap = new LinkedHashMap();
        PublicKey publicKey = null;
        for (String[] strArr : rows) {
            if (strArr[0].equals("channel") || strArr[0].startsWith("channel.")) {
                String substring = strArr[0].equals("channel") ? STABLE : strArr[0].substring(8);
                if (substring.equals(STABLE) || substring.equals(BETA)) {
                    ((List) linkedHashMap.computeIfAbsent(substring, new Function() { // from class: org.efootballrevival.runtimeprobe.OnlineChannel$$ExternalSyntheticLambda6
                        @Override // java.util.function.Function
                        public final Object apply(Object obj) {
                            return OnlineChannel.lambda$parseBootstrap$0((String) obj);
                        }
                    })).add(httpsUrl(strArr[1]));
                }
            } else if (strArr[0].equals("key")) {
                publicKey = publicKey(strArr[1]);
            }
        }
        if (!linkedHashMap.containsKey(STABLE) || publicKey == null) {
            throw new IOException("online bootstrap incomplete");
        }
        return new Bootstrap(Collections.unmodifiableMap(linkedHashMap), publicKey);
    }

    /* JADX WARN: Failed to restore switch over string. Please report as a decompilation issue */
    public static Channel parseVerified(byte[] bArr, PublicKey publicKey) throws IOException {
        Iterator<String[]> it;
        HashMap hashMap;
        long j;
        String str;
        char c;
        char c2;
        byte b;
        if (bArr.length > 262144) {
            throw new IOException("channel too large");
        }
        int length = bArr.length;
        while (length > 0 && ((b = bArr[length - 1]) == 10 || b == 13)) {
            length--;
        }
        int i = length;
        while (i > 0 && bArr[i - 1] != 10) {
            i--;
        }
        String str2 = new String(bArr, i, length - i, StandardCharsets.UTF_8);
        if (!str2.startsWith("sig\t")) {
            throw new IOException("channel unsigned");
        }
        byte[] copyOf = Arrays.copyOf(bArr, i);
        try {
            Signature signature = Signature.getInstance("SHA256withECDSA");
            signature.initVerify(publicKey);
            signature.update(copyOf);
            if (!signature.verify(base64(str2.substring(4).trim()))) {
                throw new IOException("channel signature invalid");
            }
            HashMap hashMap2 = new HashMap();
            ArrayList arrayList = new ArrayList();
            LinkedHashMap linkedHashMap = new LinkedHashMap();
            HashMap hashMap3 = new HashMap();
            TreeMap treeMap = new TreeMap();
            ArrayList arrayList2 = new ArrayList();
            HashMap hashMap4 = new HashMap();
            HashMap hashMap5 = new HashMap();
            HashMap hashMap6 = new HashMap();
            Iterator<String[]> it2 = rows(copyOf, "EFR-CHANNEL-1").iterator();
            long j2 = -1;
            String str3 = STABLE;
            while (it2.hasNext()) {
                String[] next = it2.next();
                String str4 = next[0];
                str4.hashCode();
                char c3 = 65535;
                switch (str4.hashCode()) {
                    case -1983070683:
                        if (str4.equals("resources")) {
                            c3 = 0;
                            break;
                        }
                        break;
                    case -1377881982:
                        if (str4.equals("bundle")) {
                            c3 = 1;
                            break;
                        }
                        break;
                    case -1312107588:
                        if (str4.equals("filedelta")) {
                            c3 = 2;
                            break;
                        }
                        break;
                    case -1023368385:
                        if (str4.equals("object")) {
                            c3 = 3;
                            break;
                        }
                        break;
                    case -905839116:
                        if (str4.equals("serial")) {
                            c3 = 4;
                            break;
                        }
                        break;
                    case -795070430:
                        if (str4.equals("app.url")) {
                            c3 = 5;
                            break;
                        }
                        break;
                    case 3432985:
                        if (str4.equals("pack")) {
                            c3 = 6;
                            break;
                        }
                        break;
                    case 110621003:
                        if (str4.equals("track")) {
                            c2 = 7;
                            c3 = c2;
                            break;
                        }
                        break;
                    case 425412011:
                        if (str4.equals("app.delta")) {
                            c2 = '\b';
                            c3 = c2;
                            break;
                        }
                        break;
                    case 751197587:
                        if (str4.equals("packlink")) {
                            c2 = '\t';
                            c3 = c2;
                            break;
                        }
                        break;
                }
                switch (c3) {
                    case 0:
                        it = it2;
                        hashMap = hashMap2;
                        j = j2;
                        str = str3;
                        c = 4;
                        if (next.length < 3) {
                            throw new IOException("resources row");
                        }
                        treeMap.put(Long.valueOf(number(next[1])), sha(next[2]));
                        j2 = j;
                        str3 = str;
                        hashMap2 = hashMap;
                        it2 = it;
                    case 1:
                        it = it2;
                        hashMap = hashMap2;
                        j = j2;
                        str = str3;
                        c = 4;
                        if (next.length < 3) {
                            throw new IOException("bundle row");
                        }
                        linkedHashMap.put(sha(next[1]), Long.valueOf(number(next[2])));
                        j2 = j;
                        str3 = str;
                        hashMap2 = hashMap;
                        it2 = it;
                    case 2:
                        it = it2;
                        hashMap = hashMap2;
                        j = j2;
                        str = str3;
                        if (next.length < 6) {
                            throw new IOException("filedelta row");
                        }
                        c = 4;
                        long number = number(next[4]);
                        if (number == 0) {
                            throw new IOException("filedelta row values");
                        }
                        ((List) ((Map) hashMap6.computeIfAbsent(sha(next[1]), new Function() { // from class: org.efootballrevival.runtimeprobe.OnlineChannel$$ExternalSyntheticLambda0
                            @Override // java.util.function.Function
                            public final Object apply(Object obj) {
                                return OnlineChannel.lambda$parseVerified$1((String) obj);
                            }
                        })).computeIfAbsent(sha(next[2]), new Function() { // from class: org.efootballrevival.runtimeprobe.OnlineChannel$$ExternalSyntheticLambda1
                            @Override // java.util.function.Function
                            public final Object apply(Object obj) {
                                return OnlineChannel.lambda$parseVerified$2((String) obj);
                            }
                        })).add(new FileDelta(sha(next[3]), number, sha(next[5])));
                        j2 = j;
                        str3 = str;
                        hashMap2 = hashMap;
                        it2 = it;
                    case 3:
                        it = it2;
                        hashMap = hashMap2;
                        j = j2;
                        str = str3;
                        if (next.length < 3 || !next[2].contains("{sha256}")) {
                            throw new IOException("object row");
                        }
                        ((List) hashMap3.computeIfAbsent(sha(next[1]), new Function() { // from class: org.efootballrevival.runtimeprobe.OnlineChannel$$ExternalSyntheticLambda4
                            @Override // java.util.function.Function
                            public final Object apply(Object obj) {
                                return OnlineChannel.lambda$parseVerified$5((String) obj);
                            }
                        })).add(httpsUrl(next[2]));
                        c = 4;
                        j2 = j;
                        str3 = str;
                        hashMap2 = hashMap;
                        it2 = it;
                        break;
                    case 4:
                        it = it2;
                        hashMap = hashMap2;
                        j2 = number(next[1]);
                        c = 4;
                        hashMap2 = hashMap;
                        it2 = it;
                    case 5:
                        it = it2;
                        hashMap = hashMap2;
                        j = j2;
                        str = str3;
                        arrayList.add(httpsUrl(next[1]));
                        c = 4;
                        j2 = j;
                        str3 = str;
                        hashMap2 = hashMap;
                        it2 = it;
                    case 6:
                        it = it2;
                        if (next.length < 5) {
                            throw new IOException("pack row");
                        }
                        hashMap = hashMap2;
                        long number2 = number(next[2]);
                        j = j2;
                        long number3 = number(next[3]);
                        if (number2 > 999 || number3 == 0) {
                            throw new IOException("pack row values");
                        }
                        str = str3;
                        ((List) hashMap4.computeIfAbsent(sha(next[1]), new Function() { // from class: org.efootballrevival.runtimeprobe.OnlineChannel$$ExternalSyntheticLambda3
                            @Override // java.util.function.Function
                            public final Object apply(Object obj) {
                                return OnlineChannel.lambda$parseVerified$4((String) obj);
                            }
                        })).add(new PackPart((int) number2, number3, sha(next[4])));
                        c = 4;
                        j2 = j;
                        str3 = str;
                        hashMap2 = hashMap;
                        it2 = it;
                        break;
                    case 7:
                        it = it2;
                        str3 = next[1].trim();
                        hashMap = hashMap2;
                        c = 4;
                        hashMap2 = hashMap;
                        it2 = it;
                    case '\b':
                        it = it2;
                        if (next.length < 5) {
                            throw new IOException("delta row");
                        }
                        arrayList2.add(new Delta(number(next[1]), number(next[2]), sha(next[3]), httpsUrl(next[4])));
                        hashMap = hashMap2;
                        j = j2;
                        str = str3;
                        c = 4;
                        j2 = j;
                        str3 = str;
                        hashMap2 = hashMap;
                        it2 = it;
                    case '\t':
                        if (next.length < 4) {
                            throw new IOException("packlink row");
                        }
                        String trim = next[2].trim();
                        if (!trim.matches("[a-z]{2,16}")) {
                            throw new IOException("packlink kind");
                        }
                        String trim2 = next[3].trim();
                        it = it2;
                        if (!trim2.startsWith("https://")) {
                            throw new IOException("packlink must be https");
                        }
                        ((Map) hashMap5.computeIfAbsent(sha(next[1]), new Function() { // from class: org.efootballrevival.runtimeprobe.OnlineChannel$$ExternalSyntheticLambda2
                            @Override // java.util.function.Function
                            public final Object apply(Object obj) {
                                return OnlineChannel.lambda$parseVerified$3((String) obj);
                            }
                        })).putIfAbsent(trim, trim2);
                        hashMap = hashMap2;
                        j = j2;
                        str = str3;
                        c = 4;
                        j2 = j;
                        str3 = str;
                        hashMap2 = hashMap;
                        it2 = it;
                    default:
                        if (next[0].startsWith("app.")) {
                            hashMap2.put(next[0].substring(4), next[1]);
                            it = it2;
                            hashMap = hashMap2;
                            j = j2;
                            str = str3;
                            c = 4;
                            j2 = j;
                            str3 = str;
                            hashMap2 = hashMap;
                            it2 = it;
                        } else {
                            it = it2;
                            hashMap = hashMap2;
                            j = j2;
                            str = str3;
                            c = 4;
                            j2 = j;
                            str3 = str;
                            hashMap2 = hashMap;
                            it2 = it;
                        }
                }
            }
            HashMap hashMap7 = hashMap2;
            long j3 = j2;
            String str5 = str3;
            if (j3 < 0) {
                throw new IOException("channel serial missing");
            }
            App app = hashMap7.containsKey("versionCode") ? new App(number((String) hashMap7.get("versionCode")), number((String) hashMap7.getOrDefault("minVersionCode", "0")), number((String) hashMap7.getOrDefault("bytes", "0")), (String) hashMap7.getOrDefault("versionName", ""), hashMap7.containsKey("sha256") ? sha((String) hashMap7.get("sha256")) : "", ((String) hashMap7.getOrDefault("notes", "")).replace("\\n", "\n"), ((String) hashMap7.getOrDefault("notes.en", "")).replace("\\n", "\n"), Collections.unmodifiableList(arrayList)) : null;
            LinkedHashMap linkedHashMap2 = new LinkedHashMap();
            for (Map.Entry entry : linkedHashMap.entrySet()) {
                List list = (List) hashMap3.get(entry.getKey());
                if (list == null) {
                    throw new IOException("bundle without object urls");
                }
                List list2 = (List) hashMap4.getOrDefault(entry.getKey(), new ArrayList());
                list2.sort(Comparator.comparingInt(new ToIntFunction() { // from class: org.efootballrevival.runtimeprobe.OnlineChannel$$ExternalSyntheticLambda5
                    @Override // java.util.function.ToIntFunction
                    public final int applyAsInt(Object obj) {
                        int i2;
                        i2 = ((OnlineChannel.PackPart) obj).index;
                        return i2;
                    }
                }));
                for (int i2 = 0; i2 < list2.size(); i2++) {
                    if (((PackPart) list2.get(i2)).index != i2) {
                        throw new IOException("pack parts must be numbered 0..n-1 without gaps");
                    }
                }
                linkedHashMap2.put((String) entry.getKey(), new Bundle((String) entry.getKey(), ((Long) entry.getValue()).longValue(), Collections.unmodifiableList(list), Collections.unmodifiableList(list2), Collections.unmodifiableMap((Map) hashMap5.getOrDefault(entry.getKey(), Collections.emptyMap())), Collections.unmodifiableMap((Map) hashMap6.getOrDefault(entry.getKey(), Collections.emptyMap()))));
            }
            Iterator it3 = hashMap4.keySet().iterator();
            while (it3.hasNext()) {
                if (!linkedHashMap.containsKey((String) it3.next())) {
                    throw new IOException("pack row names an unpublished bundle");
                }
            }
            Iterator it4 = hashMap5.keySet().iterator();
            while (it4.hasNext()) {
                if (!linkedHashMap.containsKey((String) it4.next())) {
                    throw new IOException("packlink row names an unpublished bundle");
                }
            }
            Iterator it5 = hashMap6.keySet().iterator();
            while (it5.hasNext()) {
                if (!linkedHashMap.containsKey((String) it5.next())) {
                    throw new IOException("filedelta row names an unpublished bundle");
                }
            }
            Iterator it6 = treeMap.values().iterator();
            while (it6.hasNext()) {
                if (!linkedHashMap2.containsKey((String) it6.next())) {
                    throw new IOException("resources row names an unpublished bundle");
                }
            }
            return new Channel(str5, j3, app, Collections.unmodifiableMap(linkedHashMap2), treeMap, Collections.unmodifiableList(arrayList2));
        } catch (IllegalArgumentException | GeneralSecurityException e) {
            throw new IOException("channel signature invalid", e);
        }
    }

    static PublicKey publicKey(String str) throws IOException {
        try {
            return KeyFactory.getInstance("EC").generatePublic(new X509EncodedKeySpec(base64(str)));
        } catch (IllegalArgumentException | GeneralSecurityException e) {
            throw new IOException("bad public key", e);
        }
    }

    static byte[] readLimited(InputStream inputStream, int i) throws IOException {
        ByteArrayOutputStream byteArrayOutputStream = new ByteArrayOutputStream();
        byte[] bArr = new byte[NanoHTTPD.HTTPSession.BUFSIZE];
        while (true) {
            int read = inputStream.read(bArr);
            if (read == -1) {
                return byteArrayOutputStream.toByteArray();
            }
            if (byteArrayOutputStream.size() + read > i) {
                throw new IOException("response too large");
            }
            byteArrayOutputStream.write(bArr, 0, read);
        }
    }

    private static List<String[]> rows(byte[] bArr, String str) throws IOException {
        String[] split = new String(bArr, StandardCharsets.UTF_8).split("\\r?\\n");
        if (split.length == 0 || !split[0].trim().equals(str)) {
            throw new IOException("expected " + str);
        }
        ArrayList arrayList = new ArrayList();
        for (int i = 1; i < split.length; i++) {
            if (!split[i].isEmpty() && !split[i].startsWith("#")) {
                String[] split2 = split[i].split("\t", -1);
                if (split2.length < 2) {
                    throw new IOException("bad line " + (i + 1));
                }
                arrayList.add(split2);
            }
        }
        return arrayList;
    }

    private static String sha(String str) throws IOException {
        String lowerCase = str.trim().toLowerCase(Locale.ROOT);
        if (lowerCase.matches("[0-9a-f]{64}")) {
            return lowerCase;
        }
        throw new IOException("bad sha256");
    }

    public static List<String> siblingUrls(Bootstrap bootstrap, String str, String str2) {
        ArrayList arrayList = new ArrayList();
        if (!str2.matches("[A-Za-z0-9._-]{1,64}")) {
            return arrayList;
        }
        for (String str3 : bootstrap.channels(str)) {
            int lastIndexOf = str3.lastIndexOf(47);
            if (lastIndexOf > 8) {
                arrayList.add(str3.substring(0, lastIndexOf + 1) + str2);
            }
        }
        return arrayList;
    }
}
