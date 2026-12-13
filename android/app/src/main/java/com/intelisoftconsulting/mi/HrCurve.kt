package com.intelisoftconsulting.mi

/**
 * A workout's heart-rate curve, worked out on the phone (1.0.3): the mean bpm in each 5-second
 * slot from the workout's start, 0 where no sample fell. The same rule as hrCurve() in the web
 * app's src/import/sources/healthconnect.ts. A workout's own series has hundreds or thousands of
 * samples, too many for one message, so only the curve goes, inside the workout's record.
 * Plain Kotlin, so its tests run on the JVM.
 */
object HrCurve {
    const val STEP_S = 5

    /** The web app takes at most 20,000 slots (about 28 hours at 5 s). */
    const val MAX_SLOTS = 20_000

    /**
     * [samples]: epoch milliseconds to bpm. Null for an empty or over-long workout, or when fewer
     * than one slot in ten has a sample. Readings above 250 bpm are left out, as the web app
     * refuses them.
     */
    fun of(fromMs: Long, toMs: Long, samples: List<Pair<Long, Long>>, stepS: Int = STEP_S): List<Int>? {
        val stepMs = stepS * 1000L
        if (toMs <= fromMs) return null
        val n = (toMs - fromMs + stepMs - 1) / stepMs
        if (n > MAX_SLOTS) return null
        val slots = n.toInt()
        val sum = DoubleArray(slots)
        val count = IntArray(slots)
        for ((t, bpm) in samples) {
            if (t < fromMs || t >= toMs || bpm <= 0 || bpm > 250) continue
            val i = ((t - fromMs) / stepMs).toInt()
            sum[i] += bpm.toDouble()
            count[i]++
        }
        val out = List(slots) { if (count[it] > 0) Math.round(sum[it] / count[it]).toInt() else 0 }
        return if (out.count { it > 0 } * 10 < slots) null else out
    }

    /** The field the workout's record carries: {"step": 5, "bpm": [...]}. */
    fun json(bpm: List<Int>): JsonObj = JsonObj().put("step", STEP_S).put("bpm", bpm)
}
