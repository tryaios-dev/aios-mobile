package expo.modules.aioslink

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

class FramesTest {
    @Test
    fun encodesBigEndianLengthThenUtf8() {
        val frame = Frames.encode("{\"a\":\"é\"}")
        assertArrayEquals(byteArrayOf(0, 0, 0, 10), frame.copyOfRange(0, 4))
        assertEquals("{\"a\":\"é\"}", Frames.decodeBody(frame.copyOfRange(4, frame.size)))
        assertEquals(10, Frames.length(frame.copyOfRange(0, 4)))
    }

    @Test
    fun refusesFramesOver64KiB() {
        Frames.encode("a".repeat(Frames.MAX_BYTES))
        assertThrows(Frames.FrameException::class.java) { Frames.encode("a".repeat(Frames.MAX_BYTES + 1)) }
        assertThrows(Frames.FrameException::class.java) { Frames.length(byteArrayOf(0, 1, 0, 1)) }
        assertThrows(Frames.FrameException::class.java) { Frames.length(byteArrayOf(-1, -1, -1, -1)) }
        assertEquals(Frames.MAX_BYTES, Frames.length(byteArrayOf(0, 1, 0, 0)))
    }

    @Test
    fun refusesMalformedUtf8() {
        assertThrows(Frames.FrameException::class.java) { Frames.decodeBody(byteArrayOf(0xC3.toByte())) }
    }

    @Test
    fun knowsTheLastFrameOfAStream() {
        assertFalse(Link.isLast("{\"id\":\"a\",\"event\":\"delta\",\"data\":{}}"))
        assertTrue(Link.isLast("{\"id\":\"a\",\"event\":\"done\",\"data\":{}}"))
        assertTrue(Link.isLast("{\"id\":\"a\",\"event\":\"error\",\"data\":{}}"))
        assertTrue(Link.isLast("{\"id\":\"a\",\"ok\":false,\"error\":\"busy\"}"))
    }

    @Test
    fun dialsOnlyHostAddressesInTheWifiSubnet() {
        val own = byteArrayOf(192.toByte(), 168.toByte(), 1, 77)
        assertTrue(WifiNetwork.inSubnet(own, 24, "192.168.1.20:51234"))
        assertFalse(WifiNetwork.inSubnet(own, 24, "192.168.2.20:51234"))
        assertFalse(WifiNetwork.inSubnet(own, 24, "10.90.1.2:51234"))
        assertFalse(WifiNetwork.inSubnet(own, 24, "[fe80::1]:51234"))
        assertFalse(WifiNetwork.inSubnet(own, 24, "example.com:1"))
        assertTrue(WifiNetwork.inSubnet(own, 20, "192.168.15.1:1"))
        assertFalse(WifiNetwork.inSubnet(own, 20, "192.168.16.1:1"))
    }

    @Test
    fun hexRoundTrips() {
        val b = ByteArray(32) { it.toByte() }
        assertEquals("000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f", Hex.encode(b))
        assertArrayEquals(b, Hex.decode(Hex.encode(b)))
    }
}
