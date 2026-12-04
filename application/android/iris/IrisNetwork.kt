// NEURAVID — IRIS ULTRA n° 12 : la qualité baisse avant que la vidéo ne bloque ; « économie de données » plafonne le débit.
package com.neuravid.iris

import androidx.media3.common.Player

fun applyNetworkPolicy(player: Player, dataSaver: Boolean, plafond: Int? = null) {
    val max = when {
        plafond != null -> plafond
        dataSaver -> 600_000
        else -> Int.MAX_VALUE
    }
    player.trackSelectionParameters = player.trackSelectionParameters.buildUpon().setMaxVideoBitrate(max).build()
}
