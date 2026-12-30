package expo.modules.aioslink

import android.content.Context
import android.os.Build
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyPermanentlyInvalidatedException
import android.security.keystore.KeyProperties
import android.security.keystore.UserNotAuthenticatedException
import android.util.Base64
import androidx.biometric.BiometricManager
import androidx.fragment.app.FragmentActivity
import computer.iroh.SecretKey
import java.security.GeneralSecurityException
import java.security.InvalidAlgorithmParameterException
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey as AesKey
import javax.crypto.spec.GCMParameterSpec

/**
 * The phone's link key (an Ed25519 secret for iroh) never sits in plain storage: it is wrapped
 * with an AES-256-GCM key held in the Android Keystore that opens only after the person
 * confirms it is them, one use at a time. With a fingerprint or face, a newly enrolled one
 * invalidates the Keystore key and the phone pairs again (MOB-PAIR-08).
 */
internal object IdentityKey {
    private const val ALIAS = "aios.link.identity.v1"
    private const val TRANSFORM = "AES/GCM/NoPadding"
    private const val IV_BYTES = 12
    /** Only below Android 11 without strong biometrics: the window after the screen lock. */
    private const val LEGACY_VALIDITY_SECONDS = 15

    fun chooseMode(context: Context): AuthMode =
        if (BiometricManager.from(context).canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG) ==
            BiometricManager.BIOMETRIC_SUCCESS
        ) AuthMode.BIOMETRIC else AuthMode.CREDENTIAL

    private fun usesCrypto(mode: AuthMode) = mode == AuthMode.BIOMETRIC || Build.VERSION.SDK_INT >= 30

    /** A new link key for a new pairing, and its wrapped form. Replaces any earlier Keystore key. */
    suspend fun create(activity: FragmentActivity, mode: AuthMode): Pair<ByteArray, String> {
        val aes = generateAes(mode)
        val secret = SecretKey.generate().toBytes()
        val cipher = Cipher.getInstance(TRANSFORM)
        val ready = if (usesCrypto(mode)) {
            cipher.init(Cipher.ENCRYPT_MODE, aes)
            Prompt.authenticate(activity, mode, cipher, "Set up AIOS on this phone")
                ?: throw LinkError(LinkError.CANCELLED)
        } else {
            Prompt.authenticate(activity, mode, null, "Set up AIOS on this phone")
            initOrAuth { cipher.init(Cipher.ENCRYPT_MODE, aes) }
            cipher
        }
        val sealed = try { ready.doFinal(secret) } catch (e: GeneralSecurityException) {
            throw LinkError(LinkError.AUTH_REQUIRED)
        }
        val wrapped = Base64.encodeToString(ready.iv + sealed, Base64.NO_WRAP)
        return secret to wrapped
    }

    /** Opens the wrapped key. The sheet shown here is also the app lock. */
    suspend fun unlock(activity: FragmentActivity, mode: AuthMode, wrapped: String): ByteArray {
        val blob = Base64.decode(wrapped, Base64.NO_WRAP)
        if (blob.size <= IV_BYTES) throw LinkError(LinkError.NOT_PAIRED)
        val iv = blob.copyOfRange(0, IV_BYTES)
        val sealed = blob.copyOfRange(IV_BYTES, blob.size)
        val aes = loadAes() ?: throw LinkError(LinkError.KEY_INVALIDATED)
        val cipher = Cipher.getInstance(TRANSFORM)
        val spec = GCMParameterSpec(128, iv)
        val ready = if (usesCrypto(mode)) {
            initOrAuth { cipher.init(Cipher.DECRYPT_MODE, aes, spec) }
            Prompt.authenticate(activity, mode, cipher, "Unlock AIOS") ?: throw LinkError(LinkError.CANCELLED)
        } else {
            Prompt.authenticate(activity, mode, null, "Unlock AIOS")
            initOrAuth { cipher.init(Cipher.DECRYPT_MODE, aes, spec) }
            cipher
        }
        return try { ready.doFinal(sealed) } catch (e: GeneralSecurityException) {
            throw LinkError(LinkError.AUTH_REQUIRED)
        }
    }

    fun delete() {
        try {
            keyStore().deleteEntry(ALIAS)
        } catch (e: GeneralSecurityException) {
            Events.log("key_delete_failed")
        }
    }

    private inline fun initOrAuth(block: () -> Unit) {
        try {
            block()
        } catch (e: KeyPermanentlyInvalidatedException) {
            throw LinkError(LinkError.KEY_INVALIDATED)
        } catch (e: UserNotAuthenticatedException) {
            throw LinkError(LinkError.AUTH_REQUIRED)
        }
    }

    private fun keyStore(): KeyStore = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }

    private fun loadAes(): AesKey? = keyStore().getKey(ALIAS, null) as? AesKey

    private fun generateAes(mode: AuthMode): AesKey {
        delete()
        val builder = KeyGenParameterSpec.Builder(
            ALIAS,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .setUserAuthenticationRequired(true)
            .setInvalidatedByBiometricEnrollment(true)
        if (Build.VERSION.SDK_INT >= 30) {
            val kind = if (mode == AuthMode.BIOMETRIC) KeyProperties.AUTH_BIOMETRIC_STRONG
            else KeyProperties.AUTH_DEVICE_CREDENTIAL
            builder.setUserAuthenticationParameters(0, kind)
        } else if (mode == AuthMode.CREDENTIAL) {
            @Suppress("DEPRECATION")
            builder.setUserAuthenticationValidityDurationSeconds(LEGACY_VALIDITY_SECONDS)
        }
        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        return try {
            generator.init(builder.build())
            generator.generateKey()
        } catch (e: InvalidAlgorithmParameterException) {
            // Thrown when the phone has no secure screen lock: such a phone cannot pair.
            throw LinkError(LinkError.NO_SCREEN_LOCK)
        } catch (e: IllegalStateException) {
            throw LinkError(LinkError.NO_SCREEN_LOCK)
        }
    }
}
