package com.ixarx.supermarchevr;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;

/**
 * Ouvre l'installateur Android pour l'APK téléchargé par QuestOta.cs.
 * L'APK est exposé via le ContentProvider OtaFileProvider (même processus).
 */
public final class QuestOta {
    public static final String AUTHORITY = "com.ixarx.supermarchevr.ota";

    private QuestOta() {}

    public static void installApk(Activity activity, String path) {
        if (activity == null || path == null || path.isEmpty()) {
            throw new IllegalArgumentException("Activite ou chemin APK manquant");
        }
        OtaFileProvider.pendingPath = path;
        Intent intent = new Intent(Intent.ACTION_VIEW);
        intent.setDataAndType(
                Uri.parse("content://" + AUTHORITY + "/update.apk"),
                "application/vnd.android.package-archive");
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION
                | Intent.FLAG_ACTIVITY_NEW_TASK);
        activity.startActivity(intent);
    }
}
