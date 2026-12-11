package com.intelisoftconsulting.mi

import android.content.Intent
import android.graphics.Typeface
import android.net.Uri
import android.os.Bundle
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContract
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.launch

/** Long-press the app icon › Diagnostics: the spike's checks, the sync state, and a log to screenshot. */
class DiagnosticsActivity : ComponentActivity() {
    private lateinit var log: TextView

    private val contract: ActivityResultContract<Set<String>, Set<String>> =
        PermissionController.createRequestPermissionResultContract()

    private val askForAccess = registerForActivityResult(contract) { granted ->
        append("Health Connect returned ${granted.intersect(Hc.PERMISSIONS).size} of ${Hc.PERMISSIONS.size} permissions.")
        showStatus()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val pad = (16 * resources.displayMetrics.density).toInt()
        val column = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(pad, pad, pad, pad)
        }
        fun button(label: String, onClick: () -> Unit) {
            column.addView(Button(this).apply {
                text = label
                isAllCaps = false
                setOnClickListener { onClick() }
            })
        }
        column.addView(TextView(this).apply {
            text = "${getString(R.string.app_name)} ${BuildConfig.VERSION_NAME} (protocol ${Bridge.PROTOCOL})\nOpens ${BuildConfig.SITE_ORIGIN}${BuildConfig.LAUNCH_PATH}"
            textSize = 16f
        })
        button("Check Health Connect") { showStatus() }
        button("Grant read access") { grant() }
        button("Probe the data (last 30 days)") { probe() }
        button("Sync state") { append(SyncStore(this).describe()) }
        button("Forget the sync state (next sync reads 30 days again)") {
            SyncStore(this).reset()
            append("Sync state forgotten.")
        }
        button("Show the saved log (last 300 lines)") {
            append("— saved log —")
            Bridge.savedLog(this).forEach(::append)
            append("— end of saved log —")
        }
        button("Delete the saved log") {
            Bridge.clearSavedLog(this)
            append("Saved log deleted.")
        }
        button("Open the web app") { Bridge.launch(this) }
        button("Clear this screen") { log.text = "" }
        log = TextView(this).apply {
            setTextIsSelectable(true)
            typeface = Typeface.MONOSPACE
            textSize = 12f
        }
        column.addView(log)
        setContentView(ScrollView(this).apply {
            fitsSystemWindows = true
            addView(column)
        })
        Bridge.listener = { line -> runOnUiThread { append(line) } }
        append("— last 40 lines of the saved log —")
        Bridge.savedLog(this, 40).forEach(::append)
        append("—")
        showStatus()
    }

    override fun onDestroy() {
        Bridge.listener = null
        super.onDestroy()
    }

    private fun append(line: String) {
        log.append(line.trimEnd() + "\n")
    }

    private fun showStatus() {
        lifecycleScope.launch {
            try {
                append(Hc.describe(Hc.status(this@DiagnosticsActivity)))
            } catch (e: Exception) {
                append("Status failed: ${e.javaClass.simpleName}: ${e.message}")
            }
        }
    }

    private fun grant() {
        when (HealthConnectClient.getSdkStatus(this)) {
            HealthConnectClient.SDK_AVAILABLE -> {
                append("Asking for ${Hc.PERMISSIONS.size} permissions…")
                try {
                    askForAccess.launch(Hc.PERMISSIONS)
                } catch (e: Exception) {
                    append("Could not open the permission screen: ${e.javaClass.simpleName}: ${e.message}")
                }
            }
            HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED -> {
                append("Health Connect needs an update; opening the Play Store.")
                startActivity(
                    Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=com.google.android.apps.healthdata"))
                        .setPackage("com.android.vending"),
                )
            }
            else -> append("Health Connect is not available on this phone.")
        }
    }

    private fun probe() {
        lifecycleScope.launch {
            append("Probing…")
            try {
                append(Hc.probe(this@DiagnosticsActivity, 30))
            } catch (e: Exception) {
                append("Probe failed: ${e.javaClass.simpleName}: ${e.message}")
            }
        }
    }
}
