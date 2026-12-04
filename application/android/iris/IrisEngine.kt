// NEURAVID — IRIS ULTRA n° 1 (4 déc. 2026) : le moteur de lecture natif (Media3 / ExoPlayer).
// Un seul lecteur pour toute l'application (n° 3) ; la page d'Iris reste l'interface, la vidéo est peinte dessous.
@file:Suppress("unused")
package com.neuravid.iris

import android.content.Context
import androidx.annotation.OptIn
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DataSource
import androidx.media3.exoplayer.DefaultLoadControl
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory

@OptIn(UnstableApi::class)
class IrisEngine(context: Context, source: DataSource.Factory, lite: Boolean) {
    // Démarrer vite (750 ms d'avance suffisent), garder peu d'avance sur un téléphone qui peine (n° 15)
    val player: ExoPlayer = ExoPlayer.Builder(context.applicationContext)
        .setMediaSourceFactory(DefaultMediaSourceFactory(source))
        .setLoadControl(
            DefaultLoadControl.Builder()
                .setBufferDurationsMs(5000, if (lite) 12000 else 20000, 750, 1500)
                .build()
        )
        .build()

    init {
        player.setAudioAttributes(
            AudioAttributes.Builder().setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_MOVIE).build(),
            true
        )
        player.setHandleAudioBecomingNoisy(true)
    }

    fun play(url: String, id: String, debutMs: Long) {
        player.setMediaItem(MediaItem.Builder().setUri(url).setMediaId(id).build(), debutMs.coerceAtLeast(0L))
        player.prepare()
        player.playWhenReady = true
    }

    fun pause() { player.pause() }
    fun close() { player.release() }
}
