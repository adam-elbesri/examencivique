const EXAM_SIZE = 40;
const EXAM_PASS = 32;
const EXAM_SECONDS = 45 * 60;
const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

let allQuestions = [];
let difficultQuestions = [];
let session = null;      // { mode, label, items, answers, index, instant, deadline, restart }
let timerInterval = null;

const $ = id => document.getElementById(id);

/* ---------- Utilitaires ---------- */

function store(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
    catch { return fallback; }
}
function save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* stockage plein ou bloqué */ }
}

function el(tag, className, ...children) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.append(...children);
    return node;
}
function icon(name) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'icon');
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS(ns, 'use');
    use.setAttribute('href', `#i-${name}`);
    svg.append(use);
    return svg;
}
function button(label, className, onClick) {
    const b = el('button', className, label);
    b.type = 'button';
    b.onclick = onClick;
    return b;
}
function meter(ratio) {
    const fill = el('span');
    fill.style.width = `${Math.round(ratio * 100)}%`;
    return el('span', 'meter', fill);
}
// Espace insécable avant la ponctuation double, pour ne pas isoler un « ? » en début de ligne
const typo = text => text.replace(/ ([?!:;»])/g, '\u00a0$1').replace(/« /g, '«\u00a0').replace('Histoire géographie', 'Histoire, géographie');
const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;

function shuffle(source) {
    const a = [...source];
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}
// Copie de la question avec ses réponses mélangées
function prepare(q) {
    const order = shuffle(q.answers.map((_, i) => i));
    return { ...q, answers: order.map(i => q.answers[i]), correct: order.indexOf(q.correct) };
}

/* ---------- Chargement ---------- */

function loadQuestions() {
    $('load-error').hidden = true;
    fetch('questions.json')
        .then(res => { if (!res.ok) throw new Error(res.status); return res.json(); })
        .then(data => {
            allQuestions = data;
            refreshMenu();
            showTryQuestion();
            startFromLink();
        })
        .catch(() => { $('load-error').hidden = false; });

    // Fichier facultatif : sans lui, l'entrée « Questions difficiles » reste masquée
    fetch('difficultQuestions.json')
        .then(res => res.ok ? res.json() : [])
        .then(data => { difficultQuestions = data; refreshMenu(); })
        .catch(() => {});
}

// Liens « S'entraîner » des pages de contenu : #quiz-examen ou #quiz-<thème>
const THEME_LINKS = {
    'principes-et-valeurs': 'Principes et valeurs de la République',
    'institutions': 'Système institutionnel et politique',
    'droits-et-devoirs': 'Droits et devoirs',
    'histoire-geographie-culture': 'Histoire géographie et culture',
    'vivre-en-france': 'Vivre dans la société française'
};
function startFromLink() {
    const key = location.hash.replace('#quiz-', '');
    if (session || key === location.hash) return;
    history.replaceState(null, '', location.pathname + location.search);
    if (key === 'examen') STARTERS.exam();
    else if (THEME_LINKS[key]) startTheme(THEME_LINKS[key]);
}

/* ---------- Navigation ---------- */

const ROUTES = { '': 'menu', entrainement: 'entrainement', examen: 'exam-info', resultats: 'scores', question: 'quiz', bilan: 'end' };
const HASHES = Object.fromEntries(Object.entries(ROUTES).map(([hash, view]) => [view, hash]));

// L'accueil garde le titre écrit dans le HTML, celui que Google indexe
const HOME_TITLE = document.title;
const TITLES = { 'exam-info': 'Examen blanc', quiz: 'Question en cours', end: 'Votre résultat', scores: 'Vos résultats' };

