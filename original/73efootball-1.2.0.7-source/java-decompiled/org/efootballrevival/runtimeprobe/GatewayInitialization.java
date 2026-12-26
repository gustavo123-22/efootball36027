package org.efootballrevival.runtimeprobe;

import java.util.concurrent.Callable;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.FutureTask;
import java.util.concurrent.TimeUnit;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
final class GatewayInitialization<T> {
    private FutureTask<T> task;

    GatewayInitialization() {
    }

    T await(Callable<T> callable, long j, TimeUnit timeUnit) throws Exception {
        FutureTask<T> futureTask;
        synchronized (this) {
            if (this.task == null) {
                this.task = new FutureTask<>(callable);
                Thread thread = new Thread(this.task, "efootball-gateway-init");
                thread.setDaemon(true);
                thread.start();
            }
            futureTask = this.task;
        }
        try {
            return futureTask.get(j, timeUnit);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw e;
        } catch (ExecutionException e2) {
            synchronized (this) {
                if (this.task == futureTask) {
                    this.task = null;
                }
                Throwable cause = e2.getCause();
                if (cause instanceof Exception) {
                    throw ((Exception) cause);
                }
                if (cause instanceof Error) {
                    throw ((Error) cause);
                }
                throw new IllegalStateException(cause);
            }
        }
    }

    synchronized boolean isPending() {
        boolean z;
        FutureTask<T> futureTask = this.task;
        if (futureTask != null) {
            z = futureTask.isDone() ? false : true;
        }
        return z;
    }
}
