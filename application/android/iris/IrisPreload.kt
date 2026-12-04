// NEURAVID — IRIS ULTRA n° 9 : préparer seulement le début de la vidéo suivante (hors du fil de l'écran, annulable).
// La page choisit quoi préparer (jamais en économie de données ni sur un réseau très faible) ; ici on ne fait qu'exécuter.
package com.neuravid.iris

import android.net.Uri
import androidx.annotation.OptIn
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DataSpec
import androidx.media3.datasource.cache.CacheDataSource
import androidx.media3.datasource.cache.CacheWriter
import java.util.concurrent.Executors
import java.util.concurrent.Future

@OptIn(UnstableApi::class)
class IrisPreload {
    private val executeur = Executors.newSingleThreadExecutor()
    private var tache: Future<*>? = null
    @Volatile private var ecrivain: CacheWriter? = null
    @Volatile private var generation = 0

    data class Morceau(val url: String, val octets: Long)

    fun precharger(factory: CacheDataSource.Factory, morceaux: List<Morceau>) {
        annuler()
        val g = ++generation
        val liste = morceaux.filter { it.url.startsWith("https://") || it.url.startsWith("http://127.0.0.1") }.take(8)
        if (liste.isEmpty()) return
        tache = executeur.submit {
            for (m in liste) {
                if (g != generation) return@submit
                try {
                    val spec = DataSpec.Builder().setUri(Uri.parse(m.url)).apply {
                        if (m.octets > 0) setLength(m.octets.coerceAtMost(LIMITE))
                    }.build()
                    val w = CacheWriter(factory.createDataSource(), spec, null, null)
                    ecrivain = w
                    w.cache()
                } catch (_: Throwable) {
                    // annulé, déjà gardé, ou réseau : la lecture fera sans
                } finally {
                    ecrivain = null
                }
            }
        }
    }

    fun annuler() {
        generation++
        try { ecrivain?.cancel() } catch (_: Throwable) {}
        tache?.cancel(true)
        tache = null
    }

    fun close() { annuler(); executeur.shutdownNow() }

    companion object { const val LIMITE = 1_500_000L }
}
