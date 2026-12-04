// NEURAVID — IRIS ULTRA n° 17 : une vidéo qui attend plus de 10 s repart en qualité plus légère (2 fois) ;
// ensuite, la page reprend la main avec son propre lecteur (jamais un écran figé).
package com.neuravid.iris

import android.os.Handler
import android.os.Looper
import androidx.media3.common.Player

class IrisRecovery(private val player: Player, private val echec: () -> Unit) : Player.Listener {
    private val handler = Handler(Looper.getMainLooper())
    private var essais = 0
    private val garde = Runnable {
        if (player.playbackState == Player.STATE_BUFFERING && player.playWhenReady) {
            if (essais++ < 2) {
                applyNetworkPolicy(player, false, 500_000)
                player.prepare()
                armer()
            } else {
                player.pause()
                echec()
            }
        }
    }

    private fun armer() {
        handler.removeCallbacks(garde)
        handler.postDelayed(garde, 10000)
    }

    override fun onPlaybackStateChanged(playbackState: Int) {
        handler.removeCallbacks(garde)
        if (playbackState == Player.STATE_BUFFERING) armer()
    }

    fun reset() { essais = 0; handler.removeCallbacks(garde) }
    fun close() { handler.removeCallbacks(garde) }
}
