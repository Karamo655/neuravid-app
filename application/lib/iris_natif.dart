// NEURAVID — IRIS ULTRA, étape 5 (4 déc. 2026) : le lecteur natif d'Iris (Android d'abord).
//
// La page d'Iris garde toute son interface ; quand elle le demande (handler « nvIrisNatif »), la vidéo est décodée par le
// téléphone (Media3, android/iris/*.kt) et peinte ICI, sous la page, exactement à la place de la vidéo de la page (« cadre »),
// la page devenant transparente à cet endroit. La page décide de tout : l'interrupteur (iris_natif.json sur le site, de 0 à
// 100 % des téléphones), le retour au lecteur de la page au moindre échec. Cette partie-ci ne fait qu'obéir.
// iPhone : pas encore (la page ne le demande que sur Android).
import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';
import 'package:flutter_inappwebview/flutter_inappwebview.dart';

/// Un cadre envoyé par la page (pixels de la page = pixels logiques de Flutter) : jamais négatif, jamais démesuré.
Rect? cadreDe(Map<String, dynamic> p) {
  double? n(Object? v) => v is num && v.isFinite ? v.toDouble() : null;
  final x = n(p['x']), y = n(p['y']), w = n(p['w']), h = n(p['h']);
  if (x == null || y == null || w == null || h == null) return null;
  if (w < 16 || h < 16 || w > 20000 || h > 20000 || x.abs() > 20000 || y.abs() > 20000) return null;
  return Rect.fromLTWH(x, y, w, h);
}

/// Les actions que la page peut confier au lecteur natif (toute autre est refusée).
const Set<String> kActionsIris = {
  'capacites', 'ouvrir', 'source', 'regler', 'jouer', 'pause', 'aller', 'recharger', 'arreter',
  'precharger', 'annuler', 'vider', 'fermer', 'cadre', 'montrer', 'cacher',
};

class IrisNatif extends ChangeNotifier {
  IrisNatif._();
  static final IrisNatif instance = IrisNatif._();
  static const MethodChannel _canal = MethodChannel('neuravid/iris');

  InAppWebViewController? controleur;
  int? texture;
  bool montre = false;
  Rect? cadre;
  bool contenir = false;
  double largeur = 720, hauteur = 1280;
  int rotation = 0;

  bool get disponible => Platform.isAndroid;

  void demarrer() {
    if (!disponible) return;
    _canal.setMethodCallHandler(_recu);
  }

  void _taille(Map<String, dynamic> m) {
    final w = m['w'], h = m['h'], r = m['rotation'];
    if (r is int) rotation = ((r % 360) + 360) % 360;
    if (w is int && h is int && w > 0 && h > 0) {
      final tourne = rotation == 90 || rotation == 270;
      largeur = (tourne ? h : w).toDouble();
      hauteur = (tourne ? w : h).toDouble();
      notifyListeners();
    }
  }

  Future<dynamic> _recu(MethodCall c) async {
    if (c.method != 'e' || c.arguments is! Map) return null;
    final m = Map<String, dynamic>.from(c.arguments as Map);
    if (m['type'] == 'pret' || m['type'] == 'taille') _taille(m);
    final ctl = controleur;
    if (ctl == null) return null;
    try {
      await ctl.evaluateJavascript(source: 'try{ if(window.NVIrisNatifE) window.NVIrisNatifE(${jsonEncode(m)}); }catch(e){}');
    } catch (_) {/* la page change */}
    return null;
  }

  Future<void> _cacher() async {
    if (!montre) return;
    montre = false;
    notifyListeners();
  }

  /// La page quitte Iris (autre module, rechargement) : plus rien n'est peint, le lecteur s'arrête.
  Future<void> nouvellePage() async {
    if (!disponible) return;
    await _cacher();
    try { await _canal.invokeMethod('arreter'); } catch (_) {}
  }

  /// L'application passe en arrière-plan : pause (n° 4).
  Future<void> arrierePlan() async {
    if (!disponible) return;
    try { await _canal.invokeMethod('pause'); } catch (_) {}
  }

  /// Le handler « nvIrisNatif » de la page.
  Future<dynamic> gerer(List<dynamic> args) async {
    if (!disponible) return {'ok': false, 'raison': 'plateforme'};
    if (args.isEmpty || args[0] is! Map) return {'ok': false};
    final p = Map<String, dynamic>.from(args[0] as Map);
    final action = (p.remove('action') ?? '').toString();
    if (!kActionsIris.contains(action)) return {'ok': false, 'raison': 'action'};
    switch (action) {
      case 'cadre': {
        final r = cadreDe(p);
        if (r == null) return {'ok': false};
        cadre = r;
        contenir = p['ajuste'] == 'contain';
        notifyListeners();
        return {'ok': true};
      }
      case 'montrer': {
        if (texture == null || cadre == null) return {'ok': false};
        montre = true;
        notifyListeners();
        // la page n'enlève son image que lorsque la vidéo est vraiment peinte dessous
        await SchedulerBinding.instance.endOfFrame;
        return {'ok': true};
      }
      case 'cacher':
        await _cacher();
        return {'ok': true};
      case 'arreter':
        await _cacher();
        break;
    }
    try {
      final r = await _canal.invokeMethod(action, p);
      if (action == 'ouvrir' && r is Map && r['texture'] is int) {
        texture = r['texture'] as int;
        notifyListeners();
      }
      if (r is Map) return {'ok': true, ...Map<String, dynamic>.from(r)};
      return {'ok': r != false, 'r': r};
    } on PlatformException catch (e) {
      return {'ok': false, 'raison': e.code};
    } on MissingPluginException {
      return {'ok': false, 'raison': 'absent'};
    } catch (_) {
      return {'ok': false};
    }
  }
}

/// La vidéo native, sous la page, à la place exacte de la vidéo d'Iris.
class IrisNatifVue extends StatelessWidget {
  const IrisNatifVue({super.key});

  @override
  Widget build(BuildContext context) {
    final n = IrisNatif.instance;
    return AnimatedBuilder(
      animation: n,
      builder: (context, _) {
        final t = n.texture, r = n.cadre;
        if (!n.montre || t == null || r == null) return const SizedBox.shrink();
        Widget image = Texture(textureId: t, filterQuality: FilterQuality.low);
        if (n.rotation != 0) image = RotatedBox(quarterTurns: n.rotation ~/ 90, child: image);
        return Positioned.fromRect(
          rect: r,
          child: IgnorePointer(
            child: ClipRect(
              child: FittedBox(
                fit: n.contenir ? BoxFit.contain : BoxFit.cover,
                child: SizedBox(
                  width: n.largeur,
                  height: n.hauteur,
                  child: image,
                ),
              ),
            ),
          ),
        );
      },
    );
  }
}
