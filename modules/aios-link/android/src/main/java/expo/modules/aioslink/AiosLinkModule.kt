package expo.modules.aioslink

import android.app.KeyguardManager
import android.content.Context
import android.os.Handler
import android.os.Looper
import androidx.fragment.app.FragmentActivity
import computer.iroh.IrohAndroid
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import java.security.SecureRandom

/**
 * The JS face of the link. Thin: each function checks its state and hands over to Link,
 * Pairing, IdentityKey, Drafts or SensitiveClipboard. Errors reach JS as a code only.
 */
class AiosLinkModule : Module() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val random = SecureRandom()
    private lateinit var store: PairingStore
    private lateinit var drafts: Drafts
    private lateinit var wifi: WifiNetwork
    private lateinit var link: Link
    private val flags by lazy { context.getSharedPreferences("aios_flags", Context.MODE_PRIVATE) }

    /**
     * Five minutes in the background drops the key (MOB-PAIR-08): the link closes and the key is
     * zeroed while the app is away, not only when it comes back. Coming back cancels it; the JS
     * layer then sees status().unlocked false and shows the lock screen.
     */
    private val main = Handler(Looper.getMainLooper())
    private val backgroundLock = Runnable {
        scope.launch {
            if (::link.isInitialized) link.close()
            Events.log("locked", "reason" to "background")
        }
    }

    /** A key made for a pairing that is not approved yet; kept only in memory until then. */
    @Volatile private var pending: Pair<String, AuthMode>? = null

    private val context: Context
        get() = appContext.reactContext?.applicationContext ?: throw LinkError(LinkError.NO_ACTIVITY)

    private fun activity(): FragmentActivity =
        appContext.currentActivity as? FragmentActivity ?: throw LinkError(LinkError.NO_ACTIVITY)

    private fun deviceSecure(): Boolean =
        (context.getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager).isDeviceSecure

    override fun definition() = ModuleDefinition {
        Name("AiosLink")
        Events("onFrame", "onPairState", "onNetwork", "onLinkClosed")

        OnCreate {
            val ctx = context
            IrohAndroid.installAndroidContext(ctx)
            store = PairingStore(ctx)
            drafts = Drafts(ctx)
            wifi = WifiNetwork(ctx) { present ->
                scope.launch {
                    link.networkChanged()
                    sendEvent("onNetwork", mapOf("wifi" to present))
                }
            }
            link = Link(wifi, scope) { code -> sendEvent("onLinkClosed", mapOf("code" to code)) }
            wifi.start()
            Events.log("module_ready", "paired" to store.paired)
        }

        OnActivityEntersBackground {
            main.removeCallbacks(backgroundLock)
            main.postDelayed(backgroundLock, BACKGROUND_LOCK_MS)
        }

        OnActivityEntersForeground {
            main.removeCallbacks(backgroundLock)
        }

        OnDestroy {
            main.removeCallbacks(backgroundLock)
            wifi.stop()
            scope.cancel()
            // A scope of its own, so closing the link is not cancelled with the module's calls.
            CoroutineScope(Dispatchers.IO).launch { link.close() }
        }

        Function("status") {
            mapOf(
                "paired" to store.paired,
                "hostName" to store.host?.name,
                "unlocked" to link.hasKey,
                "deviceSecure" to deviceSecure(),
                "wifi" to (wifi.current() != null),
                "authMode" to store.authMode?.stored,
                // Remote access as the computer last said in hello (DEV-10): relays are known.
                "remote" to store.relays.isNotEmpty(),
            )
        }

        // How the link to the computer runs now (MOB-CONN-04): "local", "direct", "relay" or null.
        Function("path") { link.path() }

        Function("randomBytes") { n: Int ->
            require(n in 1..64)
            val b = ByteArray(n).also { random.nextBytes(it) }
            b.map { it.toInt() and 0xff }
        }

        AsyncFunction("unlock") { promise: Promise ->
            run(promise) {
                val wrapped = store.wrappedKey
                val mode = store.authMode
                if (!store.paired || wrapped == null || mode == null) throw LinkError(LinkError.NOT_PAIRED)
                try {
                    link.useKey(IdentityKey.unlock(activity(), mode, wrapped))
                } catch (e: LinkError) {
                    if (e.code == LinkError.KEY_INVALIDATED) forgetLocal()
                    throw e
                }
                Events.log("unlocked", "mode" to mode.stored)
                null
            }
        }

        AsyncFunction("lock") { promise: Promise ->
            run(promise) {
                link.close()
                Events.log("locked")
                null
            }
        }

        AsyncFunction("beginPairing") { promise: Promise ->
            run(promise) {
                if (store.paired) throw LinkError(LinkError.ALREADY_PAIRED)
                if (!deviceSecure()) throw LinkError(LinkError.NO_SCREEN_LOCK)
                val mode = IdentityKey.chooseMode(context)
                val (secret, wrapped) = IdentityKey.create(activity(), mode)
                link.useKey(secret)
                pending = wrapped to mode
                Events.log("pairing_key_ready", "mode" to mode.stored)
                link.phoneId()
            }
        }

        // One JSON argument: {"h", "a", "s", "e", "n"} from the QR code plus "name" for this phone.
        AsyncFunction("pair") { argsJson: String, promise: Promise ->
            run(promise) {
                val (wrapped, mode) = pending ?: throw LinkError(LinkError.NOT_PAIRED)
                val args = org.json.JSONObject(argsJson)
                val addrs = args.getJSONArray("a")
                val hostId = args.getString("h")
                val addresses = List(addrs.length()) { addrs.getString(it) }
                val qrHostName = args.getString("n")
                val req = Pairing.Request(hostId, addresses, args.getString("s"), args.getString("name"), args.getLong("e"))
                val result = try {
                    Pairing.run(link, req) { state -> sendEvent("onPairState", mapOf("state" to state)) }
                } catch (e: Exception) {
                    cancelPending()
                    throw e
                }
                if (result.state == "approved") {
                    val hostName = result.hostName ?: qrHostName
                    store.savePairing(wrapped, mode, PairingStore.Host(hostId, hostName, addresses))
                    pending = null
                    Events.log("paired", "host" to Events.keyPrefix(hostId))
                    mapOf("state" to "approved", "hostName" to hostName)
                } else {
                    // Rejected, expired or a refused secret: nothing is kept on the phone (MOB-PAIR-04).
                    cancelPending()
                    mapOf("state" to result.state, "hostName" to null)
                }
            }
        }

        AsyncFunction("cancelPairing") { promise: Promise ->
            run(promise) {
                cancelPending()
                null
            }
        }

        AsyncFunction("call") { request: String, promise: Promise ->
            run(promise) {
                val host = store.host?.takeIf { store.paired } ?: throw LinkError(LinkError.NOT_PAIRED)
                val reply = link.call(host, request)
                // hello names the relays while remote access is on, and none while it is off (DEV-10).
                RemoteRelays.fromHello(request, reply)?.let { relays ->
                    if (relays != store.relays) {
                        store.relays = relays
                        Events.log("remote_relays", "count" to relays.size)
                    }
                }
                reply
            }
        }

        AsyncFunction("stream") { request: String, streamId: String, promise: Promise ->
            run(promise) {
                val host = store.host?.takeIf { store.paired } ?: throw LinkError(LinkError.NOT_PAIRED)
                link.stream(host, request) { frame ->
                    sendEvent("onFrame", mapOf("id" to streamId, "frame" to frame))
                }
                null
            }
        }

        AsyncFunction("forget") { promise: Promise ->
            run(promise) {
                forgetLocal()
                null
            }
        }

        AsyncFunction("copy") { text: String ->
            SensitiveClipboard.copy(context, text)
        }.runOnQueue(Queues.MAIN)

        // Small yes/no settings with no content, such as "the copy note was shown".
        Function("getFlag") { name: String -> flags.getBoolean(name, false) }
        Function("setFlag") { name: String -> flags.edit().putBoolean(name, true).apply() }

        AsyncFunction("draftSave") { conversationId: String, json: String -> drafts.save(conversationId, json) }
        AsyncFunction("draftLoad") { conversationId: String -> drafts.load(conversationId) }
        AsyncFunction("draftDelete") { conversationId: String -> drafts.delete(conversationId) }
    }

    /** Drops a pairing that did not finish, and the key made for it. Never touches a real pairing. */
    private suspend fun cancelPending() {
        if (store.paired) return
        pending = null
        link.close()
        IdentityKey.delete()
        Events.log("pairing_cancelled")
    }

    /** Disconnect, a removed pairing or a changed fingerprint: keys and local data go (MOB-DEV-03). */
    private suspend fun forgetLocal() {
        pending = null
        link.close()
        IdentityKey.delete()
        store.clear()
        drafts.clearAll()
        flags.edit().clear().commit()
        Events.log("forgotten")
    }

    private companion object {
        /** The same five minutes as LOCK_AFTER_MS in src/state/appLock.ts (MOB-PAIR-08). */
        const val BACKGROUND_LOCK_MS = 5L * 60 * 1000
    }

    private fun run(promise: Promise, block: suspend () -> Any?) {
        scope.launch {
            try {
                promise.resolve(block())
            } catch (e: LinkError) {
                promise.reject(e.code, e.code, null)
            } catch (e: CancellationException) {
                promise.reject(LinkError.CANCELLED, LinkError.CANCELLED, null)
            } catch (e: Exception) {
                Events.log("unexpected", "kind" to e.javaClass.simpleName)
                promise.reject("internal", "internal", null)
            }
        }
    }
}
