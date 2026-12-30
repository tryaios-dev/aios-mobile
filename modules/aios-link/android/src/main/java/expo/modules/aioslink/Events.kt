package expo.modules.aioslink

import android.util.Log

/**
 * Content-free logging (MVP SR-07, MOB-TPD-03): one line per event under the tag AIOS, with
 * names, counts, durations and result codes only. Never text, keys, secrets, ids or addresses;
 * at most the first 8 hex of a key (network-allowlist v2 rule 6).
 */
internal object Events {
    private const val TAG = "AIOS"

    fun log(event: String, vararg fields: Pair<String, Any?>) {
        val line = buildString {
            append(event)
            for ((k, v) in fields) {
                append(' ').append(k).append('=')
                append(
                    when (v) {
                        null -> "-"
                        is Number, is Boolean -> v.toString()
                        // Strings are only codes from a closed set; cut them short as a guard.
                        else -> v.toString().take(24).replace(Regex("[^A-Za-z0-9_.-]"), "_")
                    },
                )
            }
        }
        Log.i(TAG, line)
    }

    fun keyPrefix(hex: String?): String = hex?.take(8) ?: "-"
}