function show(target, focus = true) {
    const view = target === 'entrainement' ? 'menu' : target;
    document.querySelectorAll('.view').forEach(s => { s.hidden = s.id !== view; });
    document.body.dataset.view = view;
    document.querySelectorAll('.site-nav a').forEach(a => {
        if (a.dataset.go === target) a.setAttribute('aria-current', 'page');
        else a.removeAttribute('aria-current');
    });
    document.title = TITLES[view] ? `${TITLES[view]} | Examen civique` : HOME_TITLE;
    if (view === 'menu') refreshMenu();
    if (view === 'scores') renderScores();

    if (target === 'entrainement') {
        $('entrainement').scrollIntoView();
    } else {
        window.scrollTo(0, 0);
        if (focus) $(view).querySelector('h1').focus({ preventScroll: true });
    }
}
function go(target, replace = false) {
    const url = HASHES[target] ? `#${HASHES[target]}` : location.pathname + location.search;
    history[replace ? 'replaceState' : 'pushState'](null, '', url);
    show(target);
}

window.addEventListener('popstate', () => {
    const hash = location.hash.slice(1);
    if (hash === 'contenu') return; // lien d'évitement
    if (session) {
        // Retour du navigateur pendant un quiz : on reste et on demande
        if (hash !== 'question') { history.pushState(null, '', '#question'); askQuit(); }
        return;
    }
    const target = ROUTES[hash] || 'menu';
    if (target === 'quiz' || target === 'end') go('menu', true);
    else show(target);
});

document.addEventListener('click', e => {
    const link = e.target.closest('[data-go]');
    if (link) { e.preventDefault(); go(link.dataset.go); }
});

window.addEventListener('beforeunload', e => {
    if (session && session.mode === 'exam') e.preventDefault();
});

function ask(title, text, actions) {
    $('dialog-title').textContent = title;
    $('dialog-text').textContent = text;
    $('dialog-actions').replaceChildren(...actions.map(([label, className, run]) =>
        button(label, `btn ${className}`, () => { $('dialog').close(); if (run) run(); })));
    if (!$('dialog').open) $('dialog').showModal();
}

/* ---------- Accueil ---------- */

function refreshMenu() {
    const results = store('results', {});
    document.querySelectorAll('[data-theme]').forEach(row => {
        const list = allQuestions.filter(q => q.category === row.dataset.theme);
        if (!list.length) return;
        const known = list.filter(q => results[q.question]).length;
        const main = row.querySelector('.row-main');
        main.querySelectorAll('.row-sub, .meter').forEach(n => n.remove());
        main.append(el('span', 'row-sub', known ? `${plural(known, 'réussie', 'réussies')} sur ${list.length} questions` : `${list.length} questions`));
        if (known) main.append(meter(known / list.length));
    });

    const fill = (key, count, filled, empty) => {
        $(`${key}-sub`).textContent = count ? filled : empty;
        document.querySelector(`[data-start="${key}"]`).disabled = !count;
    };
    const errors = store('errors', []).length;
    const flagged = flaggedQuestions().length;
    fill('errors', errors, `${plural(errors, 'question', 'questions')} à retravailler`, 'Les questions que vous ratez s\'ajouteront ici.');
    fill('flagged', flagged, plural(flagged, 'question marquée', 'questions marquées'), 'Touchez « Marquer » pendant un entraînement pour en ajouter.');
    if (allQuestions.length) $('all-sub').textContent = `${allQuestions.length} questions, tous thèmes mélangés`;
    $('difficult-item').hidden = !difficultQuestions.length;
    $('difficult-sub').textContent = plural(difficultQuestions.length, 'question', 'questions');
}

function flaggedQuestions() {
    const ids = store('flagged', []);
    return allQuestions.filter(q => ids.includes(q.question));
}

function showTryQuestion() {
    const short = allQuestions.filter(q => q.question.length < 95 && q.answers.every(a => a.length < 45));
    const q = prepare(shuffle(short.length ? short : allQuestions)[0]);
    $('try-question').textContent = typo(q.question);
    $('try-feedback').textContent = 'Essayez : choisissez une réponse.';
    $('try-next').hidden = true;
    renderAnswers($('try-answers'), q, null, false, choice => {
        renderAnswers($('try-answers'), q, choice, true);
        recordAnswer(q, choice === q.correct);
        refreshMenu();
        $('try-feedback').textContent = choice === q.correct ? 'Bonne réponse.' : `La bonne réponse : ${q.answers[q.correct]}`;
        $('try-next').hidden = false;
        $('try-next').focus({ preventScroll: true });
    });
}

