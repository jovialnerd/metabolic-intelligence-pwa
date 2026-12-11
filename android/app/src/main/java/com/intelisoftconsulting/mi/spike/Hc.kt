package com.intelisoftconsulting.mi.spike

import android.content.Context
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.HealthConnectFeatures
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.ActiveCaloriesBurnedRecord
import androidx.health.connect.client.records.BasalMetabolicRateRecord
import androidx.health.connect.client.records.BloodPressureRecord
import androidx.health.connect.client.records.BodyFatRecord
import androidx.health.connect.client.records.BodyWaterMassRecord
import androidx.health.connect.client.records.BoneMassRecord
import androidx.health.connect.client.records.DistanceRecord
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.HeartRateRecord
import androidx.health.connect.client.records.HeartRateVariabilityRmssdRecord
import androidx.health.connect.client.records.HeightRecord
import androidx.health.connect.client.records.LeanBodyMassRecord
import androidx.health.connect.client.records.OxygenSaturationRecord
import androidx.health.connect.client.records.Record
import androidx.health.connect.client.records.RestingHeartRateRecord
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.SpeedRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.TotalCaloriesBurnedRecord
import androidx.health.connect.client.records.Vo2MaxRecord
import androidx.health.connect.client.records.WeightRecord
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import java.time.Duration
import java.time.Instant
import java.time.ZoneOffset
import kotlin.reflect.KClass

/** Health Connect calls for the spike. No business logic: it reports what is there. */
object Hc {
    /** The record types the data dictionary has in scope, with data on the phone or not. */
    val TYPES: List<KClass<out Record>> = listOf(
        ExerciseSessionRecord::class,
        SleepSessionRecord::class,
        HeartRateRecord::class,
        ActiveCaloriesBurnedRecord::class,
        TotalCaloriesBurnedRecord::class,
        DistanceRecord::class,
        SpeedRecord::class,
        StepsRecord::class,
        Vo2MaxRecord::class,
        WeightRecord::class,
        HeightRecord::class,
        BodyFatRecord::class,
        BoneMassRecord::class,
        BodyWaterMassRecord::class,
        LeanBodyMassRecord::class,
        BasalMetabolicRateRecord::class,
        BloodPressureRecord::class,
        RestingHeartRateRecord::class,
        HeartRateVariabilityRmssdRecord::class,
        OxygenSaturationRecord::class,
    )

    val PERMISSIONS: Set<String> =
        TYPES.map { HealthPermission.getReadPermission(it) }.toSet() +
            HealthPermission.PERMISSION_READ_HEALTH_DATA_HISTORY

    /** "android.permission.health.READ_SLEEP" → "SLEEP". */
    fun shortName(permission: String): String = permission.substringAfterLast("READ_")

    fun sdkStatus(context: Context): String =
        when (HealthConnectClient.getSdkStatus(context)) {
            HealthConnectClient.SDK_AVAILABLE -> "available"
            HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED -> "needsUpdate"
            else -> "unavailable"
        }

    fun client(context: Context): HealthConnectClient? =
        if (HealthConnectClient.getSdkStatus(context) == HealthConnectClient.SDK_AVAILABLE) {
            HealthConnectClient.getOrCreate(context)
        } else {
            null
        }

    data class Status(
        val hc: String,
        val history: Boolean,
        val background: Boolean,
        val granted: Set<String>,
    )

    suspend fun status(context: Context): Status {
        val client = client(context) ?: return Status(sdkStatus(context), false, false, emptySet())
        val features = client.features
        return Status(
            hc = "available",
            history = features.getFeatureStatus(HealthConnectFeatures.FEATURE_READ_HEALTH_DATA_HISTORY) ==
                HealthConnectFeatures.FEATURE_STATUS_AVAILABLE,
            background = features.getFeatureStatus(HealthConnectFeatures.FEATURE_READ_HEALTH_DATA_IN_BACKGROUND) ==
                HealthConnectFeatures.FEATURE_STATUS_AVAILABLE,
            granted = client.permissionController.getGrantedPermissions().intersect(PERMISSIONS),
        )
    }

    fun describe(s: Status): String = buildString {
        append("Health Connect: ").append(s.hc).append('\n')
        if (s.hc == "available") {
            append("Reads older than 30 days possible: ").append(if (s.history) "yes" else "no").append('\n')
            append("Background reads possible: ").append(if (s.background) "yes" else "no").append('\n')
            append("Access granted: ").append(s.granted.size).append(" of ").append(PERMISSIONS.size).append('\n')
            if (s.granted.isNotEmpty()) append(s.granted.map(::shortName).sorted().joinToString(", ")).append('\n')
        }
    }

    private suspend fun readAll(client: HealthConnectClient, type: KClass<out Record>, since: Instant): List<Record> {
        @Suppress("UNCHECKED_CAST")
        val recordType = type as KClass<Record>
        val out = mutableListOf<Record>()
        var token: String? = null
        do {
            val response = client.readRecords(
                ReadRecordsRequest(recordType, timeRangeFilter = TimeRangeFilter.after(since), pageSize = 1000, pageToken = token),
            )
            out += response.records
            token = response.pageToken
        } while (token != null && out.size < 20_000)
        return out
    }

