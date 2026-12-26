package org.efootballrevival.runtimeprobe;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.Iterator;
import java.util.List;
import java.util.Properties;
import java.util.function.Function;
import org.efootballrevival.runtimeprobe.ResourceInstaller;

/* loaded from: /workspace/73efootball/dex/classes5.dex */
public final class PersistentResources {
    static volatile Links LINKS = new Links() { // from class: org.efootballrevival.runtimeprobe.PersistentResources$$ExternalSyntheticLambda2
        @Override // org.efootballrevival.runtimeprobe.PersistentResources.Links
        public final void link(Path path, Path path2) {
            Files.createLink(path, path2);
        }
    };
    private static final String MANIFEST_COPY = ".resource-bootstrap/manifest.tsv";
    private static final String RECEIPT = ".resource-bootstrap/installed-v2";

    interface Links {
        void link(Path path, Path path2) throws IOException;
    }

    public interface ManifestLookup {
        byte[] find(String str) throws IOException;
    }

    public static String activePath(String str, long j) throws IOException {
        if (j <= 0) {
            throw new IOException("invalid application version");
        }
        if (!str.startsWith("assetpacks/")) {
            return str;
        }
        String[] split = str.split("/", 5);
        if (split.length != 5 || !split[2].matches("[0-9]+") || !split[3].matches("[0-9]+")) {
            throw new IOException("unexpected asset pack version layout");
        }
        return split[0] + "/" + split[1] + "/" + j + "/" + split[3] + "/" + split[4];
    }

    private static File boundCopy(File file, ResourceInstaller.Item item, ResourceInstaller.Move move) throws IOException {
        String[] split = item.path.split("/", 4);
        File[] listFiles = owned(file, split[0] + "/" + split[1], move).listFiles();
        if (listFiles == null) {
            return null;
        }
        Arrays.sort(listFiles, Comparator.comparing(new Function() { // from class: org.efootballrevival.runtimeprobe.PersistentResources$$ExternalSyntheticLambda0
            @Override // java.util.function.Function
            public final Object apply(Object obj) {
                Integer valueOf;
                valueOf = Integer.valueOf(((File) obj).getName().length());
                return valueOf;
            }
        }).thenComparing(new PersistentResources$$ExternalSyntheticLambda1()).reversed());
        for (File file2 : listFiles) {
            if (file2.getName().matches("[0-9]+")) {
                File owned = owned(file, split[0] + "/" + split[1] + "/" + file2.getName() + "/" + split[3], move);
                if (owned.isFile()) {
                    return owned;
                }
            }
        }
        return null;
    }

    public static int count(File file, ResourceInstaller.Plan plan, long j, ResourceInstaller.Move move) throws IOException {
        File canonicalFile = file.getCanonicalFile();
        int i = 0;
        for (ResourceInstaller.Item item : plan.items.values()) {
            File owned = owned(canonicalFile, activePath(item.path, j), move);
            if (owned.isFile() && owned.length() == item.bytes) {
                i++;
            }
        }
        return i;
    }

    static boolean diyOwned(String str) {
        return str.startsWith("assetpacks/pad_ff_09/") && str.matches("assetpacks/pad_ff_09/[^/]+/[^/]+/assets/pc3700_mobile_and\\.(ucas|utoc|pak)");
    }

    private static File existing(File file, ResourceInstaller.Item item, long j, List<File> list, ResourceInstaller.Move move) throws IOException {
        boolean mutable = mutable(item.path);
        Iterator<File> it = list.iterator();
        while (it.hasNext()) {
            File owned = owned(it.next(), item.path, move);
            if (owned.isFile() && owned.length() == item.bytes && (!mutable || sameHash(owned, item))) {
                return owned;
            }
        }
        String[] strArr = {activePath(item.path, j), item.path};
        for (int i = 0; i < 2; i++) {
            File owned2 = owned(file, strArr[i], move);
            if (owned2.isFile() && owned2.length() == item.bytes && (!mutable || sameHash(owned2, item))) {
                return owned2;
            }
        }
        if (!item.path.startsWith("assetpacks/")) {
            return null;
        }
        String[] split = item.path.split("/", 4);
        File[] listFiles = owned(file, split[0] + "/" + split[1], move).listFiles();
        if (listFiles == null) {
            return null;
        }
        for (File file2 : listFiles) {
            if (file2.getName().matches("[0-9]+")) {
                File owned3 = owned(file, split[0] + "/" + split[1] + "/" + file2.getName() + "/" + split[3], move);
                if (owned3.isFile() && owned3.length() == item.bytes && (!mutable || sameHash(owned3, item))) {
                    return owned3;
                }
            }
        }
        return null;
    }

