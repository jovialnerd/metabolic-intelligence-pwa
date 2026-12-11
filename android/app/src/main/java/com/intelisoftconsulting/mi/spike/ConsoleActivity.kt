package com.intelisoftconsulting.mi.spike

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

/** The spike's own screen: four tests and a log you can screenshot. */
class ConsoleActivity : ComponentActivity() {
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
            text = "MI Health Connect spike ${BuildConfig.VERSION_NAME}\nOpens ${BuildConfig.SITE_ORIGIN}${BuildConfig.LAUNCH_PATH}"
            textSize = 16f
        })
        button("1. Check Health Connect") { showStatus() }
        button("2. Grant read access") { grant() }
        button("3. Probe the data (last 30 days)") { probe() }
        button("4. Open the web app") { Bridge.launch(this) }
        button("Clear the log") { log.text = "" }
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
        showStatus()
    }

    private fun append(line: String) {
        log.append(line.trimEnd() + "\n")
    }

    private fun showStatus() {
        lifecycleScope.launch {
            try {
                append(Hc.describe(Hc.status(this@ConsoleActivity)))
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
                append(Hc.probe(this@ConsoleActivity, 30))
            } catch (e: Exception) {
                append("Probe failed: ${e.javaClass.simpleName}: ${e.message}")
            }
        }
    }
}
