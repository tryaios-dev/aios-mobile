package expo.modules.aioslink

/**
 * A failure with a code the app's JS layer knows (src/protocol/types.ts, LocalErrorCode). The
 * message is the code again: no exception text from the link library reaches JS or the log,
 * because it may carry addresses or ids.
 */
class LinkError(val code: String) : Exception(code) {
    companion object {
        const val NO_WIFI = "no_wifi"
        const val UNREACHABLE = "unreachable"
        /** On Wi-Fi, but none of the computer's addresses is on this network (remote access off). */
        const val NOT_ON_LINK = "not_on_link"
        const val TIMEOUT = "timeout"
        const val AUTH_REQUIRED = "auth_required"
        const val KEY_INVALIDATED = "key_invalidated"
        const val NOT_PAIRED = "not_paired"
        const val TOO_LARGE = "too_large"
        const val BAD_REPLY = "bad_reply"
        const val CANCELLED = "cancelled"
        const val NO_SCREEN_LOCK = "no_screen_lock"
        const val NO_ACTIVITY = "no_activity"
        const val ALREADY_PAIRED = "already_paired"
        const val BIND_FAILED = "bind_failed"
        /** The computer refused: phone access is locked there (device API error code). */
        const val LOCKED = "locked"
        /** The computer refused: this phone was removed (device API error code). */
        const val DEVICE = "device"
        /** The computer refused: phone access is off there; the pairing stays (device API error code). */
        const val OFF = "off"
        /** AIOS on the computer is starting; the phone tries again soon (connector close reason). */
        const val STARTING = "starting"
        /** "Disconnect now" at the computer ended this session; the pairing stays (MOB-DEV-02). */
        const val DISCONNECTED = "disconnected"
    }
}
