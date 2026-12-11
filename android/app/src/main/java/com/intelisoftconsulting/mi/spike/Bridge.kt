package com.intelisoftconsulting.mi.spike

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
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import java.time.Instant

/**
 * Opens the web app in a Trusted Web Activity and talks to it over Chrome's postMessage
 * channel. Protocol v1: every message is a JSON string with "v": 1, an "op" and, on a request,
 * an "id" that the reply repeats.
 */
object Bridge {
    /** Lines for the console screen. */
    var listener: ((String) -> Unit)? = null

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private var appContext: Context? = null
    private var session: CustomTabsSession? = null
    private var connection: CustomTabsServiceConnection? = null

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

    fun launch(activity: Activity) {
        appContext = activity.applicationContext
        session?.let {
            open(activity, it)
            return
        }
        val browser = browserPackage(activity)
        if (browser == null) {
            log("No browser that can host a TWA was found.")
            return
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
    }

    private fun open(activity: Activity, s: CustomTabsSession) {
        log("Opening $launchUri")
        TrustedWebActivityIntentBuilder(launchUri).build(s).launchTrustedWebActivity(activity)
    }

    private val callback = object : CustomTabsCallback() {
        override fun onNavigationEvent(navigationEvent: Int, extras: Bundle?) {
            if (navigationEvent == CustomTabsCallback.NAVIGATION_FINISHED) {
                val ok = session?.requestPostMessageChannel(origin, origin, Bundle()) ?: false
                log("Page loaded; asked for a message channel: $ok")
            }
        }

        override fun onRelationshipValidationResult(relation: Int, requestedOrigin: Uri, result: Boolean, extras: Bundle?) {
            log("use_as_origin for $requestedOrigin verified: $result")
        }

        override fun onMessageChannelReady(extras: Bundle?) {
            log("Message channel ready.")
            scope.launch { send(statusJson("hello", null)) }
        }

        override fun onPostMessage(message: String, extras: Bundle?) {
            log("web → app: ${message.take(200)}")
            scope.launch { handle(message) }
        }
    }

    private fun send(json: JSONObject) {
        val text = json.toString()
        val result = session?.postMessage(text, null)
        log("app → web (${if (result == CustomTabsService.RESULT_SUCCESS) "sent" else "result $result"}): ${text.take(200)}")
    }

    private suspend fun statusJson(op: String, id: String?): JSONObject {
        val context = appContext ?: return JSONObject().put("v", 1).put("op", "error").put("code", "noContext")
        val s = Hc.status(context)
        return JSONObject()
            .put("v", 1)
            .put("op", op)
            .apply { if (id != null) put("id", id) }
            .put("shell", BuildConfig.VERSION_NAME)
            .put("hc", s.hc)
            .put("history", s.history)
            .put("background", s.background)
            .put("granted", JSONArray(s.granted.map(Hc::shortName).sorted()))
            .put("asked", Hc.PERMISSIONS.size)
    }

    private fun reply(request: JSONObject, op: String, body: JSONObject = JSONObject()) {
        body.put("v", 1).put("op", op)
        if (request.has("id")) body.put("id", request.optString("id"))
        send(body)
    }

    private suspend fun handle(message: String) {
        val msg = try {
            JSONObject(message)
        } catch (e: JSONException) {
            log("Ignored a message that is not JSON.")
            return
        }
        if (msg.optInt("v") != 1) {
            reply(msg, "error", JSONObject().put("code", "version"))
            return
        }
        when (msg.optString("op")) {
            "ping" -> reply(msg, "pong", JSONObject().put("at", Instant.now().toString()))
            "status" -> send(statusJson("status", if (msg.has("id")) msg.optString("id") else null))
            "requestPermissions" -> {
                val context = appContext ?: return
                log("Starting the permission screen from the background (may be blocked by Android).")
                PermissionActivity.start(context) { granted ->
                    scope.launch {
                        reply(msg, "permissions", JSONObject().put("granted", JSONArray(granted.map(Hc::shortName).sorted())))
                    }
                }
            }
            else -> reply(msg, "error", JSONObject().put("code", "unknownOp"))
        }
    }
}
