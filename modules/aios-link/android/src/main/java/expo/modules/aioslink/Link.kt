package expo.modules.aioslink

import computer.iroh.Connection
import computer.iroh.Endpoint
import computer.iroh.EndpointAddr
import computer.iroh.EndpointId
import computer.iroh.EndpointOptions
import computer.iroh.IrohException
import computer.iroh.RecvStream
import computer.iroh.RelayMode
import computer.iroh.SecretKey
import computer.iroh.SendStream
import computer.iroh.presetMinimal
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withTimeout
import org.json.JSONException
import org.json.JSONObject

/**
 * The iroh link to the computer's connector (process-ipc v2 IPC-80 to IPC-82): the minimal
 * preset, relays disabled, no discovery, bound to the Wi-Fi address only. One QUIC connection on
 * ALPN aios/device/1, one bidirectional stream per call.
 *
 * Remote access (IPC-83, DEV-10): only when the computer's last hello named relays, and only when
 * the computer is not on this Wi-Fi (or does not answer there), the phone dials it by key through
 * a second endpoint with exactly those relays (custom relay mode), not bound to the Wi-Fi. iroh
 * tries a direct path and keeps the relay as the fallback (MOB-CONN-03). With no relays known the
 * phone contacts no relay at all (MOB-CONN-02). Pairing never uses the relay.
 */