    public static String installedManifest(File file) {
        File file2 = new File(file, RECEIPT);
        if (file2.isFile() && file2.length() < 4096) {
            Properties properties = new Properties();
            try {
                FileInputStream fileInputStream = new FileInputStream(file2);
                try {
                    properties.load(fileInputStream);
                    fileInputStream.close();
                    String property = properties.getProperty("manifest");
                    if (property == null || property.isEmpty()) {
                        return null;
                    }
                    return property;
                } catch (Throwable th) {
                    try {
                        fileInputStream.close();
                    } catch (Throwable th2) {
                        th.addSuppressed(th2);
                    }
                    throw th;
                }
            } catch (IOException | IllegalArgumentException unused) {
            }
        }
        return null;
    }

    private static File library(File file, ResourceInstaller.Plan plan, ResourceInstaller.Move move) throws IOException {
        return owned(file, ".resource-bootstrap/library/" + plan.id, move);
    }

    private static boolean libraryComplete(File file, ResourceInstaller.Plan plan, ResourceInstaller.Move move) throws IOException {
        File library = library(file, plan, move);
        if (!owned(library, ".resource-bootstrap/ready", move).isFile()) {
            return false;
        }
        for (ResourceInstaller.Item item : plan.items.values()) {
            if (!diyOwned(item.path)) {
                File owned = owned(library, item.path, move);
                if (!owned.isFile() || owned.length() != item.bytes) {
                    if (mutable(item.path) || live(file, item, move) == null) {
                        return false;
                    }
                }
            }
        }
        return true;
    }

    private static File live(File file, ResourceInstaller.Item item, ResourceInstaller.Move move) throws IOException {
        File owned = owned(file, item.path, move);
        if (!item.path.startsWith("assetpacks/")) {
            if (owned.isFile() && owned.length() == item.bytes) {
                return owned;
            }
            return null;
        }
        String[] split = item.path.split("/", 4);
        File[] listFiles = owned(file, split[0] + "/" + split[1], move).listFiles();
        if (listFiles != null) {
            Arrays.sort(listFiles, Comparator.comparing(new PersistentResources$$ExternalSyntheticLambda1()).reversed());
            for (File file2 : listFiles) {
                if (file2.getName().matches("[0-9]+")) {
                    File owned2 = owned(file, split[0] + "/" + split[1] + "/" + file2.getName() + "/" + split[3], move);
                    if (owned2.isFile() && owned2.length() == item.bytes) {
                        return owned2;
                    }
                }
            }
        }
        return null;
    }

    private static void mkdir(File file) throws IOException {
        if (!file.isDirectory() && !file.mkdirs()) {
            throw new IOException("create resource directory failed");
        }
    }

    static boolean mutable(String str) {
        return str.startsWith("Download/") || str.contains("/_metadata/");
    }

    private static List<File> otherLibraries(File file, ResourceInstaller.Plan plan, ResourceInstaller.Move move) throws IOException {
        ArrayList arrayList = new ArrayList();
        File owned = owned(file, ".resource-bootstrap/library", move);
        String property = receipt(file, move).getProperty("manifest");
        if (property != null && property.matches("[0-9a-f]{64}") && !property.equals(plan.id)) {
            File owned2 = owned(owned, property, move);
            if (owned(owned2, ".resource-bootstrap/ready", move).isFile()) {
                arrayList.add(owned2);
            }
        }
        String[] list = owned.list();
        if (list != null) {
            Arrays.sort(list);
            for (String str : list) {
                if (str.matches("[0-9a-f]{64}") && !str.equals(plan.id) && !str.equals(property)) {
                    File owned3 = owned(owned, str, move);
                    if (owned(owned3, ".resource-bootstrap/ready", move).isFile()) {
                        arrayList.add(owned3);
                    }
                }
            }
        }
        return arrayList;
    }

    private static File owned(File file, String str, ResourceInstaller.Move move) throws IOException {
        File file2 = new File(file, str);
        move.checkPath(file2);
        String canonicalPath = file2.getCanonicalPath();
        if (file2.getAbsolutePath().equals(canonicalPath)) {
            if (canonicalPath.startsWith(file.getAbsolutePath() + File.separator)) {
                return file2;
            }
        }
        throw new IOException("linked resource path");
    }

