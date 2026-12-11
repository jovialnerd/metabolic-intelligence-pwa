package com.intelisoftconsulting.mi

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class JsonTest {
    @Test
    fun writesObjectsInOrderAndLeavesNullsOut() {
        val o = JsonObj().put("id", "a1").put("title", null).put("method", 2).put("kg", 81.234).put("ok", true)
        assertEquals("{\"id\":\"a1\",\"method\":2,\"kg\":81.234,\"ok\":true}", o.toString())
    }

    @Test
    fun writesWholeNumbersWithoutAPointAndNaNAsNull() {
        assertEquals("[1780,0.5,null,null,-5]", Json.encode(listOf(1780.0, 0.5, Double.NaN, Double.POSITIVE_INFINITY, -5L)))
    }

    @Test
    fun escapesWhatJsonAndJavaScriptNeed() {
        assertEquals("\"Beach \\\"volley\\\"\\n\\\\ \\u0001 \\u2028\"", Json.encode("Beach \"volley\"\n\\ \u0001 \u2028"))
        assertEquals("\"Café ♥\"", Json.encode("Café ♥"))
    }

    @Test
    fun nestsObjectsAndLists() {
        val stages = listOf(JsonObj().put("start", "2026-12-10T05:10:00Z").put("stage", 4))
        val o = JsonObj().put("type", "SleepSession").put("stages", stages).put("device", JsonObj().put("type", 1).put("model", null))
        assertEquals("{\"type\":\"SleepSession\",\"stages\":[{\"start\":\"2026-12-10T05:10:00Z\",\"stage\":4}],\"device\":{\"type\":1}}", o.toString())
    }
}

class BatchesTest {
    @Test
    fun splitsByCount() {
        val groups = Batches.split(List(1201) { "{}" }, maxRecords = 500)
        assertEquals(listOf(500, 500, 201), groups.map { it.size })
    }

    @Test
    fun splitsBySizeAndKeepsEveryRecordWhole() {
        val big = "x".repeat(90_000)
        val groups = Batches.split(listOf(big, big, big, "{}"), maxChars = 200_000)
        assertEquals(listOf(2, 2), groups.map { it.size })
        assertEquals(4, groups.sumOf { it.size })
        // a record larger than a message still travels, alone
        assertEquals(listOf(1), Batches.split(listOf("y".repeat(300_000))).map { it.size })
    }

    @Test
    fun defaultGroupsStayNear32000Characters() {
        // shaped like the phone on 2026-12-11: 30 workouts, 26 staged nights, 9 body readings
        val records = List(30) { "w".repeat(600) } + List(26) { "n".repeat(9_000) } + List(9) { "b".repeat(300) }
        val groups = Batches.split(records)
        assertEquals(65, groups.sumOf { it.size })
        assertTrue(groups.all { g -> g.sumOf { it.length + 1 } <= 32_000 })
        assertTrue(groups.size >= 8)
    }

    @Test
    fun noRecordsNoMessages() {
        assertTrue(Batches.split(emptyList()).isEmpty())
    }

    @Test
    fun buildsTheRecordsMessage() {
        assertEquals(
            "{\"v\":2,\"op\":\"records\",\"sync\":\"w7\",\"seq\":0,\"records\":[{\"id\":\"a\"},{\"id\":\"b\"}]}",
            Batches.message("w7", 0, listOf("{\"id\":\"a\"}", "{\"id\":\"b\"}")),
        )
    }
}
