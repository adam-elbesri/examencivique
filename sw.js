// Fichier généré par outils/generer-pages.py à partir de outils/sw.modele.js : ne pas modifier sw.js à la main.
// Le nom du cache dépend du contenu des fichiers : toute modification publiée crée un nouveau cache.
const PREFIX = 'examen-civique-';
const CACHE = PREFIX + 'e944058129';
const FILES = [
    "./",
    "./examen-blanc/",
    "./examen-civique/",
    "./confidentialite/",
    "./questions/principes-et-valeurs/",
    "./questions/institutions/",
    "./questions/droits-et-devoirs/",
    "./questions/histoire-geographie-culture/",
    "./questions/vivre-en-france/",
    "style.css?v=89f7781feb",
    "script.js?v=379504b32d",
    "consentement.js?v=879b90d64b",
    "questions.json",
    "difficultQuestions.json",
    "manifest.webmanifest",
    "favicon.ico",
    "favicon.svg",
    "fonts/sofia-semi-condensed.woff2",
    "fonts/atkinson-next.woff2",
    "icones/icone-192.png",
    "icones/icone-512.png",
    "icones/apple-touch-icon.png"
];

self.addEventListener('install', event => {
    event.waitUntil(caches.open(CACHE)
        .then(cache => cache.addAll(FILES.map(url => new Request(url, { cache: 'reload' }))))
        .then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
    // Le préfixe protège les caches d'autres sites servis depuis la même origine (github.io)
    event.waitUntil(caches.keys()
        .then(keys => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k))))
        .then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
    const { request } = event;
    const url = new URL(request.url);
    if (request.method !== 'GET' || url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return;
    event.respondWith(request.mode === 'navigate' ? page(request) : asset(request));
});

// Pages : le réseau d'abord pour avoir la dernière version, la copie locale si le réseau manque ou traîne
async function page(request) {
    const saved = () => caches.match(request, { cacheName: CACHE, ignoreSearch: true });
    const network = fetch(request);
    network.catch(() => {});
    const slow = new Promise(resolve => setTimeout(resolve, 3000)).then(saved);
    try {
        return (await Promise.race([network, slow])) || await network;
    } catch {
        return (await saved()) || (await caches.match('./', { cacheName: CACHE })) || Response.error();
    }
}

// Autres fichiers : la copie locale d'abord, sinon le réseau
async function asset(request) {
    return (await caches.match(request, { cacheName: CACHE })) || fetch(request);
}
