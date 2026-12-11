package com.intelisoftconsulting.mi

import android.content.Context
import java.time.Instant

/**
 * All this app keeps of the sync: Health Connect's change token, the types it covers, where the
 * window starts, and when the last acknowledged sync started. No health data.
 */
class SyncStore(context: Context) {
    private val p = context.applicationContext.getSharedPreferences("mi.sync", Context.MODE_PRIVATE)

    val token: String? get() = p.getString(TOKEN, null)
    val typesKey: String? get() = p.getString(TYPES, null)
    val windowStart: Instant? get() = p.getLong(WINDOW, 0L).takeIf { it > 0L }?.let(Instant::ofEpochMilli)
    val lastSyncAt: Instant? get() = p.getLong(LAST, 0L).takeIf { it > 0L }?.let(Instant::ofEpochMilli)

    /** Called only when the web app has acknowledged that it stored the sync. */
    fun save(c: HcSync.Collected) {
        p.edit()
            .putString(TOKEN, c.token)
            .putString(TYPES, c.typesKey)
            .putLong(WINDOW, c.windowStart.toEpochMilli())
            .putLong(LAST, c.startedAt.toEpochMilli())
            .apply()
    }

    /** Forgets the token: the next sync reads the whole window again. */
    fun reset() {
        p.edit().remove(TOKEN).remove(TYPES).apply()
    }

    fun describe(): String = buildString {
        append("Last sync: ").append(lastSyncAt?.toString() ?: "none").append('\n')
        append("Window starts: ").append(windowStart?.toString() ?: "at the first sync").append('\n')
        append("Change token: ").append(if (token != null) "kept" else "none (the next sync reads the whole window)").append('\n')
    }

    private companion object {
        const val TOKEN = "token"
        const val TYPES = "types"
        const val WINDOW = "windowStart"
        const val LAST = "lastSyncAt"
    }
}
