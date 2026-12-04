// NEURAVID — IRIS ULTRA n° 2 et 4 (4 déc. 2026) : le pont entre la page d'Iris et le lecteur natif.
//
// La vidéo est peinte par Flutter (une « texture ») SOUS la page, qui devient transparente à cet endroit : la page garde
// toute l'interface d'Iris (boutons, commentaires, défis…), le téléphone décode la vidéo. Un seul lecteur (n° 3), un cache
// par compte (n° 10), le début de la suivante préparé (n° 9), la qualité adaptée au réseau (n° 12), une reprise après
// blocage (n° 17), un mode léger (n° 15). Tout est éteint tant que la page ne le demande pas (l'interrupteur est sur le site).
//
// Canal « neuravid/iris » : la page → Dart → ici (méthodes), ici → Dart → la page (« e », les événements de lecture).
package com.neuravid.iris

import android.app.Activity
import android.os.Handler
import android.os.Looper
import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.VideoSize
import androidx.media3.common.util.UnstableApi
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodCall
import io.flutter.plugin.common.MethodChannel
import io.flutter.view.TextureRegistry

@OptIn(UnstableApi::class)
class IrisPlugin private constructor(private val activity: Activity, engine: FlutterEngine) :
    MethodChannel.MethodCallHandler, Player.Listener {

    companion object {
        const val VERSION = 1
        const val MEDIA3 = "1.5.1"
        private var instance: IrisPlugin? = null

        fun attacher(activity: Activity, engine: FlutterEngine) {
            instance?.fermer()
            instance = IrisPlugin(activity, engine)
        }

        fun detacher() { instance?.fermer(); instance = null }
    }

    private val canal = MethodChannel(engine.dartExecutor.binaryMessenger, "neuravid/iris")
    private val registre: TextureRegistry = engine.renderer
    private val h = Handler(Looper.getMainLooper())
    private var producteur: TextureRegistry.SurfaceProducer? = null
    private var cache: IrisCache? = null
    private var moteur: IrisEngine? = null
    private var selection: IrisSelection? = null
    private var recuperation: IrisRecovery? = null
    private val prechargement = IrisPreload()
    private var economie = false
    private var lite = false
    private var premiere = false
    private var pret = false
    private var fermeLe = false

    init { canal.setMethodCallHandler(this) }

    // ── la surface où la vidéo est peinte ─────────────────────────────────────────────────────────────────────────
    private fun surface(): TextureRegistry.SurfaceProducer {
        producteur?.let { return it }
        val p = registre.createSurfaceProducer()
        p.setSize(720, 1280)
        p.setCallback(object : TextureRegistry.SurfaceProducer.Callback {
            override fun onSurfaceAvailable() { moteur?.player?.setVideoSurface(p.surface) }
            override fun onSurfaceCleanup() { moteur?.player?.setVideoSurface(null) }
        })
        producteur = p
        return p
    }

    private fun moteur(compte: String?): IrisEngine {
        val m = moteur
        if (m != null && cache?.cle == IrisCache.cleDe(compte)) return m
        // un autre compte : le lecteur est refermé AVANT son cache (n° 10)
        fermerMoteur()
        val c = IrisCache.pour(activity, compte)
        cache = c
        lite = useLiteMode(activity)
        val n = IrisEngine(activity, c.factory, lite)
        n.player.addListener(this)
        val r = IrisRecovery(n.player) { evenement("erreur", mapOf("code" to "blocage")) }
        n.player.addListener(r)
        recuperation = r
        n.player.setVideoSurface(surface().surface)
        applyNetworkPolicy(n.player, economie)
        moteur = n
        selection = IrisSelection(n)
        return n
    }

    private fun fermerMoteur() {
        h.removeCallbacks(tic)
        prechargement.annuler()
        recuperation?.close(); recuperation = null
        moteur?.let { it.player.removeListener(this); it.player.setVideoSurface(null); it.close() }
        moteur = null; selection = null
    }

    fun fermer() {
        if (fermeLe) return
        fermeLe = true
        fermerMoteur()
        prechargement.close()
        IrisCache.fermer()
        producteur?.release(); producteur = null
        canal.setMethodCallHandler(null)
    }

    // ── les méthodes demandées par la page ───────────────────────────────────────────────────────────────────────
    override fun onMethodCall(call: MethodCall, result: MethodChannel.Result) {
        try {
            when (call.method) {
                "capacites" -> result.success(mapOf(
                    "version" to VERSION, "media3" to MEDIA3, "hls" to true, "cache" to true,
                    "lite" to useLiteMode(activity), "cacheMo" to (IrisCache.PLAFOND / 1048576)))
                "ouvrir" -> {
                    val url = call.argument<String>("url") ?: return result.error("url", null, null)
                    val id = call.argument<String>("id") ?: url
                    if (!(url.startsWith("https://") || url.startsWith("http://127.0.0.1"))) return result.error("url", null, null)
                    val m = moteur(call.argument<String>("compte"))
                    economie = call.argument<Boolean>("economie") ?: false
                    applyNetworkPolicy(m.player, economie)
                    recuperation?.reset()
                    regler(call)
                    val debut = ((call.argument<Number>("debut")?.toDouble() ?: 0.0) * 1000).toLong()
                    if (selection!!.select(id, url, debut)) { premiere = false; pret = false }
                    else m.player.playWhenReady = true
                    relancerTic()
                    result.success(mapOf("texture" to surface().id(), "lite" to lite))
                }
                "source" -> {
                    // une autre version de la même vidéo, à la même seconde
                    val s = selection; val m = moteur
                    val url = call.argument<String>("url")
                    if (s == null || m == null || url == null || s.active == null) return result.success(false)
                    val t = m.player.currentPosition
                    s.select(s.active!!, url, t); pret = false
                    result.success(true)
                }
                "regler" -> { regler(call); result.success(true) }
                "jouer" -> { moteur?.player?.playWhenReady = true; result.success(true) }
                "pause" -> { moteur?.player?.pause(); result.success(true) }
                "aller" -> {
                    val t = ((call.argument<Number>("t")?.toDouble() ?: 0.0) * 1000).toLong()
                    moteur?.player?.seekTo(t.coerceAtLeast(0L)); result.success(true)
                }
                "recharger" -> {
                    moteur?.player?.let { it.prepare(); it.playWhenReady = true }
                    result.success(true)
                }
                "arreter" -> { selection?.stop(); h.removeCallbacks(tic); premiere = false; pret = false; result.success(true) }
                "precharger" -> {
                    val l = (call.argument<List<Map<String, Any?>>>("morceaux") ?: emptyList()).mapNotNull {
                        val u = it["url"] as? String ?: return@mapNotNull null
                        IrisPreload.Morceau(u, (it["octets"] as? Number)?.toLong() ?: 0L)
                    }
                    moteur(call.argument<String>("compte"))
                    cache?.let { prechargement.precharger(it.factory, l) }
                    result.success(true)
                }
                "annuler" -> { prechargement.annuler(); result.success(true) }
                "vider" -> { fermerMoteur(); IrisCache.vider(activity); cache = null; result.success(true) }
                "fermer" -> { fermerMoteur(); result.success(true) }
                else -> result.notImplemented()
            }
        } catch (e: Throwable) {
            result.error("iris", e.javaClass.simpleName, null)
        }
    }

    private fun regler(call: MethodCall) {
        val p = moteur?.player ?: return
        call.argument<Boolean>("muet")?.let { p.volume = if (it) 0f else 1f }
        call.argument<Boolean>("boucle")?.let { p.repeatMode = if (it) Player.REPEAT_MODE_ONE else Player.REPEAT_MODE_OFF }
        call.argument<Number>("vitesse")?.toFloat()?.let { if (it in 0.25f..3f) p.setPlaybackSpeed(it) }
        call.argument<Boolean>("economie")?.let { economie = it; applyNetworkPolicy(p, it) }
    }

    // ── les événements envoyés à la page ─────────────────────────────────────────────────────────────────────────
    private fun base(): MutableMap<String, Any?> {
        val p = moteur?.player
        val d = p?.duration ?: C.TIME_UNSET
        return mutableMapOf(
            "id" to selection?.active,
            "t" to (p?.currentPosition ?: 0L) / 1000.0,
            "d" to if (d == C.TIME_UNSET || d <= 0) null else d / 1000.0,
            "buf" to (p?.bufferedPosition ?: 0L) / 1000.0,
            "joue" to (p?.isPlaying ?: false),
            "attente" to (p?.playbackState == Player.STATE_BUFFERING)
        )
    }

    private fun evenement(type: String, extra: Map<String, Any?> = emptyMap()) {
        if (fermeLe) return
        val m = base(); m["type"] = type; m.putAll(extra)
        try { canal.invokeMethod("e", m) } catch (_: Throwable) {}
    }

    private fun relancerTic() { h.removeCallbacks(tic); h.post(tic) }

    private val tic: Runnable = object : Runnable {
        override fun run() {
            h.removeCallbacks(this)
            val p = moteur?.player ?: return
            if (selection?.active == null) return
            if (p.isPlaying || p.playbackState == Player.STATE_BUFFERING) evenement("temps")
            h.postDelayed(this, 250)
        }
    }

    override fun onPlaybackStateChanged(playbackState: Int) {
        when (playbackState) {
            Player.STATE_BUFFERING -> evenement("attente")
            Player.STATE_READY -> {
                if (!pret) {
                    pret = true
                    val f = moteur?.player?.videoFormat
                    evenement("pret", mapOf("w" to (f?.width ?: 0), "h" to (f?.height ?: 0), "rotation" to rotation()))
                }
                evenement("temps")
            }
            Player.STATE_ENDED -> evenement("fin")
            else -> {}
        }
        relancerTic()
    }

    override fun onIsPlayingChanged(isPlaying: Boolean) {
        evenement(if (isPlaying) "joue" else "pause")
        if (isPlaying) relancerTic()
    }

    override fun onRenderedFirstFrame() {
        if (premiere) return
        premiere = true
        evenement("premiere")
    }

    override fun onVideoSizeChanged(videoSize: VideoSize) {
        if (videoSize.width <= 0 || videoSize.height <= 0) return
        producteur?.setSize(videoSize.width, videoSize.height)
        evenement("taille", mapOf("w" to videoSize.width, "h" to videoSize.height, "rotation" to rotation()))
    }

    /** Si Flutter n'applique pas lui-même la rotation de la vidéo, la page (Dart) la fait. */
    private fun rotation(): Int {
        val p = producteur ?: return 0
        if (p.handlesCropAndRotation()) return 0
        return moteur?.player?.videoFormat?.rotationDegrees ?: 0
    }

    override fun onPlayerError(error: PlaybackException) {
        evenement("erreur", mapOf("code" to error.errorCodeName))
    }
}