    public static long[] pending(File file, ResourceInstaller.Plan plan, long j, ManifestLookup manifestLookup, ResourceInstaller.Move move) {
        ResourceInstaller.Item item;
        try {
            File canonicalFile = file.getCanonicalFile();
            if (!ready(canonicalFile, plan, j, move) && !saved(canonicalFile, plan, move)) {
                ResourceInstaller.Plan previousPlan = previousPlan(canonicalFile, plan, receipt(canonicalFile, move), manifestLookup, move);
                if (previousPlan == null) {
                    return null;
                }
                long j2 = 0;
                long j3 = 0;
                for (ResourceInstaller.Item item2 : plan.items.values()) {
                    if (!diyOwned(item2.path) && ((item = previousPlan.items.get(item2.path)) == null || !item.hash.equals(item2.hash))) {
                        j2++;
                        j3 += item2.bytes;
                    }
                }
                return new long[]{j2, j3};
            }
            return new long[]{0, 0};
        } catch (IOException | RuntimeException unused) {
            return null;
        }
    }

    public static String prepare(File file, ResourceInstaller.Plan plan, long j, boolean z, ResourceInstaller.Source source, ResourceInstaller.Move move, ResourceInstaller.Space space, long j2, ResourceInstaller.Progress progress) throws IOException {
        return prepare(file, plan, j, z, source, move, space, j2, progress, null);
    }

