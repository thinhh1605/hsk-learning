import { supabase } from './supabase.js';

const $ = id => document.getElementById(id);

let currentLevel = 1;
let currentType = 'multiple_choice';

let lessons = [];
let questions = [];
let answers = {};

let orderSelections = {};

let currentIndex = 0;
let currentLesson = null;
let busy = false;

const typeNames = {
    multiple_choice: 'Trắc nghiệm',
    fill_blank: 'Điền từ',
    sentence_order: 'Sắp xếp câu'
};

// =====================================
// THÔNG BÁO
// =====================================

function message(text, error = false) {

    $('quizMessage').textContent = text;

    $('quizMessage').classList.toggle(
        'quiz-error', error
    );
}

function showView(view) {

    ['setupView', 'quizView', 'resultView']
        .forEach(id => {

            $(id).hidden = id !== view;

        });
}

function updateSetupControls() {

    document.querySelectorAll('#levelTabs .tab')
        .forEach(button => {

            button.disabled = busy;

        });

    $('lessonSelect').disabled = busy;

    $('exerciseType').disabled = busy;

    $('startBtn').disabled =
        busy || !$('lessonSelect').value;
}

// =====================================
// TẢI DANH SÁCH BÀI HỌC
// =====================================

async function loadLessons() {

    if (busy) return;

    busy = true;

    lessons = [];

    $('lessonSelect').replaceChildren(
        new Option('Đang tải bài học...', '')
    );

    $('lessonDescription').textContent = '';

    message('');

    updateSetupControls();

    try {

        const pageSize = 500;

        for (let start = 0; ; start += pageSize) {

            const { data, error } = await supabase
                .from('lessons')
                .select(
                    'lesson_key, level, lesson_number, title, description'
                )
                .eq('level', currentLevel)
                .eq('published', true)
                .order('lesson_number')
                .order('lesson_key')
                .range(start, start + pageSize - 1);

            if (error) throw error;

            lessons.push(...data);

            if (data.length < pageSize) break;
        }

        const select = $('lessonSelect');

        select.replaceChildren();

        if (!lessons.length) {

            select.add(
                new Option('Chưa có bài học', '')
            );

            return;
        }

        select.add(
            new Option('-- Chọn bài học --', '')
        );

        for (const lesson of lessons) {

            select.add(new Option(
                `Bài ${lesson.lesson_number} - ${lesson.title}`,
                lesson.lesson_key
            ));
        }

    } catch (error) {

        lessons = [];

        $('lessonSelect').replaceChildren(
            new Option('Không tải được bài học', '')
        );

        message(error.message, true);

    } finally {

        busy = false;

        updateSetupControls();
    }
}

// =====================================
// ĐẢO THỨ TỰ CÁC TỪ
// =====================================

function shuffleWords(words) {

    const result = [...words];

    for (let i = result.length - 1; i > 0; i--) {

        const j = Math.floor(Math.random() * (i + 1));

        [result[i], result[j]] =
            [result[j], result[i]];
    }

    return result;
}

// =====================================
// BẮT ĐẦU LÀM BÀI
// =====================================

