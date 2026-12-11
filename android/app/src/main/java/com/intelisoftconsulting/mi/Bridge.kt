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
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.json.JSONException
import org.json.JSONObject
import java.time.Instant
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

    /** Lines for the diagnostics screen. */
    var listener: ((String) -> Unit)? = null

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private var appContext: Context? = null
    private var session: CustomTabsSession? = null
    private var connection: CustomTabsServiceConnection? = null
    private var verified = false
    private var pageLoaded = false

    /** Syncs whose records were sent, waiting for the web app's ack, by request id. */
    private val awaitingAck = ConcurrentHashMap<String, HcSync.Collected>()

    private val origin: Uri get() = Uri.parse(BuildConfig.SITE_ORIGIN)
    private val launchUri: Uri get() = Uri.parse(BuildConfig.SITE_ORIGIN + BuildConfig.LAUNCH_PATH)

    private fun log(line: String) {
        listener?.invoke("[bridge] $line")
    }

    private fun browserPackage(context: Context): String? {
        val chrome = "com.android.chrome"
        return CustomTabsClient.getPackageName(context, listOf(chrome), true)
            ?: CustomTabsClient.getPackageName(context, null)
    }

    /** Opens the web app; false when no browser on the phone can host it. */
    fun launch(activity: Activity): Boolean {
        appContext = activity.applicationContext
        session?.let {
            open(activity, it)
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
                verified = false
                pageLoaded = false
                val asked = s.validateRelationship(CustomTabsService.RELATION_USE_AS_ORIGIN, origin, null)
                log("Asked Chrome to check use_as_origin for $origin: $asked")
                open(activity, s)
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

    private fun open(activity: Activity, s: CustomTabsSession) {
        log("Opening $launchUri")
        TrustedWebActivityIntentBuilder(launchUri).build(s).launchTrustedWebActivity(activity)
    }

    /** Asks for a message channel once the page has loaded and Chrome has confirmed the site link. */
    private fun requestChannel() {
        if (!verified || !pageLoaded) return
        val ok = session?.requestPostMessageChannel(origin, origin, Bundle()) ?: false
        log("Asked for a message channel: $ok")
    }

    private val callback = object : CustomTabsCallback() {
        override fun onNavigationEvent(navigationEvent: Int, extras: Bundle?) {
            if (navigationEvent == CustomTabsCallback.NAVIGATION_FINISHED) {
                pageLoaded = true
                log("Page loaded.")
                requestChannel()
            }
        }

        override fun onRelationshipValidationResult(relation: Int, requestedOrigin: Uri, result: Boolean, extras: Bundle?) {
            log("use_as_origin for $requestedOrigin verified: $result")
            verified = result
            if (result) requestChannel()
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
        log("app → web (${if (result == CustomTabsService.RESULT_SUCCESS) "sent" else "result $result"}): ${text.take(160)}")
        return result
    }

    private fun send(o: JsonObj): Int = sendRaw(o.toString())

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
    }

    private fun reply(request: JSONObject, op: String, body: JsonObj = JsonObj()): Int {
        body.put("v", request.optInt("v", 1)).put("op", op)
        if (request.has("id")) body.put("id", request.optString("id"))
        return send(body)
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
            "status" -> send(statusJson("status", if (msg.has("id")) msg.optString("id") else null))
            "requestPermissions" -> {
                val context = appContext ?: return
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

    private fun sync(msg: JSONObject) {
        val context = appContext ?: return
        val id = msg.optString("id")
        val full = msg.optBoolean("full", false)
        scope.launch(Dispatchers.IO) {
            try {
                val c = HcSync.collect(context, full)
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
                reply(msg, "error", JsonObj().put("code", e.code).put("message", e.message))
            } catch (e: SecurityException) {
                reply(msg, "error", JsonObj().put("code", "noAccess").put("message", e.message))
            } catch (e: Exception) {
                log("Sync failed: ${e.javaClass.simpleName}: ${e.message}")
                reply(msg, "error", JsonObj().put("code", "readFailed").put("message", "${e.javaClass.simpleName}: ${e.message}"))
            }
        }
    }

    private fun ack(msg: JSONObject) {
        val context = appContext ?: return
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
