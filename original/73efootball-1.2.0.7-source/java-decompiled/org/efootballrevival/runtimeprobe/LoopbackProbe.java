package org.efootballrevival.runtimeprobe;

import android.content.Context;
import com.chaquo.python.PyObject;
import com.chaquo.python.Python;
import fi.iki.elonen.NanoHTTPD;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URL;
import java.security.KeyStore;
import java.security.cert.Certificate;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.KeyManagerFactory;
import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLHandshakeException;
import javax.net.ssl.SSLSocketFactory;
import javax.net.ssl.TrustManagerFactory;
import org.json.JSONObject;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
public final class LoopbackProbe extends NanoHTTPD {
    private static final int MAX_BODY = 2097152;
    private final ExecutorService business;
    private final String root;

    private LoopbackProbe(Context context, KeyStore keyStore) throws Exception {
        super("127.0.0.1", 0);
        this.business = Executors.newSingleThreadExecutor();
        this.root = new File(context.getFilesDir(), "probe-only").getAbsolutePath();
        KeyManagerFactory keyManagerFactory = KeyManagerFactory.getInstance(KeyManagerFactory.getDefaultAlgorithm());
        keyManagerFactory.init(keyStore, "fixture-only".toCharArray());
        SSLContext sSLContext = SSLContext.getInstance("TLS");
        sSLContext.init(keyManagerFactory.getKeyManagers(), null, null);
        makeSecure(sSLContext.getServerSocketFactory(), null);
    }

    private void closeProbe() throws InterruptedException {
        stop();
        this.business.shutdownNow();
        if (!this.business.awaitTermination(5L, TimeUnit.SECONDS)) {
            throw new IllegalStateException("business thread did not stop");
        }
    }

    private static HttpsURLConnection connect(String str, SSLSocketFactory sSLSocketFactory) throws Exception {
        HttpsURLConnection httpsURLConnection = (HttpsURLConnection) new URL(str).openConnection();
        httpsURLConnection.setConnectTimeout(NanoHTTPD.SOCKET_READ_TIMEOUT);
        httpsURLConnection.setReadTimeout(20000);
        httpsURLConnection.setUseCaches(false);
        if (sSLSocketFactory != null) {
            httpsURLConnection.setSSLSocketFactory(sSLSocketFactory);
        }
        return httpsURLConnection;
    }

