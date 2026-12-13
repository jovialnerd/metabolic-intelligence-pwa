package com.intelisoftconsulting.mi

import android.content.Context
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.aggregate.AggregateMetric
import androidx.health.connect.client.changes.DeletionChange
import androidx.health.connect.client.changes.UpsertionChange
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.ActiveCaloriesBurnedRecord
import androidx.health.connect.client.records.DistanceRecord
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.HeartRateRecord
import androidx.health.connect.client.records.Record
import androidx.health.connect.client.records.TotalCaloriesBurnedRecord
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.request.ChangesTokenRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import java.time.Duration
import java.time.Instant
import kotlin.reflect.KClass

/**
 * Reads what changed in Health Connect since the last acknowledged sync (Phase 1 plan, "How the
 * sync works"). The first sync, a sync after the set of allowed types changed, and a sync the web
 * app asks to be full read everything from the window start: 30 days before the first sync, which
 * is as far back as Health Connect lets an app without the history permission read (no backfill).
 * The new change token is kept aside until the web app acknowledges the import (see SyncStore).
 */
object HcSync {
    class Failure(val code: String, message: String) : Exception(message)

    class Collected(
        val records: List<JsonObj>,
        val deletedIds: List<String>,
        val token: String,
        val typesKey: String,
        val startedAt: Instant,
        val windowStart: Instant,
    )

    suspend fun collect(context: Context, full: Boolean): Collected {
        val client = Hc.client(context) ?: throw Failure("hcUnavailable", "Health Connect is not available on this phone.")
        val granted = client.permissionController.getGrantedPermissions()
        val types = Hc.TYPES.filter { HealthPermission.getReadPermission(it) in granted }
        if (types.none { it in Hc.SEND_TYPES }) throw Failure("noAccess", "No Health Connect access is allowed yet.")
        val store = SyncStore(context)
        val startedAt = Instant.now()
        val windowStart = store.windowStart ?: startedAt.minus(Duration.ofDays(30))
        val typesKey = types.mapNotNull { it.simpleName }.sorted().joinToString(",")

        val upserts = ArrayList<Record>()
        val deleted = ArrayList<String>()
        val oldToken = store.token
        var token: String
        if (full || oldToken == null || store.typesKey != typesKey) {
            // The token first, so that nothing written during the read is missed next time.
            token = client.getChangesToken(ChangesTokenRequest(types.toSet()))
            readSince(client, types, windowStart, upserts)
        } else {
            token = oldToken
            var expired = false
            while (true) {
                val r = client.getChanges(token)
                if (r.changesTokenExpired) {
                    expired = true
                    break
                }
                for (c in r.changes) {
                    when (c) {
                        is UpsertionChange -> upserts += c.record
                        is DeletionChange -> deleted += c.recordId
                        else -> Unit
                    }
                }
                token = r.nextChangesToken
                if (!r.hasMore) break
            }
            if (expired) {
                // Unused for 30 days: read again from a day before the last sync; the web app skips what it has.
                upserts.clear()
                deleted.clear()
                token = client.getChangesToken(ChangesTokenRequest(types.toSet()))
                val since = maxOf(windowStart, (store.lastSyncAt ?: windowStart).minus(Duration.ofDays(1)))
                readSince(client, types, since, upserts)
            }
        }

        val out = ArrayList<JsonObj>()
        for (r in upserts) {
            val totals = if (r is ExerciseSessionRecord) totalsFor(client, r, types) else null
            val curve = if (r is ExerciseSessionRecord) curveFor(client, r, types) else null
            RecordJson.from(r, totals, curve)?.let { out += it }
        }
        return Collected(out, deleted, token, typesKey, startedAt, windowStart)
    }

    private suspend fun readSince(client: HealthConnectClient, types: List<KClass<out Record>>, since: Instant, into: MutableList<Record>) {
        for (t in types) {
            if (t in Hc.SEND_TYPES) into += Hc.readAll(client, t, since)
        }
    }

    /**
     * The workout's heart-rate curve (HrCurve), from the heart-rate series that the app which wrote
     * the workout wrote over its window. Null without heart-rate access, without samples, or when
     * the read fails; the workout still goes.
     */
    private suspend fun curveFor(client: HealthConnectClient, s: ExerciseSessionRecord, types: List<KClass<out Record>>): List<Int>? {
        if (HeartRateRecord::class !in types) return null
        return try {
            val samples = ArrayList<Pair<Long, Long>>()
            var page: String? = null
            var pages = 0
            do {
                val res = client.readRecords(
                    ReadRecordsRequest(
                        HeartRateRecord::class,
                        timeRangeFilter = TimeRangeFilter.between(s.startTime, s.endTime),
                        dataOriginFilter = setOf(s.metadata.dataOrigin),
                        pageSize = 1000,
                        pageToken = page,
                    ),
                )
                for (r in res.records) for (x in r.samples) samples += x.time.toEpochMilli() to x.beatsPerMinute
                page = res.pageToken
            } while (page != null && ++pages < 50)
            HrCurve.of(s.startTime.toEpochMilli(), s.endTime.toEpochMilli(), samples)
        } catch (e: Exception) {
            null
        }
    }

    /** Heart rate, calories and distance over a workout's window, from the app that wrote the workout. */
    private suspend fun totalsFor(client: HealthConnectClient, s: ExerciseSessionRecord, types: List<KClass<out Record>>): RecordJson.Totals? {
        val metrics = mutableSetOf<AggregateMetric<*>>()
        if (HeartRateRecord::class in types) {
            metrics += HeartRateRecord.BPM_AVG
            metrics += HeartRateRecord.BPM_MAX
        }
        if (ActiveCaloriesBurnedRecord::class in types) metrics += ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL
        if (TotalCaloriesBurnedRecord::class in types) metrics += TotalCaloriesBurnedRecord.ENERGY_TOTAL
        if (DistanceRecord::class in types) metrics += DistanceRecord.DISTANCE_TOTAL
        if (metrics.isEmpty()) return null
        return try {
            val res = client.aggregate(
                AggregateRequest(
                    metrics = metrics,
                    timeRangeFilter = TimeRangeFilter.between(s.startTime, s.endTime),
                    dataOriginFilter = setOf(s.metadata.dataOrigin),
                ),
            )
            RecordJson.Totals(
                hrAvg = res[HeartRateRecord.BPM_AVG],
                hrMax = res[HeartRateRecord.BPM_MAX],
                activeKcal = res[ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL]?.inKilocalories,
                totalKcal = res[TotalCaloriesBurnedRecord.ENERGY_TOTAL]?.inKilocalories,
                distanceM = res[DistanceRecord.DISTANCE_TOTAL]?.inMeters,
            )
        } catch (e: Exception) {
            // A workout without its totals still goes; the web app stores what it gets.
            null
        }
    }
}
