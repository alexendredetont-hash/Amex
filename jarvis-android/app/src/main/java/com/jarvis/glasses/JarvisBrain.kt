package com.jarvis.glasses

import android.util.Base64
import com.anthropic.client.AnthropicClient
import com.anthropic.client.okhttp.AnthropicOkHttpClient
import com.anthropic.core.JsonValue
import com.anthropic.errors.AnthropicServiceException
import com.anthropic.errors.RateLimitException
import com.anthropic.errors.UnauthorizedException
import com.anthropic.models.beta.AnthropicBeta
import com.anthropic.models.beta.messages.BetaBase64ImageSource
import com.anthropic.models.beta.messages.BetaContentBlockParam
import com.anthropic.models.beta.messages.BetaMessageParam
import com.anthropic.models.beta.messages.BetaOutputConfig
import com.anthropic.models.beta.messages.BetaStopReason
import com.anthropic.models.beta.messages.BetaTool
import com.anthropic.models.beta.messages.BetaToolResultBlockParam
import com.anthropic.models.beta.messages.BetaToolUseBlock
import com.anthropic.models.beta.messages.BetaWebSearchTool20260318
import com.anthropic.models.beta.messages.MessageCreateParams
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Le cerveau de Jarvis : Claude, avec des outils qui s'exécutent sur le téléphone
 * (caméra des lunettes, minuteurs, SMS, appels, GPS, musique, mémoire…)
 * plus la recherche web côté serveur.
 */
