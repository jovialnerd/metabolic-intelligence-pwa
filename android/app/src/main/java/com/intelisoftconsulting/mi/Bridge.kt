package com.intelisoftconsulting.mi

import android.app.Activity
import android.content.ComponentName
import android.content.Context
import android.net.Uri
import android.os.Bundle
import androidx.browser.customtabs.CustomTabsCallback
import androidx.browser.customtabs.CustomTabsClient
import androidx.browser.customtabs.CustomTabsService
import androidx.browser.customtabs.CustomTabsServiceConnection
import androidx.browser.customtabs.CustomTabsSession
import androidx.browser.trusted.TrustedWebActivityIntentBuilder
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.json.JSONException
import org.json.JSONObject
import java.time.Instant
import java.io.File
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter
import java.util.concurrent.ConcurrentHashMap

/**
 * Opens the web app in a Trusted Web Activity and talks to it over Chrome's postMessage channel.
 * The full protocol is written at the top of the web app's src/app/shell.ts.
 *
 * v1: ping/pong, status, requestPermissions → permissions, error. v2 adds the sync:
 * web "sync" → app "records" (batches) then "syncDone"; web "ack" → app "acked". The change token
 * moves on only on an ack with ok, so a sync that breaks off is sent again in full.
 *
 * The message channel is asked for only once Chrome has confirmed, against the site's
 * assetlinks.json, that this app may speak as the site (in the spike, a hello sent before that
 * check failed).
 */
object Bridge {
    const val PROTOCOL = 2
    private val OPS = listOf("ping", "status", "requestPermissions", "sync", "ack")

    /** What this app adds to records: from 1.0.3 each workout carries its heart-rate curve (HrCurve). */
    private val FEATURES = listOf("hrCurve")

    /** Lines for the diagnostics screen while it is open. */
    var listener: ((String) -> Unit)? = null

    /**
     * The log is also saved in the app's private storage, so Diagnostics shows what happened even after
     * Android ended the app. It holds message types, ids and counts, never the readings themselves.
     */
    private const val LOG_FILE = "bridge-log.txt"
    private const val LOG_MAX_BYTES = 256 * 1024L
    private const val LOG_KEEP_LINES = 1500
    private val clock = DateTimeFormatter.ofPattern("MM-dd HH:mm:ss")

    /** The last saved lines, oldest first. */
    fun savedLog(context: Context, lines: Int = 300): List<String> = try {
        File(context.filesDir, LOG_FILE).takeIf { it.exists() }?.readLines()?.takeLast(lines) ?: emptyList()
    } catch (e: Exception) {
        listOf("The saved log could not be read: ${e.javaClass.simpleName}")
    }

    fun clearSavedLog(context: Context) {
        File(context.filesDir, LOG_FILE).writeText("")
    }

    private fun saveLine(context: Context, line: String) {
        try {
            val f = File(context.filesDir, LOG_FILE)
            if (f.length() > LOG_MAX_BYTES) f.writeText(f.readLines().takeLast(LOG_KEEP_LINES).joinToString("\n", postfix = "\n"))
            f.appendText(line + "\n")
        } catch (_: Exception) {
            // Losing a log line must never break a sync.
        }
    }

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private var appContext: Context? = null
    private var session: CustomTabsSession? = null
    private var connection: CustomTabsServiceConnection? = null
    private val gate = ChannelGate()
    private var channels = 0

    /** Syncs whose records were sent, waiting for the web app's ack, by request id. */
    private val awaitingAck = ConcurrentHashMap<String, HcSync.Collected>()

    private val origin: Uri get() = Uri.parse(BuildConfig.SITE_ORIGIN)
    private val launchUri: Uri get() = Uri.parse(BuildConfig.SITE_ORIGIN + BuildConfig.LAUNCH_PATH)

    fun log(line: String) {
        val stamped = "${LocalDateTime.now().format(clock)} $line"
        appContext?.let { synchronized(this) { saveLine(it, stamped) } }
        listener?.invoke(stamped)
    }

    /** A record batch is logged by its size, so no reading ends up in the log. */
    private fun forLog(text: String): String =
        if (text.contains("\"op\":\"records\"")) "records batch, ${text.length} characters" else text.take(160)

    private fun browserPackage(context: Context): String? {
        val chrome = "com.android.chrome"
        return CustomTabsClient.getPackageName(context, listOf(chrome), true)
            ?: CustomTabsClient.getPackageName(context, null)
    }

