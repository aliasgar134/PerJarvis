package ai.jarvis.companion

import android.app.Activity
import android.graphics.Color
import android.os.Bundle
import android.text.InputType
import android.view.Gravity
import android.view.ViewGroup
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import java.util.concurrent.TimeUnit

class MainActivity : Activity() {
    private lateinit var store: SecureStore
    private lateinit var status: TextView
    private lateinit var codeInput: EditText
    private lateinit var pairButton: Button
    private lateinit var syncButton: Button

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        store = SecureStore(this)
        buildScreen()
        updateStatus()
        if (store.hasToken()) scheduleHeartbeat()
    }

    private fun buildScreen() {
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(22), dp(24), dp(22), dp(24))
            setBackgroundColor(Color.rgb(12, 18, 27))
        }
        val scroll = ScrollView(this).apply { addView(root) }
        setContentView(scroll)

        root.addView(text("JARVIS COMPANION", 13f, Color.rgb(104, 226, 228), true))
        root.addView(text("${DeviceApi.displayName()}\nAndroid ${android.os.Build.VERSION.RELEASE ?: "unknown"} · ${android.os.Build.SUPPORTED_ABIS.firstOrNull() ?: "unknown ABI"}", 19f, Color.WHITE, true).apply { setPadding(0, dp(15), 0, dp(8)) })
        root.addView(text("This universal companion sends a minimal heartbeat to your JARVIS server. It never uses the microphone, location, contacts, camera, or arbitrary shell commands.", 14f, Color.LTGRAY, false))

        codeInput = EditText(this).apply {
            hint = "One-time pairing code"
            setHintTextColor(Color.GRAY)
            setTextColor(Color.WHITE)
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_CHARACTERS or InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS
            filters = arrayOf(android.text.InputFilter.LengthFilter(16))
            setSingleLine(true)
        }
        root.addView(codeInput, marginParams(top = 20))
        pairButton = button("Pair this device") { pair() }
        root.addView(pairButton, marginParams(top = 8))
        syncButton = button("Send heartbeat now") { sendNow() }
        root.addView(syncButton, marginParams(top = 8))
        status = text("", 13f, Color.LTGRAY, false).apply { setPadding(0, dp(18), 0, 0) }
        root.addView(status)
        root.addView(text("Heartbeat reports battery percentage, free/total app data storage, available/total memory, network type, Android version and CPU architecture. No other device information is collected. Background check-ins use WorkManager's 15-minute minimum interval and may be delayed by Android battery policies.", 12f, Color.GRAY, false).apply { setPadding(0, dp(24), 0, 0) })

        if (BuildConfig.API_BASE_URL.isBlank()) {
            pairButton.isEnabled = false
            syncButton.isEnabled = false
            status.text = "No server configured. Build with -PjarvisApiBaseUrl=https://your-approved-jarvis-host"
        }
    }

    private fun pair() {
        val code = codeInput.text.toString().trim().uppercase()
        if (!code.matches(Regex("[A-F0-9]{16}"))) {
            status.text = "Enter the 16-character one-time code shown in your signed-in JARVIS dashboard."
            return
        }
        pairButton.isEnabled = false
        status.text = "Pairing securely…"
        Thread {
            try {
                val id = DeviceApi.pair(this, code)
                runOnUiThread {
                    codeInput.text.clear()
                    status.text = "Paired successfully. Device ID: $id\nA minimal heartbeat will be attempted every 15 minutes when Android allows it."
                    scheduleHeartbeat()
                    pairButton.isEnabled = true
                    Thread { try { DeviceApi.reportCapabilities(this@MainActivity) } catch (_: Exception) { /* best-effort */ } }.start()
                }
            } catch (error: Exception) {
                runOnUiThread {
                    status.text = error.message ?: "Pairing failed. Check the code and network, then try again."
                    pairButton.isEnabled = true
                }
            }
        }.start()
    }

    private fun sendNow() {
        if (!store.hasToken()) {
            status.text = "Pair this device before sending a heartbeat."
            return
        }
        syncButton.isEnabled = false
        status.text = "Sending a minimal heartbeat…"
        val work = OneTimeWorkRequestBuilder<HeartbeatWorker>().build()
        val manager = WorkManager.getInstance(this)
        manager.enqueue(work)
        manager.getWorkInfoByIdLiveData(work.id).observe(this) { info ->
            if (info?.state?.isFinished == true) {
                status.text = if (info.state == androidx.work.WorkInfo.State.SUCCEEDED) "Server acknowledged this heartbeat." else "Heartbeat failed or needs re-pairing. No command was sent. Check network and pairing status."
                syncButton.isEnabled = true
            }
        }
    }

    private fun scheduleHeartbeat() {
        val work = PeriodicWorkRequestBuilder<HeartbeatWorker>(15, TimeUnit.MINUTES).build()
        WorkManager.getInstance(this).enqueueUniquePeriodicWork("jarvis-heartbeat", ExistingPeriodicWorkPolicy.KEEP, work)
    }

    private fun updateStatus() {
        if (!::status.isInitialized) return
        status.text = if (store.hasToken()) "Device paired. Background sync is scheduled; Android may delay it." else "Not paired. No device data is sent until you enter a one-time pairing code."
    }

    private fun text(value: String, size: Float, color: Int, bold: Boolean) = TextView(this).apply {
        text = value
        textSize = size
        setTextColor(color)
        if (bold) setTypeface(typeface, android.graphics.Typeface.BOLD)
        gravity = Gravity.START
    }

    private fun button(label: String, action: () -> Unit) = Button(this).apply {
        text = label
        setOnClickListener { action() }
    }

    private fun marginParams(top: Int = 0): LinearLayout.LayoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
        topMargin = dp(top)
    }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()
}
