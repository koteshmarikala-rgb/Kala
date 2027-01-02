package com.koteshmarikala.video

import android.media.MediaMetadataRetriever
import android.net.Uri
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import java.io.File
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class ShrinkTest {
  private val tools = InstrumentationRegistry.getInstrumentation()

  private fun shrunk(asset: String, target: Long): File {
    val context = tools.targetContext
    val original = File(context.cacheDir, asset)
    tools.context.assets.open(asset).use { from -> original.outputStream().use { from.copyTo(it) } }
    val wait = CountDownLatch(1)
    var out: File? = null
    var error: Exception? = null
    shrink(context, Uri.fromFile(original), target, 1280, {}, { out = it; wait.countDown() }, { error = it; wait.countDown() })
    assertTrue("It took too long", wait.await(120, TimeUnit.SECONDS))
    assertNull("It failed: $error", error)
    assertTrue("${original.length()} became ${out!!.length()}", out!!.length() in 1..target)
    return out!!
  }

  private fun about(f: File, key: Int): String? {
    val r = MediaMetadataRetriever()
    try { r.setDataSource(f.path); return r.extractMetadata(key) } finally { r.release() }
  }

  @Test
  fun makesALargeVideoSmallerAndKeepsItsSound() {
    val f = shrunk("large.mp4", 900_000)
    val sides = listOf(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH, MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT).map { about(f, it)!!.toInt() }
    assertTrue("$sides", sides.max() in 320..1280)
    assertEquals(16.0 / 9, sides.max().toDouble() / sides.min(), 0.02)
    assertEquals("yes", about(f, MediaMetadataRetriever.METADATA_KEY_HAS_AUDIO))
  }

  @Test
  fun worksWithoutSound() {
    assertEquals("yes", about(shrunk("silent.mp4", 500_000), MediaMetadataRetriever.METADATA_KEY_HAS_VIDEO))
  }
}
