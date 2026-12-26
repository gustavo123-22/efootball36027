package org.efootballrevival.runtimeprobe;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
final class ResourceImportReceipt {
    private static boolean pending;

    ResourceImportReceipt() {
    }

    static /* synthetic */ void lambda$schedule$0(Runnable runnable) {
        try {
            runnable.run();
            synchronized (ResourceImportReceipt.class) {
                pending = false;
            }
        } catch (RuntimeException unused) {
            synchronized (ResourceImportReceipt.class) {
                pending = false;
            }
        } catch (Throwable th) {
            synchronized (ResourceImportReceipt.class) {
                pending = false;
                throw th;
            }
        }
    }

    static synchronized boolean schedule(String str, final Runnable runnable) {
        synchronized (ResourceImportReceipt.class) {
            if ("INSTALLED".equals(str) && !pending) {
                pending = true;
                Thread thread = new Thread(new Runnable() { // from class: org.efootballrevival.runtimeprobe.ResourceImportReceipt$$ExternalSyntheticLambda0
                    @Override // java.lang.Runnable
                    public final void run() {
                        ResourceImportReceipt.lambda$schedule$0(runnable);
                    }
                }, "resource-import-receipt");
                thread.setDaemon(true);
                try {
                    thread.start();
                    return true;
                } catch (RuntimeException unused) {
                    pending = false;
                    return false;
                }
            }
            return false;
        }
    }
}
