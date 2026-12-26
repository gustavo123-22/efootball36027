package org.efootballrevival.runtimeprobe;

import java.io.File;
import org.efootballrevival.runtimeprobe.ResourceInstaller;

/* compiled from: D8$$SyntheticClass */
/* loaded from: /workspace/73efootball/dex/classes5.dex */
public final /* synthetic */ class EmbeddedResources$$ExternalSyntheticLambda2 implements ResourceInstaller.Space {
    @Override // org.efootballrevival.runtimeprobe.ResourceInstaller.Space
    public final long available(File file) {
        return file.getUsableSpace();
    }
}
