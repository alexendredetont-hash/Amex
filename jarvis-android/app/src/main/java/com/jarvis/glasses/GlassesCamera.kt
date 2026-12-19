package com.jarvis.glasses

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import com.meta.wearable.dat.camera.Camera
import com.meta.wearable.dat.camera.addCamera
import com.meta.wearable.dat.camera.types.PhotoData
import com.meta.wearable.dat.camera.types.StreamConfiguration
import com.meta.wearable.dat.camera.types.StreamState
import com.meta.wearable.dat.camera.types.VideoQuality
import com.meta.wearable.dat.core.Wearables
import com.meta.wearable.dat.core.selectors.AutoDeviceSelector
import com.meta.wearable.dat.core.session.DeviceSession
import com.meta.wearable.dat.core.session.DeviceSessionState
import com.meta.wearable.dat.core.types.Permission
import com.meta.wearable.dat.core.types.PermissionStatus
import com.meta.wearable.dat.core.types.RegistrationState
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withTimeout
import java.io.ByteArrayOutputStream

/**
 * Les yeux de Jarvis : prend une photo avec la caméra des lunettes
 * grâce au SDK officiel Meta Wearables Device Access Toolkit.
 */
class GlassesCamera {
    private val lock = Mutex()
    private var session: DeviceSession? = null
    private var camera: Camera? = null

    class CameraUnavailable(message: String) : Exception(message)

    /** Renvoie une photo JPEG (≤ 1280 px) de ce que tu regardes. */
    suspend fun takePhotoJpeg(): ByteArray = lock.withLock {
        checkReady()
        try {
            captureOnce()
        } catch (first: Exception) {
            // Une session arrêtée ne peut pas redémarrer : on repart de zéro une fois.
            reset()
            captureOnce()
        }
    }

    private suspend fun checkReady() {
        if (Wearables.registrationState.value != RegistrationState.REGISTERED) {
            throw CameraUnavailable(
                "Les lunettes ne sont pas encore connectées à Jarvis : ouvre l'appli et touche « Connecter mes lunettes »."
            )
        }
        val status = Wearables.checkPermissionStatus(Permission.CAMERA).getOrNull()
        if (status != PermissionStatus.Granted) {
            throw CameraUnavailable(
                "La caméra des lunettes n'est pas autorisée : ouvre l'appli et touche « Autoriser la caméra des lunettes »."
            )
        }
    }

    private suspend fun captureOnce(): ByteArray {
        val cam = ensureCamera()
        val stream = cam.stream
        if (stream.state.value != StreamState.STREAMING) {
            stream.start().getOrThrow()
            withTimeout(15_000) { stream.state.first { it == StreamState.STREAMING } }
        }
        try {
            val photo = stream.capturePhoto().getOrThrow()
            val bitmap = when (photo) {
                is PhotoData.Bitmap -> photo.bitmap
                is PhotoData.HEIC -> {
                    val buf = photo.data.duplicate()
                    val bytes = ByteArray(buf.remaining()).also { buf.get(it) }
                    BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
                        ?: throw CameraUnavailable("Photo illisible")
                }
                else -> throw CameraUnavailable("Format de photo inconnu")
            }
            return bitmap.toJpeg(maxSide = 1280)
        } finally {
            // On coupe le flux vidéo entre deux photos pour économiser la batterie des lunettes.
            runCatching { stream.stop() }
        }
    }

    private suspend fun ensureCamera(): Camera {
        camera?.let { return it }
        val s = session?.takeIf { it.state.value != DeviceSessionState.STOPPED }
            ?: Wearables.createSession(AutoDeviceSelector()).getOrThrow().also {
                session = it
                it.start()
            }
        withTimeout(20_000) { s.state.first { it == DeviceSessionState.STARTED } }
        val config = StreamConfiguration(videoQuality = VideoQuality.MEDIUM, frameRate = 15)
        return s.addCamera(config).getOrThrow().also { camera = it }
    }

    fun reset() {
        runCatching { camera?.close() }
        runCatching { session?.stop() }
        camera = null
        session = null
    }
}

fun Bitmap.toJpeg(maxSide: Int, quality: Int = 85): ByteArray {
    val scale = maxSide.toFloat() / maxOf(width, height)
    val scaled = if (scale < 1f) {
        Bitmap.createScaledBitmap(this, (width * scale).toInt(), (height * scale).toInt(), true)
    } else this
    return ByteArrayOutputStream().use { out ->
        scaled.compress(Bitmap.CompressFormat.JPEG, quality, out)
        out.toByteArray()
    }
}
