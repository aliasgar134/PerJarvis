package ai.jarvis.companion

import android.app.ActivityManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.BatteryManager
import android.os.Build
import android.os.Environment
import android.os.StatFs
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

internal object DeviceApi {
    private fun endpoint(path: String): URL {
        val base = BuildConfig.API_BASE_URL.trimEnd('/')
        if (base.isBlank()) throw IOException("Build the companion with the approved HTTPS JARVIS URL.")
        val url = URL("$base$path")
        if (url.protocol != "https" || url.userInfo != null) throw IOException("The API URL must use HTTPS.")
        return url
    }

    private fun post(path: String, body: JSONObject, bearer: String? = null): JSONObject {
        val connection = endpoint(path).openConnection() as HttpURLConnection
        try {
            connection.requestMethod = "POST"
            connection.connectTimeout = 12_000
            connection.readTimeout = 15_000
            connection.instanceFollowRedirects = false
            connection.doOutput = true
            connection.setRequestProperty("Content-Type", "application/json; charset=utf-8")
            connection.setRequestProperty("Accept", "application/json")
            if (bearer != null) connection.setRequestProperty("Authorization", "Bearer $bearer")
            connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val raw = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText().take(4096) }.orEmpty()
            if (status !in 200..299) throw ApiException(status, "JARVIS returned HTTP $status")
            return try { JSONObject(raw) } catch (_: Exception) { throw IOException("JARVIS returned an invalid response.") }
        } finally { connection.disconnect() }
    }

    fun pair(context: Context, code: String): String {
        val body = JSONObject()
            .put("code", code.trim().uppercase())
            .put("deviceKey", SecureStore(context).deviceKey())
            .put("deviceName", displayName())
            .put("osVersion", Build.VERSION.RELEASE ?: "unknown")
            .put("agentVersion", BuildConfig.VERSION_NAME)
        val result = post("/api/devices/enroll", body)
        val deviceId = result.optString("deviceId")
        val token = result.optString("accessToken")
        if (deviceId.isBlank() || token.length !in 40..128) throw IOException("The pairing response was incomplete.")
        SecureStore(context).saveToken(token)
        return deviceId
    }

    fun heartbeat(context: Context, token: String) {
        post("/api/devices/heartbeat", snapshot(context), token)
    }

    // Reports the telemetry this companion can provide. Called once after a successful
    // pairing so the dashboard can show per-device capabilities. Best-effort; failures are ignored.
    fun reportCapabilities(context: Context) {
        val body = JSONObject()
            .put("capabilities", JSONObject()
                .put("battery_reporting", true)
                .put("storage_reporting", true)
                .put("memory_reporting", true)
                .put("network_reporting", true)
                .put("background_heartbeat", true)
                .put("secure_enrollment", true)
                .put("notifications", false)
                .put("file_transfer", true))
        val token = SecureStore(context).token()
        if (token != null) post("/api/devices/capabilities", body, token)
    }

    fun snapshot(context: Context): JSONObject {
        val filter = IntentFilter(Intent.ACTION_BATTERY_CHANGED)
        val battery = context.registerReceiver(null, filter)
        val level = battery?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
        val scale = battery?.getIntExtra(BatteryManager.EXTRA_SCALE, -1) ?: -1
        val percent = if (level >= 0 && scale > 0) (level * 100 / scale).coerceIn(0, 100) else null
        val data = StatFs(Environment.getDataDirectory().absolutePath)
        val storageTotal = data.totalBytes.coerceAtLeast(0)
        val storageFree = data.availableBytes.coerceIn(0, storageTotal)
        val memory = ActivityManager.MemoryInfo()
        (context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager).getMemoryInfo(memory)
        val memoryTotal = memory.totalMem.coerceAtLeast(0)
        val memoryAvailable = memory.availMem.coerceIn(0, memoryTotal)
        val arch = (Build.SUPPORTED_ABIS.firstOrNull() ?: "unknown").replace(Regex("[^A-Za-z0-9._-]"), "-").take(40)
        return JSONObject()
            .put("batteryPercent", percent ?: JSONObject.NULL)
            .put("storageFreeBytes", storageFree)
            .put("storageTotalBytes", storageTotal)
            .put("memoryAvailableBytes", memoryAvailable)
            .put("memoryTotalBytes", memoryTotal)
            .put("cpuArch", arch)
            .put("networkState", networkState(context))
            .put("osVersion", Build.VERSION.RELEASE ?: "unknown")
            .put("agentVersion", BuildConfig.VERSION_NAME)
    }

    fun displayName(): String {
        val manufacturer = Build.MANUFACTURER.orEmpty().trim()
        val model = Build.MODEL.orEmpty().trim()
        return (if (model.startsWith(manufacturer, ignoreCase = true)) model else "$manufacturer $model")
            .replace(Regex("[\\r\\n\\t]"), " ").trim().take(80).ifBlank { "Android device" }
    }

    private fun networkState(context: Context): String {
        val manager = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        val network = manager.activeNetwork ?: return "offline"
        val caps = manager.getNetworkCapabilities(network) ?: return "unknown"
        return when {
            caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> "wifi"
            caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> "mobile"
            caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> "ethernet"
            else -> "unknown"
        }
    }
}

internal class ApiException(val status: Int, message: String) : IOException(message)
