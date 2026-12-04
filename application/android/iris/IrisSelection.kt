// NEURAVID — IRIS ULTRA n° 3 : un seul décodeur actif, même pendant un défilement rapide.
package com.neuravid.iris

class IrisSelection(private val engine: IrisEngine) {
    var active: String? = null
        private set
    var url: String? = null
        private set

    /** Renvoie false si cette vidéo est déjà celle qui joue (rien n'est recréé). */
    fun select(id: String, url: String, debutMs: Long): Boolean {
        if (active == id && this.url == url) return false
        active = id
        this.url = url
        engine.pause()
        engine.play(url, id, debutMs)
        return true
    }

    fun stop() {
        engine.pause()
        engine.player.clearMediaItems()
        active = null
        url = null
    }
}
