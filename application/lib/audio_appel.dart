// NEURAVID — le son des appels de Palabre (v228, 1er janvier 2027).
// Android : pendant un appel, le téléphone passe en mode « communication » : son annulation d'écho à lui travaille,
// et le son sort à l'oreille (appel audio) ou au haut-parleur (appel vidéo, ou « Haut-parleur » choisi).
// À la fin de l'appel, tout revient comme avant. iPhone : le système règle déjà ce mode pour les appels de la page.
import 'dart:io';
import 'package:flutter/services.dart';

class AudioAppel {
  AudioAppel._();
  static final AudioAppel instance = AudioAppel._();
  static const MethodChannel _canal = MethodChannel('neuravid/audio');

  /// Appelé par la page (nvAudioAppel) : {actif, hautParleur}.
  Future<bool> gerer(List<dynamic> args) async {
    if (!Platform.isAndroid) return false;
    final a = args.isNotEmpty && args[0] is Map ? Map<String, dynamic>.from(args[0] as Map) : <String, dynamic>{};
    try {
      final r = await _canal.invokeMethod<bool>('appel', {'actif': a['actif'] == true, 'hautParleur': a['hautParleur'] == true});
      return r == true;
    } catch (_) {
      return false;
    }
  }
}
