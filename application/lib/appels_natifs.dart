// NEURAVID — l'écran d'appel du téléphone : rien sur iPhone pour l'instant (l'alerte sonore de l'App Store arrive ;
// l'écran d'appel de l'iPhone demande PushKit et CallKit). La version Android est dans application/android/appels_natifs.dart.
class AppelsNatifs {
  AppelsNatifs._();
  static final AppelsNatifs instance = AppelsNatifs._();
  static const bool disponible = false;
  static Future<void> recevoir(Map<String, dynamic> d) async {}
  Future<void> demarrer(void Function(String chemin) ouvrir) async {}
}
