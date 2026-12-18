#!/usr/bin/env python3
"""Génère les pages statiques, le sitemap et les balises de partage à partir de questions.json.

Usage : python3 outils/generer-pages.py
À relancer après TOUTE modification du site (questions, style, script, textes) :
le script met aussi à jour sw.js, qui gère la copie hors ligne des visiteurs.
"""
import hashlib, json, re
from html import escape
from pathlib import Path

# Adresse publique du site, avec la barre finale. Seul endroit à modifier pour changer de domaine.
SITE = "https://adam-elbesri.github.io/examencivique/"
MAJ = "2026-12-18"
# Code de la balise HTML de Search Console (contenu de google-site-verification)
VERIFICATION_GOOGLE = "aduNR3aiG9BC29NTuQtjO6Inpk_EGyDooEyTHypUn1E"

RACINE = Path(__file__).resolve().parent.parent
empreinte = lambda *f: hashlib.sha256(b"".join((RACINE / n).read_bytes() for n in f)).hexdigest()[:10]
CSS, JS, CONSENT = empreinte("style.css"), empreinte("script.js"), empreinte("consentement.js")
QUESTIONS = json.loads((RACINE / "questions.json").read_text(encoding="utf-8"))
PDF = "documents/examen-civique-naturalisation-questions-de-connaissance-20251212.pdf"

SOURCE_LISTE = "https://www.immigration.interieur.gouv.fr/documentation/guides-textes-et-brochures/questions-de-connaissance-pour-lexamen-civique-nationalite-francaise.html"
SOURCE_SP = "https://www.service-public.gouv.fr/particuliers/actualites/A18713"
SOURCE_NAT = "https://www.service-public.gouv.fr/particuliers/vosdroits/F2213"
SOURCE_MANUEL = "https://www.france-education-international.fr/document/manuelcandidatexamencivique"
CENTRES = "https://www.france-education-international.fr/centres-d-examen/carte?type-centre=examen_civique"

r = lambda a, b: list(range(a, b + 1))
# Sous-parties : indices dans questions.json (la couverture complète est vérifiée plus bas)
THEMES = [
    dict(cat="Principes et valeurs de la République", nom="Principes et valeurs de la République", slug="principes-et-valeurs",
         intro="Ce thème porte sur la devise, les symboles, les libertés et la laïcité. Retenez bien la loi de 1905 : elle revient dans plusieurs questions.",
         parties=[("Devise, symboles et libertés", r(0, 22) + [24]), ("Laïcité", [23] + r(25, 37))]),
    dict(cat="Système institutionnel et politique", nom="Système institutionnel et politique", slug="institutions",
         intro="Ce thème porte sur les élections, les pouvoirs, les collectivités et l'Union européenne. Les durées de mandat se confondent facilement : 5 ans pour le président et les députés, 6 ans pour les sénateurs et les maires.",
         parties=[("Élections, lois et pouvoirs", r(38, 62) + [65, 67, 70]), ("Organisation de l'État et des collectivités", [63, 64, 66, 68, 69] + r(71, 76)), ("Union européenne", r(77, 92))]),
    dict(cat="Droits et devoirs", nom="Droits et devoirs", slug="droits-et-devoirs",
         intro="Ce thème porte sur les droits fondamentaux, les limites fixées par la loi et les obligations de chacun. La Déclaration des droits de l'homme et du citoyen de 1789 est la réponse à plusieurs questions.",
         parties=[("Droits et libertés", r(93, 108) + [121]), ("Devoirs et obligations", r(109, 120) + r(122, 129))]),
    dict(cat="Histoire géographie et culture", nom="Histoire, géographie et culture", slug="histoire-geographie-culture",
         intro="C'est le thème le plus long de la liste officielle. Apprenez d'abord les grandes dates, puis les territoires, puis les artistes et les écrivains.",
         parties=[("Histoire", r(130, 163) + [232, 222]), ("Géographie", [218, 219, 221] + r(223, 229) + r(233, 245)),
                  ("Culture et patrimoine", r(164, 173) + [220, 230, 231, 257] + r(246, 256))]),
    dict(cat="Vivre dans la société française", nom="Vivre dans la société française", slug="vivre-en-france",
         intro="Ce thème porte sur la vie quotidienne : les démarches, la santé, le travail et l'école. Retenez les numéros d'urgence : 17 pour la police, 15 pour le SAMU.",
         parties=[("Famille, logement et démarches", r(174, 180) + r(183, 186)), ("Santé et urgences", [181, 182] + r(187, 194)),
                  ("Travail", r(195, 205)), ("École et enfants", r(206, 217))]),
]
for t in THEMES:
    prevu = sorted(i for _, ids in t["parties"] for i in ids)
    reel = [i for i, q in enumerate(QUESTIONS) if q["category"] == t["cat"]]
    assert prevu == reel, f"{t['nom']} : sous-parties à mettre à jour, écart {set(prevu) ^ set(reel)}"
    t["n"], t["url"] = len(reel), f"questions/{t['slug']}/"


