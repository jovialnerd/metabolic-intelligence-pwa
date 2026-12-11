package com.intelisoftconsulting.mi

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ChannelGateTest {
    @Test
    fun linkFirstThenPage_asksOnceWhenThePageLoads() {
        val g = ChannelGate()
        assertFalse(g.linkChecked(true))
        g.pageStarted()
        assertTrue(g.pageFinished())
    }

    @Test
    fun pageFirstThenLink_asksOnceWhenTheLinkIsConfirmed() {
        val g = ChannelGate()
        g.pageStarted()
        assertFalse(g.pageFinished())
        assertTrue(g.linkChecked(true))
    }

    @Test
    fun repeatedConfirmations_doNotAskAgain() {
        // What Chrome does after each channel request: it confirms the link again.
        val g = ChannelGate()
        g.pageStarted()
        g.pageFinished()
        val asks = (1..12).count { g.linkChecked(true) }
        assertEquals(1, asks)
    }

    @Test
    fun aNewPageLoad_asksOnceMore() {
        val g = ChannelGate()
        g.linkChecked(true)
        g.pageStarted()
        assertTrue(g.pageFinished())
        g.pageStarted()
        assertFalse(g.linkChecked(true))
        assertTrue(g.pageFinished())
        assertFalse(g.pageFinished())
    }

    @Test
    fun aRefusedLink_neverAsks_andALaterRefusalDoesNotUndoAConfirmation() {
        val g = ChannelGate()
        g.pageStarted()
        g.pageFinished()
        assertFalse(g.linkChecked(false))
        assertTrue(g.linkChecked(true))
        assertFalse(g.linkChecked(false))
        assertTrue(g.verified)
    }

    @Test
    fun aNewSession_startsOver() {
        val g = ChannelGate()
        g.linkChecked(true)
        g.pageStarted()
        g.pageFinished()
        g.reset()
        assertFalse(g.verified)
        g.pageStarted()
        assertFalse(g.pageFinished())
        assertTrue(g.linkChecked(true))
    }
}
