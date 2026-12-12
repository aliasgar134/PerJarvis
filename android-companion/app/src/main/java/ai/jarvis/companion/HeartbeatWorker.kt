package ai.jarvis.companion

import android.content.Context
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import java.io.IOException

internal class HeartbeatWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        val token = SecureStore(applicationContext).token() ?: return Result.success()
        return try {
            DeviceApi.heartbeat(applicationContext, token)
            Result.success()
        } catch (error: ApiException) {
            when (error.status) {
                401, 403 -> Result.failure()
                408, 425, 429, in 500..599 -> Result.retry()
                else -> Result.failure()
            }
        } catch (_: IOException) {
            Result.retry()
        } catch (_: Exception) {
            Result.retry()
        }
    }
}