def typo(s):
    return escape(re.sub(r" ([?!:;»])", "\u00a0\\1", s), quote=False)


def balises(url, titre, desc, donnees):
    e = lambda s: escape(s, quote=True)
    ld = json.dumps({"@context": "https://schema.org", "@graph": donnees}, ensure_ascii=False).replace("</", "<\\/")
    verif = f'    <meta name="google-site-verification" content="{VERIFICATION_GOOGLE}">\n' if VERIFICATION_GOOGLE and not url else ""
    return f"""{verif}    <link rel="canonical" href="{SITE}{url}">
    <meta property="og:type" content="website">
    <meta property="og:locale" content="fr_FR">
    <meta property="og:site_name" content="Examen civique">
    <meta property="og:title" content="{e(titre)}">
    <meta property="og:description" content="{e(desc)}">
    <meta property="og:url" content="{SITE}{url}">
    <meta property="og:image" content="{SITE}partage.png">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta property="og:image:alt" content="Examen civique de naturalisation : entraînement et examen blanc gratuits">
    <meta name="twitter:card" content="summary_large_image">
    <script type="application/ld+json">{ld}</script>"""


def pied(base):
    themes = "\n".join(f'                <li><a href="{base}{t["url"]}">{t["nom"]}</a></li>' for t in THEMES)
    return f"""<footer class="site-footer">
    <div class="wrap footer-cols">
        <div>
            <h2>Questions et réponses</h2>
            <ul>
{themes}
            </ul>
        </div>
        <div>
            <h2>Se préparer</h2>
            <ul>
                <li><a href="{base}examen-blanc/">Examen blanc</a></li>
                <li><a href="{base}examen-civique/">Comprendre l'examen civique</a></li>
                <li><a href="{base}{PDF}">Liste officielle des questions (PDF)</a></li>
                <li><a href="{base}confidentialite/">Confidentialité</a></li>
                <li><button type="button" class="link" data-cookies>Gérer les cookies</button></li>
            </ul>
        </div>
        <p>Ce site prépare aux questions de connaissance de l'examen civique pour la naturalisation. Il ne couvre pas les questions de mise en situation.</p>
    </div>
</footer>"""


INDEX = (RACINE / "index.html").read_text(encoding="utf-8")
INDEX = re.sub(r"style\.css\?v=\w+", f"style.css?v={CSS}", INDEX)
INDEX = re.sub(r"script\.js\?v=\w+", f"script.js?v={JS}", INDEX)
INDEX = re.sub(r"consentement\.js\?v=\w+", f"consentement.js?v={CONSENT}", INDEX)
LOGO = re.search(r'<svg class="brand-mark".*?</svg>', INDEX, re.S)[0]


def fil(*etapes):
    return {"@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": i, "name": n, "item": SITE + u} for i, (n, u) in enumerate((("Accueil", ""),) + etapes, 1)]}


