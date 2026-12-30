package expo.modules.aioslink

import androidx.biometric.BiometricManager.Authenticators.BIOMETRIC_STRONG
import androidx.biometric.BiometricManager.Authenticators.BIOMETRIC_WEAK
import androidx.biometric.BiometricManager.Authenticators.DEVICE_CREDENTIAL
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import javax.crypto.Cipher
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

/**
 * The system's own unlock sheet. With a cipher, the sheet unlocks that one use of the Keystore
 * key (a CryptoObject), so the key is useless without the person, and a newly added fingerprint
 * or face invalidates it (MOB-PAIR-08).
 */
internal object Prompt {
    suspend fun authenticate(
        activity: FragmentActivity,
        mode: AuthMode,
        cipher: Cipher?,
        title: String,
    ): Cipher? = withContext(Dispatchers.Main) {
        suspendCancellableCoroutine { cont ->
            val callback = object : BiometricPrompt.AuthenticationCallback() {
                override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                    if (cont.isActive) cont.resume(result.cryptoObject?.cipher)
                }

                override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                    Events.log("unlock_error", "code" to errorCode)
                    val code = when (errorCode) {
                        BiometricPrompt.ERROR_NO_DEVICE_CREDENTIAL -> LinkError.NO_SCREEN_LOCK
                        else -> LinkError.CANCELLED
                    }
                    if (cont.isActive) cont.resumeWithException(LinkError(code))
                }
                // onAuthenticationFailed (a finger not recognised) keeps the sheet open.
            }
            val prompt = BiometricPrompt(activity, ContextCompat.getMainExecutor(activity), callback)
            val info = BiometricPrompt.PromptInfo.Builder()
                .setTitle(title)
                .setAllowedAuthenticators(mode.promptAuthenticators(withCrypto = cipher != null))
                .apply { if (mode == AuthMode.BIOMETRIC) setNegativeButtonText("Cancel") }
                .setConfirmationRequired(false)
                .build()
            if (cipher != null) prompt.authenticate(info, BiometricPrompt.CryptoObject(cipher))
            else prompt.authenticate(info)
            cont.invokeOnCancellation { prompt.cancelAuthentication() }
        }
    }
}

/**
 * How this phone proves it is the person: a strong fingerprint or face when the phone has one
 * (the passcode does not open the app then), otherwise the screen lock (MOB-PAIR-08).
 */
enum class AuthMode(val stored: String) {
    BIOMETRIC("biometric"),
    CREDENTIAL("credential");

    fun promptAuthenticators(withCrypto: Boolean): Int = when (this) {
        BIOMETRIC -> BIOMETRIC_STRONG
        // Below Android 11 a CryptoObject cannot be used with the screen lock; the key then has a
        // short validity window instead (IdentityKey) and the sheet runs without a cipher.
        CREDENTIAL -> if (withCrypto) DEVICE_CREDENTIAL else BIOMETRIC_WEAK or DEVICE_CREDENTIAL
    }

    companion object {
        fun from(stored: String?): AuthMode? = entries.firstOrNull { it.stored == stored }
    }
}
