package com.intelisoftconsulting.mi

import android.os.Bundle
import android.text.util.Linkify
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.ComponentActivity

/** What the app reads and why; Health Connect opens it from its permission screen. */
class RationaleActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val pad = (24 * resources.displayMetrics.density).toInt()
        val column = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(pad, pad, pad, pad)
        }
        column.addView(TextView(this).apply {
            textSize = 16f
            setText(R.string.rationale)
        })
        column.addView(TextView(this).apply {
            textSize = 16f
            setPadding(0, pad, 0, 0)
            text = getString(R.string.privacy_line, getString(R.string.privacy_url))
            Linkify.addLinks(this, Linkify.WEB_URLS)
        })
        setContentView(ScrollView(this).apply {
            fitsSystemWindows = true
            addView(column)
        })
    }
}