internal class Link(
    private val wifi: WifiNetwork,
    private val scope: CoroutineScope,
    /**
     * The computer closed the device connection and said why: phone access locked or off, AIOS
     * starting, this phone removed, or "Disconnect now". Told at once, with no call running, so
     * the app does not wait for its next call to find out (MOB-DEV-02, MOB-SEC-04).
     */
    private val onClosedByHost: (String) -> Unit,
) {
    private val lock = Mutex()
    private var secret: ByteArray? = null
    private var endpoint: Endpoint? = null
    private var boundTo: String? = null
    private var remoteRelays: List<String> = emptyList()
    private var connection: Connection? = null

    val hasKey: Boolean get() = secret != null

    fun useKey(bytes: ByteArray) {
        secret?.fill(0)
        secret = bytes
    }

    /** Hex of this phone's public key (its endpoint id). */
    fun phoneId(): String {
        val s = secret ?: throw LinkError(LinkError.AUTH_REQUIRED)
        return Hex.encode(SecretKey.fromBytes(s).public().toBytes())
    }

    /** Closes the connection and the endpoint and forgets the key (app lock, disconnect). */
    suspend fun close() = lock.withLock {
        closeLocked()
        secret?.fill(0)
        secret = null
    }

    /** The Wi-Fi changed: the socket is bound to the old address, so start again on next use. */
    suspend fun networkChanged() = lock.withLock { closeLocked() }

    /** How the current connection runs (MOB-CONN-04): "local", "direct", "relay" or null. */
    fun path(): String? {
        val c = connection?.takeIf { it.closeReason() == null } ?: return null
        val selected = runCatching { c.paths() }.getOrNull()?.firstOrNull { it.isSelected } ?: return null
        if (selected.isRelay) return PATH_RELAY
        if (boundTo != REMOTE) return PATH_LOCAL
        val local = wifi.current() ?: return PATH_DIRECT
        return if (WifiNetwork.inSubnet(local.address.address, local.prefix, selected.remoteAddr)) PATH_LOCAL else PATH_DIRECT
    }

    private suspend fun closeLocked() {
        connection?.let { runCatching { it.close(0, "bye".toByteArray()) } }
        connection = null
        endpoint?.let { runCatching { it.shutdown() } }
        endpoint = null
        boundTo = null
        remoteRelays = emptyList()
        wifi.bindProcess(null)
    }

    private suspend fun endpointLocked(local: WifiNetwork.Local): Endpoint {
        val key = secret ?: throw LinkError(LinkError.AUTH_REQUIRED)
        endpoint?.let { if (!it.isClosed() && boundTo == local.bindAddr) return it }
        closeLocked()
        wifi.bindProcess(local)
        val t0 = System.currentTimeMillis()
        val ep = try {
            Endpoint.bind(
                EndpointOptions(
                    preset = presetMinimal(),
                    relayMode = RelayMode.disabled(),
                    bindAddr = local.bindAddr,
                    secretKey = key.copyOf(),
                    // Client only: no ALPN is offered, so the phone accepts no connection.
                    alpns = emptyList(),
                ),
            )
        } catch (e: IrohException) {
            Events.log("endpoint_bind_failed")
            throw LinkError(LinkError.BIND_FAILED)
        }
        endpoint = ep
        boundTo = local.bindAddr
        Events.log("endpoint_ready", "bind_ms" to (System.currentTimeMillis() - t0), "sockets" to ep.boundSockets().size)
        return ep
    }

    /** Dials the host by key at its on-link addresses only (pairing: never through a relay). */
    suspend fun dial(hostId: String, addresses: List<String>, alpn: ByteArray): Connection = lock.withLock {
        dialLocked(hostId, addresses, alpn, emptyList())
    }

    /**
     * On this Wi-Fi first. Through the relays only when some are known (remote access is on at
     * the computer) and the host is not on-link here or does not answer there.
     */
    private suspend fun dialLocked(
        hostId: String,
        addresses: List<String>,
        alpn: ByteArray,
        relays: List<String>,
    ): Connection {
        val local = wifi.current()
        val onLink = if (local != null) WifiNetwork.onLink(local, addresses) else emptyList()
        if (local != null && onLink.isNotEmpty()) {
            try {
                return dialLocal(local, hostId, onLink, alpn)
            } catch (e: LinkError) {
                if (relays.isEmpty()) throw e
            }
        } else if (relays.isEmpty()) {
            if (local == null) throw LinkError(LinkError.NO_WIFI)
            Events.log("dial_skipped", "reason" to "not_on_link", "offered" to addresses.size)
            // The phone knows this one itself: on Wi-Fi, but not on the computer's network.
            throw LinkError(LinkError.NOT_ON_LINK)
        }
        return dialRemote(hostId, relays, alpn)
    }

    private suspend fun dialLocal(local: WifiNetwork.Local, hostId: String, onLink: List<String>, alpn: ByteArray): Connection {
        val ep = endpointLocked(local)
        val t0 = System.currentTimeMillis()
        return try {
            val addr = EndpointAddr(EndpointId.fromBytes(Hex.decode(hostId)), null, onLink)
            withTimeout(DIAL_TIMEOUT_MS) { ep.connect(addr, alpn) }.also {
                Events.log("connected", "ms" to (System.currentTimeMillis() - t0), "host" to Events.keyPrefix(hostId))
            }
        } catch (e: TimeoutCancellationException) {
            Events.log("dial_timeout", "ms" to (System.currentTimeMillis() - t0))
            throw LinkError(LinkError.UNREACHABLE)
        } catch (e: IrohException) {
            Events.log("dial_failed", "ms" to (System.currentTimeMillis() - t0))
            throw LinkError(LinkError.UNREACHABLE)
        }
    }

    /** Remote access: an endpoint with exactly the computer's relays, on any network. */
    private suspend fun remoteEndpointLocked(relays: List<String>): Endpoint {
        val key = secret ?: throw LinkError(LinkError.AUTH_REQUIRED)
        endpoint?.let { if (!it.isClosed() && boundTo == REMOTE && remoteRelays == relays) return it }
        closeLocked()
        val t0 = System.currentTimeMillis()
        val ep = try {
            Endpoint.bind(
                EndpointOptions(
                    preset = presetMinimal(),
                    relayMode = RelayMode.customFromUrls(relays),
                    secretKey = key.copyOf(),
                    alpns = emptyList(),
                ),
            )
        } catch (e: IrohException) {
            Events.log("endpoint_bind_failed", "mode" to "remote")
            throw LinkError(LinkError.BIND_FAILED)
        }
        endpoint = ep
        boundTo = REMOTE
        remoteRelays = relays
        Events.log("endpoint_ready", "mode" to "remote", "bind_ms" to (System.currentTimeMillis() - t0))
        return ep
    }

    private suspend fun dialRemote(hostId: String, relays: List<String>, alpn: ByteArray): Connection {
        val ep = remoteEndpointLocked(relays)
        val t0 = System.currentTimeMillis()
        return try {
            // By key, with the relay as its home: iroh tries a direct path and keeps the relay as fallback.
            val addr = EndpointAddr(EndpointId.fromBytes(Hex.decode(hostId)), relays.first(), emptyList())
            withTimeout(REMOTE_DIAL_TIMEOUT_MS) { ep.connect(addr, alpn) }.also {
                Events.log("connected", "mode" to "remote", "ms" to (System.currentTimeMillis() - t0), "host" to Events.keyPrefix(hostId))
            }
        } catch (e: TimeoutCancellationException) {
            Events.log("dial_timeout", "mode" to "remote", "ms" to (System.currentTimeMillis() - t0))
            throw LinkError(LinkError.UNREACHABLE)
        } catch (e: IrohException) {
            Events.log("dial_failed", "mode" to "remote", "ms" to (System.currentTimeMillis() - t0))
            throw LinkError(LinkError.UNREACHABLE)
        }
    }

    private suspend fun deviceConnection(host: PairingStore.Host): Connection = lock.withLock {
        connection?.let { if (it.closeReason() == null) return@withLock it }
        dialLocked(host.id, host.addresses, ALPN_DEVICE, host.relays).also {
            connection = it
            watchClose(it)
        }
    }

    /**
     * Waits for the connection to end. The phone's own closes ("bye", "reset") and lost networks
     * name no host reason, so only a close by the computer is told.
     */
    private fun watchClose(c: Connection) {
        scope.launch {
            runCatching { c.closed() }
            val code = refusal(c) ?: return@launch
            lock.withLock { if (connection === c) connection = null }
            Events.log("closed_by_host", "code" to code)
            onClosedByHost(code)
        }
    }

    private suspend fun dropConnection(c: Connection) = lock.withLock {
        if (connection === c) connection = null
        runCatching { c.close(0, "reset".toByteArray()) }
    }

    /** One call: one stream, one request frame, one reply frame. */
    suspend fun call(host: PairingStore.Host, request: String): String {
        val c = deviceConnection(host)
        return try {
            val bi = c.openBi()
            writeFrame(bi.send(), request)
            bi.send().finish()
            withTimeout(CALL_TIMEOUT_MS) { readFrame(bi.recv()) }
        } catch (e: TimeoutCancellationException) {
            dropConnection(c)
            throw LinkError(LinkError.TIMEOUT)
        } catch (e: IrohException) {
            val refused = refusal(c)
            dropConnection(c)
            throw LinkError(refused ?: LinkError.UNREACHABLE)
        }
    }

    /** `send`: one request frame, then event frames until `done` or `error`. */
    suspend fun stream(host: PairingStore.Host, request: String, onFrame: (String) -> Unit) {
        val c = deviceConnection(host)
        var frames = 0
        try {
            val bi = c.openBi()
            writeFrame(bi.send(), request)
            bi.send().finish()
            val recv = bi.recv()
            while (true) {
                val frame = withTimeout(STREAM_IDLE_TIMEOUT_MS) { readFrame(recv) }
                frames++
                onFrame(frame)
                if (isLast(frame)) break
            }
        } catch (e: TimeoutCancellationException) {
            dropConnection(c)
            throw LinkError(LinkError.TIMEOUT)
        } catch (e: IrohException) {
            val refused = refusal(c)
            dropConnection(c)
            throw LinkError(refused ?: LinkError.UNREACHABLE)
        } finally {
            Events.log("stream_end", "frames" to frames)
        }
    }

    /**
     * The computer closed the connection and said why (MOB-AVL-02): phone access locked or off,
     * AIOS still starting, this phone removed, or "Disconnect now". The connector closes with the
     * reason "locked", "off", "starting", "device" (or "removed") or "disconnected", matched as whole words so no other text hits
     * by accident; the phone then says that one reason, not the list of possible ones. Only the
     * code is kept: the library's text is never logged.
     */
    private fun refusal(c: Connection): String? {
        val why = runCatching { c.closeReason() }.getOrNull()?.lowercase() ?: return null
        return when {
            word("locked").containsMatchIn(why) -> LinkError.LOCKED
            word("off").containsMatchIn(why) -> LinkError.OFF
            word("starting").containsMatchIn(why) -> LinkError.STARTING
            word("disconnected").containsMatchIn(why) -> LinkError.DISCONNECTED
            word("device").containsMatchIn(why) || word("removed").containsMatchIn(why) -> LinkError.DEVICE
            else -> null
        }
    }

    private fun word(w: String): Regex = Regex("\\b" + w + "\\b")

    companion object {
        val ALPN_PAIR = "aios/pair/1".toByteArray()
        val ALPN_DEVICE = "aios/device/1".toByteArray()
        private const val DIAL_TIMEOUT_MS = 10_000L
        /** Through a relay the first connection also reaches the relay: allow it longer. */
        private const val REMOTE_DIAL_TIMEOUT_MS = 20_000L
        /** `boundTo` of the remote-access endpoint, which is bound to no Wi-Fi address. */
        private const val REMOTE = "remote"
        const val PATH_LOCAL = "local"
        const val PATH_DIRECT = "direct"
        const val PATH_RELAY = "relay"
        private const val CALL_TIMEOUT_MS = 20_000L
        /** A local model can think for a while between phases; the host sends phase events. */
        private const val STREAM_IDLE_TIMEOUT_MS = 120_000L

        suspend fun writeFrame(s: SendStream, json: String) {
            val frame = try { Frames.encode(json) } catch (e: Frames.FrameException) {
                throw LinkError(LinkError.TOO_LARGE)
            }
            s.writeAll(frame)
        }

        suspend fun readFrame(r: RecvStream): String = try {
            val n = Frames.length(r.readExact(4u))
            Frames.decodeBody(r.readExact(n.toUInt()))
        } catch (e: Frames.FrameException) {
            throw LinkError(LinkError.BAD_REPLY)
        }

        /** Replies end with `ok`, or a `send` stream with a `done` or `error` event. */
        fun isLast(frame: String): Boolean = try {
            val o = JSONObject(frame)
            when {
                o.has("event") -> o.optString("event") in setOf("done", "error")
                else -> true
            }
        } catch (e: JSONException) {
            throw LinkError(LinkError.BAD_REPLY)
        }
    }
}
