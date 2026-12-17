// NEURAVID Aperçu — l'application de démonstration complète (Android).
//
// Elle ouvre la démonstration publiée sur le site (la même que l'artifact de Karamo, avec le repère « Aperçu »),
// donc TOUS les modules et TOUTES les fonctions, toujours dans leur dernière version publiée.
// Sans réseau, la copie de web/ embarquée dans l'APK prend le relais.
// Construite automatiquement par GitHub (.github/workflows/apk-demo.yml) — Afaq : c'est une base de travail,
// pas l'application de production (paquet com.neuravid.apercu, signature de démonstration).
import 'dart:async';
import 'dart:collection';
import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_inappwebview/flutter_inappwebview.dart';
import 'package:permission_handler/permission_handler.dart';
import 'rideau.dart';

// 7 nov. 2026 : le site est sur www.neuravid.com ; l'ancienne adresse github.io renvoyait vers http://, refusé par Android,
// et l'application retombait sur sa vieille copie embarquée. On ouvre directement l'adresse sûre (https).
const String kSite = 'https://www.neuravid.com/';
const String kDepart = 'demo.html';
const String kSecoursAsset = 'assets/web/';
const String kSecoursBase = 'file:///android_asset/flutter_assets/assets/web/';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  SystemChrome.setSystemUIOverlayStyle(const SystemUiOverlayStyle(
    statusBarColor: Color(0xFF0B0720),
    statusBarIconBrightness: Brightness.light,
    systemNavigationBarColor: Color(0xFF0B0720),
    systemNavigationBarIconBrightness: Brightness.light,
  ));
  runApp(const NeuravidApercu());
}

class NeuravidApercu extends StatelessWidget {
  const NeuravidApercu({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'NEURAVID Aperçu',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(scaffoldBackgroundColor: const Color(0xFF0B0720)),
      home: const EcranNeuravid(),
    );
  }
}

class EcranNeuravid extends StatefulWidget {
  const EcranNeuravid({super.key});

  @override
  State<EcranNeuravid> createState() => _EcranNeuravidState();
}

class _EcranNeuravidState extends State<EcranNeuravid> {
  InAppWebViewController? _controleur;
  bool _enSecours = false;
  /// Le rideau de démarrage (lib/rideau.dart) : le logo tout de suite, jusqu'à ce que la page soit peinte.
  bool _rideau = true;
  bool _erreurDepart = false;

  @override
  void initState() {
    super.initState();
    _cycle = AppLifecycleListener(onResume: _revenirAuSite);
    Future.delayed(const Duration(seconds: 12), _leverRideau); // jamais bloqué : au plus 12 s
  }

  AppLifecycleListener? _cycle;

  @override
  void dispose() {
    _retour?.cancel();
    _cycle?.dispose();
    super.dispose();
  }

  void _leverRideau() {
    if (!mounted || !_rideau) return;
    setState(() => _rideau = false);
  }

  /// La page est peinte : le logo de l'accueil prend le relais. Après une erreur de chargement, on attend la copie embarquée
  /// (jamais l'écran d'erreur du téléphone).
  void _pagePeinte(WebUri? u) {
    if (u != null && u.scheme.startsWith('http')) _essaisErreur = 0;
    if (_erreurDepart && u != null && u.scheme.startsWith('http')) return;
    Future.delayed(const Duration(milliseconds: 120), _leverRideau);
  }

  /// Posé avant tout script de chaque page : les modules s'ouvrent entre eux, la langue du téléphone.
  /// NV_APERCU (3 nov. 2026) : chaque module éteint l'aperçu quand il voit « window.flutter_inappwebview » (l'application
  /// de production). Cette APK est l'aperçu : elle le dit, et les modules gardent leurs exemples (repère « Aperçu »).
  /// L'application de production ne pose JAMAIS ce drapeau.
  UserScript _depart(String base) {
    final langue = WidgetsBinding.instance.platformDispatcher.locale.languageCode;
    return UserScript(
      source: '''
window.NV_MODULES_BASE = ${jsonEncode(base)};
window.NV_APERCU = true;
if(!window.NV_LANG) window.NV_LANG = ${jsonEncode(langue)};
''',
      injectionTime: UserScriptInjectionTime.AT_DOCUMENT_START,
    );
  }


  // 17 déc. 2026 : revenir au site en ligne. Avant, une seule panne de chargement d'une page faisait passer TOUTE
  // la suite de la séance sur la copie embarquée dans l'application (les pages du jour de sa construction) :
  // les corrections publiées depuis n'apparaissaient plus. Maintenant : un raté passager est redemandé deux fois,
  // une navigation annulée n'est pas une panne, et la copie embarquée rend la main au site dès qu'il répond.
  int _essaisErreur = 0;
  Timer? _retour;
  bool _verifEnCours = false;

  Future<bool> _siteJoignable() async {
    final h = HttpClient()..connectionTimeout = const Duration(seconds: 6);
    try {
      final q = await h.getUrl(Uri.parse('${kSite}maj.json?r=${DateTime.now().millisecondsSinceEpoch}'));
      final r = await q.close().timeout(const Duration(seconds: 8));
      await r.drain<void>();
      return r.statusCode == 200;
    } catch (_) {
      return false;
    } finally {
      h.close(force: true);
    }
  }