def page(url, titre, desc, h1, corps, donnees, courant=""):
    base = "../" * url.count("/")
    nav = "".join(
        f'\n            <a href="{base}{u}"{" aria-current=" + chr(34) + "page" + chr(34) if u == courant else ""}>{n}</a>'
        for n, u in (("Thèmes", "#entrainement"), ("Examen blanc", "examen-blanc/"), ("Résultats", "#resultats"), ("L'examen", "examen-civique/")))
    html = f"""<!DOCTYPE html>
<!-- Page générée par outils/generer-pages.py : ne pas modifier à la main -->
<html lang="fr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>{escape(titre)}</title>
    <meta name="description" content="{escape(desc)}">
    <meta name="theme-color" content="#17397f">
    <link rel="icon" href="{base}favicon.ico" sizes="32x32">
    <link rel="icon" type="image/svg+xml" href="{base}favicon.svg">
    <link rel="apple-touch-icon" href="{base}icones/apple-touch-icon.png">
    <link rel="manifest" href="{base}manifest.webmanifest">
    <link rel="preload" href="{base}fonts/sofia-semi-condensed.woff2" as="font" type="font/woff2" crossorigin>
    <link rel="preload" href="{base}fonts/atkinson-next.woff2" as="font" type="font/woff2" crossorigin>
    <link rel="stylesheet" href="{base}style.css?v={CSS}">
{balises(url, titre, desc, donnees)}

    <script defer src="{base}consentement.js?v={CONSENT}"></script>
</head>
<body>
<a class="skip" href="#contenu">Aller au contenu</a>
<header class="site-header">
    <div class="wrap header-row">
        <a class="brand" href="{base}">
            {LOGO}
            <span>Examen civique</span>
        </a>
        <nav class="site-nav" aria-label="Navigation principale">{nav}
        </nav>
    </div>
</header>
<main id="contenu" class="wrap narrow article" tabindex="-1">
    <nav class="crumbs" aria-label="Fil d'Ariane"><a href="{base}">Accueil</a> <span aria-hidden="true">/</span> <span aria-current="page">{h1}</span></nav>
    <h1>{h1}</h1>
{corps.replace("{base}", base)}
</main>
{pied(base)}
<script>if ("serviceWorker" in navigator) navigator.serviceWorker.register("{base}sw.js").catch(() => {{}});</script>
</body>
</html>
"""
    cible = RACINE / url / "index.html"
    cible.parent.mkdir(parents=True, exist_ok=True)
    cible.write_text(html, encoding="utf-8")


# ---------- Une page par thème ----------
for k, t in enumerate(THEMES):
    ancre = lambda i: f"partie-{i}"
    sommaire = "".join(f'\n        <li><a href="#{ancre(i)}">{typo(n)}</a> ({len(ids)} questions)</li>' for i, (n, ids) in enumerate(t["parties"], 1))
    blocs = ""
    for i, (nom, ids) in enumerate(t["parties"], 1):
        lignes = "".join(
            f'\n        <div><dt>{typo(QUESTIONS[q]["question"])}</dt><dd>{typo(QUESTIONS[q]["answers"][QUESTIONS[q]["correct"]])}</dd></div>' for q in ids)
        blocs += f'\n    <h2 id="{ancre(i)}">{typo(nom)}</h2>\n    <dl class="qa">{lignes}\n    </dl>'
    suivant = THEMES[(k + 1) % len(THEMES)]
    corps = f"""    <p class="lead">Les {t["n"]} questions de connaissance de ce thème pour l'examen civique de naturalisation, avec la bonne réponse.</p>
    <p>{typo(t["intro"])}</p>
    <div class="actions">
        <a class="btn btn-primary" href="{{base}}#quiz-{t["slug"]}">S'entraîner sur ce thème</a>
    </div>
    <ul class="toc">{sommaire}
    </ul>{blocs}
    <p class="source-note">Les questions viennent de la <a href="{{base}}{PDF}">liste officielle (PDF)</a> du <a href="{SOURCE_LISTE}">ministère de l'Intérieur</a>, datée du 12 décembre 2025. Le ministère ne publie pas les réponses dans ce document : celles de cette page ne sont pas des réponses officielles.</p>
    <div class="actions">
        <a class="btn btn-primary" href="{{base}}#quiz-{t["slug"]}">S'entraîner sur ce thème</a>
        <a class="btn btn-quiet" href="{{base}}{suivant["url"]}">Thème suivant : {suivant["nom"]}</a>
    </div>"""
    titre = f"{t['nom']} : {t['n']} questions-réponses | Examen civique"
    desc = f"Examen civique de naturalisation : les {t['n']} questions officielles du thème « {t['nom']} » avec leurs réponses, et un quiz gratuit pour s'entraîner."
    donnees = [fil((t["nom"], t["url"])), {
        "@type": "Quiz", "name": f"Examen civique : {t['nom']}", "url": SITE + t["url"], "inLanguage": "fr",
        "about": {"@type": "Thing", "name": "Examen civique de naturalisation"},
        "hasPart": [{"@type": "Question", "eduQuestionType": "Flashcard", "text": q["question"],
                     "acceptedAnswer": {"@type": "Answer", "text": q["answers"][q["correct"]]}}
                    for _, ids in t["parties"] for q in (QUESTIONS[i] for i in ids)]}]
    page(t["url"], titre, desc, t["nom"], corps, donnees)

