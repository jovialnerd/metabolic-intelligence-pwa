package com.intelisoftconsulting.mi.spike

import android.os.Bundle
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.ComponentActivity

/** The privacy note Health Connect opens from its permission screen. */
class RationaleActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val pad = (24 * resources.displayMetrics.density).toInt()
        setContentView(ScrollView(this).apply {
            fitsSystemWindows = true
            addView(TextView(this@RationaleActivity).apply {
                setPadding(pad, pad, pad, pad)
                textSize = 16f
                setText(R.string.rationale)
            })
        })
    }
}