async function startQuiz() {

    if (busy) return;

    currentLesson = lessons.find(
        lesson =>
            lesson.lesson_key === $('lessonSelect').value
    );

    if (!currentLesson) return;

    currentType = $('exerciseType').value;

    busy = true;

    updateSetupControls();

    message('Đang tải câu hỏi...');

    try {

        const loaded = [];

        const pageSize = 500;

        for (let start = 0; ; start += pageSize) {

            const { data, error } = await supabase
                .from('quiz_questions')
                .select(
                    'id, question, options, position, points, question_type'
                )
                .eq('lesson_key', currentLesson.lesson_key)
                .eq('level', currentLevel)
                .eq('question_type', currentType)
                .eq('published', true)
                .order('position')
                .order('id')
                .range(start, start + pageSize - 1);

            if (error) throw error;

            loaded.push(...data);

            if (data.length < pageSize) break;
        }

        if (!loaded.length) {

            message(
                'Bài học này chưa có câu hỏi ' +
                typeNames[currentType],
                true
            );

            return;
        }

        // Kiểm tra cấu trúc câu hỏi

        for (const q of loaded) {

            if (q.question_type === 'multiple_choice') {

                if (
                    !Array.isArray(q.options) ||
                    q.options.length !== 4 ||
                    q.options.some(o => typeof o !== 'string')
                ) {
                    throw new Error(
                        'Dữ liệu trắc nghiệm không hợp lệ.'
                    );
                }
            }

            if (q.question_type === 'sentence_order') {

                if (
                    !Array.isArray(q.options) ||
                    q.options.length < 2 ||
                    q.options.some(o => typeof o !== 'string')
                ) {
                    throw new Error(
                        'Dữ liệu sắp xếp câu không hợp lệ.'
                    );
                }

                q.options = shuffleWords(q.options);
            }
        }

        questions = loaded;

        answers = {};

        orderSelections = {};

        currentIndex = 0;

        $('currentLessonTitle').textContent =
            `HSK ${currentLevel} - Bài ${currentLesson.lesson_number}` +
            ' - ' + typeNames[currentType];

        message('');

        showView('quizView');

    } catch (error) {

        message(error.message, true);

    } finally {

        busy = false;

        updateSetupControls();

        if (!$('quizView').hidden) {

            renderQuestion();
        }
    }
}

// =====================================
// KIỂM TRA TIẾN ĐỘ TRẢ LỜI
// =====================================

function hasAnswer(question) {

    const answer = answers[question.id];

    if (question.question_type === 'multiple_choice') {

        return Number.isInteger(answer) &&
            answer >= 0 && answer <= 3;
    }

    if (question.question_type === 'fill_blank') {

        return typeof answer === 'string' &&
            answer.trim().length > 0;
    }

    if (question.question_type === 'sentence_order') {

        return Array.isArray(answer) &&
            answer.length === question.options.length;
    }

    return false;
}

function updateProgress() {

    const q = questions[currentIndex];

    if (!q) return;

    const count = questions.filter(hasAnswer).length;

    $('qProgText').textContent =
        `${currentIndex + 1} / ${questions.length}`;

    $('qProgFill').style.width =
        `${count / questions.length * 100}%`;

    $('answeredCount').textContent =
        `Đã làm ${count}/${questions.length}`;

    const isLast =
        currentIndex === questions.length - 1;

    $('prevBtn').disabled =
        busy || currentIndex === 0;

    $('nextBtn').hidden = isLast;

    $('nextBtn').disabled =
        busy || !hasAnswer(q);

    $('submitBtn').hidden = !isLast;

    $('submitBtn').disabled =
        busy || count !== questions.length;

    $('exitBtn').disabled = busy;
}

// =====================================
// DẠNG 1: TRẮC NGHIỆM
// =====================================

function renderMultipleChoice(q, container) {

    q.options.forEach((option, index) => {

        const button = document.createElement('button');

        button.type = 'button';

        button.className = 'quiz-opt';

        button.disabled = busy;

        const selected =
            answers[q.id] === index;

        button.classList.toggle(
            'selected', selected
        );

        button.setAttribute(
            'aria-pressed', String(selected)
        );

        const letter = document.createElement('span');

        letter.className = 'quiz-option-letter';

        letter.textContent =
            ['A', 'B', 'C', 'D'][index];

        const content = document.createElement('span');

        content.textContent = option;

        button.append(letter, content);

        button.onclick = () => {

            if (busy) return;

            answers[q.id] = index;

            renderQuestion();
        };

        container.appendChild(button);
    });
}

// =====================================
// DẠNG 2: ĐIỀN TỪ
// =====================================

function renderFillBlank(q, container) {

    const input = document.createElement('input');

    input.type = 'text';

    input.className = 'fill-answer-input';

    input.placeholder = 'Nhập đáp án của bạn...';

    input.setAttribute(
        'aria-label', 'Đáp án điền từ'
    );

    input.autocomplete = 'off';

    input.spellcheck = false;

    input.disabled = busy;

    input.value = answers[q.id] || '';

    input.oninput = () => {

        if (busy) return;

        answers[q.id] = input.value;

        updateProgress();
    };

    container.appendChild(input);
}

