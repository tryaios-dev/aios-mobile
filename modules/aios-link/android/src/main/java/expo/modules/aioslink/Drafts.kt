package expo.modules.aioslink

import android.content.Context
import android.os.Build
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.GeneralSecurityException
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Unsent text, kept encrypted until the person taps Send (MOB-OFF-01). The AES-GCM key is in the
 * Android Keystore and, from Android 9, can be used only while the phone is unlocked. Each draft
 * is bound to its conversation id (GCM associated data), so drafts cannot be swapped around.
 * Drafts are removed when the host accepts the question, and all of them when the phone
 * disconnects.
 */
internal class Drafts(context: Context) {
    private val prefs = context.getSharedPreferences("aios_drafts", Context.MODE_PRIVATE)

    fun save(conversationId: String, json: String) {
        val cipher = Cipher.getInstance(TRANSFORM)
        cipher.init(Cipher.ENCRYPT_MODE, key())
        cipher.updateAAD(conversationId.toByteArray(Charsets.UTF_8))
        val sealed = cipher.doFinal(json.toByteArray(Charsets.UTF_8))
        prefs.edit().putString(conversationId, Base64.encodeToString(cipher.iv + sealed, Base64.NO_WRAP)).apply()
    }

    fun load(conversationId: String): String? {
        val stored = prefs.getString(conversationId, null) ?: return null
        return try {
            val blob = Base64.decode(stored, Base64.NO_WRAP)
            val cipher = Cipher.getInstance(TRANSFORM)
            cipher.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, blob.copyOfRange(0, 12)))
            cipher.updateAAD(conversationId.toByteArray(Charsets.UTF_8))
            String(cipher.doFinal(blob.copyOfRange(12, blob.size)), Charsets.UTF_8)
        } catch (e: GeneralSecurityException) {
            Events.log("draft_unreadable")
            delete(conversationId)
            null
        } catch (e: IllegalArgumentException) {
            delete(conversationId)
            null
        }
    }

    fun delete(conversationId: String) {
        prefs.edit().remove(conversationId).apply()
    }

    fun clearAll() {
        prefs.edit().clear().commit()
        try {
            keyStore().deleteEntry(ALIAS)
        } catch (e: GeneralSecurityException) {
            Events.log("draft_key_delete_failed")
        }
    }

    private fun keyStore(): KeyStore = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }

    private fun key(): SecretKey {
        (keyStore().getKey(ALIAS, null) as? SecretKey)?.let { return it }
        val builder = KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
        if (Build.VERSION.SDK_INT >= 28) builder.setUnlockedDeviceRequired(true)
        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        generator.init(builder.build())
        return generator.generateKey()
    }

    private companion object {
        const val ALIAS = "aios.link.drafts.v1"
        const val TRANSFORM = "AES/GCM/NoPadding"
    }
}
