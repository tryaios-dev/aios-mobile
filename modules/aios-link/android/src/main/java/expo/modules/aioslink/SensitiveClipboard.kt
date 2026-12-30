package expo.modules.aioslink

import android.content.ClipData
import android.content.ClipDescription
import android.content.ClipboardManager
import android.content.Context
import android.os.Build
import android.os.PersistableBundle

/**
 * The only way text leaves the app: its own Copy button. The clip is marked sensitive, so
 * Android 13 and later hide it in the clipboard preview (MOB-TPD-07).
 */
internal object SensitiveClipboard {
    // ClipDescription.EXTRA_IS_SENSITIVE from API 33; the same key is honoured by earlier
    // keyboards and clipboard managers that read it.
    private const val EXTRA_IS_SENSITIVE = "android.content.extra.IS_SENSITIVE"

    fun copy(context: Context, text: String) {
        val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        val clip = ClipData.newPlainText("AIOS", text)
        val key = if (Build.VERSION.SDK_INT >= 33) ClipDescription.EXTRA_IS_SENSITIVE else EXTRA_IS_SENSITIVE
        clip.description.extras = PersistableBundle().apply { putBoolean(key, true) }
        cm.setPrimaryClip(clip)
        Events.log("copied")
    }
}