# ---------- Examen blanc ----------
liens = "".join(f'\n        <li><a href="{{base}}{t["url"]}">{t["nom"]}</a> ({t["n"]} questions)</li>' for t in THEMES)
page("examen-blanc/", "Examen civique blanc gratuit 2027 : 40 questions en 45 minutes",
     "Passez un examen civique blanc gratuit pour la naturalisation : 40 questions de connaissance, 45 minutes, seuil de réussite à 32. Correction à la fin, sans inscription.",
     "Examen civique blanc gratuit", f"""    <p class="lead">40 questions de connaissance, 45 minutes, 32 bonnes réponses pour réussir. Sans inscription.</p>
    <div class="actions">
        <a class="btn btn-primary" href="{{base}}#quiz-examen">Commencer l'examen</a>
    </div>
    <p>Le chronomètre démarre dès que vous commencez.</p>
    <h2>Comment ça marche</h2>
    <ul class="bullets">
        <li>Les 40 questions sont tirées au hasard parmi les {len(QUESTIONS)} questions de la liste officielle pour la naturalisation.</li>
        <li>Chaque question a une seule bonne réponse.</li>
        <li>Vous pouvez passer une question, revenir en arrière et changer de réponse.</li>
        <li>À la fin, vous voyez votre score, votre résultat par thème et la correction de vos erreurs.</li>
    </ul>
    <h2>La différence avec le vrai examen</h2>
    <p>Le jour de l'examen, les 40 questions se composent de 28 questions de connaissance et de 12 questions de mise en situation. Ici, les 40 questions sont toutes des questions de connaissance. Réussir cet examen blanc ne suffit donc pas à savoir si vous êtes prêt pour les mises en situation.</p>
    <h2>Réviser avant de commencer</h2>
    <ul class="bullets">{liens}
    </ul>
    <p><a href="{{base}}examen-civique/">Comprendre le format et les règles de l'examen civique</a></p>
    <p class="source-note">Source : <a href="{SOURCE_SP}">Service-Public, présentation de l'examen civique</a>.</p>""",
     [fil(("Examen blanc", "examen-blanc/"))], "examen-blanc/")

