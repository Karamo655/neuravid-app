/* NEURAVID — Le Tam-tam : le Service Worker (à servir à la RACINE du site, à côté des modules).
   Un Service Worker est forcément un fichier séparé (règle des navigateurs) : c'est la seule exception au « un module = un fichier ».
   Rôles :
   1. push            → montrer la notification du téléphone (titre, texte, icône) même application fermée ;
   2. notificationclick → ouvrir (ou ramener devant) Le Tam-tam sur cette nouvelle ;
   3. sync 'tamtam-lu' → envoyer les « lu » gardés pendant une coupure de réseau, dès qu'il revient (une file par compte).
   Le serveur envoie dans le push un JSON : {id, titre, texte, icone?, module?, at?, pouls?:{n, niveau, raisons, compte}}, déjà filtré par les réglages, les heures calmes et le contrat de silence de la personne. */
'use strict';
var PAGE = 'NV_MODULE_Notifications.html';
self.addEventListener('install', function(){ self.skipWaiting(); });
self.addEventListener('activate', function(e){ e.waitUntil(self.clients.claim()); });

function propre(s, max){ return typeof s === 'string' ? s.replace(/[<>]/g, '').slice(0, max) : ''; }
/* 22 nov. 2026 : un appel de Palabre qui sonne (NEURAVID fermé). Le serveur envoie {type:'appel_entrant', id, appel, cid, video, nom}
   puis {type:'appel_fin', id} dès que l'appel est pris, refusé ou fini : l'alerte se ferme. Textes dans la langue du téléphone. */
var APPEL_TXT = {
  fr:['Appel vidéo entrant', 'Appel audio entrant', 'Répondre', 'Refuser'], en:['Incoming video call', 'Incoming voice call', 'Answer', 'Decline'],
  es:['Videollamada entrante', 'Llamada de voz entrante', 'Responder', 'Rechazar'], pt:['Videochamada recebida', 'Chamada de voz recebida', 'Atender', 'Recusar'],
  ar:['مكالمة فيديو واردة', 'مكالمة صوتية واردة', 'رد', 'رفض'], sw:['Simu ya video inaingia', 'Simu ya sauti inaingia', 'Jibu', 'Kataa'],
  ha:['Kiran bidiyo mai shigowa', 'Kiran murya mai shigowa', 'Amsa', 'Ƙi'], yo:['Ìpè fídíò ń wọlé', 'Ìpè ohùn ń wọlé', 'Dáhùn', 'Kọ̀'],
  wo:['Woote widewo buy dugg', 'Woote baat buy dugg', 'Tontu', 'Bañ'], bm:['Wideyo weleli bɛ na', 'Kumakan weleli bɛ na', 'Jaabi', 'Ban'],
  ln:['Libiangi ya vidéo ezali koya', 'Libiangi ya mongongo ezali koya', 'Kozongisa', 'Koboya']
};
function langueAppel(){ var l = String((self.navigator && self.navigator.language) || 'fr').slice(0, 2).toLowerCase(); return APPEL_TXT[l] ? l : 'fr'; }
function idSur(x){ return typeof x === 'string' && /^[\w-]{3,80}$/.test(x) ? x : ''; }
function alerteAppel(d){
  var aid = idSur(d.appel); if(!aid) return Promise.resolve();
  var t = APPEL_TXT[langueAppel()], tag = 'nv-appel-' + aid;
  if(d.type === 'appel_fin') return self.registration.getNotifications({tag:tag}).then(function(l){ l.forEach(function(n){ n.close(); }); });
  return self.registration.showNotification(propre(d.nom, 80) || 'NEURAVID', {
    body:d.video === true ? t[0] : t[1], tag:tag, renotify:true, requireInteraction:true, silent:false,
    vibrate:[600, 300, 600, 300, 600, 300, 600], icon:/^https:\/\//.test(d.photo || '') ? d.photo : undefined,
    actions:[{action:'repondre', title:t[2]}, {action:'refuser', title:t[3]}],
    data:{appel:aid, cid:idSur(d.cid)}, timestamp:typeof d.at === 'number' ? d.at : Date.now()
  });
}
self.addEventListener('push', function(e){
  var d = {}; try{ d = e.data ? e.data.json() : {}; }catch(x){ d = {}; }
  if(d.type === 'appel_entrant' || d.type === 'appel_fin'){ e.waitUntil(alerteAppel(d)); return; }
  var titre = propre(d.titre, 80), texte = propre(d.texte, 240), id = propre(d.id, 80);
  /* un push doit toujours montrer quelque chose (sinon le navigateur affiche son propre message, puis retire l'abonnement) :
     le serveur n'envoie jamais de push vide ; s'il le faisait, on montre seulement « NEURAVID », sans rien inventer */
  /* le pouls (si le serveur le joint : d.pouls = {n, niveau, raisons, compte}) est relayé aux pages ouvertes : la cloche bat tout de suite */
  var relais = d.pouls && typeof d.pouls === 'object' && typeof d.pouls.n === 'number' ? self.clients.matchAll({type:'window', includeUncontrolled:true}).then(function(l){ l.forEach(function(c){ c.postMessage({type:'nv_pouls', pouls:d.pouls}); }); }) : Promise.resolve();
  e.waitUntil(Promise.all([relais, self.registration.showNotification(titre || 'NEURAVID', {
    body:texte, tag:id ? 'tt-' + id : undefined, renotify:d.type === 'urgence',
    /* v217 : l'alerte SOS d'un contact reste à l'écran et vibre longtemps (jamais silencieuse) */
    requireInteraction:d.type === 'urgence' || undefined, vibrate:d.type === 'urgence' ? [900, 300, 900, 300, 900, 300, 900] : undefined,
    icon:/^https:\/\//.test(d.icone || '') ? d.icone : undefined,
    data:{id:id}, timestamp:typeof d.at === 'number' ? d.at : Date.now()
  })]));
});
var PALABRE = 'NV_MODULE_CallUniverse.html';
self.addEventListener('notificationclick', function(e){
  e.notification.close();
  var dn = e.notification.data || {};
  if(dn.appel){
    var refuser = e.action === 'refuser', page = new URL(PALABRE + '#appel=' + encodeURIComponent(dn.appel) + (refuser ? '&refuser=1' : ''), self.registration.scope).href;
    e.waitUntil(self.clients.matchAll({type:'window', includeUncontrolled:true}).then(function(l){
      for(var i = 0; i < l.length; i++){ if(l[i].url.indexOf(PALABRE) >= 0 && 'focus' in l[i]){ l[i].postMessage({type:'nv_appel', aid:dn.appel, refuser:refuser}); return l[i].focus(); } }
      return self.clients.openWindow(page);
    }));
    return;
  }
  var id = dn.id, url = new URL(PAGE + (id ? '#id=' + encodeURIComponent(id) : ''), self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({type:'window', includeUncontrolled:true}).then(function(l){
    for(var i = 0; i < l.length; i++){ if(l[i].url.indexOf(PAGE) >= 0 && 'focus' in l[i]){ l[i].postMessage({type:'tamtam_ouvrir', id:id}); return l[i].focus(); } }
    return self.clients.openWindow(url);
  }));
});

