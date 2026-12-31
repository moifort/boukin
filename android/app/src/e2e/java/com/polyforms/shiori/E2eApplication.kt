package com.polyforms.shiori

import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.auth.FirebaseAuth
import com.polyforms.shiori.shared.ApiEndpoint

/**
 * End-to-end application bootstrap (`android/e2e/`). Compiled into the `e2e` build type alone;
 * release and debug builds never include it.
 *
 * Two targets are supported with one installed APK (`com.polyforms.shiori.app.e2e`):
 * - **Local** (`filesDir/e2e-target` contains `"local"`, written by `android/e2e/run.sh` before
 *   the local suite and monkey pass): routes GraphQL and `/app-config` to `http://127.0.0.1:3000`,
 *   binds Firebase to the non-real project `demo-shiori`, and points Firebase Auth at the local
 *   emulator on `127.0.0.1:9099`. Persists across `stopApp: true`, deep links, and all 3,000
 *   monkey events so nothing in the local suite can ever reach production.
 * - **Production smoke** (`filesDir/e2e-target` absent, e.g. right after `pm clear`): initializes
 *   Firebase from `src/e2e/google-services.json` and uses `BuildConfig.SERVER_URL`, for the short
 *   (< 3 min) creation-to-deletion production smoke flow.
 */
class E2eApplication : ShioriApplication() {
    override fun onCreate() {
        val target = filesDir.resolve(TARGET_FILE).takeIf { it.exists() }?.readText()?.trim()
        if (target == TARGET_LOCAL) {
            isLocal = true
            ApiEndpoint.override = LOCAL_SERVER_URL
            FirebaseApp.initializeApp(
                this,
                FirebaseOptions.Builder()
                    .setProjectId(LOCAL_PROJECT_ID)
                    .setApplicationId("1:1:android:e2e")
                    .setApiKey("e2e")
                    .build(),
            )
            FirebaseAuth.getInstance().useEmulator(LOCAL_HOST, LOCAL_AUTH_PORT)
        } else {
            isLocal = false
            FirebaseApp.initializeApp(this)
        }
        super.onCreate()
    }

    companion object {
        @Volatile var isLocal: Boolean = false
            private set

        const val TARGET_FILE = "e2e-target"
        const val TARGET_LOCAL = "local"
        const val LOCAL_HOST = "127.0.0.1"
        const val LOCAL_SERVER_URL = "http://127.0.0.1:3000"
        const val LOCAL_AUTH_PORT = 9099
        const val LOCAL_PROJECT_ID = "demo-shiori"
        const val LOCAL_PASSWORD = "e2e-password"
    }
}