# ---------- Comprendre l'examen ----------
page("examen-civique/", "Examen civique et naturalisation : format, seuil, qui est concerné",
     "Examen civique pour la naturalisation : 40 questions, 45 minutes, 32 bonnes réponses. Qui doit le passer, comment s'inscrire, que faire en cas d'échec.",
     "Comprendre l'examen civique", f"""    <p class="lead">Depuis le 1er janvier 2026, il faut réussir l'examen civique pour demander la naturalisation française.</p>
    <h2>L'examen en bref</h2>
    <dl class="facts">
        <div><dt>Questions</dt><dd>40 questions à choix multiples, en français : 28 de connaissance et 12 de mise en situation</dd></div>
        <div><dt>Durée</dt><dd>45 minutes au maximum</dd></div>
        <div><dt>Pour réussir</dt><dd>32 bonnes réponses sur 40, soit 80&nbsp;%</dd></div>
        <div><dt>Notation</dt><dd>1 point par bonne réponse, 0 pour une erreur ou une absence de réponse</dd></div>
        <div><dt>Support</dt><dd>Ordinateur ou tablette, dans un centre agréé</dd></div>
        <div><dt>Attestation</dt><dd>Valable sans limite de temps</dd></div>
    </dl>
    <h2>Qui est concerné</h2>
    <p>L'examen existe en trois versions, appelées «&nbsp;mentions&nbsp;» :</p>
    <ul class="bullets">
        <li><strong>Naturalisation</strong>, pour demander la nationalité française. C'est la mention que ce site prépare.</li>
        <li><strong>Carte de résident</strong>, pour une première demande.</li>
        <li><strong>Carte de séjour pluriannuelle</strong>, pour une première demande.</li>
    </ul>
    <p>Le renouvellement d'une carte de séjour pluriannuelle ou d'une carte de résident ne demande pas de passer l'examen. Les listes de questions changent selon la mention : si vous demandez une carte, utilisez la <a href="https://formation-civique.interieur.gouv.fr/examen-civique/">liste officielle qui correspond à votre titre</a>.</p>
    <h2>Les cinq thèmes</h2>
    <p>Ce site propose toutes les questions de connaissance de la mention naturalisation, avec leurs réponses :</p>
    <ul class="bullets">{liens}
    </ul>
    <h2>Les questions de mise en situation</h2>
    <p>Elles comptent pour 12 questions sur 40. <strong>Ce site ne les couvre pas.</strong> Complétez votre préparation avec les <a href="https://formation-civique.interieur.gouv.fr/">fiches officielles du ministère de l'Intérieur</a>.</p>
    <h2>S'inscrire</h2>
    <p>L'examen se passe avant de déposer la demande de naturalisation, dans un centre agréé. Chaque centre fixe son tarif. <a href="{CENTRES}">Trouver un centre agréé par France Éducation international</a>.</p>
    <h2>Le jour de l'examen</h2>
    <ul class="bullets">
        <li>Apportez votre titre de séjour en cours de validité. Les ressortissants de l'Union européenne présentent un passeport ou une carte d'identité.</li>
        <li>Arrivez à l'heure : aucun retard n'est accepté.</li>
        <li>Le téléphone, les écouteurs et les documents sont interdits.</li>
        <li>Toute sortie de la salle est définitive.</li>
    </ul>
    <h2>Après l'examen</h2>
    <p>Dans les centres de France Éducation international, l'attestation est disponible en ligne 12 heures après l'épreuve. En cas d'échec, vous pouvez vous réinscrire dès que vous avez vos résultats, avec un délai de 24 heures entre deux passages.</p>
    <h2>Handicap et santé</h2>
    <p>Si votre état de santé ou un handicap le nécessite, vous pouvez demander un aménagement, par exemple du temps supplémentaire, ou une dispense. Il faut un certificat médical conforme au modèle officiel.</p>
    <div class="actions">
        <a class="btn btn-primary" href="{{base}}examen-blanc/">Passer un examen blanc</a>
    </div>
    <div class="source-note">
        <p>Sources, consultées le 18 décembre 2026 :</p>
        <ul class="bullets">
            <li><a href="{SOURCE_SP}">Service-Public, présentation de l'examen civique</a></li>
            <li><a href="{SOURCE_NAT}">Service-Public, naturalisation française par décret</a></li>
            <li><a href="{SOURCE_MANUEL}">France Éducation international, manuel du candidat, septembre 2026 (PDF)</a></li>
        </ul>
        <p>Les règles peuvent changer. Vérifiez-les sur ces pages avant de vous inscrire.</p>
    </div>""",
     [fil(("Comprendre l'examen civique", "examen-civique/"))], "examen-civique/")

