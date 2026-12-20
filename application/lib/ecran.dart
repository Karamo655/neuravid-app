// 20 déc. 2026 — L'écran reste allumé tant qu'une vidéo joue.
// La page (nv_vitesse.js, partie 8) appelle « nvEcranEveille » avec true quand une vidéo joue vraiment,
// le redemande toutes les 60 s, et envoie false quand plus rien ne joue.
// Sécurités : relâché tout seul après 3 min sans nouvelle de la page, et dès que l'application passe en arrière-plan.
import 'dart:async';

import 'package:flutter/widgets.dart';
import 'package:wakelock_plus/wakelock_plus.dart';

class Ecran with WidgetsBindingObserver {
  Ecran._();
  static final Ecran instance = Ecran._();

  bool _demande = false;
  bool _premierPlan = true;
  Timer? _limite;
  bool _demarre = false;

  void demarrer() {
    if (_demarre) return;
    _demarre = true;
    WidgetsBinding.instance.addObserver(this);
  }

  Future<dynamic> gerer(List<dynamic> args) async {
    final on = args.isNotEmpty && args[0] == true;
    _demande = on;
    _limite?.cancel();
    if (on) {
      _limite = Timer(const Duration(minutes: 3), () {
        _demande = false;
        _appliquer();
      });
    }
    _appliquer();
    return {'ok': true, 'allume': _demande && _premierPlan};
  }

  void _appliquer() {
    try {
      WakelockPlus.toggle(enable: _demande && _premierPlan);
    } catch (_) {}
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState etat) {
    _premierPlan = etat == AppLifecycleState.resumed;
    _appliquer();
  }
}
