package expo.modules.aioslink

import org.json.JSONException
import org.json.JSONObject

/**
 * Remote access on the phone (device API v1 DEV-10; process-ipc v2 IPC-83). The phone learns the
 * relays only from the computer's `hello` reply, over the sealed link: `"relays": [...]` is
 * non-empty only while remote access is on at the computer. An empty list, or no field at all
 * (an older computer), means "contact no relay" (MOB-CONN-02). Nothing here touches the network.
 */
internal object RemoteRelays {
    private const val MAX_RELAYS = 2

    /** The same rule as the connector's frame: https, a lowercase DNS name, port 443, no path. */
    private val RELAY = Regex("^https://(?=[a-z0-9.-]{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z]{2,63}$")

    /**
     * The relays a successful `hello` reply names, or null when `request` was not a `hello` or the
     * reply was not a success (then the stored list stays as it is). A list with anything this
     * phone cannot accept counts as empty: no relay is half-trusted.
     */
    fun fromHello(request: String, reply: String): List<String>? = try {
        val call = JSONObject(request).optString("call")
        val o = JSONObject(reply)
        if (call != "hello" || !o.optBoolean("ok", false)) {
            null
        } else {
            val arr = o.optJSONObject("data")?.optJSONArray("relays")
            if (arr == null || arr.length() == 0 || arr.length() > MAX_RELAYS) {
                emptyList()
            } else {
                val found = List(arr.length()) { arr.opt(it) }
                if (found.all { it is String && RELAY.matches(it) } && found.toSet().size == found.size) {
                    found.map { it as String }
                } else {
                    emptyList()
                }
            }
        }
    } catch (e: JSONException) {
        null
    }
}
