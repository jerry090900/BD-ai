package com.jerry090900.bd.keepalive

import android.app.ForegroundServiceStartNotAllowedException
import android.content.Intent
import android.os.Build
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

/**
 * Starts and stops the optional keep-alive foreground service. Both calls are best effort and
 * always answer: a refused start (background, denied notification permission) resolves false so
 * the generation itself is never interrupted.
 */
class GenerationKeepAliveModule(private val context: ReactApplicationContext) :
    ReactContextBaseJavaModule(context) {

    override fun getName() = "GenerationKeepAlive"

    @ReactMethod
    fun start(promise: Promise) {
        try {
            ContextCompat.startForegroundService(
                context,
                Intent(context, GenerationKeepAliveService::class.java)
                    .setAction(GenerationKeepAliveService.ACTION_START),
            )
            promise.resolve(true)
        } catch (error: RuntimeException) {
            val denied = error is SecurityException ||
                // API 26-30 report a refused start as a plain IllegalStateException.
                error is IllegalStateException ||
                (Build.VERSION.SDK_INT >= 31 && error is ForegroundServiceStartNotAllowedException)
            if (!denied) {
                promise.reject("keepalive_failed", error)
                return
            }
            promise.resolve(false)
        }
    }

    @ReactMethod
    fun stop(promise: Promise) {
        context.stopService(Intent(context, GenerationKeepAliveService::class.java))
        promise.resolve(true)
    }
}