    public static String exercise(Context context) throws Exception {
        boolean z;
        KeyStore keyStore = KeyStore.getInstance("PKCS12");
        InputStream open = context.getAssets().open("probe-only.p12");
        try {
            keyStore.load(open, "fixture-only".toCharArray());
            if (open != null) {
                open.close();
            }
            Certificate certificate = keyStore.getCertificate("probe-only");
            KeyStore keyStore2 = KeyStore.getInstance(KeyStore.getDefaultType());
            keyStore2.load(null, null);
            keyStore2.setCertificateEntry("probe-only", certificate);
            TrustManagerFactory trustManagerFactory = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm());
            trustManagerFactory.init(keyStore2);
            SSLContext sSLContext = SSLContext.getInstance("TLS");
            sSLContext.init(null, trustManagerFactory.getTrustManagers(), null);
            LoopbackProbe loopbackProbe = new LoopbackProbe(context, keyStore);
            try {
                loopbackProbe.start(NanoHTTPD.SOCKET_READ_TIMEOUT, true);
                String str = "https://127.0.0.1:" + loopbackProbe.getListeningPort();
                HttpsURLConnection connect = connect(str + "/health", sSLContext.getSocketFactory());
                try {
                    if (connect.getResponseCode() != 200 || !new JSONObject(new String(read(connect.getInputStream()), "UTF-8")).getBoolean("ready")) {
                        throw new IllegalStateException("health readiness failed");
                    }
                    connect.disconnect();
                    connect = connect(str + "/health", null);
                    try {
                        connect.getResponseCode();
                        connect.disconnect();
                        z = false;
                    } catch (SSLHandshakeException unused) {
                        connect.disconnect();
                        z = true;
                    } catch (Throwable th) {
                        throw th;
                    }
                    if (!z) {
                        throw new IllegalStateException("default TLS trust was unexpectedly changed");
                    }
                    PyObject module = Python.getInstance().getModule("runtime_probe");
                    byte[] bArr = (byte[]) module.callAttr("make_request", new Object[0]).toJava(byte[].class);
                    connect = connect(str + "/fixture/gate", sSLContext.getSocketFactory());
                    try {
                        connect.setRequestMethod("POST");
                        connect.setDoOutput(true);
                        connect.setFixedLengthStreamingMode(bArr.length);
                        connect.setRequestProperty("Content-Type", "application/octet-stream");
                        connect.setRequestProperty("Content-Encoding", "gzip");
                        OutputStream outputStream = connect.getOutputStream();
                        try {
                            outputStream.write(bArr);
                            if (outputStream != null) {
                                outputStream.close();
                            }
                            if (connect.getResponseCode() != 200 || !"0".equals(connect.getHeaderField("Response-Kind"))) {
                                throw new IllegalStateException("gate HTTP response mismatch");
                            }
                            JSONObject jSONObject = new JSONObject(module.callAttr("verify_response", read(connect.getInputStream())).toString());
                            jSONObject.put("https_loopback", "PASS");
                            jSONObject.put("health_ready", "PASS");
                            jSONObject.put("untrusted_certificate_rejected", "PASS");
                            jSONObject.put("tls_trust_scope", "per-connection");
                            return jSONObject.toString();
                        } finally {
                        }
                    } finally {
                    }
                } finally {
                }
            } finally {
            }
            loopbackProbe.closeProbe();
        } catch (Throwable th2) {
            if (open != null) {
                try {
                    open.close();
                } catch (Throwable th3) {
                    th2.addSuppressed(th3);
                }
            }
            throw th2;
        }
    }

    private static byte[] read(InputStream inputStream) throws Exception {
        try {
            ByteArrayOutputStream byteArrayOutputStream = new ByteArrayOutputStream();
            try {
                byte[] bArr = new byte[4096];
                do {
                    int read = inputStream.read(bArr);
                    if (read == -1) {
                        byte[] byteArray = byteArrayOutputStream.toByteArray();
                        byteArrayOutputStream.close();
                        if (inputStream != null) {
                            inputStream.close();
                        }
                        return byteArray;
                    }
                    byteArrayOutputStream.write(bArr, 0, read);
                } while (byteArrayOutputStream.size() <= MAX_BODY);
                throw new IOException("oversized response");
            } finally {
            }
        } catch (Throwable th) {
            if (inputStream != null) {
                try {
                    inputStream.close();
                } catch (Throwable th2) {
                    th.addSuppressed(th2);
                }
            }
            throw th;
        }
    }

    /* renamed from: lambda$serve$0$org-efootballrevival-runtimeprobe-LoopbackProbe, reason: not valid java name */
    /* synthetic */ byte[] m169lambda$serve$0$orgefootballrevivalruntimeprobeLoopbackProbe(byte[] bArr) throws Exception {
        return (byte[]) Python.getInstance().getModule("runtime_probe").callAttr("handle_request", this.root, bArr).toJava(byte[].class);
    }

    @Override // fi.iki.elonen.NanoHTTPD
    public NanoHTTPD.Response serve(NanoHTTPD.IHTTPSession iHTTPSession) {
        if (iHTTPSession.getUri().equals("/health") && iHTTPSession.getMethod() == NanoHTTPD.Method.GET) {
            return newFixedLengthResponse(NanoHTTPD.Response.Status.OK, "application/json", "{\"ready\":true}");
        }
        if (!iHTTPSession.getUri().equals("/fixture/gate")) {
            return newFixedLengthResponse(NanoHTTPD.Response.Status.NOT_FOUND, NanoHTTPD.MIME_PLAINTEXT, "unknown fixture route");
        }
        if (iHTTPSession.getMethod() != NanoHTTPD.Method.POST) {
            return newFixedLengthResponse(NanoHTTPD.Response.Status.METHOD_NOT_ALLOWED, NanoHTTPD.MIME_PLAINTEXT, "POST required");
        }
        try {
            int parseInt = Integer.parseInt(iHTTPSession.getHeaders().getOrDefault("content-length", "-1"));
            if (parseInt >= 0 && parseInt <= MAX_BODY) {
                final byte[] bArr = new byte[parseInt];
                int i = 0;
                while (i < parseInt) {
                    int read = iHTTPSession.getInputStream().read(bArr, i, parseInt - i);
                    if (read < 0) {
                        throw new IOException("truncated body");
                    }
                    i += read;
                }
                NanoHTTPD.Response newFixedLengthResponse = newFixedLengthResponse(NanoHTTPD.Response.Status.OK, "application/octet-stream", new ByteArrayInputStream((byte[]) this.business.submit(new Callable() { // from class: org.efootballrevival.runtimeprobe.LoopbackProbe$$ExternalSyntheticLambda0
                    @Override // java.util.concurrent.Callable
                    public final Object call() {
                        return LoopbackProbe.this.m169lambda$serve$0$orgefootballrevivalruntimeprobeLoopbackProbe(bArr);
                    }
                }).get(15L, TimeUnit.SECONDS)), r7.length);
                newFixedLengthResponse.addHeader("Response-Kind", "0");
                newFixedLengthResponse.addHeader("Connection", "close");
                return newFixedLengthResponse;
            }
            return newFixedLengthResponse(NanoHTTPD.Response.Status.BAD_REQUEST, NanoHTTPD.MIME_PLAINTEXT, "invalid body length");
        } catch (Exception unused) {
            return newFixedLengthResponse(NanoHTTPD.Response.Status.INTERNAL_ERROR, NanoHTTPD.MIME_PLAINTEXT, "fixture processing failed");
        }
    }
}