/* ---------- Réponses ---------- */

function renderAnswers(container, q, choice, reveal, onChoose) {
    container.replaceChildren(...q.answers.map((text, i) => {
        const key = el('span', 'answer-key', LETTERS[i]);
        const btn = button('', 'answer', () => onChoose(i));
        btn.append(key, el('span', 'answer-text', text));
        if (reveal) {
            btn.disabled = true;
            if (i === q.correct || i === choice) {
                const ok = i === q.correct;
                btn.classList.add(ok ? 'correct' : 'incorrect');
                key.replaceChildren(icon(ok ? 'juste' : 'faux'));
                btn.append(el('span', 'answer-tag', ok ? 'Bonne réponse' : 'Votre réponse'));
            }
        } else {
            btn.setAttribute('aria-pressed', String(i === choice));
        }
        return btn;
    }));
}

// Met à jour la progression par thème et la liste des erreurs
function recordAnswer(q, ok) {
    const results = store('results', {});
    results[q.question] = ok;
    save('results', results);

    const errors = store('errors', []);
    const known = errors.some(e => e.question === q.question);
    if (!ok && !known) save('errors', [...errors, { category: q.category, question: q.question, answers: q.answers, correct: q.correct }]);
    if (ok && known) save('errors', errors.filter(e => e.question !== q.question));
}

/* ---------- Déroulé d'un quiz ---------- */

const STARTERS = {
    exam: () => start('exam', 'Examen blanc', shuffle(allQuestions).slice(0, EXAM_SIZE)),
    errors: () => start('training', 'Mes erreurs', store('errors', [])),
    flagged: () => start('training', 'Mes questions marquées', flaggedQuestions()),
    difficult: () => start('training', 'Questions difficiles', difficultQuestions),
    all: () => start('training', 'Toutes les questions', allQuestions)
};
const startTheme = theme => start('training', theme, allQuestions.filter(q => q.category === theme));

function start(mode, label, list) {
    if (!list.length) return;
    clearInterval(timerInterval);
    session = {
        mode, label,
        items: shuffle(list).map(prepare),
        answers: [],
        index: 0,
        // Pendant l'examen blanc, la correction attend toujours la fin
        instant: mode === 'training' && $('show-correction-toggle').checked
    };
    const exam = mode === 'exam';
    $('quiz').classList.toggle('examen', exam);
    $('timer').hidden = !exam;
    $('timer').classList.remove('late');
    if (exam) {
        session.deadline = Date.now() + EXAM_SECONDS * 1000;
        tick();
        timerInterval = setInterval(tick, 500);
    }
    go('quiz', document.body.dataset.view === 'end');
    showQuestion();
}

function tick() {
    const left = Math.max(0, Math.ceil((session.deadline - Date.now()) / 1000));
    $('timer-value').textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    if (left <= 300 && !$('timer').classList.contains('late')) {
        $('timer').classList.add('late');
        $('feedback').textContent = 'Il reste 5 minutes.';
    }
    if (left === 0) finish(true);
}

function showQuestion() {
    const { items, index, mode } = session;
    const q = items[index];
    $('category-tag').textContent = typo(q.category);
    $('question').textContent = typo(q.question);
    $('progress-text').textContent = `Question ${index + 1} sur ${items.length}`;
    $('progress-bar').style.width = `${((index + 1) / items.length) * 100}%`;
    $('feedback').textContent = '';
    $('prev-btn').hidden = mode !== 'exam' || index === 0;
    updateQuestion();
    updateFlag();
    window.scrollTo(0, 0);
    $('question').focus({ preventScroll: true });
}