    /* JADX WARN: Can't wrap try/catch for region: R(39:9|(3:262|263|(4:265|(2:269|270)|267|268))|11|12|13|(1:259)(1:20)|21|(32:26|27|(1:29)(2:256|257)|30|31|32|33|34|(1:36)(1:253)|37|(2:42|43)|44|45|46|(18:50|(1:140)(2:56|(3:136|137|138))|132|(2:68|(8:72|73|(1:129)(6:76|(2:78|(5:80|(3:82|(1:84)|(4:86|87|88|89))|127|(0)|(0)))|128|127|(0)|(0))|90|(5:99|(2:104|(3:106|(6:108|109|(1:111)(1:123)|112|113|(2:116|(2:118|119)(1:120)))(2:124|125)|89))|126|(0)(0)|89)|87|88|89))(1:131)|130|73|(0)|129|90|(0)|97|99|(3:101|104|(0))|126|(0)(0)|89|47|48)|141|142|(3:144|(4:147|(3:168|169|170)(3:149|150|(2:155|(3:160|161|162))(1:166))|163|145)|171)|172|173|(1:175)(1:238)|176|(7:179|(4:186|187|188|189)|190|(1:194)|(2:196|(5:198|(1:202)|203|204|189))(1:214)|(6:206|(1:208)(1:210)|209|187|188|189)(3:211|212|213)|177)|215|216|217|218|219|(1:221)(1:226)|(1:223)|224|225)|258|(0)(0)|30|31|32|33|34|(0)(0)|37|(3:39|42|43)|44|45|46|(2:47|48)|141|142|(0)|172|173|(0)(0)|176|(1:177)|215|216|217|218|219|(0)(0)|(0)|224|225) */
    /* JADX WARN: Code restructure failed: missing block: B:255:0x00b9, code lost:
    
        r3 = 0;
     */
    /* JADX WARN: Code restructure failed: missing block: B:62:0x016f, code lost:
    
        if (mutable(r1.path) != false) goto L84;
     */
    /* JADX WARN: Code restructure failed: missing block: B:64:0x0177, code lost:
    
        if (diyOwned(r1.path) == false) goto L83;
     */
    /* JADX WARN: Code restructure failed: missing block: B:66:0x017a, code lost:
    
        r6 = r5.items.get(r1.path);
     */
    /* JADX WARN: Removed duplicated region for block: B:106:0x024e  */
    /* JADX WARN: Removed duplicated region for block: B:108:0x0255 A[Catch: all -> 0x0472, TRY_LEAVE, TryCatch #3 {all -> 0x0472, blocks: (B:48:0x0103, B:50:0x0109, B:52:0x0127, B:54:0x012f, B:56:0x0135, B:58:0x0140, B:61:0x0169, B:63:0x0171, B:66:0x017a, B:68:0x0189, B:70:0x0195, B:73:0x01a8, B:78:0x01b4, B:80:0x01c4, B:84:0x01d7, B:86:0x01dd, B:90:0x01f5, B:94:0x01ff, B:97:0x0208, B:99:0x020e, B:101:0x0225, B:104:0x022f, B:108:0x0255, B:133:0x0146, B:137:0x014d, B:138:0x0165), top: B:47:0x0103 }] */
    /* JADX WARN: Removed duplicated region for block: B:124:0x029d  */
    /* JADX WARN: Removed duplicated region for block: B:144:0x02d1 A[Catch: all -> 0x0482, TryCatch #2 {all -> 0x0482, blocks: (B:113:0x0271, B:116:0x0278, B:118:0x0297, B:142:0x02bc, B:144:0x02d1, B:145:0x02db, B:147:0x02e1, B:150:0x02f0, B:152:0x02fc, B:155:0x0306, B:158:0x030c, B:161:0x0312, B:172:0x0318, B:176:0x0333, B:177:0x033d, B:179:0x0343, B:183:0x0365, B:187:0x03d3, B:190:0x0370, B:192:0x037e, B:194:0x0384, B:196:0x038a, B:198:0x0394, B:200:0x039a, B:202:0x03a0, B:203:0x03ac, B:206:0x03c2, B:209:0x03cb, B:212:0x03ea, B:213:0x0402, B:216:0x0403, B:219:0x0437, B:237:0x0471, B:236:0x046e, B:238:0x0321, B:6:0x0479, B:7:0x0481, B:218:0x042b, B:231:0x0468), top: B:4:0x0036, inners: #5, #10 }] */
    /* JADX WARN: Removed duplicated region for block: B:175:0x031f  */
    /* JADX WARN: Removed duplicated region for block: B:179:0x0343 A[Catch: all -> 0x0482, TryCatch #2 {all -> 0x0482, blocks: (B:113:0x0271, B:116:0x0278, B:118:0x0297, B:142:0x02bc, B:144:0x02d1, B:145:0x02db, B:147:0x02e1, B:150:0x02f0, B:152:0x02fc, B:155:0x0306, B:158:0x030c, B:161:0x0312, B:172:0x0318, B:176:0x0333, B:177:0x033d, B:179:0x0343, B:183:0x0365, B:187:0x03d3, B:190:0x0370, B:192:0x037e, B:194:0x0384, B:196:0x038a, B:198:0x0394, B:200:0x039a, B:202:0x03a0, B:203:0x03ac, B:206:0x03c2, B:209:0x03cb, B:212:0x03ea, B:213:0x0402, B:216:0x0403, B:219:0x0437, B:237:0x0471, B:236:0x046e, B:238:0x0321, B:6:0x0479, B:7:0x0481, B:218:0x042b, B:231:0x0468), top: B:4:0x0036, inners: #5, #10 }] */
    /* JADX WARN: Removed duplicated region for block: B:221:0x0459  */
    /* JADX WARN: Removed duplicated region for block: B:223:0x045f A[Catch: all -> 0x0490, TRY_ENTER, TRY_LEAVE, TryCatch #0 {all -> 0x0490, blocks: (B:250:0x048f, B:249:0x048c, B:223:0x045f, B:244:0x0486), top: B:9:0x0038, inners: #9 }] */
    /* JADX WARN: Removed duplicated region for block: B:226:0x045b  */
    /* JADX WARN: Removed duplicated region for block: B:238:0x0321 A[Catch: all -> 0x0482, TRY_ENTER, TryCatch #2 {all -> 0x0482, blocks: (B:113:0x0271, B:116:0x0278, B:118:0x0297, B:142:0x02bc, B:144:0x02d1, B:145:0x02db, B:147:0x02e1, B:150:0x02f0, B:152:0x02fc, B:155:0x0306, B:158:0x030c, B:161:0x0312, B:172:0x0318, B:176:0x0333, B:177:0x033d, B:179:0x0343, B:183:0x0365, B:187:0x03d3, B:190:0x0370, B:192:0x037e, B:194:0x0384, B:196:0x038a, B:198:0x0394, B:200:0x039a, B:202:0x03a0, B:203:0x03ac, B:206:0x03c2, B:209:0x03cb, B:212:0x03ea, B:213:0x0402, B:216:0x0403, B:219:0x0437, B:237:0x0471, B:236:0x046e, B:238:0x0321, B:6:0x0479, B:7:0x0481, B:218:0x042b, B:231:0x0468), top: B:4:0x0036, inners: #5, #10 }] */
    /* JADX WARN: Removed duplicated region for block: B:243:0x0486 A[EXC_TOP_SPLITTER, SYNTHETIC] */
    /* JADX WARN: Removed duplicated region for block: B:251:? A[Catch: all -> 0x0490, SYNTHETIC, TRY_LEAVE, TryCatch #0 {all -> 0x0490, blocks: (B:250:0x048f, B:249:0x048c, B:223:0x045f, B:244:0x0486), top: B:9:0x0038, inners: #9 }] */
    /* JADX WARN: Removed duplicated region for block: B:253:0x00c7 A[Catch: all -> 0x0476, TRY_ENTER, TryCatch #6 {all -> 0x0476, blocks: (B:12:0x005e, B:34:0x00bb, B:37:0x00cb, B:45:0x00ea, B:253:0x00c7, B:256:0x00a5), top: B:11:0x005e }] */
    /* JADX WARN: Removed duplicated region for block: B:256:0x00a5 A[Catch: all -> 0x0476, TRY_ENTER, TRY_LEAVE, TryCatch #6 {all -> 0x0476, blocks: (B:12:0x005e, B:34:0x00bb, B:37:0x00cb, B:45:0x00ea, B:253:0x00c7, B:256:0x00a5), top: B:11:0x005e }] */
    /* JADX WARN: Removed duplicated region for block: B:29:0x00a2  */
    /* JADX WARN: Removed duplicated region for block: B:36:0x00c2 A[Catch: all -> 0x0059, TRY_ENTER, TRY_LEAVE, TryCatch #8 {all -> 0x0059, blocks: (B:263:0x003a, B:265:0x0040, B:16:0x0078, B:18:0x0082, B:26:0x0096, B:32:0x00ad, B:36:0x00c2, B:39:0x00d9, B:42:0x00e0, B:43:0x00e7), top: B:262:0x003a }] */
    /* JADX WARN: Removed duplicated region for block: B:50:0x0109 A[Catch: all -> 0x0472, TryCatch #3 {all -> 0x0472, blocks: (B:48:0x0103, B:50:0x0109, B:52:0x0127, B:54:0x012f, B:56:0x0135, B:58:0x0140, B:61:0x0169, B:63:0x0171, B:66:0x017a, B:68:0x0189, B:70:0x0195, B:73:0x01a8, B:78:0x01b4, B:80:0x01c4, B:84:0x01d7, B:86:0x01dd, B:90:0x01f5, B:94:0x01ff, B:97:0x0208, B:99:0x020e, B:101:0x0225, B:104:0x022f, B:108:0x0255, B:133:0x0146, B:137:0x014d, B:138:0x0165), top: B:47:0x0103 }] */
    /* JADX WARN: Removed duplicated region for block: B:84:0x01d7 A[Catch: all -> 0x0472, TryCatch #3 {all -> 0x0472, blocks: (B:48:0x0103, B:50:0x0109, B:52:0x0127, B:54:0x012f, B:56:0x0135, B:58:0x0140, B:61:0x0169, B:63:0x0171, B:66:0x017a, B:68:0x0189, B:70:0x0195, B:73:0x01a8, B:78:0x01b4, B:80:0x01c4, B:84:0x01d7, B:86:0x01dd, B:90:0x01f5, B:94:0x01ff, B:97:0x0208, B:99:0x020e, B:101:0x0225, B:104:0x022f, B:108:0x0255, B:133:0x0146, B:137:0x014d, B:138:0x0165), top: B:47:0x0103 }] */
    /* JADX WARN: Removed duplicated region for block: B:86:0x01dd A[Catch: all -> 0x0472, TryCatch #3 {all -> 0x0472, blocks: (B:48:0x0103, B:50:0x0109, B:52:0x0127, B:54:0x012f, B:56:0x0135, B:58:0x0140, B:61:0x0169, B:63:0x0171, B:66:0x017a, B:68:0x0189, B:70:0x0195, B:73:0x01a8, B:78:0x01b4, B:80:0x01c4, B:84:0x01d7, B:86:0x01dd, B:90:0x01f5, B:94:0x01ff, B:97:0x0208, B:99:0x020e, B:101:0x0225, B:104:0x022f, B:108:0x0255, B:133:0x0146, B:137:0x014d, B:138:0x0165), top: B:47:0x0103 }] */
    /*
        Code decompiled incorrectly, please refer to instructions dump.
        To view partially-correct add '--show-bad-code' argument
    */
    public static java.lang.String prepare(java.io.File r41, org.efootballrevival.runtimeprobe.ResourceInstaller.Plan r42, long r43, boolean r45, org.efootballrevival.runtimeprobe.ResourceInstaller.Source r46, org.efootballrevival.runtimeprobe.ResourceInstaller.Move r47, org.efootballrevival.runtimeprobe.ResourceInstaller.Space r48, long r49, org.efootballrevival.runtimeprobe.ResourceInstaller.Progress r51, org.efootballrevival.runtimeprobe.PersistentResources.ManifestLookup r52) throws java.io.IOException {
        /*
            Method dump skipped, instructions count: 1183
            To view this dump add '--comments-level debug' option
        */
        throw new UnsupportedOperationException("Method not decompiled: org.efootballrevival.runtimeprobe.PersistentResources.prepare(java.io.File, org.efootballrevival.runtimeprobe.ResourceInstaller$Plan, long, boolean, org.efootballrevival.runtimeprobe.ResourceInstaller$Source, org.efootballrevival.runtimeprobe.ResourceInstaller$Move, org.efootballrevival.runtimeprobe.ResourceInstaller$Space, long, org.efootballrevival.runtimeprobe.ResourceInstaller$Progress, org.efootballrevival.runtimeprobe.PersistentResources$ManifestLookup):java.lang.String");
    }

