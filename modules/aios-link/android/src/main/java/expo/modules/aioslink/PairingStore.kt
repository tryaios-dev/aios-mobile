package expo.modules.aioslink

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONArray

/**
 * What the phone keeps about its pairing, in app-private storage that is left out of backups
 * (allowBackup false). No content, ever (MOB-TPD-03). The link key itself is stored only wrapped
 * by the Keystore (IdentityKey).
 */
internal class PairingStore(context: Context) {
    private val prefs: SharedPreferences =
        context.getSharedPreferences("aios_link", Context.MODE_PRIVATE)

    /** `relays`: remote access (DEV-10), empty unless the computer's last hello named some. */
    data class Host(
        val id: String,
        val name: String,
        val addresses: List<String>,
        val relays: List<String> = emptyList(),
    )

    var wrappedKey: String?
        get() = prefs.getString(K_WRAPPED, null)
        set(v) = prefs.edit().putString(K_WRAPPED, v).apply()

    var authMode: AuthMode?
        get() = AuthMode.from(prefs.getString(K_MODE, null))
        set(v) = prefs.edit().putString(K_MODE, v?.stored).apply()

    val paired: Boolean get() = prefs.getBoolean(K_PAIRED, false) && host != null && wrappedKey != null

    val host: Host?
        get() {
            val id = prefs.getString(K_HOST_ID, null) ?: return null
            val name = prefs.getString(K_HOST_NAME, null) ?: return null
            val arr = JSONArray(prefs.getString(K_HOST_ADDRS, "[]"))
            return Host(id, name, List(arr.length()) { arr.getString(it) }, relays)
        }

    /** The relays for remote access, as the computer last said in `hello` (no content). */
    var relays: List<String>
        get() {
            val arr = JSONArray(prefs.getString(K_RELAYS, "[]"))
            return List(arr.length()) { arr.getString(it) }
        }
        set(v) = prefs.edit().putString(K_RELAYS, JSONArray(v).toString()).apply()

    fun savePairing(wrapped: String, mode: AuthMode, host: Host) {
        prefs.edit()
            .putString(K_WRAPPED, wrapped)
            .putString(K_MODE, mode.stored)
            .putString(K_HOST_ID, host.id)
            .putString(K_HOST_NAME, host.name)
            .putString(K_HOST_ADDRS, JSONArray(host.addresses).toString())
            .putBoolean(K_PAIRED, true)
            .remove(K_RELAYS) // a new pairing starts local-only until its first hello (DEV-10)
            .commit()
    }

    fun clear() {
        prefs.edit().clear().commit()
    }

    private companion object {
        const val K_WRAPPED = "wrapped_key"
        const val K_MODE = "auth_mode"
        const val K_HOST_ID = "host_id"
        const val K_HOST_NAME = "host_name"
        const val K_HOST_ADDRS = "host_addresses"
        const val K_PAIRED = "paired"
        const val K_RELAYS = "host_relays"
    }
}