function updateQuestion() {
    const { items, answers, index, mode, instant } = session;
    const choice = answers[index] ?? null;
    const answered = choice !== null;
    const last = index === items.length - 1;
    renderAnswers($('answers'), items[index], choice, instant && answered, choose);
    $('next-btn').disabled = mode === 'training' && !answered;
    $('next-btn').textContent = last
        ? (mode === 'exam' ? 'Terminer l\'examen' : 'Voir mon résultat')
        : (mode === 'exam' && !answered ? 'Passer' : mode === 'exam' ? 'Suivante' : 'Question suivante');
}

function choose(i) {
    const { items, answers, index, instant } = session;
    if (instant && answers[index] != null) return;
    answers[index] = i;
    updateQuestion();
    if (instant) {
        const q = items[index];
        const ok = i === q.correct;
        recordAnswer(q, ok);
        $('feedback').textContent = ok ? 'Bonne réponse.' : `Mauvaise réponse. La bonne réponse : ${q.answers[q.correct]}`;
        $('next-btn').focus({ preventScroll: true });
    } else {
        $('answers').children[i].focus({ preventScroll: true });
    }
}

function next() {
    if (session.index < session.items.length - 1) {
        session.index++;
        showQuestion();
        return;
    }
    const missing = session.items.findIndex((_, i) => session.answers[i] == null);
    if (missing === -1) return finish();
    const count = session.items.filter((_, i) => session.answers[i] == null).length;
    ask('Terminer l\'examen ?', `Il reste ${plural(count, 'question', 'questions')} sans réponse. Une question sans réponse compte comme fausse.`, [
        ['Revenir aux questions sans réponse', 'btn-primary', () => { if (session) { session.index = missing; showQuestion(); } }],
        ['Terminer l\'examen', 'btn-quiet', () => finish()]
    ]);
}

function askQuit() {
    const answered = session.answers.filter(a => a != null).length;
    const leave = () => { clearInterval(timerInterval); session = null; go('menu', true); };
    if (!answered) return leave();
    if (session.mode === 'exam') {
        ask('Quitter l\'examen ?', 'Le chronomètre continue. Si vous quittez, vos réponses ne seront pas enregistrées.', [
            ['Continuer l\'examen', 'btn-primary'],
            ['Quitter l\'examen', 'btn-danger', leave]
        ]);
    } else {
        ask('Arrêter l\'entraînement ?', `Vous avez répondu à ${plural(answered, 'question', 'questions')} sur ${session.items.length}.`, [
            ['Continuer l\'entraînement', 'btn-primary'],
            ['Arrêter et voir mon résultat', 'btn-quiet', () => finish()],
            ['Quitter sans enregistrer le score', 'btn-danger', leave]
        ]);
    }
}

function toggleFlag() {
    const id = session.items[session.index].question;
    const flagged = store('flagged', []);
    save('flagged', flagged.includes(id) ? flagged.filter(f => f !== id) : [...flagged, id]);
    updateFlag();
}
function updateFlag() {
    const on = store('flagged', []).includes(session.items[session.index].question);
    $('flag-btn').setAttribute('aria-pressed', String(on));
    $('flag-label').textContent = on ? 'Marquée' : 'Marquer';
}

/* ---------- Bilan ---------- */