    /** Opens the web app; false when no browser on the phone can host it. */
    /** Opens the web app at `uri` (the app's start, or a launch shortcut's address since 1.0.4). */
    fun launch(activity: Activity, uri: Uri = launchUri): Boolean {
        if (appContext == null) {
            appContext = activity.applicationContext
            log("App started (${BuildConfig.APPLICATION_ID} ${BuildConfig.VERSION_NAME}, process ${android.os.Process.myPid()}).")
        }
        session?.let {
            open(activity, it, uri)
            return true
        }
        val browser = browserPackage(activity) ?: run {
            log("No browser that can host a Trusted Web Activity was found.")
            return false
        }
        log("Browser: $browser")
        val conn = object : CustomTabsServiceConnection() {
            override fun onCustomTabsServiceConnected(name: ComponentName, client: CustomTabsClient) {
                client.warmup(0L)
                val s = client.newSession(callback)
                if (s == null) {
                    log("newSession returned null.")
                    return
                }
                session = s
                gate.reset()
                val asked = s.validateRelationship(CustomTabsService.RELATION_USE_AS_ORIGIN, origin, null)
                log("Asked Chrome to check use_as_origin for $origin: $asked")
                open(activity, s, uri)
            }

            override fun onServiceDisconnected(name: ComponentName) {
                session = null
                log("Browser service disconnected.")
            }
        }
        connection = conn
        val bound = CustomTabsClient.bindCustomTabsService(activity.applicationContext, browser, conn)
        log("Bound to the browser service: $bound")
        return bound
    }

    private fun open(activity: Activity, s: CustomTabsSession, uri: Uri) {
        log("Opening $uri")
        TrustedWebActivityIntentBuilder(uri).build(s).launchTrustedWebActivity(activity)
    }

    /** Asks for a message channel once the page has loaded and Chrome has confirmed the site link. */
    /** Called only when the gate says so: once per page load. */
    private fun requestChannel() {
        channels += 1
        val ok = session?.requestPostMessageChannel(origin, origin, Bundle()) ?: false
        log("Asked for a message channel (#$channels since the app started): $ok")
    }

    private val callback = object : CustomTabsCallback() {
        override fun onNavigationEvent(navigationEvent: Int, extras: Bundle?) {
            if (navigationEvent == CustomTabsCallback.NAVIGATION_STARTED) {
                gate.pageStarted()
                log("Page loading.")
            }
            if (navigationEvent == CustomTabsCallback.NAVIGATION_FINISHED) {
                val ask = gate.pageFinished()
                log("Page loaded.")
                if (ask) requestChannel()
            }
        }

        override fun onRelationshipValidationResult(relation: Int, requestedOrigin: Uri, result: Boolean, extras: Bundle?) {
            val ask = gate.linkChecked(result)
            log("use_as_origin for $requestedOrigin verified: $result${if (ask) "" else " (no new channel: one per page)"}")
            if (ask) requestChannel()
        }

        override fun onMessageChannelReady(extras: Bundle?) {
            log("Message channel ready.")
            scope.launch {
                // A first message can fail while Chrome finishes setting up: try a few times.
                sendWithRetry(statusJson("hello", null).toString(), attempts = 5)
            }
        }

        override fun onPostMessage(message: String, extras: Bundle?) {
            log("web → app: ${message.take(200)}")
            scope.launch { handle(message) }
        }
    }

    private fun sendRaw(text: String): Int {
        val result = session?.postMessage(text, null) ?: CustomTabsService.RESULT_FAILURE_MESSAGING_ERROR
        log("app → web (${if (result == CustomTabsService.RESULT_SUCCESS) "sent" else "result $result"}): ${forLog(text)}")
        return result
    }

    /** Sends a message, trying again after a pause when Chrome refuses it; false if it never goes. */
    private suspend fun sendWithRetry(text: String, attempts: Int = 4): Boolean {
        for (attempt in 1..attempts) {
            if (sendRaw(text) == CustomTabsService.RESULT_SUCCESS) return true
            delay(300L * attempt)
        }
        return false
    }

    private suspend fun statusJson(op: String, id: String?): JsonObj {
        val context = appContext ?: return JsonObj().put("v", PROTOCOL).put("op", "error").put("code", "noContext")
        val s = Hc.status(context)
        return JsonObj()
            .put("v", PROTOCOL)
            .put("op", op)
            .put("id", id)
            .put("shell", BuildConfig.VERSION_NAME)
            .put("hc", s.hc)
            .put("history", false)
            .put("background", false)
            .put("granted", s.granted.map(Hc::shortName).sorted())
            .put("asked", Hc.PERMISSIONS.size)
            .put("ops", OPS)
            .put("features", FEATURES)
    }