    private static ResourceInstaller.Plan previousPlan(File file, ResourceInstaller.Plan plan, Properties properties, ManifestLookup manifestLookup, ResourceInstaller.Move move) {
        ResourceInstaller.Plan plan2;
        byte[] find;
        try {
            String property = properties.getProperty("manifest");
            if (property != null && property.matches("[0-9a-f]{64}") && !property.equals(plan.id) && "2".equals(properties.getProperty("schema"))) {
                File owned = owned(file, ".resource-bootstrap/library/" + property, move);
                if (!owned(owned, ".resource-bootstrap/ready", move).isFile()) {
                    return null;
                }
                File owned2 = owned(owned, MANIFEST_COPY, move);
                ArrayList arrayList = new ArrayList();
                if (owned2.isFile() && owned2.length() < 8388608) {
                    arrayList.add(Files.readAllBytes(owned2.toPath()));
                }
                if (manifestLookup != null && (find = manifestLookup.find(property)) != null) {
                    arrayList.add(find);
                }
                Iterator it = arrayList.iterator();
                while (it.hasNext()) {
                    try {
                        plan2 = new ResourceInstaller.Plan(new ByteArrayInputStream((byte[]) it.next()));
                    } catch (IOException unused) {
                    }
                    if (plan2.id.equals(property)) {
                        return plan2;
                    }
                }
            }
        } catch (IOException | RuntimeException unused2) {
        }
        return null;
    }

