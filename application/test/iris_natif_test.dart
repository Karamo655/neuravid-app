// Essais du lecteur natif d'Iris (IRIS ULTRA, étape 5) : ce que la page peut demander, et le cadre qu'elle envoie.
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import '../lib/iris_natif.dart';

void main() {
  test('cadre : nombres finis, ni trop petit ni démesuré', () {
    expect(cadreDe({'x': 0, 'y': 0, 'w': 390, 'h': 844}), const Rect.fromLTWH(0, 0, 390, 844));
    expect(cadreDe({'x': 0, 'y': -120.5, 'w': 390, 'h': 600}), const Rect.fromLTWH(0, -120.5, 390, 600));
    expect(cadreDe({'x': 0, 'y': 0, 'w': 4, 'h': 844}), isNull);
    expect(cadreDe({'x': 0, 'y': 0, 'w': double.nan, 'h': 844}), isNull);
    expect(cadreDe({'x': 0, 'y': 0, 'w': 390}), isNull);
    expect(cadreDe({'x': 'a', 'y': 0, 'w': 390, 'h': 844}), isNull);
    expect(cadreDe({'x': 0, 'y': 0, 'w': 99999, 'h': 844}), isNull);
  });
  test('actions : seulement la liste connue', () {
    for (final a in ['ouvrir', 'pause', 'precharger', 'vider', 'cadre', 'montrer']) {
      expect(kActionsIris.contains(a), isTrue);
    }
    expect(kActionsIris.contains('executer'), isFalse);
    expect(kActionsIris.contains(''), isFalse);
  });
  test('hors Android, rien n\'est fait', () async {
    final r = await IrisNatif.instance.gerer([{'action': 'capacites'}]);
    expect((r as Map)['ok'], isFalse);
  });
}
