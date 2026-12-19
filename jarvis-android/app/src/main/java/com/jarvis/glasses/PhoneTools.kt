package com.jarvis.glasses

import android.Manifest
import android.annotation.SuppressLint
import android.app.SearchManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.location.Geocoder
import android.location.Location
import android.location.LocationManager
import android.net.Uri
import android.os.BatteryManager
import android.os.Build
import android.provider.AlarmClock
import android.provider.ContactsContract
import android.provider.MediaStore
import android.telephony.SmsManager
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import org.json.JSONArray
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.coroutines.resume

/** Les mains de Jarvis : tout ce qu'il peut faire sur le téléphone. */
class PhoneTools(private val context: Context) {

    private fun has(permission: String) =
        context.checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED

    private fun launch(intent: Intent) {
        context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }

    fun setTimer(seconds: Int, label: String): String {
        launch(Intent(AlarmClock.ACTION_SET_TIMER).apply {
            putExtra(AlarmClock.EXTRA_LENGTH, seconds)
            putExtra(AlarmClock.EXTRA_MESSAGE, label)
            putExtra(AlarmClock.EXTRA_SKIP_UI, true)
        })
        return "Minuteur de $seconds s lancé ($label)."
    }

    fun setAlarm(hour: Int, minute: Int, label: String): String {
        launch(Intent(AlarmClock.ACTION_SET_ALARM).apply {
            putExtra(AlarmClock.EXTRA_HOUR, hour)
            putExtra(AlarmClock.EXTRA_MINUTES, minute)
            putExtra(AlarmClock.EXTRA_MESSAGE, label)
            putExtra(AlarmClock.EXTRA_SKIP_UI, true)
        })
        return "Alarme réglée à %02d:%02d (%s).".format(hour, minute, label)
    }

    /** Trouve un numéro à partir d'un nom de contact (ou renvoie le numéro tel quel). */
    fun findNumber(contact: String): Pair<String, String>? {
        if (contact.any { it.isDigit() } && contact.count { it.isDigit() } >= 6) return contact to contact
        if (!has(Manifest.permission.READ_CONTACTS)) return null
        val uri = Uri.withAppendedPath(
            ContactsContract.CommonDataKinds.Phone.CONTENT_FILTER_URI, Uri.encode(contact)
        )
        context.contentResolver.query(
            uri,
            arrayOf(
                ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
                ContactsContract.CommonDataKinds.Phone.NUMBER,
            ),
            null, null, null
        )?.use { c ->
            if (c.moveToFirst()) return c.getString(0) to c.getString(1)
        }
        return null
    }

    fun sendSms(contact: String, message: String): String {
        if (!has(Manifest.permission.SEND_SMS)) return "Permission SMS manquante."
        val (name, number) = findNumber(contact) ?: return "Contact « $contact » introuvable."
        val sms = if (Build.VERSION.SDK_INT >= 31) context.getSystemService(SmsManager::class.java)
        else @Suppress("DEPRECATION") SmsManager.getDefault()
        sms.sendMultipartTextMessage(number, null, sms.divideMessage(message), null, null)
        return "SMS envoyé à $name."
    }

    fun call(contact: String): String {
        if (!has(Manifest.permission.CALL_PHONE)) return "Permission d'appel manquante."
        val (name, number) = findNumber(contact) ?: return "Contact « $contact » introuvable."
        launch(Intent(Intent.ACTION_CALL, Uri.parse("tel:" + Uri.encode(number))))
        return "Appel de $name en cours."
    }

