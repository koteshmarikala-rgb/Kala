package com.koteshmarikala.video

import android.net.Uri
import androidx.annotation.OptIn
import androidx.media3.common.util.UnstableApi
import androidx.media3.transformer.ExportException
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

@OptIn(UnstableApi::class)
class KalaVideoModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("KalaVideo")
    Events("progress")
    AsyncFunction("shrink") { uri: String, targetBytes: Double, longest: Int, promise: Promise ->
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      shrink(
        context, Uri.parse(uri), targetBytes.toLong(), longest,
        progress = { sendEvent("progress", mapOf("part" to it)) },
        done = { promise.resolve(Uri.fromFile(it).toString()) },
        failed = { promise.reject("ERR_SHRINK", if (it is ExportException) "${it.errorCodeName}, ${it.cause}" else it.toString(), it) }
      )
    }
  }
}