  Future<void> _revenirAuSite() async {
    if (!_enSecours || _verifEnCours) return;
    _verifEnCours = true;
    try {
      if (!await _siteJoignable()) return;
      final c = _controleur;
      if (c == null || !_enSecours) return;
      var page = kDepart;
      final u = (await c.getUrl())?.toString() ?? '';
      final m = RegExp(r'(NV_MODULE_[A-Za-z_]+\.html|index\.html|demo\.html)').firstMatch(u);
      if (m != null) page = m.group(1)!;
      _enSecours = false;
      _essaisErreur = 0;
      _retour?.cancel();
      await c.removeAllUserScripts();
      await c.addUserScript(userScript: _depart(kSite));
      await c.loadUrl(urlRequest: URLRequest(url: WebUri(kSite + page)));
    } finally {
      _verifEnCours = false;
    }
  }

  void _surveillerRetour() {
    _retour?.cancel();
    _retour = Timer.periodic(const Duration(seconds: 20), (_) => _revenirAuSite());
    Future.delayed(const Duration(seconds: 4), _revenirAuSite);
  }

  Future<void> _erreurPage(InAppWebViewController c, WebResourceRequest requete, WebResourceError erreur) async {
    if (!(requete.isForMainFrame ?? false)) return;
    if (erreur.type == WebResourceErrorType.CANCELLED) return; // une autre page a été demandée : pas une panne
    if (_enSecours) return;
    final url = requete.url;
    if (_essaisErreur < 2 && url.scheme.startsWith('http')) {
      _essaisErreur++;
      await Future.delayed(Duration(milliseconds: 900 * _essaisErreur));
      if (!mounted || _enSecours) return;
      await c.loadUrl(urlRequest: URLRequest(url: url));
      return;
    }
    if (_rideau) _erreurDepart = true;
    await _passerEnSecours(c);
  }

  Future<void> _passerEnSecours(InAppWebViewController c) async {
    if (_enSecours) return;
    _enSecours = true;
    await c.removeAllUserScripts();
    await c.addUserScript(userScript: _depart(kSecoursBase));
    await c.loadFile(assetFilePath: kSecoursAsset + kDepart);
    _surveillerRetour();
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (bool fait, Object? r) async {
        if (fait) return;
        final c = _controleur;
        if (c != null && await c.canGoBack()) {
          await c.goBack();
        } else {
          await SystemNavigator.pop();
        }
      },
      child: Scaffold(
        backgroundColor: const Color(0xFF0B0720),
        body: Stack(fit: StackFit.expand, children: [
          SafeArea(
          child: InAppWebView(
            initialUrlRequest: URLRequest(url: WebUri(kSite + kDepart)),
            initialUserScripts: UnmodifiableListView<UserScript>([_depart(kSite)]),
            initialSettings: InAppWebViewSettings(
              javaScriptEnabled: true,
              domStorageEnabled: true,
              databaseEnabled: true,
              mediaPlaybackRequiresUserGesture: false,
              allowsInlineMediaPlayback: true,
              cacheMode: CacheMode.LOAD_DEFAULT,
              allowFileAccessFromFileURLs: true,
              allowUniversalAccessFromFileURLs: true,
              useHybridComposition: true,
              geolocationEnabled: true,
              supportZoom: false,
              transparentBackground: true, // pas d'écran blanc au chargement : le fond nuit de l'application se voit
            ),
            onWebViewCreated: (c) {
              _controleur = c;
              c.addJavaScriptHandler(handlerName: 'nvEvent', callback: (args) => null);
            },
            // la caméra et le micro (La Forge, Le Direct, Palabre…) : on demande au téléphone, puis on répond à la page
            onPermissionRequest: (c, demande) async {
              final besoins = <Permission>[];
              for (final r in demande.resources) {
                if (r == PermissionResourceType.CAMERA || r == PermissionResourceType.CAMERA_AND_MICROPHONE) besoins.add(Permission.camera);
                if (r == PermissionResourceType.MICROPHONE || r == PermissionResourceType.CAMERA_AND_MICROPHONE) besoins.add(Permission.microphone);
              }
              if (besoins.isNotEmpty) {
                final etats = await besoins.request();
                if (etats.values.any((e) => !e.isGranted)) {
                  return PermissionResponse(resources: demande.resources, action: PermissionResponseAction.DENY);
                }
              }
              return PermissionResponse(resources: demande.resources, action: PermissionResponseAction.GRANT);
            },
            onGeolocationPermissionsShowPrompt: (c, origine) async {
              final e = await Permission.locationWhenInUse.request();
              return GeolocationPermissionShowPromptResponse(origin: origine, allow: e.isGranted, retain: false);
            },
            onReceivedError: (c, requete, erreur) => _erreurPage(c, requete, erreur),
            onPageCommitVisible: (c, u) => _pagePeinte(u),
            onLoadStop: (c, u) async => _pagePeinte(u),
          ),
          ),
          IgnorePointer(
            ignoring: !_rideau,
            child: AnimatedOpacity(
              opacity: _rideau ? 1 : 0,
              duration: const Duration(milliseconds: 320),
              child: const Rideau(),
            ),
          ),
        ]),
      ),
    );
  }
}
