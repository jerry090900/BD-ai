package com.jerry090900.bd.tts

import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableMap
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.util.Locale

/**
 * Speaks text with Android's own TextToSpeech engine - the read-aloud fallback when no
 * offline voice pack is active. Progress (the character range being spoken) is emitted
 * to JS so the player bar can follow along; pause is stop + resume from the last range,
 * which is what the JS player does.
 */
class BdTtsModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    private var tts: TextToSpeech? = null
    private var ready = false
    private var utterance = 0
    private var pending: PendingSpeak? = null

    private data class PendingSpeak(val text: String, val rate: Float, val promise: Promise)

    override fun getName(): String = "BdTts"

    private fun emit(name: String, payload: WritableMap) {
        if (!reactApplicationContext.hasActiveReactInstance()) return
        reactApplicationContext
            .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit(name, payload)
    }

    private fun doSpeak(text: String, rate: Float) {
        utterance += 1
        tts?.setSpeechRate(rate)
        tts?.speak(text, TextToSpeech.QUEUE_FLUSH, null, "bd-tts-$utterance")
    }

    /** Starts the engine once; the first speak waits for it. */
    private fun startEngine() {
        tts = TextToSpeech(reactApplicationContext) { status ->
            if (status != TextToSpeech.SUCCESS) {
                pending?.promise?.reject("TTS_INIT", "Android text-to-speech is not available")
                pending = null
                return@TextToSpeech
            }
            ready = true
            // Prefer English (US) for highest-quality voices; fall back to default locale.
            tts?.language = Locale.US
            tts?.setSpeechRate(0.95f)
            tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                override fun onStart(utteranceId: String?) {
                    emit("BdTtsStart", Arguments.createMap())
                }

                override fun onDone(utteranceId: String?) {
                    emit("BdTtsDone", Arguments.createMap())
                }

                @Deprecated("Deprecated in Java")
                override fun onError(utteranceId: String?) {
                    emit("BdTtsError", Arguments.createMap())
                }

                override fun onError(utteranceId: String?, errorCode: Int) {
                    emit("BdTtsError", Arguments.createMap())
                }

                // API 26+: the range of the utterance being spoken now, for the progress bar.
                override fun onRangeStart(utteranceId: String?, start: Int, end: Int, frame: Int) {
                    val map = Arguments.createMap()
                    map.putInt("start", start)
                    map.putInt("end", end)
                    emit("BdTtsProgress", map)
                }
            })
            pending?.let { queued ->
                doSpeak(queued.text, queued.rate)
                queued.promise.resolve(true)
            }
            pending = null
        }
    }

    @ReactMethod
    fun speak(text: String, rate: Double, promise: Promise) {
        if (tts == null) startEngine()
        if (ready) {
            doSpeak(text, rate.toFloat())
            promise.resolve(true)
            return
        }
        // The engine is still starting: keep the latest request and run it when it is ready.
        pending?.promise?.reject("TTS_BUSY", "A newer read-aloud request replaced this one")
        pending = PendingSpeak(text, rate.toFloat(), promise)
    }

    @ReactMethod
    fun stop(promise: Promise) {
        pending?.promise?.reject("TTS_STOPPED", "Read aloud stopped")
        pending = null
        tts?.stop()
        promise.resolve(true)
    }

    @ReactMethod
    fun isSpeaking(promise: Promise) {
        promise.resolve(tts?.isSpeaking ?: false)
    }

    override fun invalidate() {
        pending?.promise?.reject("TTS_CLOSED", "The app is closing")
        pending = null
        tts?.shutdown()
        tts = null
        ready = false
        super.invalidate()
    }
}