/* la file des « lu » hors ligne : une entrée PAR COMPTE (ses identifiants et son jeton), vidée dès l'envoi réussi,
   effacée au changement de compte (message « tamtam_vider »). Chaque lecture-écriture se fait dans UNE transaction. */
function base(){ return new Promise(function(ok, ko){ var r = indexedDB.open('nv_tamtam_sw', 2); r.onupgradeneeded = function(){ var d = r.result; if(d.objectStoreNames.contains('lus')) d.deleteObjectStore('lus'); d.createObjectStore('lus'); }; r.onsuccess = function(){ ok(r.result); }; r.onerror = function(){ ko(r.error); }; }); }
/* modifier une entrée dans une seule transaction (rien ne se perd entre une lecture et une écriture) */
function changer(compte, f){ return base().then(function(db){ return new Promise(function(ok){ var t = db.transaction('lus', 'readwrite'), st = t.objectStore('lus'), q = st.get(compte);
  q.onsuccess = function(){ var v = f(q.result || null); if(v) st.put(v, compte); else st.delete(compte); }; t.oncomplete = ok; t.onerror = ok; t.onabort = ok; }); }); }
function toutes(){ return base().then(function(db){ return new Promise(function(ok){ var out = [], q = db.transaction('lus').objectStore('lus').openCursor(); q.onsuccess = function(){ var c = q.result; if(!c) return ok(out); out.push({compte:c.key, v:c.value}); c.continue(); }; q.onerror = function(){ ok(out); }; }); }); }
function vider(){ return base().then(function(db){ return new Promise(function(ok){ var t = db.transaction('lus', 'readwrite'); t.objectStore('lus').clear(); t.oncomplete = ok; t.onerror = ok; }); }); }
self.addEventListener('message', function(e){
  var m = e.data || {};
  if(m.type === 'tamtam_vider'){ e.waitUntil(vider()); return; }
  if(m.type !== 'tamtam_lus' || !/^https:\/\//.test(m.api || '') || !Array.isArray(m.ids) || typeof m.compte !== 'string' || !m.compte) return;
  e.waitUntil(changer(m.compte, function(f){ f = f && f.api === m.api ? f : {api:m.api, ids:[]}; f.token = m.token || ''; m.ids.forEach(function(id){ if(typeof id === 'string' && f.ids.indexOf(id) < 0) f.ids.push(id); }); f.ids = f.ids.slice(-2000); return f; }));
});
function envoyer(x){ var f = x.v; if(!f || !f.ids || !f.ids.length) return Promise.resolve(); var lot = f.ids.slice(0, 500);
  return fetch(f.api + '/v1/notifications/lu', {method:'POST', mode:'cors', headers:Object.assign({'Content-Type':'application/json'}, f.token ? {Authorization:'Bearer ' + f.token} : {}), body:JSON.stringify({ids:lot})})
    .then(function(r){
      /* envoyé, ou refusé pour de bon (400, 403, 404) : ces identifiants sortent de la file ; 401 : le jeton est périmé, on l'oublie et on attend que la page en donne un nouveau */
      if(r.ok || r.status === 400 || r.status === 403 || r.status === 404) return changer(x.compte, function(g){ if(!g) return null; g.ids = g.ids.filter(function(id){ return lot.indexOf(id) < 0; }); return g.ids.length ? g : null; });
      if(r.status === 401) return changer(x.compte, function(g){ if(g) g.token = ''; return g; });
      throw new Error('HTTP ' + r.status);   /* 429, 5xx : le navigateur réessaiera plus tard */
    }); }
self.addEventListener('sync', function(e){
  if(e.tag !== 'tamtam-lu') return;
  e.waitUntil(toutes().then(function(l){ return Promise.all(l.filter(function(x){ return x.v && x.v.token; }).map(envoyer)); }));
});

/* ── L'accueil installable (même service, une seule portée : deux services sur la même portée se remplaceraient) ──
   On garde une copie de l'accueil (et de son manifeste, de ses icônes) pour l'ouvrir sans réseau. Réseau d'abord.
   Jamais les réponses du serveur (/v1/…). Sans réseau, seule une ouverture de l'accueil reçoit la copie de l'accueil. */
var NV_ACCUEIL_CACHE = 'nv-accueil-1', NV_ACCUEIL = ['NV_MODULE_Home.html', 'nv-accueil.webmanifest', 'icones/nv-192.png', 'icones/nv-512.png'];
self.addEventListener('install', function(e){ e.waitUntil(caches.open(NV_ACCUEIL_CACHE).then(function(c){ return Promise.all(NV_ACCUEIL.map(function(p){ return c.add(p).catch(function(){ /* une pièce manque : on garde le reste */ }); })); })); });
self.addEventListener('activate', function(e){ e.waitUntil(caches.keys().then(function(l){ return Promise.all(l.filter(function(k){ return k.indexOf('nv-accueil-') === 0 && k !== NV_ACCUEIL_CACHE; }).map(function(k){ return caches.delete(k); })); })); });
self.addEventListener('fetch', function(e){ var r = e.request, u = new URL(r.url);
  if(r.method !== 'GET' || u.origin !== self.location.origin || /\/v1\//.test(u.pathname)) return;
  var piece = NV_ACCUEIL.filter(function(p){ return u.pathname.slice(-p.length) === p; })[0]; if(!piece) return;
  /* 4 nov. 2026 : sur un réseau très lent, la copie gardée s'ouvre après 4 secondes d'attente (le réseau reste demandé en premier) */
  e.respondWith(copieVerifiee(r, NV_ACCUEIL_CACHE, piece, piece)); });
function reseauPuisCopie(req, nom, cle, frais){ return new Promise(function(ok){ var fini = false, garde = null;
  function servir(x){ if(!fini && x){ fini = true; ok(x); } }
  caches.open(nom).then(function(c){ return c.match(cle); }).then(function(m){ garde = m || null; }).catch(function(){});
  var minuteur = setTimeout(function(){ if(garde) servir(garde.clone()); }, 4000);
  /* « frais » : la carte des versions annonce un fichier changé, on redemande au site sans la copie du navigateur (une réponse 304 si rien n'a bougé) */
  var dem = frais ? fetch(req.url, {cache:'no-cache', credentials:'same-origin'}).then(function(rep){ return rep.redirected ? fetch(req) : rep; }) : fetch(req);
  dem.then(function(rep){ clearTimeout(minuteur); if(rep && rep.ok && rep.type === 'basic' && !rep.redirected) garder(nom, cle, rep); servir(rep); })
    .catch(function(){ clearTimeout(minuteur); caches.open(nom).then(function(c){ return c.match(cle); }).then(function(m){ servir(m || Response.error()); }, function(){ servir(Response.error()); }); }); }); }

/* ── Les autres pages (4 novembre 2026, la vitesse) : chaque module ouvert (NV_MODULE_*.html, index.html, demo.html) est gardé
   par le téléphone. Même règle : réseau d'abord (chaque mise à jour arrive directement), la copie seulement si le réseau
   ne répond pas en 4 secondes ou s'il est coupé. Jamais l'API, ni les vidéos, ni nv-config.js. L'accueil garde sa règle ci-dessus. */
var NV_PAGES_CACHE = 'nv-pages-1';
self.addEventListener('fetch', function(e){ var r = e.request, u; try{ u = new URL(r.url); }catch(x){ return; }
  if(r.method !== 'GET' || u.origin !== self.location.origin || /\/v1\//.test(u.pathname)) return;
  if(NV_ACCUEIL.some(function(p){ return u.pathname.slice(-p.length) === p; })) return;      /* l'accueil : son propre écouteur */
  if(!/(^|\/)(NV_MODULE_[A-Za-z_]+\.html|index\.html|demo\.html)$/.test(u.pathname)) return;
  var cle = u.origin + u.pathname; e.respondWith(copieVerifiee(r, NV_PAGES_CACHE, cle, nomFichier(u)));
  /* Le Direct et la Salle Baobab prennent leurs images de cadeaux dans cadeaux3d/ : on les garde toutes une fois (bon réseau seulement),
     pour qu'aucune ne manque ensuite, même sans réseau */
  if(/NV_MODULE_(Live|Baobab)(_leger)?\.html$/.test(u.pathname)) garderCadeaux(); });

/* ── La copie VÉRIFIÉE (14 novembre 2026, la vitesse) ──
   Chaque page gardée porte l'empreinte SHA-256 de ses octets (X-NV-Sha). Le site publie version.json : l'empreinte de chaque fichier.
   Si l'empreinte de la copie est celle du site, la copie EST la version en ligne, octet pour octet : elle s'ouvre tout de suite,
   sans attendre le réseau. Sinon (nouvelle version, ou carte inconnue), on fait comme avant : réseau d'abord, la copie après 4 s ou sans réseau.
   La carte (quelques Ko) est relue au plus toutes les minutes ; plus vieille que 5 minutes, on la redemande d'abord (1,5 s au plus).
   Sur un bon réseau (4G ou Wi-Fi, jamais en économie de données), les pages déjà gardées qui ont changé sont remises à jour en arrière-plan,
   12 au plus : la prochaine ouverture est aussi immédiate. Les images 3D des cadeaux (cadeaux3d/) suivent la même règle. */
var NV_CARTE_CACHE = 'nv-carte-1', NV_IMAGES_CACHE = 'nv-images-1', CARTE = {f:null, lu:0, prom:null, s:null, ls:0, promS:null}, CARTE_FRAICHE = 5 * 60000, CARTE_RELIRE = 60000, MAJ_EN_COURS = false;
function nomFichier(u){ var s = new URL(self.registration.scope).pathname, p = u.pathname; if(p.indexOf(s) !== 0) return null; try{ return decodeURIComponent(p.slice(s.length)) || 'index.html'; }catch(e){ return null; } }
function shaDe(buf){ return crypto.subtle.digest('SHA-256', buf).then(function(h){ return Array.prototype.map.call(new Uint8Array(h), function(b){ return (b < 16 ? '0' : '') + b.toString(16); }).join(''); }); }
function garder(nom, cle, rep){ var h = new Headers(rep.headers), st = rep.status, tx = rep.statusText;
  return rep.clone().arrayBuffer().then(function(buf){ return shaDe(buf).then(function(sha){ h.set('X-NV-Sha', sha); h.delete('Content-Encoding'); h.delete('Content-Length');
    return caches.open(nom).then(function(c){ return c.put(cle, new Response(buf, {status:st, statusText:tx, headers:h})); }); }); }).catch(function(){}); }
function carteGardee(){ if(CARTE.f || CARTE.s) return Promise.resolve(CARTE);
  return caches.open(NV_CARTE_CACHE).then(function(c){ return Promise.all([c.match('carte'), c.match('maj')]); })
    .then(function(r){ return Promise.all([r[0] ? r[0].json() : null, r[1] ? r[1].json() : null]); })
    .then(function(j){ if(j[0] && j[0].f && !CARTE.f){ CARTE.f = j[0].f; CARTE.lu = +j[0].lu || 0; }
      if(j[1] && j[1].s && !CARTE.s){ CARTE.s = j[1].s; CARTE.ls = +j[1].ls || 0; } return CARTE; }).catch(function(){ return CARTE; }); }
function lireCarte(){ if(CARTE.prom) return CARTE.prom;
  CARTE.prom = fetch(new URL('version.json', self.registration.scope).href, {cache:'no-cache', credentials:'same-origin'})
    .then(function(r){ if(!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(function(j){ var f = {}; if(j && j.fichiers && typeof j.fichiers === 'object') Object.keys(j.fichiers).forEach(function(k){ var x = j.fichiers[k]; if(x && typeof x.sha256 === 'string') f[k] = x.sha256; });
      if(!Object.keys(f).length) return CARTE;
      CARTE.f = f; CARTE.lu = Date.now();
      caches.open(NV_CARTE_CACHE).then(function(c){ return c.put('carte', new Response(JSON.stringify({f:f, lu:CARTE.lu}), {headers:{'Content-Type':'application/json'}})); }).catch(function(){});
      majEnArrierePlan(); return CARTE; })
    .catch(function(){ return CARTE; }).then(function(x){ CARTE.prom = null; return x; });
  return CARTE.prom; }
/* 4 déc. 2026 (audit de lecture) : pour les PAGES, la petite carte maj.json (≈ 3 Ko, au lieu des ≈ 50 Ko de version.json) suffit :
   elle donne les 16 premiers signes de l'empreinte de chaque page. Sans « s » (ancien site), on lit version.json comme avant. */
function lireMaj(){ if(CARTE.promS) return CARTE.promS;
  CARTE.promS = fetch(new URL('maj.json', self.registration.scope).href + '?t=' + Date.now(), {cache:'no-store', credentials:'same-origin'})
    .then(function(r){ if(!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(function(j){ var s = j && j.s && typeof j.s === 'object' ? j.s : null; if(!s || !Object.keys(s).length) return lireCarte();
      CARTE.s = s; CARTE.ls = Date.now();
      caches.open(NV_CARTE_CACHE).then(function(c){ return c.put('maj', new Response(JSON.stringify({s:s, ls:CARTE.ls}), {headers:{'Content-Type':'application/json'}})); }).catch(function(){});
      majEnArrierePlan(); return CARTE; })
    .catch(function(){ return lireCarte(); }).then(function(x){ CARTE.promS = null; return x; });
  return CARTE.promS; }
function estPage(fichier){ return !!fichier && /\.html$/.test(fichier); }
/* la copie est-elle la version annoncée ? null = la carte ne dit rien de ce fichier */
function annonce(fichier, sha){ if(!fichier || !sha) return null;
  if(estPage(fichier) && CARTE.s && typeof CARTE.s[fichier] === 'string') return sha.slice(0, CARTE.s[fichier].length) === CARTE.s[fichier];
  if(CARTE.f && typeof CARTE.f[fichier] === 'string') return CARTE.f[fichier] === sha;
  return null; }
function auPlus(p, ms){ return Promise.race([p, new Promise(function(ok){ setTimeout(ok, ms); })]); }
/* 4 déc. 2026 : la copie juste d'après la DERNIÈRE carte connue s'ouvre TOUT DE SUITE, même si la carte a plus de 5 minutes ;
   la carte est relue en arrière-plan (au plus une fois par minute). Si le site a changé entre-temps, la nouvelle version est gardée
   en arrière-plan pour la prochaine ouverture, et la page ouverte le sait par sa mise à jour automatique (nv_maj).
   On n'attend (1,5 s au plus) que si la copie n'est pas celle de la carte et que la carte est vieille. Les langues portent leur
   empreinte dans leur nom : une copie gardée est toujours juste. */
function copieVerifiee(req, nom, cle, fichier){
  return Promise.all([caches.open(nom).then(function(c){ return c.match(cle); }).catch(function(){ return null; }), carteGardee()]).then(function(r){
    var garde = r[0], sha = garde && garde.headers.get('X-NV-Sha'), page = estPage(fichier);
    var relire = page ? lireMaj : lireCarte, lu = page && CARTE.s ? CARTE.ls : CARTE.lu;
    if(garde && sha && nom === NV_LANGUES_CACHE){ return garde; }
    if(!sha){ relire(); return reseauPuisCopie(req, nom, cle); }
    if(annonce(fichier, sha) === true){ if(Date.now() - lu > CARTE_RELIRE) relire(); return garde; }
    if(Date.now() - lu < CARTE_FRAICHE && annonce(fichier, sha) === false) return reseauPuisCopie(req, nom, cle, true);
    return auPlus(relire(), 1500).then(function(){ return annonce(fichier, sha) === true ? garde : reseauPuisCopie(req, nom, cle, true); });
  }).catch(function(){ return reseauPuisCopie(req, nom, cle); }); }
function bonReseau(){ var c = self.navigator && self.navigator.connection; if(!c) return true; if(c.saveData) return false; return !c.effectiveType || c.effectiveType === '4g'; }
function majEnArrierePlan(){ if(MAJ_EN_COURS || !bonReseau()) return; MAJ_EN_COURS = true; var travaux = [];
  /* quelques secondes d'abord : la page qu'on ouvre garde tout le réseau pour elle */
  new Promise(function(ok){ setTimeout(ok, 6000); }).then(function(){ return Promise.all([NV_ACCUEIL_CACHE, NV_PAGES_CACHE].map(function(nom){ return caches.open(nom).then(function(c){ return c.keys().then(function(ks){ return Promise.all(ks.map(function(k){ return c.match(k).then(function(rep){
    var fi = nomFichier(new URL(k.url)); if(fi && rep && annonce(fi, rep.headers.get('X-NV-Sha')) === false) travaux.push({nom:nom, cle:k, url:k.url}); }); })); }); }); })); })
  .then(function(){ return travaux.slice(0, 12).reduce(function(p, t){ return p.then(function(){ return fetch(t.url, {cache:'no-cache', credentials:'same-origin'})
      .then(function(rep){ if(rep.ok && rep.type === 'basic' && !rep.redirected){ var copie = rep.clone(); return garder(t.nom, t.cle, rep).then(function(){ return copie.text(); }).then(languesSuivre); } }).catch(function(){}); }); }, Promise.resolve()); })
  .catch(function(){}).then(function(){ MAJ_EN_COURS = false; }); }
self.addEventListener('fetch', function(e){ var r = e.request, u; try{ u = new URL(r.url); }catch(x){ return; }
  if(r.method !== 'GET' || u.origin !== self.location.origin || !/\/cadeaux3d\/[0-9a-f_-]+\.webp$/i.test(u.pathname)) return;
  e.respondWith(copieVerifiee(r, NV_IMAGES_CACHE, u.origin + u.pathname, nomFichier(u))); });
/* une page (ou un essai) peut demander de relire la carte tout de suite : {type:'nv_carte_relire'} */
self.addEventListener('message', function(e){ var m = e.data || {}; if(m.type === 'nv_carte_relire'){ CARTE.lu = 0; CARTE.ls = 0; var port = e.ports && e.ports[0];
  e.waitUntil(lireMaj().then(function(){ if(port) try{ port.postMessage({type:'nv_carte_relue'}); }catch(x){} })); } });   /* 29 nov. 2026 : réponse pour la mise à jour automatique */
/* les images 3D des cadeaux, gardées toutes une fois par le téléphone (14 nov. 2026) : seulement sur un bon réseau, 12 s après l'ouverture,
   une à la fois, seulement celles qui manquent ou qui ont changé (empreinte de version.json) */
var CADEAUX_FAIT = false;
function garderCadeaux(){ if(CADEAUX_FAIT || !bonReseau()) return; CADEAUX_FAIT = true;
  new Promise(function(ok){ setTimeout(ok, 12000); }).then(function(){ return carteGardee(); }).then(function(){ return CARTE.f ? CARTE : lireCarte(); }).then(function(){
    var f = CARTE.f || {}, l = Object.keys(f).filter(function(k){ return /^cadeaux3d\/[0-9a-f_-]+\.webp$/i.test(k); });
    return caches.open(NV_IMAGES_CACHE).then(function(c){ return l.reduce(function(p, k){ return p.then(function(){ if(!bonReseau()) return;
      var url = new URL(k, self.registration.scope).href;
      return c.match(url).then(function(m){ if(m && m.headers.get('X-NV-Sha') === f[k]) return;
        return fetch(url, {credentials:'same-origin'}).then(function(rep){ if(rep.ok && rep.type === 'basic' && !rep.redirected) return garder(NV_IMAGES_CACHE, url, rep); }).catch(function(){}); }); }); }, Promise.resolve()); }); })
  .catch(function(){}).then(function(){ /* réessayé à la prochaine vie du service si le réseau a manqué */ }); }

/* ── Une seule langue par page (30 novembre 2026, audit de lecture, étape 7) ──
   Les dictionnaires des 10 autres langues sont de petits fichiers à côté des pages : langues/<Page>/<xx>.<empreinte>.js.
   Le nom change quand le contenu change : une copie gardée est donc toujours juste. Même règle que les pages (copie vérifiée).
   Quand une page est remise à jour en arrière-plan, les nouveaux fichiers des langues déjà utilisées sur ce téléphone suivent. */
var NV_LANGUES_CACHE = 'nv-langues-1', RE_LANGUE = /\/langues\/[A-Za-z_]+\/[a-z]{2}\.[0-9a-f]{10}\.js$/;
self.addEventListener('fetch', function(e){ var r = e.request, u; try{ u = new URL(r.url); }catch(x){ return; }
  if(r.method !== 'GET' || u.origin !== self.location.origin || !RE_LANGUE.test(u.pathname)) return;
  e.respondWith(copieVerifiee(r, NV_LANGUES_CACHE, u.origin + u.pathname, nomFichier(u))); });
function languesSuivre(texte){ var m = /\/\*NVL\*\/(\{.*?\})\/\*NVL\*\//.exec(texte || ''), man; if(!m) return; try{ man = JSON.parse(m[1]); }catch(e){ return; }
  if(!man || !man.l || typeof man.b !== 'string') return;
  return caches.open(NV_LANGUES_CACHE).then(function(c){ return c.keys().then(function(ks){
    var base = new URL(man.b, self.registration.scope).href, faits = [];
    Object.keys(man.l).forEach(function(l){ var neuf = base + man.l[l].f;
      var deja = ks.some(function(k){ return k.url.indexOf(base + l + '.') === 0; }), present = ks.some(function(k){ return k.url === neuf; });
      if(deja && !present) faits.push(fetch(neuf, {credentials:'same-origin'}).then(function(rep){ if(rep.ok && rep.type === 'basic' && !rep.redirected) return garder(NV_LANGUES_CACHE, neuf, rep); }).catch(function(){})); });
    return Promise.all(faits); }); }).catch(function(){}); }

/* ── Les vidéos (4 déc. 2026) : la lecture immédiate, partout dans le monde ──
   Comme les grandes plateformes : le téléphone garde le DÉBUT de chaque vidéo (quelques secondes, 1,5 Mo au plus) ;
   – le début des vidéos SUIVANTES est préparé pendant qu'on regarde (Iris le demande, jamais en économie de données) ;
   – le début de chaque vidéo regardée reste gardé : y revenir est immédiat.
   La suite de la vidéo vient toujours du réseau, morceau par morceau. 60 vidéos au plus ; une adresse signée (vidéo non
   publique) n'est jamais gardée plus de 50 minutes. Seulement les fichiers vidéo de NEURAVID (/v1/medias/), seulement
   si le serveur donne la taille totale (Content-Range) ; sinon, rien ne change : le réseau comme avant. */
var NV_VIDEOS_CACHE = 'nv-videos-1', VID_MAX = 60, VID_OCTETS = 1048576, VID_OCTETS_MAX = 1572864, VID_SIGNEE_MS = 3000000, VID_PREP = {};
function vidCle(u){ return u.origin + u.pathname; }
function vidSignee(u){ return /\/v1\/medias\/s\//.test(u.pathname); }
function vidAdresse(url){ try{ var u = new URL(url); return /^https?:$/.test(u.protocol) && /\/v1\/medias\//.test(u.pathname) ? u : null; }catch(e){ return null; } }
function vidTotal(rep){
  var cr = rep.headers.get('Content-Range'); var m = cr && /\/(\d+)\s*$/.exec(cr); if(m) return +m[1];
  if(rep.status === 200){ var l = +rep.headers.get('Content-Length'); return l > 0 ? l : 0; }
  return 0;
}
/* l'entrée gardée : {octets du début, taille totale, type} ; null si absente ou trop vieille (adresse signée) */
function vidLire(u){
  return caches.open(NV_VIDEOS_CACHE).then(function(c){ return c.match(vidCle(u)).then(function(m){
    if(!m) return null;
    var at = +m.headers.get('X-NV-At') || 0, total = +m.headers.get('X-NV-Total') || 0;
    if(!total || (vidSignee(u) && Date.now() - at > VID_SIGNEE_MS)){ c.delete(vidCle(u)); return null; }
    return m.arrayBuffer().then(function(b){ return {octets:b, total:total, type:m.headers.get('Content-Type') || 'video/mp4', at:at}; });
  }); }).catch(function(){ return null; });
}
var VID_ECRIT = Promise.resolve();
function vidGarder(u, octets, total, type){
  if(!total || !octets || !octets.byteLength) return Promise.resolve();
  VID_ECRIT = VID_ECRIT.then(function(){ return caches.open(NV_VIDEOS_CACHE).then(function(c){
    return c.match(vidCle(u)).then(function(m){
      if(m && (+m.headers.get('Content-Length') || 0) >= octets.byteLength && (+m.headers.get('X-NV-Total') || 0) === total) return;   /* déjà autant */
      return c.put(vidCle(u), new Response(octets, {headers:{'Content-Type':type || 'video/mp4', 'Content-Length':String(octets.byteLength), 'X-NV-Total':String(total), 'X-NV-At':String(Date.now())}}))
        .then(function(){ return vidRanger(c); });
    });
  }); }).catch(function(){});
  return VID_ECRIT;
}
/* au-delà de 60 vidéos : les plus anciennes partent */
function vidRanger(c){
  return c.keys().then(function(k){ if(k.length <= VID_MAX) return;
    return Promise.all(k.map(function(r){ return c.match(r).then(function(m){ return {r:r, at:m ? +m.headers.get('X-NV-At') || 0 : 0}; }); }))
      .then(function(l){ l.sort(function(a, b){ return a.at - b.at; }); return Promise.all(l.slice(0, l.length - VID_MAX).map(function(x){ return c.delete(x.r); })); });
  });
}
/* lire au plus n octets d'un flux, puis le laisser */
function vidDebut(corps, n){
  var r = corps.getReader(), parts = [], lu = 0;
  function suite(){ return r.read().then(function(x){
    if(x.done) return fin();
    parts.push(x.value); lu += x.value.byteLength;
    if(lu >= n){ try{ r.cancel(); }catch(e){} return fin(); }
    return suite(); }); }
  function fin(){ var o = new Uint8Array(Math.min(lu, n)), p = 0; for(var i = 0; i < parts.length && p < o.length; i++){ var b = parts[i].subarray(0, o.length - p); o.set(b, p); p += b.byteLength; } return o.buffer; }
  return suite().catch(function(){ return fin(); });
}
/* préparer le début d'une vidéo (demandé par la page) ; une seule préparation à la fois par adresse */
function vidPreparer(url, n){
  var u = vidAdresse(url); if(!u || VID_LISIBLE[u.origin] === false) return Promise.resolve(false);
  n = Math.max(262144, Math.min(VID_OCTETS_MAX, +n || VID_OCTETS));
  var cle = vidCle(u); if(VID_PREP[cle]) return VID_PREP[cle];
  VID_PREP[cle] = vidLire(u).then(function(e){
    if(e && e.octets.byteLength >= Math.min(n, e.total)) return true;
    return fetch(u.href, {mode:'cors', credentials:'omit', headers:{Range:'bytes=0-' + (n - 1)}}).then(function(rep){
      if(!(rep.status === 206 || rep.status === 200)) return false;
      var total = vidTotal(rep); if(!total || (rep.status === 206 && !rep.headers.get('Content-Range'))){ VID_LISIBLE[u.origin] = false; try{ rep.body.cancel(); }catch(x){} return false; }
      VID_LISIBLE[u.origin] = true;
      return vidDebut(rep.body, n).then(function(o){ return vidGarder(u, o, total, rep.headers.get('Content-Type')).then(function(){ return true; }); });
    });
  }).catch(function(){ return false; }).then(function(ok){ delete VID_PREP[cle]; return ok; });
  return VID_PREP[cle];
}
self.addEventListener('message', function(e){ var m = e.data || {}; if(m.type !== 'nv_videos_preparer' || !Array.isArray(m.videos)) return;
  var port = e.ports && e.ports[0], l = m.videos.slice(0, 4);
  /* l'une après l'autre : la vidéo à l'écran garde le réseau */
  var p = Promise.resolve(), faites = [];
  l.forEach(function(x){ p = p.then(function(){ return vidPreparer(x && x.url, x && x.octets).then(function(ok){ if(ok) faites.push(x.url); }); }); });
  e.waitUntil(p.then(function(){ if(port) try{ port.postMessage({type:'nv_videos_prets', urls:faites}); }catch(x){} }));
});
function vidReponse(e, a, b, type){
  var fin = Math.min(b, e.octets.byteLength - 1);
  return new Response(e.octets.slice(a, fin + 1), {status:206, statusText:'Partial Content', headers:{
    'Content-Type':type || e.type, 'Content-Range':'bytes ' + a + '-' + fin + '/' + e.total, 'Content-Length':String(fin - a + 1),
    'Accept-Ranges':'bytes', 'Access-Control-Allow-Origin':'*', 'Cache-Control':'no-store'}});
}
/* le navigateur refuse de mélanger, pour une même vidéo, des réponses « faites ici » et des réponses opaques :
   si le serveur donne la taille (Content-Range lisible), toutes les réponses de cette vidéo sont faites ici ;
   sinon (ancien serveur), on n'y touche plus du tout : le réseau comme avant. Appris une fois par serveur. */
var VID_LISIBLE = {};
function vidRefaire(rep, total){
  var h = {'Content-Type':rep.headers.get('Content-Type') || 'video/mp4', 'Accept-Ranges':'bytes', 'Access-Control-Allow-Origin':'*', 'Cache-Control':'no-store'};
  var cr = rep.headers.get('Content-Range'), l = rep.headers.get('Content-Length');
  if(cr) h['Content-Range'] = cr; if(l) h['Content-Length'] = l;
  return new Response(rep.body, {status:rep.status, statusText:rep.statusText, headers:h});
}
self.addEventListener('fetch', function(ev){ var r = ev.request;
  if(r.method !== 'GET' || r.destination !== 'video') return;
  var u = vidAdresse(r.url); if(!u || VID_LISIBLE[u.origin] === false) return;
  var m = /^bytes=(\d+)-(\d*)$/.exec((r.headers.get('Range') || '').trim()); if(!m) return;
  var a = +m[1], b = m[2] === '' ? Infinity : +m[2];
  ev.respondWith(vidLire(u).then(function(e){
    /* le début est gardé : servi tout de suite (le navigateur demande la suite au réseau ensuite) */
    if(e && a < e.octets.byteLength) return vidReponse(e, a, b);
    return fetch(u.href, {mode:'cors', credentials:'omit', headers:{Range:r.headers.get('Range')}}).then(function(rep){
      var total = vidTotal(rep);
      if(!(rep.status === 206 || rep.status === 200) || !rep.body) return rep.status >= 400 ? rep : fetch(r);
      if(!total || (rep.status === 206 && !rep.headers.get('Content-Range'))){ VID_LISIBLE[u.origin] = false; try{ rep.body.cancel(); }catch(x){} return fetch(r); }
      VID_LISIBLE[u.origin] = true;
      /* le début n'était pas gardé : on garde le début de ce qui arrive (y revenir sera immédiat) */
      if(a === 0){ var copie = rep.clone(); ev.waitUntil(vidDebut(copie.body, VID_OCTETS).then(function(o){ return vidGarder(u, o, total, rep.headers.get('Content-Type')); })); }
      return vidRefaire(rep, total);
    }, function(){ return fetch(r); });
  }).catch(function(){ return fetch(r); }));
});
self.addEventListener('activate', function(e){ e.waitUntil(caches.keys().then(function(l){ return Promise.all(l.filter(function(k){ return k.indexOf('nv-videos-') === 0 && k !== NV_VIDEOS_CACHE; }).map(function(k){ return caches.delete(k); })); })); });

/* ── Les pages des boutons de l'accueil, prêtes à l'avance (26 déc. 2026, demande de Karamo) ──
   L'accueil demande, une fois au calme et sur un bon réseau, que le téléphone garde les pages que ses boutons ouvrent
   (Iris, Le Direct, Baobab, le profil, La Forge, Palabre, La Boussole, Le Tam-tam) et leur langue. Un toucher les ouvre alors
   tout de suite, depuis la copie vérifiée. Seulement les pages qui manquent ou qui ont changé ; l'une après l'autre ; 10 au plus. */
var PREP = {en:false};
self.addEventListener('message', function(e){ var m = e.data || {}; if(m.type !== 'nv_pages_preparer' || !Array.isArray(m.pages) || PREP.en || !bonReseau()) return;
  var l = m.pages.filter(function(p){ return typeof p === 'string' && /^NV_MODULE_[A-Za-z_]{2,40}\.html$/.test(p); }).slice(0, 10), langue = typeof m.langue === 'string' && /^[a-z]{2}$/.test(m.langue) ? m.langue : null;
  if(!l.length) return; PREP.en = true;
  e.waitUntil(lireMaj().then(function(){ return caches.open(NV_PAGES_CACHE); }).then(function(c){
    return l.reduce(function(p, f){ return p.then(function(){ var url = new URL(f, self.registration.scope).href;
      return c.match(url).then(function(rep){ if(rep && annonce(f, rep.headers.get('X-NV-Sha')) === true) return;
        return fetch(url, {cache:'no-cache', credentials:'same-origin'}).then(function(r){ if(!r.ok || r.type !== 'basic' || r.redirected) return;
          var copie = r.clone(); return garder(NV_PAGES_CACHE, url, r).then(function(){ return copie.text(); }).then(function(tx){ return langueDe(tx, langue); }); }); }).catch(function(){}); }); }, Promise.resolve()); })
  .catch(function(){}).then(function(){ PREP.en = false; })); });
/* la langue choisie d'une page préparée (le français est dans la page) */
function langueDe(texte, langue){ if(!langue || langue === 'fr') return; var m = /\/\*NVL\*\/(\{.*?\})\/\*NVL\*\//.exec(texte || ''), man; if(!m) return; try{ man = JSON.parse(m[1]); }catch(x){ return; }
  if(!man || !man.l || !man.l[langue] || typeof man.b !== 'string') return; var url = new URL(man.b, self.registration.scope).href + man.l[langue].f;
  return caches.open(NV_LANGUES_CACHE).then(function(c){ return c.match(url).then(function(d){ if(d) return;
    return fetch(url, {credentials:'same-origin'}).then(function(r){ if(r.ok && r.type === 'basic' && !r.redirected) return garder(NV_LANGUES_CACHE, url, r); }); }); }).catch(function(){}); }