// =====================================
// DẠNG 3: SẮP XẾP CÂU
// =====================================

function renderSentenceOrder(q, container) {

    if (!orderSelections[q.id]) {

        orderSelections[q.id] = [];
    }

    const selected = orderSelections[q.id];

    const instruction = document.createElement('p');

    instruction.className = 'sentence-instruction';

    instruction.textContent =
        'Bấm vào từng từ để tạo thành câu đúng.';

    const answerBox = document.createElement('div');

    answerBox.className = 'sentence-answer-box';

    function updateAnswer() {

        answers[q.id] =
            orderSelections[q.id].map(
                index => q.options[index]
            );

        renderQuestion();
    }

    // Các từ học sinh đã chọn

    if (!selected.length) {

        const empty = document.createElement('span');

        empty.className = 'sentence-placeholder';

        empty.textContent = 'Câu trả lời của bạn...';

        answerBox.appendChild(empty);
    }

    selected.forEach((index, position) => {

        const button = document.createElement('button');

        button.type = 'button';

        button.className = 'word-chip selected-word';

        button.disabled = busy;

        button.textContent = q.options[index];

        button.onclick = () => {

            if (busy) return;

            selected.splice(position, 1);

            updateAnswer();
        };

        answerBox.appendChild(button);
    });

    // Danh sách từ để lựa chọn

    const wordBank = document.createElement('div');

    wordBank.className = 'sentence-word-bank';

    q.options.forEach((word, index) => {

        const button = document.createElement('button');

        button.type = 'button';

        button.className = 'word-chip';

        button.textContent = word;

        button.disabled =
            busy || selected.includes(index);

        button.onclick = () => {

            if (busy || selected.includes(index)) return;

            selected.push(index);

            updateAnswer();
        };

        wordBank.appendChild(button);
    });

    // Nút sắp xếp lại

    const reset = document.createElement('button');

    reset.type = 'button';

    reset.className = 'btn btn-outline';

    reset.textContent = 'Sắp xếp lại';

    reset.disabled = busy || !selected.length;

    reset.onclick = () => {

        if (busy) return;

        orderSelections[q.id] = [];

        delete answers[q.id];

        renderQuestion();
    };

    container.append(
        instruction,
        answerBox,
        wordBank,
        reset
    );
}

// =====================================
// HIỂN THỊ CÂU HỎI
// =====================================

function renderQuestion() {

    const q = questions[currentIndex];

    if (!q) return;

    $('questionText').textContent = q.question;

    $('questionPoints').textContent =
        `${q.points} điểm`;

    const container = $('qOptions');

    container.replaceChildren();

    if (q.question_type === 'multiple_choice') {

        renderMultipleChoice(q, container);

    } else if (q.question_type === 'fill_blank') {

        renderFillBlank(q, container);

    } else if (q.question_type === 'sentence_order') {

        renderSentenceOrder(q, container);
    }

    updateProgress();
}

// =====================================
// NỘP BÀI VÀ CHẤM ĐIỂM
// =====================================

async function submitQuiz() {

    if (busy || !currentLesson) return;

    if (!questions.length ||
        !questions.every(hasAnswer)) {

        message(
            'Bạn chưa trả lời hết câu hỏi.',
            true
        );

        return;
    }

    if (!confirm('Bạn có chắc chắn muốn nộp bài?')) {
        return;
    }

    busy = true;

    renderQuestion();

    message('Đang chấm điểm và lưu kết quả...');

    try {

        const submittedAnswers = Object.fromEntries(

            questions.map(q => [
                String(q.id),
                answers[q.id]
            ])

        );

        const { data, error } = await supabase.rpc(
            'submit_lesson_quiz_v2',
            {
                p_lesson_key: currentLesson.lesson_key,
                p_question_type: currentType,
                p_answers: submittedAnswers
            }
        );

        if (error) throw error;

        if (!data) {
            throw new Error('Không nhận được kết quả.');
        }

        showResult(data);

    } catch (error) {

        message(
            'Lỗi nộp bài: ' + error.message,
            true
        );

    } finally {

        busy = false;

        if (!$('quizView').hidden) {

            renderQuestion();
        }
    }
}