    private static void publish(File file, File file2, ResourceInstaller.Move move, ResourceInstaller.Space space, long j, boolean z) throws IOException {
        publish(file, file2, move, space, j, z, false);
    }

    /* JADX WARN: Removed duplicated region for block: B:17:0x00be  */
    /* JADX WARN: Removed duplicated region for block: B:19:? A[RETURN, SYNTHETIC] */
    /* JADX WARN: Removed duplicated region for block: B:40:0x008e A[Catch: all -> 0x005f, TRY_LEAVE, TryCatch #6 {all -> 0x005f, blocks: (B:13:0x0051, B:14:0x00b5, B:20:0x0066, B:21:0x006b, B:32:0x0070, B:38:0x007d, B:40:0x008e, B:52:0x00b2, B:64:0x00d5, B:67:0x00d2, B:68:0x00d6, B:69:0x00dd, B:63:0x00cd, B:42:0x0093, B:51:0x00af, B:57:0x00cb, B:60:0x00c8, B:45:0x009a, B:46:0x009c, B:48:0x00a3, B:50:0x00a8, B:56:0x00c3), top: B:11:0x004f, inners: #0, #5 }] */
    /* JADX WARN: Removed duplicated region for block: B:68:0x00d6 A[Catch: all -> 0x005f, TryCatch #6 {all -> 0x005f, blocks: (B:13:0x0051, B:14:0x00b5, B:20:0x0066, B:21:0x006b, B:32:0x0070, B:38:0x007d, B:40:0x008e, B:52:0x00b2, B:64:0x00d5, B:67:0x00d2, B:68:0x00d6, B:69:0x00dd, B:63:0x00cd, B:42:0x0093, B:51:0x00af, B:57:0x00cb, B:60:0x00c8, B:45:0x009a, B:46:0x009c, B:48:0x00a3, B:50:0x00a8, B:56:0x00c3), top: B:11:0x004f, inners: #0, #5 }] */
    /*
        Code decompiled incorrectly, please refer to instructions dump.
        To view partially-correct add '--show-bad-code' argument
    */
    private static void publish(java.io.File r4, java.io.File r5, org.efootballrevival.runtimeprobe.ResourceInstaller.Move r6, org.efootballrevival.runtimeprobe.ResourceInstaller.Space r7, long r8, boolean r10, boolean r11) throws java.io.IOException {
        /*
            java.io.File r0 = r5.getParentFile()
            mkdir(r0)
            r6.checkPath(r5)
            java.lang.String r0 = r4.getCanonicalPath()
            java.lang.String r1 = r5.getCanonicalPath()
            boolean r0 = r0.equals(r1)
            if (r0 == 0) goto L19
            return
        L19:
            java.io.File r0 = new java.io.File
            java.io.File r1 = r5.getParentFile()
            java.lang.StringBuilder r2 = new java.lang.StringBuilder
            r2.<init>()
            java.lang.String r3 = r5.getName()
            r2.append(r3)
            java.lang.String r3 = ".offline-part"
            r2.append(r3)
            java.lang.String r2 = r2.toString()
            r0.<init>(r1, r2)
            r6.checkPath(r0)
            boolean r1 = r0.exists()
            if (r1 == 0) goto L4f
            boolean r1 = r0.delete()
            if (r1 == 0) goto L47
            goto L4f
        L47:
            java.io.IOException r4 = new java.io.IOException
            java.lang.String r5 = "stale resource link"
            r4.<init>(r5)
            throw r4
        L4f:
            if (r10 == 0) goto L66
            org.efootballrevival.runtimeprobe.PersistentResources$Links r1 = org.efootballrevival.runtimeprobe.PersistentResources.LINKS     // Catch: java.lang.Throwable -> L5f java.io.IOException -> L62 java.lang.UnsupportedOperationException -> L64
            java.nio.file.Path r2 = r0.toPath()     // Catch: java.lang.Throwable -> L5f java.io.IOException -> L62 java.lang.UnsupportedOperationException -> L64
            java.nio.file.Path r3 = r4.toPath()     // Catch: java.lang.Throwable -> L5f java.io.IOException -> L62 java.lang.UnsupportedOperationException -> L64
            r1.link(r2, r3)     // Catch: java.lang.Throwable -> L5f java.io.IOException -> L62 java.lang.UnsupportedOperationException -> L64
            goto Lb5
        L5f:
            r4 = move-exception
            goto Lde
        L62:
            r1 = move-exception
            goto L6c
        L64:
            r1 = move-exception
            goto L6c
        L66:
            java.lang.UnsupportedOperationException r1 = new java.lang.UnsupportedOperationException     // Catch: java.lang.Throwable -> L5f java.io.IOException -> L62 java.lang.UnsupportedOperationException -> L64
            r1.<init>()     // Catch: java.lang.Throwable -> L5f java.io.IOException -> L62 java.lang.UnsupportedOperationException -> L64
            throw r1     // Catch: java.lang.Throwable -> L5f java.io.IOException -> L62 java.lang.UnsupportedOperationException -> L64
        L6c:
            if (r10 == 0) goto L7d
            if (r11 == 0) goto L7d
            r6.replace(r4, r5)     // Catch: java.lang.Throwable -> L5f
            boolean r4 = r0.exists()
            if (r4 == 0) goto L7c
            r0.delete()
        L7c:
            return
        L7d:
            java.io.File r10 = r5.getParentFile()     // Catch: java.lang.Throwable -> L5f
            long r10 = r7.available(r10)     // Catch: java.lang.Throwable -> L5f
            long r2 = r4.length()     // Catch: java.lang.Throwable -> L5f
            long r2 = r2 + r8
            int r7 = (r10 > r2 ? 1 : (r10 == r2 ? 0 : -1))
            if (r7 < 0) goto Ld6
            java.io.FileInputStream r7 = new java.io.FileInputStream     // Catch: java.lang.Throwable -> L5f
            r7.<init>(r4)     // Catch: java.lang.Throwable -> L5f
            java.io.FileOutputStream r4 = new java.io.FileOutputStream     // Catch: java.lang.Throwable -> Lcc
            r4.<init>(r0)     // Catch: java.lang.Throwable -> Lcc
            r8 = 1048576(0x100000, float:1.469368E-39)
            byte[] r8 = new byte[r8]     // Catch: java.lang.Throwable -> Lc2
        L9c:
            int r9 = r7.read(r8)     // Catch: java.lang.Throwable -> Lc2
            r10 = -1
            if (r9 == r10) goto La8
            r10 = 0
            r4.write(r8, r10, r9)     // Catch: java.lang.Throwable -> Lc2
            goto L9c
        La8:
            java.io.FileDescriptor r8 = r4.getFD()     // Catch: java.lang.Throwable -> Lc2
            r8.sync()     // Catch: java.lang.Throwable -> Lc2
            r4.close()     // Catch: java.lang.Throwable -> Lcc
            r7.close()     // Catch: java.lang.Throwable -> L5f
        Lb5:
            r6.replace(r0, r5)     // Catch: java.lang.Throwable -> L5f
            boolean r4 = r0.exists()
            if (r4 == 0) goto Lc1
            r0.delete()
        Lc1:
            return
        Lc2:
            r5 = move-exception
            r4.close()     // Catch: java.lang.Throwable -> Lc7
            goto Lcb
        Lc7:
            r4 = move-exception
            r5.addSuppressed(r4)     // Catch: java.lang.Throwable -> Lcc
        Lcb:
            throw r5     // Catch: java.lang.Throwable -> Lcc
        Lcc:
            r4 = move-exception
            r7.close()     // Catch: java.lang.Throwable -> Ld1
            goto Ld5
        Ld1:
            r5 = move-exception
            r4.addSuppressed(r5)     // Catch: java.lang.Throwable -> L5f
        Ld5:
            throw r4     // Catch: java.lang.Throwable -> L5f
        Ld6:
            java.io.IOException r4 = new java.io.IOException     // Catch: java.lang.Throwable -> L5f
            java.lang.String r5 = "INSUFFICIENT_SPACE for resource activation"
            r4.<init>(r5, r1)     // Catch: java.lang.Throwable -> L5f
            throw r4     // Catch: java.lang.Throwable -> L5f
        Lde:
            boolean r5 = r0.exists()
            if (r5 == 0) goto Le7
            r0.delete()
        Le7:
            throw r4
        */
        throw new UnsupportedOperationException("Method not decompiled: org.efootballrevival.runtimeprobe.PersistentResources.publish(java.io.File, java.io.File, org.efootballrevival.runtimeprobe.ResourceInstaller$Move, org.efootballrevival.runtimeprobe.ResourceInstaller$Space, long, boolean, boolean):void");
    }

