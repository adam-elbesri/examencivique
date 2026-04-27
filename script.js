let allQuestions = [];
let questions = [];
let index = 0;
let correct = 0;
let selected = false;
let examMode = false;
let timerInterval = null;
let timeLeft = 45 * 60;
let userAnswers = [];

const THEMES = [
    "Principes et valeurs de la République",
    "Système institutionnel et politique",
    "Droits et devoirs",
    "Histoire géographie et culture",
    "Vivre dans la société française"
];

// Chargement du JSON
fetch('questions.json')
    .then(res => res.json())
    .then(data => {
        allQuestions = data;
        updateFlaggedBadge();
    })
    .catch(err => alert("Erreur de chargement des questions. Vérifiez le fichier questions.json"));

function showSection(id) {
    const sections = ['menu', 'themes', 'exam-info', 'quiz', 'end', 'scores'];
    sections.forEach(s => document.getElementById(s).classList.add('hidden'));
    document.getElementById(id).classList.remove('hidden');
    window.scrollTo(0, 0);
}

function showTraining() {
    showSection('themes');
    const container = document.getElementById('themes-buttons');
    container.innerHTML = "";
    THEMES.forEach(theme => {
        const btn = document.createElement('button');
        btn.className = "theme-btn";
        btn.innerHTML = `<span>${theme}</span> <span>➔</span>`;
        btn.onclick = () => startTraining(theme);
        container.appendChild(btn);
    });
}

function showExamInfo() { showSection('exam-info'); }
function showScores() { showSection('scores'); renderScores(); }

function startTraining(theme) {
    examMode = false;
    resetTimer();
    questions = shuffle([...allQuestions.filter(q => q.category === theme)]);
    if (questions.length === 0) return alert("Aucune question trouvée pour ce thème.");
    startQuiz();
}

function startExam() {
    examMode = true;
    resetTimer();
    questions = shuffle([...allQuestions]).slice(0, 40);
    startTimer();
    startQuiz();
}

function startRevision() {
    const errors = JSON.parse(localStorage.getItem('errors') || "[]");
    if (errors.length === 0) return alert("Aucune erreur enregistrée pour le moment ! 🎉");
    examMode = false;
    resetTimer();
    questions = shuffle(errors);
    startQuiz();
}

function startAllQuestions() {
    examMode = false;
    resetTimer();
    questions = shuffle([...allQuestions]);
    if (questions.length === 0) return alert("Aucune question disponible.");
    startQuiz();
}

function startMyFlagged() {
    const flaggedIds = JSON.parse(localStorage.getItem('flagged') || "[]");
    const flagged = allQuestions.filter(q => flaggedIds.includes(q.question));
    if (flagged.length === 0) return alert("Vous n'avez encore marqué aucune question comme difficile ! Utilisez le bouton 🚩 pendant un entraînement.");
    examMode = false;
    resetTimer();
    questions = shuffle(flagged);
    startQuiz();
}

async function startFlagged() {
    try {
        const res = await fetch('difficultQuestions.json');
        if (!res.ok) throw new Error("Fichier introuvable");
        const data = await res.json();
        if (data.length === 0) return alert("Aucune question dans difficultQuestions.json.");
        examMode = false;
        resetTimer();
        questions = shuffle(data);
        startQuiz();
    } catch(e) {
        alert("Impossible de charger difficultQuestions.json. Vérifiez que le fichier est bien sur le serveur.");
    }
}

function toggleFlag() {
    const q = questions[index];
    let flagged = JSON.parse(localStorage.getItem('flagged') || "[]");
    const isFlagged = flagged.includes(q.question);
    if (isFlagged) {
        flagged = flagged.filter(id => id !== q.question);
    } else {
        flagged.push(q.question);
    }
    localStorage.setItem('flagged', JSON.stringify(flagged));
    updateFlagButton();
    updateFlaggedBadge();
}

function updateFlaggedBadge() {
    const flagged = JSON.parse(localStorage.getItem('flagged') || "[]");
    const badge = document.getElementById('flagged-count-badge');
    if (badge) badge.textContent = flagged.length > 0 ? `(${flagged.length})` : '';
}

function updateFlagButton() {
    const q = questions[index];
    const flagged = JSON.parse(localStorage.getItem('flagged') || "[]");
    const flagBtn = document.getElementById('flag-btn');
    if (!flagBtn) return;
    if (flagged.includes(q.question)) {
        flagBtn.textContent = "✅ Marquée comme difficile";
        flagBtn.classList.add('btn-flag-active');
    } else {
        flagBtn.textContent = "🚩 Marquer comme difficile";
        flagBtn.classList.remove('btn-flag-active');
    }
}

function startQuiz() {
    index = 0;
    correct = 0;
    userAnswers = [];
    showSection('quiz');
    showQuestion();
}

function shuffleAnswers(question) {
    let answers = question.answers.map((a, i) => ({ text: a, index: i }));
    answers = shuffle(answers);
    question.answers = answers.map(a => a.text);
    question.correct = answers.findIndex(a => a.index === question.correct);
}