# ---------- Confidentialité ----------
page("confidentialite/", "Confidentialité et cookies | Examen civique",
     "Quelles données ce site utilise, à quoi servent les cookies de mesure d'audience et comment changer d'avis.",
     "Confidentialité et cookies", """    <p class="lead">Vous pouvez utiliser tout le site sans compte et sans accepter de cookies.</p>
    <h2>Ce qui reste sur votre appareil</h2>
    <p>Vos scores, vos erreurs, vos questions marquées, vos réglages et votre choix sur les cookies sont enregistrés dans votre navigateur. Le site ne les envoie nulle part. Pour les supprimer, effacez les données de ce site dans les réglages de votre navigateur.</p>
    <h2>La mesure d'audience</h2>
    <p>Si vous acceptez, le site utilise Google Analytics pour savoir combien de personnes le visitent et quelles pages elles lisent.</p>
    <ul class="bullets">
        <li><strong>Base légale :</strong> votre consentement.</li>
        <li><strong>Données :</strong> pages vues, date, type d'appareil et de navigateur, zone géographique approximative, site de provenance, identifiant stocké dans un cookie.</li>
        <li><strong>Destinataires :</strong> l'éditeur du site et Google, qui peut traiter ces données hors de l'Union européenne. Voir les <a href="https://policies.google.com/privacy?hl=fr">règles de confidentialité de Google</a>.</li>
        <li><strong>Durée des cookies :</strong> six mois au maximum. Ils s'appellent <code>_ga</code> et <code>_ga_</code> suivi d'un identifiant.</li>
    </ul>
    <p>Tant que vous n'avez pas accepté, rien n'est chargé depuis Google. Votre choix est gardé six mois, puis le site vous le redemande.</p>
    <h2>Changer d'avis</h2>
    <p>Vous pouvez modifier votre choix à tout moment. Si vous refusez, les cookies de mesure d'audience sont supprimés.</p>
    <div class="actions"><button type="button" class="btn btn-quiet" data-cookies>Gérer les cookies</button></div>
    <h2>L'hébergement</h2>
    <p>Le site est hébergé par GitHub Pages, qui enregistre l'adresse IP des visiteurs pour des raisons de sécurité. Voir la <a href="https://docs.github.com/fr/site-policy/privacy-policies/github-general-privacy-statement">déclaration de confidentialité de GitHub</a>.</p>
    <h2>Vos droits et le contact</h2>
    <p>Le site est édité par le titulaire du compte GitHub <a href="https://github.com/adam-elbesri">adam-elbesri</a>. Vous pouvez demander l'accès à vos données ou leur suppression en <a href="https://github.com/adam-elbesri/examencivique/issues">écrivant sur la page du projet</a>. Cette page est publique : n'y mettez pas d'informations personnelles. Vous pouvez aussi adresser une réclamation à la <a href="https://www.cnil.fr/fr/plaintes">CNIL</a>.</p>""",
     [fil(("Confidentialité", "confidentialite/"))])

# ---------- Accueil : balises, liens vers les thèmes et pied de page ----------
titre = re.search(r"<title>(.*?)</title>", INDEX)[1]
desc = re.search(r'<meta name="description" content="(.*?)">', INDEX)[1]
liens_accueil = "\n".join(f'                <li><a href="{t["url"]}">{t["nom"]}</a></li>' for t in THEMES)
for nom, contenu in (
    ("balises", balises("", titre, desc, [{"@type": "WebSite", "name": "Examen civique", "url": SITE, "inLanguage": "fr", "description": desc}])),
    ("lecture", liens_accueil),
    ("pied", pied("")),
):
    INDEX, n = re.subn(rf"(<!-- {nom} -->).*?(<!-- /{nom} -->)", lambda m: f"{m[1]}\n{contenu}\n{m[2]}", INDEX, flags=re.S)
    assert n == 1, f"repère « {nom} » introuvable dans index.html"
(RACINE / "index.html").write_text(INDEX, encoding="utf-8")

# ---------- Sitemap et robots ----------
urls = ["", "examen-blanc/", "examen-civique/", "confidentialite/"] + [t["url"] for t in THEMES]
(RACINE / "sitemap.xml").write_text(
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    + "".join(f"  <url><loc>{SITE}{u}</loc><lastmod>{MAJ}</lastmod></url>\n" for u in urls) + "</urlset>\n", encoding="utf-8")
(RACINE / "robots.txt").write_text(f"User-agent: *\nAllow: /\n\nSitemap: {SITE}sitemap.xml\n", encoding="utf-8")
# ---------- Service worker : copie hors ligne ----------
# Le PDF et l'image de partage restent en ligne seulement, pour ne pas alourdir l'installation.
fixes = ["questions.json", "difficultQuestions.json", "manifest.webmanifest", "favicon.ico", "favicon.svg",
         "fonts/sofia-semi-condensed.woff2", "fonts/atkinson-next.woff2",
         "icones/icone-192.png", "icones/icone-512.png", "icones/apple-touch-icon.png"]
fixes = [f for f in fixes if (RACINE / f).exists()]
liste = ["./" + u for u in urls] + [f"style.css?v={CSS}", f"script.js?v={JS}", f"consentement.js?v={CONSENT}"] + fixes
version = empreinte("outils/sw.modele.js", "style.css", "script.js", "consentement.js", *[u + "index.html" for u in urls], *fixes)
(RACINE / "sw.js").write_text((RACINE / "outils/sw.modele.js").read_text(encoding="utf-8")
    .replace("__VERSION__", version).replace("__FICHIERS__", json.dumps(liste, indent=4)), encoding="utf-8")

print(f"{len(urls)} pages, {len(QUESTIONS)} questions, adresse {SITE}")
