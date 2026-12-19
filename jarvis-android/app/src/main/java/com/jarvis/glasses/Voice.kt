package com.jarvis.glasses

import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.media.ToneGenerator
import android.os.Build
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import java.util.Locale
import java.util.UUID
import kotlin.coroutines.resume

/**
 * La voix de Jarvis.
 *
 * Les Ray-Ban Meta se connectent au téléphone comme un casque Bluetooth :
 *  - le son (A2DP) part tout seul dans les haut-parleurs des branches ;
 *  - pour le micro, on bascule sur la liaison « appel » (SCO) pendant l'écoute.
 */
class Voice(private val context: Context) {
    private val audio = context.getSystemService(AudioManager::class.java)
    private val ttsReady = CompletableDeferred<Boolean>()
    private val tts: TextToSpeech = TextToSpeech(context) { status ->
        ttsReady.complete(status == TextToSpeech.SUCCESS)
    }

    init {
        tts.setAudioAttributes(
            AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ASSISTANT)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                .build()
        )
    }

    /** Branche (ou débranche) le micro des lunettes. */
    @Suppress("DEPRECATION")
    fun routeMicToGlasses(enable: Boolean) {
        if (Build.VERSION.SDK_INT >= 31) {
            if (enable) {
                audio.availableCommunicationDevices
                    .firstOrNull { it.type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO }
                    ?.let { audio.setCommunicationDevice(it) }
            } else {
                audio.clearCommunicationDevice()
            }
        } else {
            if (enable) {
                audio.mode = AudioManager.MODE_IN_COMMUNICATION
                audio.startBluetoothSco()
                audio.isBluetoothScoOn = true
            } else {
                audio.isBluetoothScoOn = false
                audio.stopBluetoothSco()
                audio.mode = AudioManager.MODE_NORMAL
            }
        }
    }

    /** Petit bip pour dire « je t'écoute ». */
    fun beep() {
        runCatching {
            val tone = ToneGenerator(AudioManager.STREAM_MUSIC, 70)
            tone.startTone(ToneGenerator.TONE_PROP_BEEP, 150)
        }
    }

    /** Écoute une phrase et la renvoie en texte (null si rien entendu). */
    suspend fun listen(useGlassesMic: Boolean): String? = withContext(Dispatchers.Main) {
        if (!SpeechRecognizer.isRecognitionAvailable(context)) {
            JarvisState.log("⚠️ Aucun service de reconnaissance vocale sur ce téléphone (installe/active Google).")
            return@withContext null
        }
        if (useGlassesMic) {
            routeMicToGlasses(true)
            delay(700) // laisse le temps à la liaison Bluetooth de s'ouvrir
        }
        beep()
        try {
            withTimeoutOrNull(30_000) { recognizeOnce() }
        } finally {
            if (useGlassesMic) routeMicToGlasses(false)
        }
    }

    private suspend fun recognizeOnce(): String? = suspendCancellableCoroutine { cont ->
        val recognizer = SpeechRecognizer.createSpeechRecognizer(context)
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.getDefault().toLanguageTag())
            putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
            putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1500L)
        }
        recognizer.setRecognitionListener(object : RecognitionListener {
            override fun onResults(results: Bundle) {
                val text = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()
                recognizer.destroy()
                if (cont.isActive) cont.resume(text?.takeIf { it.isNotBlank() })
            }

            override fun onError(error: Int) {
                recognizer.destroy()
                if (cont.isActive) cont.resume(null)
            }

            override fun onReadyForSpeech(params: Bundle?) = JarvisState.status("🎙️ J'écoute…")
            override fun onBeginningOfSpeech() {}
            override fun onRmsChanged(rmsdB: Float) {}
            override fun onBufferReceived(buffer: ByteArray?) {}
            override fun onEndOfSpeech() = JarvisState.status("🧠 Je réfléchis…")
            override fun onPartialResults(partialResults: Bundle?) {}
            override fun onEvent(eventType: Int, params: Bundle?) {}
        })
        cont.invokeOnCancellation { runCatching { recognizer.destroy() } }
        recognizer.startListening(intent)
    }

    /** Dit le texte dans les lunettes et attend la fin. */
    suspend fun speak(text: String) {
        if (!ttsReady.await()) {
            JarvisState.log("⚠️ Synthèse vocale indisponible")
            return
        }
        withContext(Dispatchers.Main) {
            tts.language = Locale.getDefault()
            suspendCancellableCoroutine { cont ->
                val id = UUID.randomUUID().toString()
                tts.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                    override fun onStart(utteranceId: String?) {}
                    override fun onDone(utteranceId: String?) {
                        if (utteranceId == id && cont.isActive) cont.resume(Unit)
                    }

                    @Deprecated("Deprecated in Java")
                    override fun onError(utteranceId: String?) {
                        if (utteranceId == id && cont.isActive) cont.resume(Unit)
                    }
                })
                cont.invokeOnCancellation { tts.stop() }
                tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, id)
            }
        }
    }

    fun stopSpeaking() = tts.stop()

    fun shutdown() {
        tts.stop()
        tts.shutdown()
        routeMicToGlasses(false)
    }
}
