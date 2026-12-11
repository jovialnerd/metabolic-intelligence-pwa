package com.intelisoftconsulting.mi

/**
 * A small JSON writer for the records the app sends to the web app. Plain Kotlin, so its tests run
 * on the JVM (Android's own org.json is only a stub there). Null values are left out of objects.
 */
class JsonObj {
    private val fields = LinkedHashMap<String, Any>()

    fun put(key: String, value: Any?): JsonObj {
        if (value != null) fields[key] = value
        return this
    }

    fun has(key: String): Boolean = fields.containsKey(key)

    internal fun entries(): Set<Map.Entry<String, Any>> = fields.entries

    override fun toString(): String = Json.encode(this)
}

object Json {
    fun encode(value: Any?): String = StringBuilder().also { write(it, value) }.toString()

    private fun write(sb: StringBuilder, v: Any?) {
        when (v) {
            null -> sb.append("null")
            is String -> quote(sb, v)
            is Boolean -> sb.append(v)
            is Int, is Long, is Short, is Byte -> sb.append(v)
            is Double -> number(sb, v)
            is Float -> number(sb, v.toDouble())
            is JsonObj -> {
                sb.append('{')
                var first = true
                for ((k, x) in v.entries()) {
                    if (!first) sb.append(',')
                    first = false
                    quote(sb, k)
                    sb.append(':')
                    write(sb, x)
                }
                sb.append('}')
            }
            is Map<*, *> -> {
                sb.append('{')
                var first = true
                for ((k, x) in v) {
                    if (x == null) continue
                    if (!first) sb.append(',')
                    first = false
                    quote(sb, k.toString())
                    sb.append(':')
                    write(sb, x)
                }
                sb.append('}')
            }
            is Iterable<*> -> {
                sb.append('[')
                var first = true
                for (x in v) {
                    if (!first) sb.append(',')
                    first = false
                    write(sb, x)
                }
                sb.append(']')
            }
            is Array<*> -> write(sb, v.asList())
            else -> quote(sb, v.toString())
        }
    }

    /** Whole numbers without ".0"; NaN and infinities, which JSON lacks, as null. */
    private fun number(sb: StringBuilder, d: Double) {
        when {
            d.isNaN() || d.isInfinite() -> sb.append("null")
            d == Math.rint(d) && Math.abs(d) < 1e15 -> sb.append(d.toLong())
            else -> sb.append(d)
        }
    }

    private fun quote(sb: StringBuilder, s: String) {
        sb.append('"')
        for (c in s) {
            when (c) {
                '"' -> sb.append("\\\"")
                '\\' -> sb.append("\\\\")
                '\n' -> sb.append("\\n")
                '\r' -> sb.append("\\r")
                '\t' -> sb.append("\\t")
                '\b' -> sb.append("\\b")
                '\u000C' -> sb.append("\\f")
                ' ' -> sb.append("\\u2028")
                ' ' -> sb.append("\\u2029")
                else -> if (c < ' ') sb.append("\\u%04x".format(c.code)) else sb.append(c)
            }
        }
        sb.append('"')
    }
}

/**
 * Splits encoded records into message-sized groups. A postMessage crosses Binder to Chrome as UTF-16,
 * two bytes a character, through a buffer of about 1 MB shared by the whole app. On the phone a
 * 200,000-character message was refused (2026-12-11, 55 of 65 records lost), so a group now stays
 * near 32,000 characters, about 64 KB.
 */
object Batches {
    fun split(encoded: List<String>, maxRecords: Int = 200, maxChars: Int = 32_000): List<List<String>> {
        val out = ArrayList<List<String>>()
        var group = ArrayList<String>()
        var chars = 0
        for (e in encoded) {
            if (group.isNotEmpty() && (group.size >= maxRecords || chars + e.length + 1 > maxChars)) {
                out += group
                group = ArrayList()
                chars = 0
            }
            group += e
            chars += e.length + 1
        }
        if (group.isNotEmpty()) out += group
        return out
    }

    /** One "records" message of a sync (bridge protocol v2). */
    fun message(syncId: String, seq: Int, group: List<String>): String =
        "{\"v\":2,\"op\":\"records\",\"sync\":${Json.encode(syncId)},\"seq\":$seq,\"records\":[${group.joinToString(",")}]}"
}
