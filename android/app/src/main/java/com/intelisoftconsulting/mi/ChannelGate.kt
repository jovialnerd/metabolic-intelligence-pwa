package com.intelisoftconsulting.mi

/**
 * Decides when to ask Chrome for a message channel: once per page load, after the page has loaded
 * and Chrome has confirmed the site link (use_as_origin).
 *
 * Once only, because Chrome confirms the site link again each time it is asked for a channel. Asking
 * on every confirmation made a loop (seen on the phone on 2026-12-11: a dozen channels in one
 * second), and each new channel replaced the page's port, so a sync request sent meanwhile was lost.
 *
 * Plain Kotlin, so that it is tested on the JVM.
 */
class ChannelGate {
    var verified = false
        private set
    private var pageLoaded = false
    private var asked = false

    /** A new Chrome session: nothing is known yet. */
    fun reset() {
        verified = false
        pageLoaded = false
        asked = false
    }

    /** A page starts loading (a reload or an update, not an in-page route change): it needs its own channel. */
    fun pageStarted() {
        pageLoaded = false
        asked = false
    }

    /** The page has loaded; true when the channel should be asked for now. */
    fun pageFinished(): Boolean {
        pageLoaded = true
        return take()
    }

    /** Chrome's answer about the site link; true when the channel should be asked for now. */
    fun linkChecked(ok: Boolean): Boolean {
        if (ok) verified = true
        return take()
    }

    private fun take(): Boolean {
        if (!verified || !pageLoaded || asked) return false
        asked = true
        return true
    }
}
