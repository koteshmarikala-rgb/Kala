package com.koteshmarikala.video

import android.content.Context
import android.media.MediaCodecInfo
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.util.Log
import androidx.annotation.OptIn
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.Presentation
import androidx.media3.transformer.Composition
import androidx.media3.transformer.DefaultEncoderFactory
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.EditedMediaItemSequence
import androidx.media3.transformer.Effects
import androidx.media3.transformer.ExportException
import androidx.media3.transformer.ExportResult
import androidx.media3.transformer.ProgressHolder
import androidx.media3.transformer.Transformer
import androidx.media3.transformer.VideoEncoderSettings
import java.io.File
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

private const val SOUND = 128_000L

/** How large the picture is at each try, and how the phone should keep to the size. */
private val TRIES = listOf(1.0 to MediaCodecInfo.EncoderCapabilities.BITRATE_MODE_VBR, 0.75 to MediaCodecInfo.EncoderCapabilities.BITRATE_MODE_CBR, 0.5 to MediaCodecInfo.EncoderCapabilities.BITRATE_MODE_CBR, 0.35 to MediaCodecInfo.EncoderCapabilities.BITRATE_MODE_CBR)

/** Phones differ in what their own video parts can do. After a failure the next of these is used: how HDR is turned into ordinary colours, and whether the phone is told how to keep to the size. */
@OptIn(UnstableApi::class)
private val WAYS = listOf(
  Composition.HDR_MODE_TONE_MAP_HDR_TO_SDR_USING_OPEN_GL to true,
  Composition.HDR_MODE_TONE_MAP_HDR_TO_SDR_USING_OPEN_GL to false,
  Composition.HDR_MODE_TONE_MAP_HDR_TO_SDR_USING_MEDIACODEC to false,
  Composition.HDR_MODE_EXPERIMENTAL_FORCE_INTERPRET_HDR_AS_SDR to false
)

/**
 * Phones often go over the rate that's asked for, so each try asks for less, by as much as the one before was over: that's `share`.
 * Makes an MP4 of at most `targetBytes`, no side longer than `longest`. Call it away from the main thread. One of `done` and `failed` is called, on the main thread.
 */
@OptIn(UnstableApi::class)
fun shrink(context: Context, uri: Uri, targetBytes: Long, longest: Int, progress: (Double) -> Unit, done: (File) -> Unit, failed: (Exception) -> Unit, turn: Int = 0, share: Double = 1.0, way: Int = 0) {
  val (size, mode) = TRIES[turn]
  val (hdr, tellMode) = WAYS[way]
  val main = Handler(Looper.getMainLooper())
  val about = MediaMetadataRetriever()
  val width: Int
  val height: Int
  val bitrate: Int
  try {
    about.setDataSource(context, uri)
    fun number(key: Int) = about.extractMetadata(key)?.toLongOrNull() ?: 0L
    val w = number(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)
    val h = number(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)
    if (w == 0L || h == 0L) throw IllegalArgumentException("no picture")
    val turned = number(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION) % 180 != 0L
    val k = min(1.0, longest.toDouble() / max(w, h)) * size
    fun even(n: Long) = max(2, (n * k / 2).roundToInt() * 2)
    width = even(if (turned) h else w)
    height = even(if (turned) w else h)
    val seconds = max(1.0, number(MediaMetadataRetriever.METADATA_KEY_DURATION) / 1000.0)
    bitrate = (min(2_500_000.0, targetBytes * 8 * 0.85 / seconds - SOUND) * share).roundToInt().coerceAtLeast(150_000)
  } catch (e: Exception) {
    main.post { failed(e) }
    return
  } finally {
    about.release()
  }

  // Both are false when there's nothing left to try.
  fun smaller(bytes: Long): Boolean {
    Log.i("KalaVideo", "Try ${turn + 1}, $width x $height at $bitrate: $bytes bytes, more than $targetBytes")
    if (turn == TRIES.lastIndex) return false
    Thread { shrink(context, uri, targetBytes, longest, progress, done, failed, turn + 1, share * 0.85 * targetBytes / bytes, way) }.start()
    return true
  }
  fun another(why: Exception): Boolean {
    Log.w("KalaVideo", "Way ${way + 1}, $width x $height at $bitrate didn't work", why)
    if (way == WAYS.lastIndex) return false
    Thread { shrink(context, uri, targetBytes, longest, progress, done, failed, turn, share, way + 1) }.start()
    return true
  }

  val out = File.createTempFile("kala", ".mp4", context.cacheDir)
  main.post {
    var going = true
    val transformer = Transformer.Builder(context)
      .setVideoMimeType(MimeTypes.VIDEO_H264)
      .setAudioMimeType(MimeTypes.AUDIO_AAC)
      .setEncoderFactory(DefaultEncoderFactory.Builder(context).setRequestedVideoEncoderSettings(VideoEncoderSettings.Builder().setBitrate(bitrate).apply { if (tellMode) setBitrateMode(mode) }.build()).build())
      .addListener(object : Transformer.Listener {
        override fun onCompleted(composition: Composition, exportResult: ExportResult) {
          going = false
          if (out.length() > targetBytes && smaller(out.length())) out.delete() else done(out)
        }
        override fun onError(composition: Composition, exportResult: ExportResult, exportException: ExportException) {
          going = false
          out.delete()
          if (!another(exportException)) failed(exportException)
        }
      })
      .build()
    val item = EditedMediaItem.Builder(MediaItem.fromUri(uri))
      .setEffects(Effects(emptyList(), listOf(Presentation.createForWidthAndHeight(width, height, Presentation.LAYOUT_SCALE_TO_FIT))))
      .build()
    try {
      // Phones film in HDR, which many other phones show washed out.
      transformer.start(Composition.Builder(EditedMediaItemSequence.Builder(item).build()).setHdrMode(hdr).build(), out.path)
    } catch (e: Exception) {
      out.delete()
      if (!another(e)) failed(e)
      return@post
    }
    val holder = ProgressHolder()
    main.postDelayed(object : Runnable {
      override fun run() {
        if (!going) return
        if (transformer.getProgress(holder) == Transformer.PROGRESS_STATE_AVAILABLE) progress(holder.progress / 100.0)
        main.postDelayed(this, 400)
      }
    }, 400)
  }
}
