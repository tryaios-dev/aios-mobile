package expo.modules.aioslink

import computer.iroh.IrohException
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.withTimeout
import org.json.JSONException
import org.json.JSONObject

/**
 * Pairing on ALPN aios/pair/1 (device-api v1 section 5, steps 3, 6 and 7). The phone writes one
 * frame with the secret and its name; the host answers "waiting", then "approved", "rejected" or
 * "expired". A wrong secret is refused ("bad_secret").
 */
internal object Pairing {
    data class Request(
        val hostId: String,
        val addresses: List<String>,
        val secret: String,
        val name: String,
        val expiresAt: Long,
    )

    /**
     * Final states: approved, rejected, expired, bad_secret, busy. `busy`: the window was already
     * used, is taken by another phone, or is closed (the connector's `busy` and `no_window`).
     */
    data class Result(val state: String, val hostName: String?)

    private val FINAL = setOf("approved", "rejected", "expired", "bad_secret", "busy")

    suspend fun run(link: Link, req: Request, onState: (String) -> Unit): Result {
        val conn = link.dial(req.hostId, req.addresses, Link.ALPN_PAIR)
        try {
            val bi = conn.openBi()
            val hello = JSONObject()
                .put("v", 1)
                .put("secret", req.secret)
                .put("name", req.name)
                .put("platform", "android")
            Link.writeFrame(bi.send(), hello.toString())
            bi.send().finish()
            val recv = bi.recv()
            // The window lasts 120 s from the QR code; wait a little past its end for the reply.
            val nowS = System.currentTimeMillis() / 1000
            val waitMs = ((req.expiresAt - nowS).coerceIn(0, 300) + 30) * 1000
            return withTimeout(waitMs) {
                while (true) {
                    val frame = JSONObject(Link.readFrame(recv))
                    val state = frame.optString("state").ifEmpty { frame.optString("error") }
                    Events.log("pair_state", "state" to state)
                    when {
                        state == "waiting" -> onState(state)
                        state in FINAL -> return@withTimeout Result(state, frame.optString("host_name").ifEmpty { null })
                        // Phone access is locked at the computer: say that one reason (MOB-AVL-02).
                        state == "locked" -> throw LinkError(LinkError.LOCKED)
                        state == "no_window" -> return@withTimeout Result("busy", null)
                        else -> throw LinkError(LinkError.BAD_REPLY)
                    }
                }
                @Suppress("UNREACHABLE_CODE")
                Result("expired", null)
            }
        } catch (e: TimeoutCancellationException) {
            return Result("expired", null)
        } catch (e: JSONException) {
            throw LinkError(LinkError.BAD_REPLY)
        } catch (e: IrohException) {
            // No pairing window open at the computer (used, closed or locked): the connector
            // closes with "no_window". Only the code is read, the library's text is never logged.
            val why = runCatching { conn.closeReason() }.getOrNull()?.lowercase()
            if (why != null && "no_window" in why) return Result("busy", null)
            // The host closes the stream when the window ends; treat a cut-off as expired only if
            // the window is over, otherwise as unreachable.
            val over = System.currentTimeMillis() / 1000 >= req.expiresAt
            if (over) return Result("expired", null)
            throw LinkError(LinkError.UNREACHABLE)
        } finally {
            runCatching { conn.close(0, "done".toByteArray()) }
        }
    }
}
