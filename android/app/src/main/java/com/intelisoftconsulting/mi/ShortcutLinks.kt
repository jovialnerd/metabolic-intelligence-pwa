package com.intelisoftconsulting.mi

/**
 * The launch shortcuts (1.0.4): long-press the app icon › Log a meal, Doses now or Morning check-in. The same
 * addresses as the web app's own manifest shortcuts, opened full screen like the app itself.
 */
object ShortcutLinks {
    data class Link(val id: String, val hash: String)

    val LINKS = listOf(
        Link("log-meal", "#/today/food/now"),
        Link("doses-now", "#/today/doses"),
        Link("check-in", "#/today/checkin"),
    )

    /** The address to open: a shortcut's own when it is inside this app's site, else the app's start. */
    fun target(data: String?, origin: String, launchPath: String): String {
        val start = origin + launchPath
        if (data == null || !data.startsWith(start)) return start
        val rest = data.removePrefix(start)
        // only an address inside the web app, with nothing that could step out of it
        return if (rest.isEmpty() || (rest.startsWith("#/") && !rest.contains("..") && !rest.contains("//"))) data else start
    }
}