// =====================================
// HIỂN THỊ KẾT QUẢ
// =====================================

function showResult(result) {

    $('resultTitle').textContent =
        `HSK ${currentLevel} - Bài ${currentLesson.lesson_number}` +
        ' - ' + typeNames[currentType];

    $('resultScore').textContent =
        `${result.score}/${result.total}`;

    $('resultPercentage').textContent =
        `Điểm đạt được: ${result.percentage}%`;

    $('resultCorrect').textContent =
        result.correct;

    $('resultWrong').textContent =
        result.question_count - result.correct;

    $('resultTotal').textContent =
        result.question_count;

    $('resultMsg').textContent =
        'Kết quả đã được lưu vào tài khoản của bạn.';

    message('');

    showView('resultView');
}

// =====================================
// LÀM LẠI HOẶC CHỌN BÀI KHÁC
// =====================================

function resetQuiz() {

    if (busy) return;

    questions = [];

    answers = {};

    orderSelections = {};

    currentIndex = 0;

    currentLesson = null;

    message('');

    showView('setupView');

    updateSetupControls();
}

// =====================================
// KHỞI TẠO
// =====================================

async function initQuiz() {

    const {
        data: { user },
        error
    } = await supabase.auth.getUser();

    if (error || !user || user.is_anonymous) {

        window.location.replace('./login.html');

        return;
    }

    document.querySelectorAll('#levelTabs .tab')
        .forEach(button => {

            button.onclick = async () => {

                if (busy) return;

                currentLevel =
                    Number(button.dataset.level);

                document.querySelectorAll('#levelTabs .tab')
                    .forEach(tab => {

                        tab.classList.toggle(
                            'active',
                            tab === button
                        );
                    });

                await loadLessons();
            };
        });

    $('lessonSelect').onchange = () => {

        const selected = lessons.find(
            lesson =>
                lesson.lesson_key === $('lessonSelect').value
        );

        $('lessonDescription').textContent =
            selected?.description || '';

        message('');

        updateSetupControls();
    };

    $('exerciseType').onchange = () => {

        currentType = $('exerciseType').value;

        message('');

        updateSetupControls();
    };

    $('startBtn').onclick = startQuiz;

    $('prevBtn').onclick = () => {

        if (busy || currentIndex === 0) return;

        currentIndex--;

        renderQuestion();
    };

    $('nextBtn').onclick = () => {

        if (busy) return;

        if (!hasAnswer(questions[currentIndex])) return;

        if (currentIndex < questions.length - 1) {

            currentIndex++;

            renderQuestion();
        }
    };

    $('submitBtn').onclick = submitQuiz;

    $('retryBtn').onclick = resetQuiz;

    $('exitBtn').onclick = () => {

        if (busy) return;

        if (confirm(
            'Thoát bài? Kết quả hiện tại sẽ không được lưu.'
        )) {

            resetQuiz();
        }
    };

    // Nhận cấp độ và bài học từ trang Bài học

    const params =
        new URLSearchParams(window.location.search);

    const requestedLevel =
        Number(params.get('level'));

    const requestedLesson =
        params.get('lesson');

    if ([1, 2, 3, 4].includes(requestedLevel)) {

        currentLevel = requestedLevel;

        document.querySelectorAll('#levelTabs .tab')
            .forEach(button => {

                button.classList.toggle(
                    'active',
                    Number(button.dataset.level) === currentLevel
                );
            });
    }

    await loadLessons();

    if (
        requestedLesson &&
        lessons.some(
            lesson =>
                lesson.lesson_key === requestedLesson
        )
    ) {

        $('lessonSelect').value = requestedLesson;

        $('lessonSelect').dispatchEvent(
            new Event('change')
        );
    }
}

initQuiz().catch(error => {

    message('Lỗi: ' + error.message, true);

});
