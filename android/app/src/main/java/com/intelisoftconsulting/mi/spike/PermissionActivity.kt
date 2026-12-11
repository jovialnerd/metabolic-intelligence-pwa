package com.intelisoftconsulting.mi.spike

import android.content.Context
import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.health.connect.client.PermissionController

/**
 * Shows Health Connect's permission screen for a request that came from the web app, then
 * reports what was granted. Started from the background while Chrome is in front, which Android
 * may block: finding that out is part of the spike.
 */
class PermissionActivity : ComponentActivity() {
    private val ask = registerForActivityResult(PermissionController.createRequestPermissionResultContract()) { granted ->
        pending?.invoke(granted.intersect(Hc.PERMISSIONS))
        pending = null
        finish()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (savedInstanceState == null) ask.launch(Hc.PERMISSIONS)
    }

    companion object {
        private var pending: ((Set<String>) -> Unit)? = null

        fun start(context: Context, onResult: (Set<String>) -> Unit) {
            pending = onResult
            context.startActivity(Intent(context, PermissionActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        }
    }
}
