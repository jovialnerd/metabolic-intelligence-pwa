package com.intelisoftconsulting.mi

import org.junit.Assert.assertEquals
import org.junit.Test

class ShortcutLinksTest {
    private val origin = "https://pwastaging.intelisoftconsulting.com"
    private val start = "$origin/staging/"

    @Test
    fun theThreeShortcuts_matchTheWebAppsManifest() {
        assertEquals(listOf("#/today/food/now", "#/today/doses", "#/today/checkin"), ShortcutLinks.LINKS.map { it.hash })
    }

    @Test
    fun aShortcutsAddress_opensAsItIs() {
        assertEquals("$start#/today/doses", ShortcutLinks.target("$start#/today/doses", origin, "/staging/"))
    }

    @Test
    fun noAddress_opensTheAppsStart() {
        assertEquals(start, ShortcutLinks.target(null, origin, "/staging/"))
        assertEquals(start, ShortcutLinks.target(start, origin, "/staging/"))
    }

    @Test
    fun anAddressOutsideTheApp_opensTheAppsStart() {
        assertEquals(start, ShortcutLinks.target("https://example.com/#/today", origin, "/staging/"))
        assertEquals(start, ShortcutLinks.target("$origin/#/today/doses", origin, "/staging/"))
        assertEquals(start, ShortcutLinks.target("$start../#/x", origin, "/staging/"))
        assertEquals(start, ShortcutLinks.target("${start}other.html", origin, "/staging/"))
    }
}