    /** Answers a request, retrying like the batches do; a reply that never goes is logged. */
    private suspend fun reply(request: JSONObject, op: String, body: JsonObj = JsonObj()): Boolean {
        body.put("v", request.optInt("v", 1)).put("op", op)
        if (request.has("id")) body.put("id", request.optString("id"))
        val sent = sendWithRetry(body.toString())
        if (!sent) log("Could not answer ${request.optString("op")} ${request.optString("id")}: Chrome refused every try.")
        return sent
    }

    private suspend fun handle(message: String) {
        val msg = try {
            JSONObject(message)
        } catch (e: JSONException) {
            log("Ignored a message that is not JSON.")
            return
        }
        val v = msg.optInt("v")
        if (v != 1 && v != 2) {
            reply(msg, "error", JsonObj().put("code", "version"))
            return
        }
        when (msg.optString("op")) {
            "ping" -> reply(msg, "pong", JsonObj().put("at", Instant.now().toString()))
            "status" -> sendWithRetry(statusJson("status", if (msg.has("id")) msg.optString("id") else null).toString())
            "requestPermissions" -> {
                val context = appContext ?: return notReady(msg)
                log("Opening Health Connect's permission screen.")
                PermissionActivity.start(context) { granted ->
                    scope.launch { reply(msg, "permissions", JsonObj().put("granted", granted.map(Hc::shortName).sorted())) }
                }
            }
            "sync" -> sync(msg)
            "ack" -> ack(msg)
            else -> reply(msg, "error", JsonObj().put("code", "unknownOp"))
        }
    }

    /** The app was started without its context (should not happen); the web app still gets an answer. */
    private suspend fun notReady(msg: JSONObject) {
        log("Got ${msg.optString("op")} before the app was ready.")
        reply(msg, "error", JsonObj().put("code", "notReady").put("message", "The Android app was not ready. Close it and open it again."))
    }

    private suspend fun sync(msg: JSONObject) {
        val context = appContext ?: return notReady(msg)
        val id = msg.optString("id")
        val full = msg.optBoolean("full", false)
        scope.launch(Dispatchers.IO) {
            val t0 = System.currentTimeMillis()
            try {
                log("Sync $id${if (full) " (full)" else ""}: reading Health Connect…")
                val c = HcSync.collect(context, full)
                log("Sync $id: read ${c.records.size} records, ${c.deletedIds.size} deletions in ${System.currentTimeMillis() - t0} ms.")
                val encoded = c.records.map { it.toString() }
                val groups = Batches.split(encoded)
                for ((seq, group) in groups.withIndex()) {
                    // Every batch must arrive, or the web app could not trust the sync: stop and say so.
                    if (!sendWithRetry(Batches.message(id, seq, group))) {
                        log("Sync $id: batch ${seq + 1} of ${groups.size} could not be passed to the web app.")
                        reply(msg, "error", JsonObj().put("code", "sendFailed").put("message", "Batch ${seq + 1} of ${groups.size} could not be passed on."))
                        return@launch
                    }
                    delay(20L) // lets Binder's shared buffer drain between batches
                }
                awaitingAck[id] = c
                sendWithRetry(JsonObj().put("v", PROTOCOL).put("op", "syncDone").put("id", id).put("count", encoded.size).put("deletedIds", c.deletedIds).toString())
                log("Sync $id${if (full) " (full)" else ""}: ${encoded.size} records in ${groups.size} batches, ${c.deletedIds.size} deletions.")
            } catch (e: HcSync.Failure) {
                log("Sync $id: ${e.code}: ${e.message}")
                reply(msg, "error", JsonObj().put("code", e.code).put("message", e.message))
            } catch (e: SecurityException) {
                // Also what Health Connect says when the app reads while it is not in front.
                log("Sync $id: refused by Health Connect: ${e.message}")
                val code = if (e.message?.contains("background", ignoreCase = true) == true) "background" else "noAccess"
                reply(msg, "error", JsonObj().put("code", code).put("message", e.message))
            } catch (e: CancellationException) {
                throw e
            } catch (e: Throwable) {
                // Whatever went wrong, the web app gets an answer rather than waiting.
                log("Sync $id failed after ${System.currentTimeMillis() - t0} ms: ${e.javaClass.simpleName}: ${e.message}")
                reply(msg, "error", JsonObj().put("code", "readFailed").put("message", "${e.javaClass.simpleName}: ${e.message}"))
            }
        }
    }

    private suspend fun ack(msg: JSONObject) {
        val context = appContext ?: return notReady(msg)
        val c = awaitingAck.remove(msg.optString("sync"))
        var saved = false
        if (c != null && msg.optBoolean("ok", false)) {
            SyncStore(context).save(c)
            saved = true
        }
        log(if (saved) "Sync stored by the web app; the change token moves on." else "Sync not stored; the token stays, so the next sync sends it again.")
        reply(msg, "acked", JsonObj().put("saved", saved))
    }
}
