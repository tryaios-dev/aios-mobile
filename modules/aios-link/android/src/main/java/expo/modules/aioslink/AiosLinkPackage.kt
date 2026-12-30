package expo.modules.aioslink

import android.app.Activity
import android.content.Context
import android.os.Bundle
import android.view.WindowManager
import expo.modules.core.interfaces.Package
import expo.modules.core.interfaces.ReactActivityLifecycleListener

/**
 * FLAG_SECURE on the app's activity from its first frame: no screenshots or screen recordings of
 * content, and a blank thumbnail in the recent-apps list (MOB-TPD-03).
 */
class AiosLinkPackage : Package {
    override fun createReactActivityLifecycleListeners(activityContext: Context): List<ReactActivityLifecycleListener> =
        listOf(SecureWindow)

    private object SecureWindow : ReactActivityLifecycleListener {
        override fun onCreate(activity: Activity, savedInstanceState: Bundle?) {
            activity.window.setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE)
        }
    }
}
