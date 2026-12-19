package com.jarvis.glasses

import android.Manifest
import android.app.Notification
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.os.Build
import androidx.lifecycle.LifecycleService
import androidx.lifecycle.lifecycleScope
import com.meta.wearable.dat.core.Wearables
import com.meta.wearable.dat.core.selectors.AutoDeviceSelector
import com.meta.wearable.dat.core.types.RegistrationState
import com.meta.wearable.dat.core.voiceinvocations.VoiceInvocationsStream
import com.meta.wearable.dat.core.voiceinvocations.startVoiceInvocationsStream
import com.meta.wearable.dat.core.voiceinvocations.types.actions.LaunchApp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * Service de premier plan : Jarvis reste disponible téléphone en poche.
 * Il écoute, demande à Claude, parle, et peut être réveillé par « Hey Meta, ouvre Jarvis ».
 */
class JarvisService : LifecycleService() {
    private lateinit var prefs: Prefs
    private lateinit var voice: Voice
    private lateinit var camera: GlassesCamera
    private lateinit var brain: JarvisBrain
    private var conversation: Job? = null
    private var invocations: VoiceInvocationsStream? = null

    override fun onCreate() {
        super.onCreate()
        prefs = Prefs(this)
        voice = Voice(this)
        camera = GlassesCamera()
        brain = JarvisBrain(prefs, PhoneTools(this), Memory(this), camera)
        goForeground()
        watchVoiceInvocations()
        JarvisState.status(IDLE)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        super.onStartCommand(intent, flags, startId)
        when (intent?.action) {
            ACTION_LISTEN -> startConversation()
            ACTION_STOP -> {
                stopForeground(STOP_FOREGROUND_REMOVE)
                stopSelf()
            }
        }
        return START_STICKY
    }

    private fun startConversation() {
        if (conversation?.isActive == true) {
            // Déjà en cours : on coupe la parole de Jarvis pour réécouter tout de suite.
            voice.stopSpeaking()
            conversation?.cancel()
        }
        conversation = lifecycleScope.launch {
            try {
                do {
                    val heard = voice.listen(prefs.useGlassesMic)
                    if (heard == null) {
                        JarvisState.log("… (rien entendu)")
                        break
                    }
                    JarvisState.log("🗣️ $heard")
                    if (isGoodbye(heard)) {
                        voice.speak("À votre service.")
                        break
                    }
                    JarvisState.status("🧠 Je réfléchis…")
                    val answer = brain.ask(heard) { progress ->
                        JarvisState.log("🤖 $progress")
                        voice.speak(progress)
                    }
                    JarvisState.log("🤖 $answer")
                    JarvisState.status("🔊 Je parle…")
                    voice.speak(answer)
                } while (prefs.conversationMode)
            } finally {
                JarvisState.status(IDLE)
            }
        }
    }

    private fun isGoodbye(text: String): Boolean {
        val t = text.lowercase().trim().trimEnd('.', '!')
        return GOODBYES.any { t == it || t.startsWith("$it jarvis") || t.endsWith(it) && t.length < it.length + 10 }
    }

    /** « Hey Meta, ouvre Jarvis » → l'appli Meta AI réveille Jarvis (SDK Meta, fonction récente). */
    private fun watchVoiceInvocations() {
        lifecycleScope.launch {
            Wearables.registrationState.collect { state ->
                if (state == RegistrationState.REGISTERED && invocations == null) {
                    runCatching {
                        val stream = Wearables.startVoiceInvocationsStream(AutoDeviceSelector(), Dispatchers.IO)
                        invocations = stream
                        launch {
                            stream.invocations.collect { invocation ->
                                if (invocation is LaunchApp) {
                                    invocation.responseHandle.sendSuccess("Jarvis vous écoute")
                                    delay(1200) // laisse Meta AI finir de parler
                                    startConversation()
                                }
                            }
                        }
                        launch { stream.errors.collect { JarvisState.log("Invocation vocale : $it") } }
                    }.onFailure { JarvisState.log("Invocation vocale indisponible : ${it.message}") }
                }
            }
        }
    }

    private fun goForeground() {
        val open = PendingIntent.getActivity(
            this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE
        )
        val talk = PendingIntent.getService(
            this, 1, Intent(this, JarvisService::class.java).setAction(ACTION_LISTEN), PendingIntent.FLAG_IMMUTABLE
        )
        val stop = PendingIntent.getService(
            this, 2, Intent(this, JarvisService::class.java).setAction(ACTION_STOP), PendingIntent.FLAG_IMMUTABLE
        )
        val notification = Notification.Builder(this, JarvisApp.CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_jarvis)
            .setContentTitle("Jarvis est prêt")
            .setContentText("« Hey Meta, ouvre Jarvis » ou touche Parler")
            .setContentIntent(open)
            .setOngoing(true)
            .addAction(Notification.Action.Builder(null, "Parler", talk).build())
            .addAction(Notification.Action.Builder(null, "Arrêter", stop).build())
            .build()

        var types = 0
        if (granted(Manifest.permission.RECORD_AUDIO)) types = types or ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
        if (granted(Manifest.permission.BLUETOOTH_CONNECT)) types = types or ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE
        if (Build.VERSION.SDK_INT >= 29 && types != 0) startForeground(NOTIF_ID, notification, types)
        else startForeground(NOTIF_ID, notification)
    }

    private fun granted(p: String) = checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED

    override fun onDestroy() {
        conversation?.cancel()
        runCatching { invocations?.close() }
        camera.reset()
        voice.shutdown()
        JarvisState.status("Arrêté")
        super.onDestroy()
    }

    companion object {
        const val ACTION_LISTEN = "com.jarvis.glasses.LISTEN"
        const val ACTION_STOP = "com.jarvis.glasses.STOP"
        private const val NOTIF_ID = 42
        private const val IDLE = "En veille — dis « Hey Meta, ouvre Jarvis » ou touche PARLER"
        private val GOODBYES = listOf(
            "merci", "merci jarvis", "c'est tout", "c'est bon", "stop", "au revoir", "à plus", "bye", "thanks", "that's all",
        )

        fun listen(context: Context) {
            context.startForegroundService(Intent(context, JarvisService::class.java).setAction(ACTION_LISTEN))
        }
    }
}
