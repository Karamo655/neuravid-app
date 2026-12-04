// NEURAVID — IRIS ULTRA n° 10 : un cache disque borné (128 Mo), propre à chaque compte, jamais partagé.
// Un autre compte (ou la déconnexion) efface les vidéos gardées pour l'ancien ; les adresses signées ne sont jamais contournées.
package com.neuravid.iris

import android.content.Context
import androidx.annotation.OptIn
import androidx.media3.common.util.UnstableApi
import androidx.media3.database.StandaloneDatabaseProvider
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.datasource.cache.CacheDataSource
import androidx.media3.datasource.cache.LeastRecentlyUsedCacheEvictor
import androidx.media3.datasource.cache.SimpleCache
import java.io.File
import java.security.MessageDigest

@OptIn(UnstableApi::class)
class IrisCache private constructor(context: Context, val cle: String) {
    private val racine = File(context.cacheDir, "iris")
    private val dir = File(racine, cle)
    private val cache = SimpleCache(dir, LeastRecentlyUsedCacheEvictor(PLAFOND), base(context))

    val factory: CacheDataSource.Factory = CacheDataSource.Factory()
        .setCache(cache)
        .setUpstreamDataSourceFactory(
            DefaultHttpDataSource.Factory()
                .setConnectTimeoutMs(8000)
                .setReadTimeoutMs(10000)
                .setAllowCrossProtocolRedirects(false)
                .setUserAgent("NEURAVID-Iris/1")
        )
        .setFlags(CacheDataSource.FLAG_IGNORE_CACHE_ON_ERROR)

    fun octets(): Long = try { cache.cacheSpace } catch (_: Throwable) { 0L }

    fun close() { try { cache.release() } catch (_: Throwable) {} }

    companion object {
        const val PLAFOND = 128L * 1024 * 1024
        private var db: StandaloneDatabaseProvider? = null
        private var courant: IrisCache? = null

        private fun base(context: Context): StandaloneDatabaseProvider =
            db ?: StandaloneDatabaseProvider(context.applicationContext).also { db = it }

        /** Le dossier d'un compte : une empreinte, jamais l'identifiant en clair. */
        fun cleDe(compte: String?): String {
            val c = (compte ?: "").trim()
            if (c.isEmpty()) return "visiteur"
            val h = MessageDigest.getInstance("SHA-256").digest(("nv-iris:" + c).toByteArray())
            return h.take(12).joinToString("") { "%02x".format(it) }
        }

        /** Une seule instance par dossier : un autre compte ferme et efface l'ancien. */
        fun pour(context: Context, compte: String?): IrisCache {
            val cle = cleDe(compte)
            courant?.let { if (it.cle == cle) return it }
            courant?.close()
            courant = null
            effacerSauf(context, cle)
            return IrisCache(context.applicationContext, cle).also { courant = it }
        }

        fun fermer() { courant?.close(); courant = null }

        /** Tout effacer (déconnexion). */
        fun vider(context: Context) { fermer(); effacerSauf(context, null) }

        private fun effacerSauf(context: Context, garder: String?) {
            val r = File(context.cacheDir, "iris")
            r.listFiles()?.forEach { f -> if (f.name != garder) try { f.deleteRecursively() } catch (_: Throwable) {} }
        }
    }
}