function finish(timeUp = false) {
    clearInterval(timerInterval);
    if ($('dialog').open) $('dialog').close();
    const { mode, label, items, answers, instant } = session;
    session = null;

    const exam = mode === 'exam';
    // À l'entraînement, seules les questions traitées comptent
    const done = items.map((q, i) => ({ q, choice: answers[i] ?? null }))
        .filter(d => exam || d.choice !== null)
        .map(d => ({ ...d, ok: d.choice === d.q.correct }));
    if (!instant) done.forEach(d => recordAnswer(d.q, d.ok));

    const good = done.filter(d => d.ok).length;
    const percent = Math.round((good / done.length) * 100);
    const passed = good >= EXAM_PASS;
    saveScore(exam, label, good, done.length, percent);

    $('final-score').textContent = `${good}/${done.length}`;
    if (exam) {
        $('end-title').textContent = passed ? 'Examen blanc réussi' : 'Examen blanc non réussi';
        $('verdict').textContent = (timeUp ? 'Le temps est écoulé. ' : '') + (passed
            ? 'Vous avez atteint le score demandé. Revoyez vos erreurs pour prendre de la marge.'
            : `Il vous a manqué ${plural(EXAM_PASS - good, 'bonne réponse', 'bonnes réponses')}. Retravaillez vos erreurs, puis réessayez.`);
    } else {
        $('end-title').textContent = 'Entraînement terminé';
        $('verdict').textContent = typo(label);
    }
    $('gauge-fill').style.width = `${percent}%`;
    $('gauge-fill').parentElement.className = `gauge${exam ? (passed ? ' pass' : ' fail') : ''}`;
    $('gauge-mark').hidden = $('gauge-label').hidden = !exam;

    const wrong = done.filter(d => !d.ok);
    const actions = [];
    if (wrong.length) actions.push(button('Retravailler ces erreurs', 'btn btn-primary', () => start('training', 'Mes erreurs', wrong.map(d => d.q))));
    actions.push(button(exam ? 'Refaire un examen blanc' : 'Recommencer', `btn ${wrong.length ? 'btn-quiet' : 'btn-primary'}`,
        () => exam ? go('exam-info', true) : start(mode, label, items)));
    actions.push(button('Retour à l\'accueil', 'btn btn-quiet', () => go('menu')));
    $('end-actions').replaceChildren(...actions);

    renderThemeScores(done);
    renderReview(done, wrong);
    go('end', true);
}

function renderThemeScores(done) {
    const themes = [...new Set(done.map(d => d.q.category))]
        .map(name => {
            const list = done.filter(d => d.q.category === name);
            return { name, total: list.length, good: list.filter(d => d.ok).length };
        })
        .sort((a, b) => a.good / a.total - b.good / b.total);
    $('by-theme').hidden = themes.length < 2;
    $('theme-scores').replaceChildren(...themes.map(t =>
        el('li', '', el('span', '', typo(t.name)), meter(t.good / t.total), el('b', '', `${t.good}/${t.total}`))));
}

function renderReview(done, wrong) {
    const line = (ok, label, text) => el('p', `review-a ${ok ? 'ok' : 'ko'}`, icon(ok ? 'juste' : 'faux'), el('span', '', `${label} : ${text}`));
    const buttons = [...document.querySelectorAll('[data-filter]')];
    const render = filter => {
        buttons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.filter === filter)));
        const list = filter === 'wrong' ? wrong : done;
        $('quiz-review').replaceChildren(...list.map(({ q, choice, ok }) => {
            const li = el('li', '', el('p', 'review-q', typo(q.question)));
            if (!ok) li.append(choice === null ? line(false, 'Votre réponse', 'aucune') : line(false, 'Votre réponse', q.answers[choice]));
            li.append(line(true, ok ? 'Votre réponse' : 'Bonne réponse', q.answers[q.correct]));
            return li;
        }));
        if (!list.length) $('quiz-review').append(el('li', '', 'Aucune erreur dans cette série.'));
    };
    buttons.forEach(b => {
        b.textContent = b.dataset.filter === 'wrong' ? `Erreurs (${wrong.length})` : `Toutes (${done.length})`;
        b.onclick = () => render(b.dataset.filter);
    });
    render(wrong.length ? 'wrong' : 'all');
}

/* ---------- Historique ---------- */

function saveScore(exam, label, good, total, percent) {
    const history = store('scores', []);
    history.push({
        date: new Date().toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
        mode: exam ? 'Examen' : 'Entraînement',
        score: `${percent}%`,
        label, good, total
    });
    save('scores', history);
}

