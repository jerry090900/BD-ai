package com.jerry090900.bd.keepalive

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.drawable.Icon
import android.os.Build
import android.os.IBinder
import androidx.core.app.ServiceCompat

/**
 * Keeps a long local generation alive while BD is backgrounded, only when the person turned the
 * option on. mediaProcessing is the type Android 15+ defines for on-device inference; it is a
 * TIMED type, so onTimeout stops the service cleanly instead of letting the system kill the app.
 *
 * Never started at launch or from the background: GenerationKeepAliveModule is called by JS only
 * for a generation the person started in the visible app, and stopped on finish/error/cancel.
 */
class GenerationKeepAliveService : Service() {
    companion object {
        const val CHANNEL_ID = "bd-keep-alive"
        /**
         * Outside 4100-4199 (reserved for the floating assistant bubble), 4711 (existing
         * collision) and 7413 (video/image generation).
         */
        const val NOTIFICATION_ID = 4820
        const val ACTION_START = "com.jerry090900.bd.keepalive.START"
        const val ACTION_STOP = "com.jerry090900.bd.keepalive.STOP"
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopImmediately()
            return START_NOT_STICKY
        }
        try {
            startForegroundCompat()
        } catch (_: Throwable) {
            // Denied POST_NOTIFICATIONS or a disallowed start must never crash generation.
            stopImmediately()
        }
        return START_NOT_STICKY
    }

    private fun startForegroundCompat() {
        val manager = getSystemService(NotificationManager::class.java)
        if (Build.VERSION.SDK_INT >= 26) {
            manager.createNotificationChannel(
                NotificationChannel(CHANNEL_ID, "Long generations", NotificationManager.IMPORTANCE_LOW),
            )
        }
        val stopIntent = PendingIntent.getService(
            this,
            0,
            Intent(this, GenerationKeepAliveService::class.java).setAction(ACTION_STOP),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        val builder = if (Build.VERSION.SDK_INT >= 26) {
            Notification.Builder(this, CHANNEL_ID)
        } else {
            Notification.Builder(this)
        }
        val notification: Notification = builder
            .setContentTitle("Finishing your reply")
            .setContentText("BD keeps generating while you are away.")
            .setSmallIcon(android.R.drawable.stat_notify_sync)
            .setOngoing(true)
            .addAction(
                Notification.Action.Builder(
                    Icon.createWithResource(this, android.R.drawable.ic_media_pause),
                    "Stop",
                    stopIntent,
                ).build(),
            )
            .build()
        val type = if (Build.VERSION.SDK_INT >= 34) {
            ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROCESSING
        } else {
            0
        }
        ServiceCompat.startForeground(this, NOTIFICATION_ID, notification, type)
    }

    /** Android gives a timed foreground service a few seconds to stop after this callback. */
    override fun onTimeout(startId: Int, fgsType: Int) {
        stopImmediately()
    }

    private fun stopImmediately() {
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
        stopSelf()
    }
}