    public static boolean ready(File file, ResourceInstaller.Plan plan, long j, ResourceInstaller.Move move) throws IOException {
        return saved(file, plan, move) && Long.toString(j).equals(receipt(file.getCanonicalFile(), move).getProperty("app_version"));
    }

    private static Properties receipt(File file, ResourceInstaller.Move move) throws IOException {
        Properties properties = new Properties();
        File owned = owned(file, RECEIPT, move);
        if (owned.isFile() && owned.length() < 4096) {
            try {
                FileInputStream fileInputStream = new FileInputStream(owned);
                try {
                    properties.load(fileInputStream);
                    fileInputStream.close();
                } finally {
                }
            } catch (IllegalArgumentException unused) {
                return new Properties();
            }
        }
        return properties;
    }

    private static boolean sameHash(File file, ResourceInstaller.Item item) throws IOException {
        MessageDigest digest = ResourceInstaller.digest();
        FileInputStream fileInputStream = new FileInputStream(file);
        try {
            byte[] bArr = new byte[1048576];
            while (true) {
                int read = fileInputStream.read(bArr);
                if (read == -1) {
                    fileInputStream.close();
                    return ResourceInstaller.hex(digest.digest()).equals(item.hash);
                }
                digest.update(bArr, 0, read);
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

    public static boolean saved(File file, ResourceInstaller.Plan plan, ResourceInstaller.Move move) throws IOException {
        File canonicalFile = file.getCanonicalFile();
        Properties receipt = receipt(canonicalFile, move);
        return plan.id.equals(receipt.getProperty("manifest")) && "2".equals(receipt.getProperty("schema")) && owned(library(canonicalFile, plan, move), ".resource-bootstrap/ready", move).isFile();
    }

    private static void scanned(ResourceInstaller.Progress progress, long j, long j2) {
        try {
            progress.update("check", j, j2);
        } catch (RuntimeException unused) {
        }
    }

    private static void storeManifest(File file, ResourceInstaller.Plan plan, ResourceInstaller.Move move) {
        try {
            File library = library(file, plan, move);
            if (library.isDirectory()) {
                File owned = owned(library, MANIFEST_COPY, move);
                if (owned.isFile() && owned.length() == plan.raw.length) {
                    return;
                }
                mkdir(owned.getParentFile());
                File owned2 = owned(library, ".resource-bootstrap/manifest.tsv.part", move);
                FileOutputStream fileOutputStream = new FileOutputStream(owned2);
                try {
                    fileOutputStream.write(plan.raw);
                    fileOutputStream.getFD().sync();
                    fileOutputStream.close();
                    move.replace(owned2, owned);
                } finally {
                }
            }
        } catch (IOException unused) {
        }
    }
}
