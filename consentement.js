// Consentement à la mesure d'audience : rien n'est chargé depuis Google avant un « Accepter ».
(() => {
    const GA_ID = 'G-19VF3162V5';
    const KEY = 'consentement';
    const SIX_MONTHS = 182 * 24 * 3600 * 1000; // au-delà, on redemande
    const base = new URL('.', document.currentScript.src).href;

    function read() {
        try {
            const saved = JSON.parse(localStorage.getItem(KEY));
            return saved && Date.now() - saved.date < SIX_MONTHS ? saved.choix : null;
        } catch { return null; }
    }

    function loadAnalytics() {
        if (window.gtag) return;
        window.dataLayer = window.dataLayer || [];
        window.gtag = function () { window.dataLayer.push(arguments); };
        window.gtag('js', new Date());
        window.gtag('config', GA_ID, {
            cookie_expires: SIX_MONTHS / 1000,
            cookie_update: false,
            allow_google_signals: false,
            allow_ad_personalization_signals: false
        });
        const script = document.createElement('script');
        script.async = true;
        script.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
        document.head.append(script);
    }

    function removeCookies() {
        document.cookie.split(';').map(c => c.split('=')[0].trim()).filter(n => /^_ga/.test(n)).forEach(name => {
            ['', `; domain=${location.hostname}`, `; domain=.${location.hostname}`].forEach(domain => {
                document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${domain}`;
            });
        });
    }

    const banner = document.createElement('section');
    banner.className = 'consent';
    banner.hidden = true;
    banner.setAttribute('aria-label', 'Cookies de mesure d\'audience');
    banner.innerHTML = `
        <div class="wrap consent-row">
            <p>Avec votre accord, Google Analytics dépose des cookies pour compter les visites. Si vous refusez, le site marche de la même façon. <a href="${base}confidentialite/">En savoir plus</a></p>
            <div class="consent-actions">
                <button type="button" class="btn btn-quiet" data-choix="non">Refuser</button>
                <button type="button" class="btn btn-quiet" data-choix="oui">Accepter</button>
            </div>
        </div>`;

    let opener = null;
    function toggle(open) {
        banner.hidden = !open;
        // Réserve la hauteur du bandeau pour que rien ne reste caché dessous
        document.documentElement.style.setProperty('--consent', open ? `${banner.offsetHeight}px` : '0px');
    }
    banner.addEventListener('click', e => {
        const choix = e.target.dataset.choix;
        if (!choix) return;
        try { localStorage.setItem(KEY, JSON.stringify({ choix, date: Date.now() })); } catch { /* redemandé à la prochaine page */ }
        toggle(false);
        if (choix === 'oui') loadAnalytics();
        else {
            removeCookies();
            if (window.gtag) { location.reload(); return; } // arrête le suivi déjà lancé
        }
        if (opener) opener.focus();
    });
    addEventListener('resize', () => { if (!banner.hidden) toggle(true); });

    // Placé en tête de page : atteint tôt au clavier et par les lecteurs d'écran
    document.querySelector('.skip').after(banner);
    document.querySelectorAll('[data-cookies]').forEach(b => b.addEventListener('click', () => {
        opener = b;
        toggle(true);
        banner.querySelector('button').focus();
    }));

    const choice = read();
    if (choice === 'oui') loadAnalytics();
    if (choice === null) toggle(true);
})();
