package com.polyforms.shiori.shared.platform

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Matrix
import android.net.Uri
import android.provider.Settings
import androidx.activity.compose.LocalActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageCapture
import androidx.camera.core.ImageCaptureException
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.components.molecules.EmptyState
import com.polyforms.shiori.shared.components.molecules.EmptyStateAction
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.asExecutor
import java.io.ByteArrayOutputStream

/** A JPEG no larger than `maxDimension` on its long side, as the scan sends it. */
fun Bitmap.scaledJpeg(maxDimension: Int = 1000, quality: Int = if (maxDimension > 1000) 85 else 80): ByteArray {
    val scale = minOf(1f, maxDimension.toFloat() / maxOf(width, height))
    val scaled = if (scale < 1f) Bitmap.createScaledBitmap(this, (width * scale).toInt(), (height * scale).toInt(), true) else this
    return ByteArrayOutputStream().use { out ->
        scaled.compress(Bitmap.CompressFormat.JPEG, quality, out)
        out.toByteArray()
    }
}

private fun ImageProxy.uprightBitmap(): Bitmap {
    val bitmap = toBitmap()
    val degrees = imageInfo.rotationDegrees
    if (degrees == 0) return bitmap
    return Bitmap.createBitmap(bitmap, 0, 0, bitmap.width, bitmap.height, Matrix().apply { postRotate(degrees.toFloat()) }, true)
}

/** Whether the camera was refused once and Android will still ask. */
private fun Activity.canShowCameraQuestion(): Boolean =
    ActivityCompat.shouldShowRequestPermissionRationale(this, Manifest.permission.CAMERA)

private fun Activity.openAppSettings() =
    startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", packageName, null)))

/**
 * The back camera's preview filling its frame; each new `captureRequest` takes a photo, handed
 * over as a JPEG. Asks for the camera permission first, and says so when it is refused. Android
 * stops showing its question after two refusals: asking again then opens the app's settings.
 */
@Composable
fun CameraView(captureRequest: Int, modifier: Modifier = Modifier, maxDimension: Int = 1000, onCapture: (ByteArray) -> Unit) {
    val context = LocalContext.current
    val owner = LocalLifecycleOwner.current
    val activity = LocalActivity.current
    fun isAllowed() = ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
    var granted by remember { mutableStateOf(isAllowed()) }
    var refused by remember { mutableStateOf(false) }
    // The reader asked again from the page, and whether Android could still show its question then.
    var couldAskAgain by remember { mutableStateOf<Boolean?>(null) }
    val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) {
        granted = it
        refused = !it
        if (!it && couldAskAgain == false && activity?.canShowCameraQuestion() == false) activity.openAppSettings()
        couldAskAgain = null
    }
    // Back from the settings, where the camera may have been allowed.
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { if (!granted) granted = isAllowed() }
    LaunchedEffect(Unit) { if (!granted) ask.launch(Manifest.permission.CAMERA) }
    if (!granted) {
        Box(modifier.fillMaxSize().background(Color.Black), contentAlignment = Alignment.Center) {
            if (refused) {
                EmptyState(
                    "camera",
                    L("Caméra indisponible"),
                    L("Autorisez l'accès à la caméra dans les réglages pour scanner une couverture."),
                    primary = EmptyStateAction(L("Autoriser"), "camera") {
                        couldAskAgain = activity?.canShowCameraQuestion()
                        ask.launch(Manifest.permission.CAMERA)
                    },
                )
            }
        }
        return
    }
    val capture = remember { ImageCapture.Builder().setCaptureMode(ImageCapture.CAPTURE_MODE_MINIMIZE_LATENCY).build() }
    val preview = remember { Preview.Builder().build() }
    val view = remember { PreviewView(context).apply { scaleType = PreviewView.ScaleType.FILL_CENTER } }
    val latestOnCapture by rememberUpdatedState(onCapture)
    val captureExecutor = remember { Dispatchers.Default.asExecutor() }
    DisposableEffect(owner) {
        val future = ProcessCameraProvider.getInstance(context)
        future.addListener({
            val provider = future.get()
            provider.unbindAll()
            preview.surfaceProvider = view.surfaceProvider
            provider.bindToLifecycle(owner, CameraSelector.DEFAULT_BACK_CAMERA, preview, capture)
        }, ContextCompat.getMainExecutor(context))
        onDispose { runCatching { future.get().unbindAll() } }
    }
    LaunchedEffect(captureRequest) {
        if (captureRequest == 0) return@LaunchedEffect
        // Rotate, scale and JPEG-encode off the main thread so the shutter does not freeze the preview.
        capture.takePicture(captureExecutor, object : ImageCapture.OnImageCapturedCallback() {
            override fun onCaptureSuccess(image: ImageProxy) {
                val bitmap = image.uprightBitmap()
                image.close()
                val jpeg = bitmap.scaledJpeg(maxDimension)
                ContextCompat.getMainExecutor(context).execute { latestOnCapture(jpeg) }
            }

            override fun onError(exception: ImageCaptureException) {
                com.polyforms.shiori.shared.reportError(exception)
            }
        })
    }
    AndroidView({ view }, modifier.fillMaxSize())
}
