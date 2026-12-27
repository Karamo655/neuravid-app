// 27 déc. 2026 : Palabre « Mes contacts sur Palabre ». La page demande `nvRepertoire` APRÈS l'accord de la personne.
// On lit le répertoire seulement à ce moment (autorisation du téléphone demandée une fois). On rend à la page les noms,
// numéros et adresses ; c'est la PAGE qui les change en codes illisibles avant tout envoi : rien ne part d'ici.
import 'package:flutter_contacts/flutter_contacts.dart';

class Repertoire {
  Repertoire._();
  static final Repertoire instance = Repertoire._();

  Future<Map<String, dynamic>> gerer(List<dynamic> args) async {
    try {
      final ok = await FlutterContacts.requestPermission(readonly: true);
      if (!ok) return {'ok': false, 'raison': 'refuse'};
      final cs = await FlutterContacts.getContacts(withProperties: true);
      return {
        'ok': true,
        'contacts': cs.take(3000).map((c) => {
              'nom': c.displayName,
              'tels': c.phones.map((p) => p.normalizedNumber.isNotEmpty ? p.normalizedNumber : p.number).take(5).toList(),
              'mels': c.emails.map((e) => e.address).take(5).toList(),
            }).toList(),
      };
    } catch (e) {
      return {'ok': false, 'raison': 'indisponible'};
    }
  }
}
