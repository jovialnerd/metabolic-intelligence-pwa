package com.intelisoftconsulting.mi

import android.content.Intent
import android.os.Bundle
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.core.content.pm.ShortcutInfoCompat
import androidx.core.content.pm.ShortcutManagerCompat
import androidx.core.graphics.drawable.IconCompat

/** Opens the web app full screen at once. Coming back here (back from the web app) closes the app. */
class LauncherActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        publishDiagnosticsShortcut()
        if (!Bridge.launch(this)) {
            Toast.makeText(this, R.string.no_browser, Toast.LENGTH_LONG).show()
            finish()
        }
    }

    override fun onRestart() {
        super.onRestart()
        finish()
    }

    /** Long-press the app icon › Diagnostics. */
    private fun publishDiagnosticsShortcut() {
        try {
            val shortcut = ShortcutInfoCompat.Builder(this, "diagnostics")
                .setShortLabel(getString(R.string.diagnostics))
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
