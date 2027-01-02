package com.polyforms.boukin

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import android.util.Log
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.userProfileChangeRequest
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await

/**
 * Local-only account switcher (`shiori://e2e-sign-in?account=<email>`), matching iOS's
 * `UITestEnvironment.signInTestReader(from:)`. Compiled into the `e2e` build type alone and
 * strictly guarded by [E2eApplication.isLocal], so it is a no-op during the production smoke test.
 */
class E2eSignInActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val account = intent?.data?.getQueryParameter("account")?.trim()?.lowercase()
        if (!E2eApplication.isLocal || account.isNullOrEmpty()) {
            finish()
            return
        }
        scope.launch {
            try {
                signInEmulatorAccount(account)
            } catch (failure: Exception) {
                Log.e(TAG, "local emulator sign-in failed for $account", failure)
            } finally {
                val main = Intent(this@E2eSignInActivity, MainActivity::class.java).apply {
                    addFlags(Intent.FLAG_ACTIVITY_REORDER_TO_FRONT or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                }
                startActivity(main)
                finish()
            }
        }
    }

    private suspend fun signInEmulatorAccount(account: String) {
        val auth = FirebaseAuth.getInstance()
        if (auth.currentUser?.email?.lowercase() == account) return
        auth.signOut()
        val result = runCatching {
            auth.signInWithEmailAndPassword(account, E2eApplication.LOCAL_PASSWORD).await()
        }.getOrElse {
            auth.createUserWithEmailAndPassword(account, E2eApplication.LOCAL_PASSWORD).await()
        }
        val user = result.user ?: return
        val expectedName = displayNameFor(account)
        if (user.displayName != expectedName) {
            user.updateProfile(userProfileChangeRequest { displayName = expectedName }).await()
            user.reload().await()
        }
    }

    private fun displayNameFor(account: String): String = when {
        account.contains(".b@") -> "Shiori Test B"
        else -> "Shiori Test A"
    }

    private companion object {
        const val TAG = "E2eSignInActivity"
        val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    }
}
