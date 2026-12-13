package com.intelisoftconsulting.mi

import androidx.health.connect.client.records.BasalMetabolicRateRecord
import androidx.health.connect.client.records.BloodPressureRecord
import androidx.health.connect.client.records.BodyFatRecord
import androidx.health.connect.client.records.BodyWaterMassRecord
import androidx.health.connect.client.records.BoneMassRecord
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.HeartRateRecord
import androidx.health.connect.client.records.LeanBodyMassRecord
import androidx.health.connect.client.records.Record
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.Vo2MaxRecord
import androidx.health.connect.client.records.WeightRecord
import java.time.Instant
import java.time.ZoneId
import java.time.ZoneOffset

/**
 * Health Connect records as the web app reads them (bridge protocol v2; the shape is HcRecord in
 * the web app's src/import/sources/healthconnect.ts). Times are UTC instants, offsets ±HH:MM.
 * This app only passes records on: what to keep is the web app's rule.
 */
object RecordJson {
    /** What Health Connect worked out over a workout's window, from the app that wrote it. */
    data class Totals(
        val hrAvg: Long?,
        val hrMax: Long?,
        val activeKcal: Double?,
        val totalKcal: Double?,
        val distanceM: Double?,
    )

    /** A heart-rate record with more samples than this is a workout's series, sent as its totals instead. */
    private const val SPOT_SAMPLES = 10

    /** The record to send, or null when it does not go to the web app. [curve]: a workout's HrCurve. */
    fun from(r: Record, totals: Totals?, curve: List<Int>? = null): JsonObj? {
        val o = base(r)
        when (r) {
            is ExerciseSessionRecord -> {
                o.put("type", "ExerciseSession")
                    .put("start", r.startTime.toString())
                    .put("end", r.endTime.toString())
                    .put("offset", offset(r.startZoneOffset, r.startTime))
                    .put("exerciseType", r.exerciseType)
                    .put("title", r.title)
                if (totals != null) {
                    o.put("hrAvg", totals.hrAvg)
                        .put("hrMax", totals.hrMax)
                        .put("activeKcal", totals.activeKcal)
                        .put("totalKcal", totals.totalKcal)
                        .put("distanceM", totals.distanceM)
                }
                if (curve != null) o.put("hrCurve", HrCurve.json(curve))
            }
            is SleepSessionRecord -> {
                o.put("type", "SleepSession")
                    .put("start", r.startTime.toString())
                    .put("end", r.endTime.toString())
                    .put("offset", offset(r.startZoneOffset, r.startTime))
                    .put("stages", r.stages.map { JsonObj().put("start", it.startTime.toString()).put("end", it.endTime.toString()).put("stage", it.stage) })
            }
            is WeightRecord -> instant(o, "Weight", r.time, r.zoneOffset).put("kg", r.weight.inKilograms)
            is BodyFatRecord -> instant(o, "BodyFat", r.time, r.zoneOffset).put("percent", r.percentage.value)
            is BoneMassRecord -> instant(o, "BoneMass", r.time, r.zoneOffset).put("kg", r.mass.inKilograms)
            is BodyWaterMassRecord -> instant(o, "BodyWaterMass", r.time, r.zoneOffset).put("kg", r.mass.inKilograms)
            is LeanBodyMassRecord -> instant(o, "LeanBodyMass", r.time, r.zoneOffset).put("kg", r.mass.inKilograms)
            is BasalMetabolicRateRecord -> instant(o, "BasalMetabolicRate", r.time, r.zoneOffset).put("kcalPerDay", r.basalMetabolicRate.inKilocaloriesPerDay)
            is BloodPressureRecord ->
                instant(o, "BloodPressure", r.time, r.zoneOffset)
                    .put("systolic", r.systolic.inMillimetersOfMercury)
                    .put("diastolic", r.diastolic.inMillimetersOfMercury)
            is Vo2MaxRecord ->
                instant(o, "Vo2Max", r.time, r.zoneOffset)
                    .put("value", r.vo2MillilitersPerMinuteKilogram)
                    .put("measurementMethod", r.measurementMethod)
            is HeartRateRecord -> {
                if (r.samples.isEmpty() || r.samples.size > SPOT_SAMPLES) return null
                o.put("type", "HeartRate")
                    .put("start", r.startTime.toString())
                    .put("end", r.endTime.toString())
                    .put("offset", offset(r.startZoneOffset, r.startTime))
                    .put("samples", r.samples.map { JsonObj().put("time", it.time.toString()).put("bpm", it.beatsPerMinute) })
            }
            else -> return null
        }
        return o
    }

    private fun base(r: Record): JsonObj {
        val m = r.metadata
        val device = m.device?.let { d -> JsonObj().put("type", d.type).put("maker", d.manufacturer).put("model", d.model) }
        return JsonObj()
            .put("id", m.id)
            .put("origin", m.dataOrigin.packageName)
            .put("method", m.recordingMethod)
            .put("modified", m.lastModifiedTime.toString())
            .put("device", device)
    }

    private fun instant(o: JsonObj, type: String, time: Instant, zone: ZoneOffset?): JsonObj =
        o.put("type", type).put("time", time.toString()).put("offset", offset(zone, time))

    /** The record's own offset, or the phone's at that moment when the writing app gave none. */
    fun offset(zone: ZoneOffset?, at: Instant): String {
        val z = zone ?: ZoneId.systemDefault().rules.getOffset(at)
        return if (z == ZoneOffset.UTC) "+00:00" else z.id
    }
}