    /**
     * Start (or measurement) time and its UTC offset. The library's InstantaneousRecord and
     * IntervalRecord interfaces are internal in 1.1.0, so each type is named.
     */
    private fun whenOf(r: Record): Pair<Instant?, ZoneOffset?> = when (r) {
        is ExerciseSessionRecord -> r.startTime to r.startZoneOffset
        is SleepSessionRecord -> r.startTime to r.startZoneOffset
        is HeartRateRecord -> r.startTime to r.startZoneOffset
        is ActiveCaloriesBurnedRecord -> r.startTime to r.startZoneOffset
        is TotalCaloriesBurnedRecord -> r.startTime to r.startZoneOffset
        is DistanceRecord -> r.startTime to r.startZoneOffset
        is SpeedRecord -> r.startTime to r.startZoneOffset
        is StepsRecord -> r.startTime to r.startZoneOffset
        is Vo2MaxRecord -> r.time to r.zoneOffset
        is WeightRecord -> r.time to r.zoneOffset
        is HeightRecord -> r.time to r.zoneOffset
        is BodyFatRecord -> r.time to r.zoneOffset
        is BoneMassRecord -> r.time to r.zoneOffset
        is BodyWaterMassRecord -> r.time to r.zoneOffset
        is LeanBodyMassRecord -> r.time to r.zoneOffset
        is BasalMetabolicRateRecord -> r.time to r.zoneOffset
        is BloodPressureRecord -> r.time to r.zoneOffset
        is RestingHeartRateRecord -> r.time to r.zoneOffset
        is HeartRateVariabilityRmssdRecord -> r.time to r.zoneOffset
        is OxygenSaturationRecord -> r.time to r.zoneOffset
        else -> null to null
    }

    private fun histogram(values: List<Any?>): String =
        values.groupingBy { it?.toString() ?: "none" }.eachCount().entries
            .sortedByDescending { it.value }
            .joinToString(", ") { "${it.key}×${it.value}" }

    /**
     * For each type: how many records each app wrote in the window, and the structure of those
     * records (codes, metadata, offsets). It shows no measured values.
     */
    suspend fun probe(context: Context, days: Long): String {
        val client = client(context) ?: return "Health Connect is not available."
        val since = Instant.now().minus(Duration.ofDays(days))
        val granted = client.permissionController.getGrantedPermissions()
        return buildString {
            append("Probe of the last ").append(days).append(" days\n")
            for (type in TYPES) {
                val name = type.simpleName ?: "?"
                append("\n== ").append(name).append('\n')
                if (HealthPermission.getReadPermission(type) !in granted) {
                    append("  no read access\n")
                    continue
                }
                val records = try {
                    readAll(client, type, since)
                } catch (e: Exception) {
                    append("  read failed: ").append(e.javaClass.simpleName).append(": ").append(e.message).append('\n')
                    continue
                }
                if (records.isEmpty()) {
                    append("  no records\n")
                    continue
                }
                for ((origin, list) in records.groupBy { it.metadata.dataOrigin.packageName }) {
                    append("  from ").append(origin).append(": ").append(list.size).append(" records\n")
                    append("    recordingMethod: ").append(histogram(list.map { it.metadata.recordingMethod })).append('\n')
                    append("    device: ").append(
                        histogram(list.map { r -> r.metadata.device?.let { "type ${it.type} ${it.manufacturer ?: "-"} ${it.model ?: "-"}" } }),
                    ).append('\n')
                    append("    zone offset: ").append(histogram(list.map { whenOf(it).second })).append('\n')
                    append("    newest: ").append(list.maxOfOrNull { whenOf(it).first ?: Instant.EPOCH }).append('\n')
                    when (type) {
                        ExerciseSessionRecord::class -> {
                            val ex = list.filterIsInstance<ExerciseSessionRecord>()
                            append("    exerciseType: ").append(histogram(ex.map { it.exerciseType })).append('\n')
                            append("    title: ").append(histogram(ex.map { it.title })).append('\n')
                            append("    with laps: ").append(ex.count { it.laps.isNotEmpty() })
                                .append(", with segments: ").append(ex.count { it.segments.isNotEmpty() }).append('\n')
                            append("    route: ").append(histogram(ex.map { it.exerciseRouteResult.javaClass.simpleName })).append('\n')
                        }
                        SleepSessionRecord::class -> {
                            val sl = list.filterIsInstance<SleepSessionRecord>()
                            append("    stage codes (segments): ").append(histogram(sl.flatMap { s -> s.stages.map { it.stage } })).append('\n')
                            append("    sessions without stages: ").append(sl.count { it.stages.isEmpty() }).append('\n')
                        }
                        HeartRateRecord::class -> {
                            val hr = list.filterIsInstance<HeartRateRecord>()
                            append("    samples per record: min ").append(hr.minOf { it.samples.size })
                                .append(", max ").append(hr.maxOf { it.samples.size }).append('\n')
                        }
                        Vo2MaxRecord::class -> {
                            val vo = list.filterIsInstance<Vo2MaxRecord>()
                            append("    measurementMethod: ").append(histogram(vo.map { it.measurementMethod })).append('\n')
                        }
                        BloodPressureRecord::class -> {
                            val bp = list.filterIsInstance<BloodPressureRecord>()
                            append("    bodyPosition: ").append(histogram(bp.map { it.bodyPosition }))
                                .append("; location: ").append(histogram(bp.map { it.measurementLocation })).append('\n')
                        }
                        else -> Unit
                    }
                }
            }
        }
    }
}