function renderScores() {
    const scores = store('scores', []);
    $('scores-empty').hidden = scores.length > 0;
    $('scores-full').hidden = !scores.length;
    if (!scores.length) return;

    const isPass = s => s.total ? s.good >= EXAM_PASS : parseInt(s.score, 10) >= 80;
    const exams = scores.filter(s => s.mode === 'Examen');
    $('scores-summary').textContent = exams.length
        ? `${plural(exams.filter(isPass).length, 'examen blanc réussi', 'examens blancs réussis')} sur ${exams.length}. Meilleur score : ${Math.max(...exams.map(s => parseInt(s.score, 10)))} %.`
        : 'Vous n\'avez pas encore passé d\'examen blanc.';

    $('scores-body').replaceChildren(...scores.reverse().map(s => {
        const score = el('td', '', s.total ? `${s.good}/${s.total}` : s.score.replace('%', ' %'));
        if (s.mode === 'Examen') score.append(el('small', isPass(s) ? 'pass' : 'fail', isPass(s) ? 'Réussi' : 'Non réussi'));
        else if (s.total) score.append(el('small', '', s.score.replace('%', ' %')));
        const name = el('td', '', s.mode === 'Examen' ? 'Examen blanc' : typo(s.label || 'Entraînement'));
        return el('tr', '', el('td', '', s.date), name, score);
    }));
}

/* ---------- Événements ---------- */

document.querySelectorAll('[data-start]').forEach(b => { b.onclick = () => STARTERS[b.dataset.start](); });
document.querySelectorAll('[data-theme]').forEach(b => { b.onclick = () => startTheme(b.dataset.theme); });
$('next-btn').onclick = next;
$('prev-btn').onclick = () => { session.index--; showQuestion(); };
$('flag-btn').onclick = toggleFlag;
$('quit-btn').onclick = askQuit;
$('try-next').onclick = () => { showTryQuestion(); $('try-answers').firstElementChild.focus({ preventScroll: true }); };
$('retry-load').onclick = loadQuestions;

// Le réglage est conservé d'une visite à l'autre
$('show-correction-toggle').checked = store('correction', true);
$('show-correction-toggle').onchange = e => save('correction', e.target.checked);

// Clavier : A à D, ou 1 à 4, pour répondre. Actif seulement quand le focus est sur la question
// ou ses réponses, pour ne pas gêner la commande vocale et les lecteurs d'écran (WCAG 2.1.4)
document.addEventListener('keydown', e => {
    if (!session || $('dialog').open || e.ctrlKey || e.metaKey || e.altKey) return;
    if (document.activeElement !== $('question') && !$('answers').contains(document.activeElement)) return;
    const count = session.items[session.index].answers.length;
    let i = LETTERS.indexOf(e.key.toUpperCase());
    if (i === -1) i = parseInt(e.key, 10) - 1;
    if (i >= 0 && i < count) { e.preventDefault(); choose(i); }
});

const initial = ROUTES[location.hash.slice(1)] || 'menu';
if (initial === 'quiz' || initial === 'end') history.replaceState(null, '', location.pathname + location.search);
show(initial === 'quiz' || initial === 'end' ? 'menu' : initial, false);
loadQuestions();

/* ---------- Application installable ---------- */

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { /* le site marche sans */ });

const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
// iPadOS se présente comme un Mac, mais avec un écran tactile
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
if (ios && !installed) $('install').hidden = $('install-ios').hidden = false;

let installPrompt = null;
window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    installPrompt = e;
    $('install').hidden = $('install-btn').hidden = false;
});
$('install-btn').onclick = async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice;
    installPrompt = null; // une invite ne sert qu'une fois ; le navigateur en renvoie une si besoin
    $('install').hidden = true;
};
window.addEventListener('appinstalled', () => { $('install').hidden = true; });
