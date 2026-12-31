package com.intelisoftconsulting.mi

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.core.content.pm.ShortcutInfoCompat
import androidx.core.content.pm.ShortcutManagerCompat
import androidx.core.graphics.drawable.IconCompat

/**
 * Opens the web app full screen at once, at a launch shortcut's address when one opened it (1.0.4). Coming back here
 * (back from the web app) closes the app; a shortcut tapped while the app runs opens its address instead.
 */
class LauncherActivity : ComponentActivity() {
    /** A shortcut's address waiting to open when this screen comes back to the front. */
    private var pending: Uri? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        publishShortcuts()
        if (!Bridge.launch(this, targetOf(intent))) {
            Toast.makeText(this, R.string.no_browser, Toast.LENGTH_LONG).show()
            finish()
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        if (intent.data != null) pending = targetOf(intent)
    }

    override fun onRestart() {
        super.onRestart()
        val next = pending
        pending = null
        if (next == null || !Bridge.launch(this, next)) finish()
    }

    private fun targetOf(intent: Intent?): Uri =
        Uri.parse(ShortcutLinks.target(intent?.dataString, BuildConfig.SITE_ORIGIN, BuildConfig.LAUNCH_PATH))

    /** Long-press the app icon: Log a meal, Doses now, Morning check-in, and Diagnostics. */
    private fun publishShortcuts() {
        val labels = mapOf(
            "log-meal" to R.string.shortcut_log_meal,
            "doses-now" to R.string.shortcut_doses_now,
            "check-in" to R.string.shortcut_check_in,
        )
        ShortcutLinks.LINKS.forEachIndexed { rank, link ->
            try {
                val label = getString(labels.getValue(link.id))
                val shortcut = ShortcutInfoCompat.Builder(this, link.id)
                    .setShortLabel(label)
                    .setLongLabel(label)
                    .setRank(rank)
                    .setIcon(IconCompat.createWithResource(this, R.mipmap.ic_launcher))
                    .setIntent(
                        Intent(this, LauncherActivity::class.java)
                            .setAction(Intent.ACTION_VIEW)
                            .setData(Uri.parse(BuildConfig.SITE_ORIGIN + BuildConfig.LAUNCH_PATH + link.hash))
                    )
                    .build()
                ShortcutManagerCompat.pushDynamicShortcut(this, shortcut)
            } catch (e: Exception) {
                // A shortcut is a convenience; the app works without it.
            }
        }
        publishDiagnosticsShortcut()
    }

    /** Long-press the app icon › Diagnostics. */
    private fun publishDiagnosticsShortcut() {
        try {
            val shortcut = ShortcutInfoCompat.Builder(this, "diagnostics")
                .setShortLabel(getString(R.string.diagnostics))
                .setRank(ShortcutLinks.LINKS.size)
                .setLongLabel(getString(R.string.diagnostics_long))
                .setIcon(IconCompat.createWithResource(this, R.mipmap.ic_launcher))
                .setIntent(Intent(this, DiagnosticsActivity::class.java).setAction(Intent.ACTION_VIEW))
                .build()
            ShortcutManagerCompat.pushDynamicShortcut(this, shortcut)
        } catch (e: Exception) {
            // The shortcut is a convenience; the app works without it.
        }
    }
}
