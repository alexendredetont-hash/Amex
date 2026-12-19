package com.jarvis.glasses

import android.app.Application
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.util.Log
import com.meta.wearable.dat.core.Wearables
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

class JarvisApp : Application() {
    override fun onCreate() {
        super.onCreate()
        // Une seule initialisation par processus, avant tout autre appel au SDK Meta.
        Wearables.initialize(this).onFailure { error, _ ->
            Log.w("Jarvis", "Wearables.initialize: $error")
        }
        getSystemService(NotificationManager::class.java).createNotificationChannel(
            NotificationChannel(CHANNEL_ID, "Jarvis", NotificationManager.IMPORTANCE_LOW)
        )
    }

    companion object {
        const val CHANNEL_ID = "jarvis"
    }
}

/** État partagé entre le service (qui travaille) et l'écran (qui affiche). */
object JarvisState {
    private val _log = MutableStateFlow<List<String>>(emptyList())
    val log: StateFlow<List<String>> = _log.asStateFlow()

    private val _status = MutableStateFlow("En veille")
    val status: StateFlow<String> = _status.asStateFlow()

    fun log(line: String) {
        Log.i("Jarvis", line)
        _log.update { (it + line).takeLast(60) }
    }

    fun status(s: String) {
        _status.value = s
    }
}

/** Réglages simples, stockés en privé sur le téléphone. */
class Prefs(context: Context) {
    private val sp = context.getSharedPreferences("jarvis", Context.MODE_PRIVATE)

    var apiKey: String
        get() = sp.getString("api_key", "") ?: ""
        set(v) = sp.edit().putString("api_key", v.trim()).apply()

    var conversationMode: Boolean
        get() = sp.getBoolean("conversation", true)
        set(v) = sp.edit().putBoolean("conversation", v).apply()

    var useGlassesMic: Boolean
        get() = sp.getBoolean("glasses_mic", true)
        set(v) = sp.edit().putBoolean("glasses_mic", v).apply()
}