class JarvisBrain(
    private val prefs: Prefs,
    private val tools: PhoneTools,
    private val memory: Memory,
    private val camera: GlassesCamera,
) {
    private var client: AnthropicClient? = null
    private var clientKey: String? = null
    private val history = mutableListOf<BetaMessageParam>()
    private var lastActivity = 0L

    private fun client(): AnthropicClient {
        val key = prefs.apiKey
        require(key.isNotBlank()) { "NO_KEY" }
        if (client == null || clientKey != key) {
            client = AnthropicOkHttpClient.builder().apiKey(key).build()
            clientKey = key
        }
        return client!!
    }

    fun forgetConversation() = synchronized(history) { history.clear() }

    /**
     * Envoie ce que tu as dit à Claude, exécute les outils demandés et renvoie la réponse à prononcer.
     * [onProgress] reçoit les petites phrases que Jarvis dit avant d'utiliser un outil (« Je regarde… »).
     */
    suspend fun ask(userText: String, onProgress: suspend (String) -> Unit): String = withContext(Dispatchers.IO) {
        try {
            converse(userText, onProgress)
        } catch (e: IllegalArgumentException) {
            if (e.message == "NO_KEY") "Il me faut une clé API Claude. Ouvre l'appli Jarvis et colle ta clé." else throw e
        } catch (e: UnauthorizedException) {
            "Ta clé API Claude est refusée. Vérifie-la dans l'appli."
        } catch (e: RateLimitException) {
            "Je suis un peu surchargé, réessaie dans quelques secondes."
        } catch (e: AnthropicServiceException) {
            JarvisState.log("Erreur API : ${e.message}")
            "Le serveur de Claude a répondu avec une erreur. Réessaie."
        } catch (e: Exception) {
            JarvisState.log("Erreur : ${e.message}")
            "Je n'arrive pas à joindre mon cerveau. Vérifie la connexion internet."
        }
    }

    private suspend fun converse(userText: String, onProgress: suspend (String) -> Unit): String {
        val client = client()
        val now = System.currentTimeMillis()
        synchronized(history) {
            if (now - lastActivity > 15 * 60_000) history.clear() // nouvelle conversation après 15 min
            lastActivity = now
            val stamp = SimpleDateFormat("EEEE d MMMM yyyy HH:mm", Locale.getDefault()).format(Date())
            history += BetaMessageParam.ofUser("[$stamp] $userText")
        }

        repeat(MAX_STEPS) {
            val params = MessageCreateParams.builder()
                .model(MODEL)
                .maxTokens(16000L)
                .system(systemPrompt())
                // Réponses vocales : effort bas = réponses rapides et concises.
                .outputConfig(BetaOutputConfig.builder().effort(BetaOutputConfig.Effort.LOW).build())
                // Si le modèle refuse, le serveur bascule automatiquement sur un autre modèle.
                .addBeta(AnthropicBeta.SERVER_SIDE_FALLBACK_2026_07_01)
                .fallbacksDefault()
                .apply { TOOLS.forEach { addTool(it) } }
                .addTool(BetaWebSearchTool20260318.builder().maxUses(3L).build())
                .messages(synchronized(history) { history.toList() })
                .build()

            val response = client.beta().messages().create(params)
            synchronized(history) { history += response.toParam() }
            val text = response.content().mapNotNull { it.text().orElse(null)?.text() }
                .joinToString(" ").trim()

            when (response.stopReason().orElse(null)) {
                BetaStopReason.TOOL_USE -> {
                    if (text.isNotEmpty()) onProgress(text)
                    val results = response.content()
                        .mapNotNull { it.toolUse().orElse(null) }
                        .map { runTool(it) }
                    synchronized(history) { history += BetaMessageParam.ofUserOfContentBlockParams(results) }
                }
                BetaStopReason.PAUSE_TURN -> Unit // recherche web longue : on relance pour continuer
                BetaStopReason.REFUSAL -> {
                    forgetConversation()
                    return "Désolé, je ne peux pas t'aider pour ça."
                }
                else -> return text.ifEmpty { "C'est fait." }
            }
        }
        return "J'ai fait plusieurs actions mais je n'ai pas fini. Redemande-moi si besoin."
    }

    private fun systemPrompt(): String {
        val facts = memory.facts()
        val memories = if (facts.isEmpty()) "(rien pour l'instant)" else facts.joinToString("\n") { "- $it" }
        return """
Tu es JARVIS, l'assistant personnel de l'utilisateur, façon Iron Man : efficace, poli, un brin d'humour britannique.
Tu vis dans ses lunettes Ray-Ban Meta : il te parle par le micro des lunettes et tes réponses sont LUES À VOIX HAUTE dans ses oreilles.

Règles de parole :
- Réponds dans la langue de l'utilisateur (français par défaut).
- Sois bref : 1 à 3 phrases, sauf s'il demande des détails. Va droit au but.
- Pas de markdown, pas de listes à puces, pas d'émojis, pas d'URL : uniquement des phrases naturelles à dire.
- Écris les nombres, heures et unités comme on les prononce.
- Chaque message commence par la date et l'heure entre crochets : c'est l'heure actuelle, ne la répète pas sauf si on te la demande.

Tes capacités (utilise les outils, n'invente jamais un résultat) :
- look : prend une photo de ce que l'utilisateur regarde avec la caméra des lunettes. Utilise-le dès qu'il parle de « ça », « ce que je vois », « devant moi », de lire, traduire, identifier, compter, estimer un prix ou des calories, expliquer un objet, une plante, un plat, un monument, une panne, etc.
- web_search : actualités, météo, scores, horaires, prix, toute info récente.
- set_timer, set_alarm, send_sms, call_contact, navigate, play_music, get_location, phone_status.
- remember / forget : mémoire à long terme. Mémorise d'office les infos durables importantes qu'il te donne (prénom, proches, préférences, allergies, où il a garé sa voiture…).
- add_note / read_notes / clear_notes : liste de courses, idées, choses à faire.

Sécurité :
- Avant send_sms ou call_contact, répète le destinataire (et le message) et demande « je confirme ? ». N'appelle l'outil avec confirmed=true qu'après un oui explicite.
- Si une photo contient des visages d'inconnus, ne cherche pas à les identifier.

Ce que tu sais de l'utilisateur :
$memories
        """.trimIndent()
    }

    @Suppress("UNCHECKED_CAST")
    private suspend fun runTool(call: BetaToolUseBlock): BetaContentBlockParam {
        val input = runCatching { call._input().convert(Map::class.java) as Map<String, Any?> }.getOrDefault(emptyMap())
        fun s(k: String) = input[k]?.toString().orEmpty()
        fun i(k: String) = (input[k] as? Number)?.toInt() ?: s(k).toIntOrNull() ?: 0
        fun b(k: String) = input[k] == true || s(k) == "true"
        JarvisState.log("🛠️ ${call.name()} ${if (input.isEmpty()) "" else input}")

        return try {
            when (call.name()) {
                "look" -> {
                    JarvisState.status("📷 Je regarde…")
                    val jpeg = camera.takePhotoJpeg()
                    val b64 = Base64.encodeToString(jpeg, Base64.NO_WRAP)
                    result(call) {
                        contentOfBlocks(
                            listOf(
                                BetaToolResultBlockParam.Content.Block.ofImage(
                                    BetaBase64ImageSource.builder()
                                        .mediaType(BetaBase64ImageSource.MediaType.IMAGE_JPEG)
                                        .data(b64)
                                        .build()
                                ),
                                BetaToolResultBlockParam.Content.Block.ofText(
                                    "Photo prise à l'instant par la caméra des lunettes (point de vue de l'utilisateur)."
                                ),
                            )
                        )
                    }
                }
                "set_timer" -> text(call, tools.setTimer(i("seconds"), s("label").ifEmpty { "Jarvis" }))
                "set_alarm" -> text(call, tools.setAlarm(i("hour"), i("minute"), s("label").ifEmpty { "Jarvis" }))
                "send_sms" -> text(
                    call,
                    if (!b("confirmed")) "Pas encore envoyé : demande d'abord confirmation à l'utilisateur."
                    else tools.sendSms(s("contact"), s("message"))
                )
                "call_contact" -> text(
                    call,
                    if (!b("confirmed")) "Pas encore appelé : demande d'abord confirmation à l'utilisateur."
                    else tools.call(s("contact"))
                )
                "navigate" -> text(call, withContext(Dispatchers.Main) { tools.navigate(s("destination"), s("mode")) })
                "play_music" -> text(call, withContext(Dispatchers.Main) { tools.playMusic(s("query")) })
                "get_location" -> text(call, tools.location())
                "phone_status" -> text(call, tools.phoneStatus())
                "remember" -> text(call, memory.remember(s("fact")))
                "forget" -> text(call, memory.forget(s("query")))
                "add_note" -> text(call, memory.addNote(s("text")))
                "read_notes" -> text(call, memory.notes())
                "clear_notes" -> text(call, memory.clearNotes())
                else -> text(call, "Outil inconnu.", error = true)
            }
        } catch (e: Exception) {
            JarvisState.log("⚠️ ${call.name()} : ${e.message}")
            text(call, "Échec : ${e.message}", error = true)
        }
    }

    private fun text(call: BetaToolUseBlock, content: String, error: Boolean = false) =
        result(call) { content(content).isError(error) }

    private inline fun result(
        call: BetaToolUseBlock,
        fill: BetaToolResultBlockParam.Builder.() -> Unit,
    ): BetaContentBlockParam = BetaContentBlockParam.ofToolResult(
        BetaToolResultBlockParam.builder().toolUseId(call.id()).apply(fill).build()
    )

    companion object {
        const val MODEL = "claude-opus-5-5"
        private const val MAX_STEPS = 8

        private fun prop(type: String, description: String, extra: Map<String, Any> = emptyMap()) =
            mapOf("type" to type, "description" to description) + extra

        private fun tool(
            name: String,
            description: String,
            props: Map<String, Map<String, Any>> = emptyMap(),
            required: List<String> = props.keys.toList(),
        ): BetaTool = BetaTool.builder()
            .name(name)
            .description(description)
            .inputSchema(
                BetaTool.InputSchema.builder()
                    .properties(
                        BetaTool.InputSchema.Properties.builder()
                            .apply { props.forEach { (k, v) -> putAdditionalProperty(k, JsonValue.from(v)) } }
                            .build()
                    )
                    .required(required)
                    .build()
            )
            .build()

        private val TOOLS = listOf(
            tool(
                "look",
                "Take a photo with the camera of the user's Ray-Ban Meta glasses (first-person view) and return it. " +
                    "Use whenever the request depends on what the user is looking at.",
                mapOf("focus" to prop("string", "What to pay attention to in the photo (e.g. 'the text on the sign').")),
                required = emptyList(),
            ),
            tool(
                "set_timer", "Start a countdown timer on the phone.",
                mapOf(
                    "seconds" to prop("integer", "Duration in seconds."),
                    "label" to prop("string", "Short label, e.g. 'pâtes'."),
                ),
            ),
            tool(
                "set_alarm", "Set an alarm on the phone for the next occurrence of the given time.",
                mapOf(
                    "hour" to prop("integer", "Hour 0-23."),
                    "minute" to prop("integer", "Minute 0-59."),
                    "label" to prop("string", "Short label."),
                ),
            ),
            tool(
                "send_sms", "Send a text message to a contact name or phone number.",
                mapOf(
                    "contact" to prop("string", "Contact name as saved in the phone, or a phone number."),
                    "message" to prop("string", "The message text."),
                    "confirmed" to prop("boolean", "true only after the user explicitly confirmed recipient and text."),
                ),
            ),
            tool(
                "call_contact", "Start a phone call (audio goes to the glasses).",
                mapOf(
                    "contact" to prop("string", "Contact name or phone number."),
                    "confirmed" to prop("boolean", "true only after the user explicitly confirmed."),
                ),
            ),
            tool(
                "navigate", "Start turn-by-turn navigation in Google Maps; spoken directions play in the glasses.",
                mapOf(
                    "destination" to prop("string", "Address or place name."),
                    "mode" to prop("string", "Travel mode.", mapOf("enum" to listOf("walking", "driving", "transit", "bicycling"))),
                ),
            ),
            tool(
                "play_music", "Play music, an artist, album, playlist or podcast in the user's music app.",
                mapOf("query" to prop("string", "What to play.")),
            ),
            tool("get_location", "Get the user's current GPS position and street address."),
            tool("phone_status", "Get the phone battery level and the current date and time."),
            tool(
                "remember", "Save a durable fact about the user to long-term memory.",
                mapOf("fact" to prop("string", "The fact, as a short sentence.")),
            ),
            tool(
                "forget", "Delete memories that contain the given words.",
                mapOf("query" to prop("string", "Words to match.")),
            ),
            tool(
                "add_note", "Add an item to the user's notes (shopping list, ideas, to-dos).",
                mapOf("text" to prop("string", "The note.")),
            ),
            tool("read_notes", "Read the user's saved notes."),
            tool("clear_notes", "Delete all of the user's notes (only when explicitly asked)."),
        )
    }
}