    fun navigate(destination: String, mode: String): String {
        val m = when (mode) {
            "walking" -> "w"; "bicycling" -> "b"; "transit" -> "r"; else -> "d"
        }
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse("google.navigation:q=${Uri.encode(destination)}&mode=$m"))
            .setPackage("com.google.android.apps.maps")
        return try {
            launch(intent)
            "Navigation vers $destination lancée dans Google Maps (les instructions vocales sortent dans les lunettes)."
        } catch (e: Exception) {
            launch(Intent(Intent.ACTION_VIEW, Uri.parse("geo:0,0?q=${Uri.encode(destination)}")))
            "Carte ouverte pour $destination."
        }
    }

    fun playMusic(query: String): String {
        return try {
            launch(Intent(MediaStore.INTENT_ACTION_MEDIA_PLAY_FROM_SEARCH).apply {
                putExtra(MediaStore.EXTRA_MEDIA_FOCUS, "vnd.android.cursor.item/*")
                putExtra(SearchManager.QUERY, query)
            })
            "Lecture de « $query » demandée."
        } catch (e: Exception) {
            "Aucune appli de musique ne répond (installe Spotify ou YouTube Music)."
        }
    }

    @SuppressLint("MissingPermission")
    suspend fun location(): String = withContext(Dispatchers.IO) {
        if (!has(Manifest.permission.ACCESS_COARSE_LOCATION)) return@withContext "Permission de position manquante."
        val lm = context.getSystemService(LocationManager::class.java)
        var loc: Location? = null
        if (Build.VERSION.SDK_INT >= 30) {
            val provider = if (lm.isProviderEnabled(LocationManager.GPS_PROVIDER) && has(Manifest.permission.ACCESS_FINE_LOCATION))
                LocationManager.GPS_PROVIDER else LocationManager.NETWORK_PROVIDER
            loc = withTimeoutOrNull(8_000) {
                suspendCancellableCoroutine { cont ->
                    lm.getCurrentLocation(provider, null, context.mainExecutor) { cont.resume(it) }
                }
            }
        }
        if (loc == null) {
            loc = lm.getProviders(true).mapNotNull { lm.getLastKnownLocation(it) }.maxByOrNull { it.time }
        }
        val l = loc ?: return@withContext "Position introuvable (active la localisation)."
        val address = runCatching {
            @Suppress("DEPRECATION")
            Geocoder(context, Locale.getDefault()).getFromLocation(l.latitude, l.longitude, 1)
                ?.firstOrNull()?.getAddressLine(0)
        }.getOrNull()
        "Latitude ${l.latitude}, longitude ${l.longitude}" + (address?.let { ". Adresse : $it" } ?: "")
    }

    fun phoneStatus(): String {
        val bm = context.getSystemService(BatteryManager::class.java)
        val battery = bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)
        val now = SimpleDateFormat("EEEE d MMMM yyyy, HH:mm", Locale.getDefault()).format(Date())
        return "Nous sommes le $now. Batterie du téléphone : $battery %."
    }
}

/** La mémoire de Jarvis : souvenirs (injectés dans chaque conversation) et notes. */
class Memory(context: Context) {
    private val factsFile = File(context.filesDir, "memories.json")
    private val notesFile = File(context.filesDir, "notes.json")

    private fun read(f: File): MutableList<String> = runCatching {
        val arr = JSONArray(f.readText())
        MutableList(arr.length()) { arr.getString(it) }
    }.getOrDefault(mutableListOf())

    private fun write(f: File, items: List<String>) = f.writeText(JSONArray(items).toString())

    @Synchronized
    fun facts(): List<String> = read(factsFile)

    @Synchronized
    fun remember(fact: String): String {
        write(factsFile, (read(factsFile) + fact).takeLast(200))
        return "C'est noté, je m'en souviendrai."
    }

    @Synchronized
    fun forget(query: String): String {
        val all = read(factsFile)
        val kept = all.filterNot { it.contains(query, ignoreCase = true) }
        write(factsFile, kept)
        return "${all.size - kept.size} souvenir(s) oublié(s)."
    }

    @Synchronized
    fun addNote(text: String): String {
        val stamp = SimpleDateFormat("dd/MM HH:mm", Locale.getDefault()).format(Date())
        write(notesFile, read(notesFile) + "[$stamp] $text")
        return "Note enregistrée."
    }

    @Synchronized
    fun notes(): String = read(notesFile).takeLast(30).joinToString("\n").ifEmpty { "Aucune note." }

    @Synchronized
    fun clearNotes(): String {
        write(notesFile, emptyList())
        return "Notes effacées."
    }
}
