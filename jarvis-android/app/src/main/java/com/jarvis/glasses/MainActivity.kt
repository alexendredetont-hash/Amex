package com.jarvis.glasses

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.widget.Button
import android.widget.CheckBox
import android.widget.EditText
import android.widget.TextView
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import com.meta.wearable.dat.core.Wearables
import com.meta.wearable.dat.core.types.Permission
import com.meta.wearable.dat.core.types.PermissionStatus
import com.meta.wearable.dat.core.types.RegistrationState
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    private lateinit var prefs: Prefs

    private val phonePermissions = buildList {
        add(Manifest.permission.RECORD_AUDIO)
        add(Manifest.permission.BLUETOOTH_CONNECT)
        add(Manifest.permission.READ_CONTACTS)
        add(Manifest.permission.SEND_SMS)
        add(Manifest.permission.CALL_PHONE)
        add(Manifest.permission.ACCESS_FINE_LOCATION)
        add(Manifest.permission.ACCESS_COARSE_LOCATION)
        if (Build.VERSION.SDK_INT >= 33) add(Manifest.permission.POST_NOTIFICATIONS)
    }.toTypedArray()

    private val askPhonePermissions =
        registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { refreshStatus() }

    // Demande la permission caméra des lunettes via l'appli Meta AI.
    private val askGlassesCamera =
        registerForActivityResult(Wearables.RequestPermissionContract()) { result ->
            val ok = result.getOrNull() == PermissionStatus.Granted
            toast(if (ok) "Caméra des lunettes autorisée ✅" else "Caméra refusée")
            refreshStatus()
        }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
        prefs = Prefs(this)

        val apiKey = findViewById<EditText>(R.id.apiKey)
        if (prefs.apiKey.isNotBlank()) apiKey.hint = "Clé enregistrée ✅ (colle une autre clé pour la changer)"
        findViewById<Button>(R.id.saveKey).setOnClickListener {
            val key = apiKey.text.toString().trim()
            if (key.startsWith("sk-ant-")) {
                prefs.apiKey = key
                apiKey.setText("")
                apiKey.hint = "Clé enregistrée ✅"
                toast("Clé enregistrée")
            } else toast("Une clé Claude commence par sk-ant-")
        }

        findViewById<Button>(R.id.register).setOnClickListener {
            if (Wearables.registrationState.value == RegistrationState.REGISTERED) {
                Wearables.startUnregistration(this)
            } else {
                Wearables.startRegistration(this)
            }
        }
        findViewById<Button>(R.id.cameraPerm).setOnClickListener {
            if (Wearables.registrationState.value != RegistrationState.REGISTERED) {
                toast("Connecte d'abord tes lunettes (étape 1)")
            } else askGlassesCamera.launch(Permission.CAMERA)
        }
        findViewById<Button>(R.id.phonePerms).setOnClickListener { askPhonePermissions.launch(phonePermissions) }

        findViewById<CheckBox>(R.id.conversation).apply {
            isChecked = prefs.conversationMode
            setOnCheckedChangeListener { _, v -> prefs.conversationMode = v }
        }
        findViewById<CheckBox>(R.id.glassesMic).apply {
            isChecked = prefs.useGlassesMic
            setOnCheckedChangeListener { _, v -> prefs.useGlassesMic = v }
        }

        findViewById<Button>(R.id.talk).setOnClickListener { talk() }
        findViewById<Button>(R.id.stop).setOnClickListener {
            startService(Intent(this, JarvisService::class.java).setAction(JarvisService.ACTION_STOP))
        }

        val status = findViewById<TextView>(R.id.status)
        val log = findViewById<TextView>(R.id.log)
        val registerButton = findViewById<Button>(R.id.register)
        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.STARTED) {
                launch {
                    combine(JarvisState.status, Wearables.registrationState) { s, r -> s to r }.collect { (s, r) ->
                        val glasses = when (r) {
                            RegistrationState.REGISTERED -> "Lunettes connectées ✅"
                            RegistrationState.REGISTERING -> "Connexion des lunettes…"
                            RegistrationState.UNAVAILABLE -> "Appli Meta AI introuvable ou mode développeur désactivé"
                            else -> "Lunettes non connectées"
                        }
                        registerButton.text = if (r == RegistrationState.REGISTERED)
                            "Déconnecter mes lunettes" else "1. Connecter mes lunettes (Meta AI)"
                        status.text = "$glasses\n$s"
                    }
                }
                launch { JarvisState.log.collect { log.text = it.reversed().joinToString("\n\n") } }
            }
        }

        handleLaunchIntent(intent)
        if (missingPermissions().isEmpty()) {
            // Démarre le service pour que « Hey Meta, ouvre Jarvis » marche téléphone en poche.
            startForegroundService(Intent(this, JarvisService::class.java))
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handleLaunchIntent(intent)
    }

    private fun handleLaunchIntent(intent: Intent?) {
        // Enregistrement lancé depuis l'appli Meta AI.
        intent?.let {
            Wearables.handleIntent(it) { request -> request.continueRegistration(this) }
        }
        if (intent?.action == JarvisService.ACTION_LISTEN) talk()
    }

    private fun talk() {
        val missing = missingPermissions()
        if (Manifest.permission.RECORD_AUDIO in missing) {
            askPhonePermissions.launch(phonePermissions)
            return
        }
        if (prefs.apiKey.isBlank()) toast("Ajoute d'abord ta clé API Claude")
        JarvisService.listen(this)
    }

    private fun missingPermissions() = phonePermissions.filter {
        checkSelfPermission(it) != PackageManager.PERMISSION_GRANTED
    }

    private fun refreshStatus() {
        if (Manifest.permission.RECORD_AUDIO !in missingPermissions()) {
            startForegroundService(Intent(this, JarvisService::class.java))
        }
    }

    private fun toast(msg: String) = Toast.makeText(this, msg, Toast.LENGTH_SHORT).show()
}
