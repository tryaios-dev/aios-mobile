package expo.modules.aioslink

import java.nio.ByteBuffer
import java.nio.charset.CharacterCodingException
import java.nio.charset.CodingErrorAction

/**
 * Frames on the link (device-api v1 section 3, process-ipc v2 IPC-82): a 4-byte big-endian
 * length, then that many bytes of UTF-8 JSON, at most 65536 bytes. Pure functions, so they are
 * unit-tested on the JVM without a phone.
 */
object Frames {
    const val MAX_BYTES = 65536

    class FrameException(message: String) : Exception(message)

    fun encode(json: String): ByteArray {
        val body = json.toByteArray(Charsets.UTF_8)
        if (body.size > MAX_BYTES) throw FrameException("too_large")
        return ByteBuffer.allocate(4 + body.size).putInt(body.size).put(body).array()
    }

    /** Reads the length from a 4-byte header, refusing anything above the limit. */
    fun length(header: ByteArray): Int {
        if (header.size != 4) throw FrameException("bad_header")
        val n = ByteBuffer.wrap(header).int
        if (n < 0 || n > MAX_BYTES) throw FrameException("too_large")
        return n
    }

    /** Strict UTF-8: a malformed body is an error, never replaced characters. */
    fun decodeBody(body: ByteArray): String {
        val decoder = Charsets.UTF_8.newDecoder()
            .onMalformedInput(CodingErrorAction.REPORT)
            .onUnmappableCharacter(CodingErrorAction.REPORT)
        return try {
            decoder.decode(ByteBuffer.wrap(body)).toString()
        } catch (e: CharacterCodingException) {
            throw FrameException("bad_utf8")
        }
    }
}
