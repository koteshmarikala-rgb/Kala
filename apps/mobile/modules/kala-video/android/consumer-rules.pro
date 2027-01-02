# The app's build renames and removes code it thinks is unused. Media3 finds some of its video parts by name.
-keep class androidx.media3.transformer.** { *; }
-keep class androidx.media3.effect.** { *; }
-keep class androidx.media3.muxer.** { *; }
-keep class androidx.media3.common.** { *; }
