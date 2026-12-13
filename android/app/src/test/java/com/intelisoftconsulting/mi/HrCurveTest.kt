package com.intelisoftconsulting.mi

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class HrCurveTest {
    private val t0 = 1_765_541_000_000L

    @Test
    fun meansEachFiveSecondsAndLeavesZeroForGaps() {
        // Readings each second for 10 s, then nothing for 5 s, then one reading.
        val s = (0 until 10).map { t0 + it * 1000L to (100L + it) } + listOf(t0 + 16_000L to 150L)
        assertEquals(listOf(102, 107, 0, 150), HrCurve.of(t0, t0 + 20_000L, s))
    }

    @Test
    fun matchesTheWebAppsRoundingAndWindow() {
        // 98 and 99 → 98.5 → 99, as Math.round in JavaScript; a reading at the end is outside.
        val s = listOf(t0 to 98L, t0 + 1000L to 99L, t0 + 10_000L to 120L)
        assertEquals(listOf(99, 0), HrCurve.of(t0, t0 + 10_000L, s))
    }

    @Test
    fun noCurveFromAFewStrayReadingsOrAnEmptyWorkout() {
        // 2 slots of 30 filled is under one in ten.
        val s = listOf(t0 to 90L, t0 + 60_000L to 95L)
        assertNull(HrCurve.of(t0, t0 + 150_000L, s))
        assertNull(HrCurve.of(t0, t0, s))
        assertNull(HrCurve.of(t0, t0 + 150_000L, emptyList()))
    }

    @Test
    fun leavesOutImpossibleReadingsAndRefusesOverLongWorkouts() {
        val s = listOf(t0 to 0L, t0 + 1000L to 300L, t0 + 2000L to 140L)
        assertEquals(listOf(140), HrCurve.of(t0, t0 + 5_000L, s))
        assertNull(HrCurve.of(t0, t0 + (HrCurve.MAX_SLOTS + 1) * 5_000L, s))
    }

    @Test
    fun theFieldTheWorkoutCarries() {
        val o = JsonObj().put("type", "ExerciseSession").put("hrCurve", HrCurve.json(listOf(0, 99, 140)))
        assertEquals("{\"type\":\"ExerciseSession\",\"hrCurve\":{\"step\":5,\"bpm\":[0,99,140]}}", o.toString())
    }

    @Test
    fun aTwoHourMatchFitsInOneMessageGroup() {
        val s = (0 until 7200).map { t0 + it * 1000L to 150L }
        val rec = JsonObj().put("hrCurve", HrCurve.json(HrCurve.of(t0, t0 + 7_200_000L, s)!!)).toString()
        val groups = Batches.split(listOf(rec, "{}"))
        assertEquals(1, groups.size)
    }
}
