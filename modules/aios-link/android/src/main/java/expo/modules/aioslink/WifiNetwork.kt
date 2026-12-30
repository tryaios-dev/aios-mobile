package expo.modules.aioslink

import android.content.Context
import android.net.ConnectivityManager
import android.net.LinkProperties
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import java.net.Inet4Address
import java.net.InetAddress
import java.net.NetworkInterface

/**
 * Local only (network-allowlist v2 rule 2, VAL-14): the phone offers only its Wi-Fi address. The
 * link socket is bound to the Wi-Fi IPv4 address, the process is bound to the Wi-Fi network, and
 * only host addresses in that Wi-Fi subnet are dialled. Mobile data is never used for the link.
 *
 * When the phone itself is the hotspot the computer joined (P-2), there is no Wi-Fi client
 * network; the hotspot interface's address is used instead.
 */
internal class WifiNetwork(context: Context, private val onChange: (Boolean) -> Unit) {
    private val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager

    data class Local(val network: Network?, val address: Inet4Address, val prefix: Int) {
        val bindAddr: String get() = "${address.hostAddress}:0"
    }

    @Volatile private var wifi: Pair<Network, LinkProperties>? = null

    private val callback = object : ConnectivityManager.NetworkCallback() {
        override fun onLinkPropertiesChanged(network: Network, lp: LinkProperties) {
            val before = wifi?.second?.linkAddresses
            wifi = network to lp
            if (before != lp.linkAddresses) onChange(true)
        }

        override fun onLost(network: Network) {
            if (wifi?.first == network) {
                wifi = null
                onChange(false)
            }
        }
    }

    fun start() {
        // A Wi-Fi without internet (a hotspot, an offline office network) still counts.
        val request = NetworkRequest.Builder()
            .addTransportType(NetworkCapabilities.TRANSPORT_WIFI)
            .removeCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
            .build()
        cm.registerNetworkCallback(request, callback)
    }

    fun stop() {
        try { cm.unregisterNetworkCallback(callback) } catch (e: IllegalArgumentException) { /* not registered */ }
    }

    /** The Wi-Fi (or hotspot) IPv4 address, or null when the phone is not on Wi-Fi. */
    fun current(): Local? {
        wifi?.let { (net, lp) ->
            lp.linkAddresses.firstOrNull { it.address is Inet4Address }?.let {
                return Local(net, it.address as Inet4Address, it.prefixLength)
            }
        }
        return hotspot()
    }

    /** Binds (or unbinds) the app's sockets to the Wi-Fi network, so nothing goes out on mobile data. */
    fun bindProcess(local: Local?) {
        cm.bindProcessToNetwork(local?.network)
    }

    private fun hotspot(): Local? {
        val names = Regex("^(wlan|swlan|ap|softap)\\d*$")
        val ifaces = try { NetworkInterface.getNetworkInterfaces()?.toList().orEmpty() } catch (e: Exception) { emptyList() }
        for (nif in ifaces) {
            if (!nif.isUp || nif.isLoopback || !names.matches(nif.name)) continue
            for (ia in nif.interfaceAddresses) {
                val a = ia.address
                if (a is Inet4Address && !a.isLoopbackAddress) return Local(null, a, ia.networkPrefixLength.toInt())
            }
        }
        return null
    }

    companion object {
        /** Host addresses in the same IPv4 subnet as `local`: the ones that are on-link from here. */
        fun onLink(local: Local, addresses: List<String>): List<String> =
            addresses.filter { inSubnet(local.address.address, local.prefix, it) }

        fun inSubnet(own: ByteArray, prefix: Int, socketAddress: String): Boolean {
            if (socketAddress.startsWith("[")) return false
            val host = socketAddress.substringBeforeLast(':', "")
            if (!Regex("^\\d{1,3}(\\.\\d{1,3}){3}$").matches(host)) return false
            val other = try { InetAddress.getByName(host).address } catch (e: Exception) { return false }
            if (other.size != 4 || own.size != 4) return false
            var bits = prefix.coerceIn(0, 32)
            for (i in 0 until 4) {
                if (bits <= 0) break
                val mask = if (bits >= 8) 0xff else (0xff shl (8 - bits)) and 0xff
                if ((own[i].toInt() and mask) != (other[i].toInt() and mask)) return false
                bits -= 8
            }
            return true
        }
    }
}
