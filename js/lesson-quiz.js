
import { supabase } from './supabase.js';

const $ = id => document.getElementById(id);

let currentLevel = 1;
let lessons = [];
let questions = [];
let answers = {};
let currentIndex = 0;
let currentLesson = null;
let busy = false;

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

    $('startBtn').disabled =
        busy || !$('lessonSelect').value;
}

// =====================================
// TẢI BÀI HỌC TỪ SUPABASE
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
                .range(start, start + pageSize - 1);

            if (error) throw error;

            lessons.push(...data);

            if (data.length < pageSize) break;
        }

        renderLessons();

    } catch (error) {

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
// HIỂN THỊ DANH SÁCH BÀI HỌC
// =====================================

function renderLessons() {

    const select = $('lessonSelect');

    select.replaceChildren();

    if (!lessons.length) {

        select.add(
            new Option('Chưa có bài học được xuất bản', '')
        );

        return;
    }

    select.add(
        new Option('-- Chọn bài học --', '')
    );

    lessons.forEach(lesson => {

        select.add(
            new Option(
                `Bài ${lesson.lesson_number} - ${lesson.title}`,
                lesson.lesson_key
            )
        );
    });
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
                .eq('published', true)
                .order('position')
                .order('id')
                .range(start, start + pageSize - 1);

            if (error) throw error;

            loaded.push(...data);

            if (data.length < pageSize) break;
        }

        if (!loaded.length) {

            message('Bài học này chưa có câu hỏi.', true);

            return;
        }

        if (loaded.some(q =>
            q.question_type !== 'multiple_choice' ||
            !Array.isArray(q.options) ||
            q.options.length !== 4 ||
            q.options.some(o => typeof o !== 'string')
        )) {
            throw new Error(
                'Bài học có dạng câu hỏi chưa được hỗ trợ.'
            );
        }

        questions = loaded;
        answers = {};
        currentIndex = 0;

        $('currentLessonTitle').textContent =
            `HSK ${currentLevel} - Bài ${currentLesson.lesson_number}: ${currentLesson.title}`;

        message('');

        showView('quizView');

        renderQuestion();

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
// HIỂN THỊ CÂU HỎI
// =====================================

function renderQuestion() {

    const question = questions[currentIndex];

    if (!question) return;

    const answered = Object.keys(answers).length;

    $('questionText').textContent = question.question;

    $('questionPoints').textContent =
        `${question.points} điểm`;

    $('qProgText').textContent =
        `${currentIndex + 1} / ${questions.length}`;

    $('qProgFill').style.width =
        `${answered / questions.length * 100}%`;

    $('answeredCount').textContent =
        `Đã làm ${answered}/${questions.length}`;

    const container = $('qOptions');

    container.replaceChildren();

    question.options.forEach((option, index) => {

        const button = document.createElement('button');

        button.type = 'button';
        button.className = 'quiz-opt';
        button.disabled = busy;

        const selected =
            answers[question.id] === index;

        button.classList.toggle('selected', selected);

        button.setAttribute('aria-pressed', selected);

        const letter = document.createElement('span');

        letter.className = 'quiz-option-letter';

        letter.textContent = ['A', 'B', 'C', 'D'][index];

        const content = document.createElement('span');

        content.textContent = option;

        button.append(letter, content);

        button.onclick = () => {

            if (busy) return;

            answers[question.id] = index;

            renderQuestion();
        };

        container.appendChild(button);
    });

    const isLast =
        currentIndex === questions.length - 1;

    $('prevBtn').disabled = busy || currentIndex === 0;

    $('nextBtn').hidden = isLast;

    $('nextBtn').disabled =
        busy || answers[question.id] === undefined;

    $('submitBtn').hidden = !isLast;

    $('submitBtn').disabled =
        busy || answered !== questions.length;

    $('exitBtn').disabled = busy;
}

// =====================================
// NỘP BÀI - CHẤM ĐIỂM TẠI SUPABASE
// =====================================

async function submitQuiz() {

    if (busy || !currentLesson) return;

    if (Object.keys(answers).length !== questions.length) {

        message('Bạn chưa trả lời hết các câu hỏi.', true);

        return;
    }

    if (!confirm('Bạn có chắc chắn muốn nộp bài?')) return;

    busy = true;

    renderQuestion();

    message('Đang chấm điểm và lưu kết quả...');

    try {

        const { data, error } = await supabase.rpc(
            'submit_lesson_quiz',
            {
                p_lesson_key: currentLesson.lesson_key,
                p_answers: answers
            }
        );

        if (error) throw error;

        if (!data) {
            throw new Error('Không nhận được kết quả.');
        }

        showResult(data);

    } catch (error) {

        message('Lỗi nộp bài: ' + error.message, true);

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
        `HSK ${currentLevel} - Bài ${currentLesson.lesson_number}`;

    $('resultScore').textContent =
        `${result.score}/${result.total}`;

    $('resultPercentage').textContent =
        `Điểm đạt được: ${result.percentage}%`;

    $('resultCorrect').textContent = result.correct;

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
// QUAY VỀ DANH SÁCH
// =====================================

async function resetQuiz() {

    if (busy) return;

    questions = [];
    answers = {};
    currentIndex = 0;
    currentLesson = null;

    message('');

    showView('setupView');

    await loadLessons();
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

                currentLevel = Number(button.dataset.level);

                document.querySelectorAll('#levelTabs .tab')
                    .forEach(tab => {
                        tab.classList.toggle(
                            'active', tab === button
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

        if (answers[questions[currentIndex].id] === undefined) {
            return;
        }

        if (currentIndex < questions.length - 1) {

            currentIndex++;

            renderQuestion();
        }
    };

    $('submitBtn').onclick = submitQuiz;

    $('retryBtn').onclick = resetQuiz;

    $('exitBtn').onclick = () => {

        if (busy) return;

        if (confirm('Thoát bài? Kết quả hiện tại sẽ không được lưu.')) {
            resetQuiz();
        }
    };


    const params = new URLSearchParams(window.location.search);

    const requestedLevel = Number(params.get('level'));

    const requestedLesson = params.get('lesson');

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
            lesson => lesson.lesson_key === requestedLesson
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

