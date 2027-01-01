// NEURAVID — l'écran d'appel du téléphone (Android, v228, 1er janvier 2027).
// Un appel de Palabre sonne comme les autres applications : écran plein, même verrouillé, même NEURAVID fermé.
// Il arrive par Firebase (message de données « appel_entrant » envoyé seulement aux téléphones qui l'ont annoncé).
// Décrocher ouvre l'appel dans Palabre ; refuser prévient le serveur avec le jeton de l'appel (sans session) ;
// « appel_fin » (l'autre a raccroché, ou décroché ailleurs) arrête la sonnerie. Rien n'est gardé sur le téléphone.
import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:crypto/crypto.dart' as cr;
import 'package:flutter_callkit_incoming/entities/entities.dart';
import 'package:flutter_callkit_incoming/flutter_callkit_incoming.dart';

const String _kApi = String.fromEnvironment('NV_API', defaultValue: 'https://api.neuravid.com');
final RegExp _reAppel = RegExp(r'^[A-Za-z0-9_-]{3,80}$');
final RegExp _reJeton = RegExp(r'^[A-Za-z0-9._-]{10,120}$');

class AppelsNatifs {
  AppelsNatifs._();
  static final AppelsNatifs instance = AppelsNatifs._();
  static const bool disponible = true;
  void Function(String chemin)? _ouvrir;
  bool _ecoute = false;

  /// Un identifiant d'appel du téléphone (UUID) tiré de l'appel de Palabre : toujours le même pour le même appel.
  static String uuid(String appel) {
    final h = cr.md5.convert(utf8.encode('nv-appel|' + appel)).toString();
    return h.substring(0, 8) + '-' + h.substring(8, 12) + '-4' + h.substring(13, 16) + '-a' + h.substring(17, 20) + '-' + h.substring(20, 32);
  }

  static String chemin(String appel) => 'NV_MODULE_CallUniverse.html#appel=' + Uri.encodeComponent(appel);

  /// Reçu par Firebase (application ouverte, en arrière-plan ou fermée).
  static Future<void> recevoir(Map<String, dynamic> d) async {
    final type = (d['type'] ?? '').toString();
    final appel = (d['appel'] ?? '').toString();
    if (!_reAppel.hasMatch(appel)) return;
    if (type == 'appel_fin') {
      try { await FlutterCallkitIncoming.endCall(uuid(appel)); } catch (_) {}
      return;
    }
    if (type != 'appel_entrant') return;
    var nom = (d['nom'] ?? '').toString().trim();
    if (nom.isEmpty || nom.length > 60) nom = 'NEURAVID';
    final video = (d['video'] ?? '').toString() == 'true' || (d['genre'] ?? '').toString() == 'video';
    final params = CallKitParams(
      id: uuid(appel),
      nameCaller: nom,
      appName: 'NEURAVID',
      handle: 'Palabre',
      type: video ? 1 : 0,
      duration: 45000,
      extra: <String, dynamic>{
        'appel': appel,
        'personne': (d['personne'] ?? '').toString(),
        'refus': (d['refus'] ?? '').toString(),
      },
      missedCallNotification: const NotificationParams(showNotification: true, isShowCallback: false),
      android: const AndroidParams(
        isCustomNotification: true,
        isShowLogo: false,
        backgroundColor: '#0B0720',
        actionColor: '#5FE3FF',
        textColor: '#ffffff',
        isShowCallID: false,
        isShowFullLockedScreen: true,
        incomingCallNotificationChannelName: 'Appels Palabre',
        missedCallNotificationChannelName: 'Appels manqués',
      ),
    );
    try { await FlutterCallkitIncoming.showCallkitIncoming(params); } catch (_) {}
  }

  /// Dans l'application (jamais dans le traitement d'arrière-plan) : décrocher et refuser.
  Future<void> demarrer(void Function(String chemin) ouvrir) async {
    _ouvrir = ouvrir;
    if (_ecoute) return;
    _ecoute = true;
    // flutter_callkit_incoming 3.1.6 : chaque événement est une classe (CallEventActionCallAccept…) qui porte callKitParams
    FlutterCallkitIncoming.onEvent.listen((e) {
      final accepte = e is CallEventActionCallAccept;
      final refuse = e is CallEventActionCallDecline;
      if (!accepte && !refuse) return;
      Map<String, dynamic> extra = <String, dynamic>{};
      try {
        final dynamic p = (e as dynamic).callKitParams;
        final dynamic x = p?.extra;
        if (x is Map) extra = Map<String, dynamic>.from(x);
      } catch (_) {}
      final appel = (extra['appel'] ?? '').toString();
      if (!_reAppel.hasMatch(appel)) return;
      if (accepte) {
        _ouvrir?.call(chemin(appel));
        // l'appel vit dans Palabre : l'écran du téléphone se retire une fois la page ouverte
        Future<void>.delayed(const Duration(seconds: 3), () { FlutterCallkitIncoming.endCall(uuid(appel)).catchError((_) {}); });
      } else {
        unawaited(refuser(appel, (extra['personne'] ?? '').toString(), (extra['refus'] ?? '').toString()));
      }
    });
    // l'application vient d'être ouverte en décrochant : ouvrir l'appel
    try {
      final actifs = await FlutterCallkitIncoming.activeCalls();
      if (actifs is List) {
        for (final dynamic c in actifs) {
          Map<String, dynamic> extra = <String, dynamic>{};
          bool accepte = false;
          if (c is CallKitParams) {
            if (c.extra != null) extra = Map<String, dynamic>.from(c.extra!);
            accepte = c.isAccepted;
          } else if (c is Map) {
            if (c['extra'] is Map) extra = Map<String, dynamic>.from(c['extra'] as Map);
            accepte = c['isAccepted'] == true || c['accepted'] == true;
          }
          final appel = (extra['appel'] ?? '').toString();
          if (_reAppel.hasMatch(appel) && accepte) {
            Future<void>.delayed(const Duration(milliseconds: 1500), () => _ouvrir?.call(chemin(appel)));
            break;
          }
        }
      }
    } catch (_) {}
  }

  /// Refuser sans session : le serveur vérifie le jeton de l'appel (2 minutes, cette personne, cet appel).
  static Future<void> refuser(String appel, String personne, String jeton) async {
    if (!_reAppel.hasMatch(appel) || !_reJeton.hasMatch(jeton) || personne.isEmpty || personne.length > 80) return;
    final client = HttpClient()..connectionTimeout = const Duration(seconds: 8);
    try {
      final r = await client.postUrl(Uri.parse(_kApi + '/v1/palabre/appels/' + Uri.encodeComponent(appel) + '/refuser-jeton'));
      r.headers.contentType = ContentType.json;
      r.write(jsonEncode({'personne': personne, 'jeton': jeton}));
      final rep = await r.close().timeout(const Duration(seconds: 10));
      await rep.drain<void>();
    } catch (_) {
      /* sans réseau : l'appel s'arrête seul côté serveur */
    } finally {
      client.close(force: true);
    }
  }
}