function showQuestion() {
    selected = false;
    document.getElementById('next-btn').classList.add('hidden');

    const q = questions[index];
    shuffleAnswers(q);
    document.getElementById('category-tag').textContent = q.category;
    document.getElementById('question').textContent = q.question;

    const answersDiv = document.getElementById('answers');
    answersDiv.innerHTML = "";

    q.answers.forEach((ans, i) => {
        const btn = document.createElement('button');
        btn.className = "answer-btn";
        btn.textContent = ans;
        btn.onclick = () => selectAnswer(btn, i, q.correct);
        answersDiv.appendChild(btn);
    });

    updateProgress();
    updateFlagButton();
}

function selectAnswer(button, indexSelected, correctIndex) {
    if (selected) return;
    selected = true;

    const q = questions[index];
    userAnswers.push({
        question: q.question,
        answers: q.answers,
        userChoice: indexSelected,
        correctChoice: correctIndex
    });

    const buttons = document.querySelectorAll('.answer-btn');
    const showCorrection = document.getElementById('show-correction-toggle').checked;

    buttons.forEach((btn, i) => {
        btn.disabled = true;
        if (showCorrection) {
            if (i === correctIndex) btn.classList.add('correct');
            if (i === indexSelected && i !== correctIndex) btn.classList.add('incorrect');
        }
    });

    if (indexSelected === correctIndex) {
        correct++;
    } else {
        saveError(questions[index]);
    }

    if (!showCorrection) {
        nextQuestion();
        return;
    }

    const nextBtn = document.getElementById('next-btn');
    nextBtn.classList.remove('hidden');
    nextBtn.scrollIntoView({ behavior: "smooth", block: "center" });
}

function nextQuestion() {
    index++;
    if (index >= questions.length) endQuiz();
    else showQuestion();
}

function shuffle(array) { return array.sort(() => Math.random() - 0.5); }

function updateProgress() {
    const percent = Math.round((index / questions.length) * 100);
    document.getElementById('progress-bar').style.width = percent + "%";
    document.getElementById('progress-text').textContent = `Question ${index + 1} / ${questions.length}`;
    document.getElementById('progress-percent').textContent = percent + "%";
}

function startTimer() {
    timerInterval = setInterval(() => {
        timeLeft--;
        const min = Math.floor(timeLeft / 60);
        const sec = timeLeft % 60;
        document.getElementById('timer').textContent = `⏱️ ${min}:${sec.toString().padStart(2, '0')}`;
        if (timeLeft <= 0) endQuiz();
    }, 1000);
}

function resetTimer() {
    clearInterval(timerInterval);
    timeLeft = 45 * 60;
    document.getElementById('timer').textContent = "";
}

function saveError(q) {
    let errors = JSON.parse(localStorage.getItem('errors') || "[]");
    if (!errors.some(e => e.question === q.question)) {
        errors.push(q);
        localStorage.setItem('errors', JSON.stringify(errors));
    }
}

function endQuiz() {
    clearInterval(timerInterval);
    showSection('end');
    const scorePercent = Math.round((correct / questions.length) * 100);
    document.getElementById('final-score').textContent = `${correct}/${questions.length}`;

    if (examMode) {
        document.getElementById('end-title').textContent = correct >= 32 ? "Examen Réussi ! 🎉" : "Examen Échoué ❌";
        document.getElementById('verdict').textContent = correct >= 32
            ? "Félicitations, vous avez le niveau requis."
            : "Continuez à réviser, il vous faut 32 bonnes réponses.";
    } else {
        document.getElementById('end-title').textContent = "Entraînement Terminé";
        document.getElementById('verdict').textContent = `Score final : ${scorePercent}% de bonnes réponses.`;
    }
    saveScore(scorePercent);

    const showCorrection = document.getElementById('show-correction-toggle').checked;
    if (!showCorrection) {
        const reviewContainer = document.getElementById('quiz-review');
        reviewContainer.innerHTML = "<h3>Revue des questions</h3>";
        userAnswers.forEach((item, i) => {
            const isCorrect = item.userChoice === item.correctChoice;
            const div = document.createElement('div');
            div.className = `review-item ${isCorrect ? 'review-correct' : 'review-incorrect'}`;
            div.innerHTML = `
                <p class="review-q"><strong>${i + 1}. ${item.question}</strong></p>
                <p class="review-ans">Votre réponse : <span class="txt-user">${item.answers[item.userChoice]}</span></p>
                ${!isCorrect ? `<p class="review-ans">Bonne réponse : <span class="txt-correct">${item.answers[item.correctChoice]}</span></p>` : ''}
            `;
            reviewContainer.appendChild(div);
        });
    }
}

function saveScore(score) {
    const history = JSON.parse(localStorage.getItem('scores') || "[]");
    history.push({
        date: new Date().toLocaleString("fr-FR", {
            day: "2-digit", month: "2-digit", year: "numeric",
            hour: "2-digit", minute: "2-digit",
        }),
        mode: examMode ? "Examen" : "Entraînement",
        score: score + "%"
    });
    localStorage.setItem('scores', JSON.stringify(history));
}

function renderScores() {
    const body = document.getElementById('scores-body');
    const history = JSON.parse(localStorage.getItem('scores') || "[]");
    body.innerHTML = history.reverse().map(s =>
        `<tr><td>${s.date}</td><td>${s.mode}</td><td>${s.score}</td></tr>`
    ).join('');
}