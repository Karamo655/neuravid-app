// NEURAVID — Android : aucun achat intégré (20 déc. 2026).
//
// Sur Android, les NVCoins se déposent par le site (La Récolte, passerelles de paiement) ; l'application ne vend
// rien par Google Play. Ce fichier remplace lib/magasin.dart dans la construction Android : la bibliothèque
// Google Play Billing n'est donc plus du tout dans l'application (Google Play exigeait sa version 8 alors que
// in_app_purchase apportait la 7.1.1). Même interface que la version iPhone ; « nvMagasin » répond toujours
// « indisponible », exactement comme la version iPhone le faisait déjà sur Android.
import 'package:flutter_inappwebview/flutter_inappwebview.dart';

class Magasin {
  Magasin._();
  static final Magasin instance = Magasin._();

  bool get actif => false;
  InAppWebViewController? controleur;

  void demarrer() {}

  Future<dynamic> gerer(List<dynamic> args) async => {'ok': false, 'raison': 'indisponible'};
}
