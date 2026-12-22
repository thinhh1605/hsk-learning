
import { supabase } from './supabase.js';

const $ = id => document.getElementById(id);

let questions = [];
let busy = false;
let loadVersion = 0;

// ================================
// THÔNG BÁO
// ================================

function message(text, error = false) {

    $('question-message').textContent = text;

    $('question-message').classList.toggle(
        'question-error', error
    );
}

// ================================
// TẢI DANH SÁCH BÀI HỌC
// ================================

async function loadLessons() {

    const version = ++loadVersion;

    const level = Number($('question-level').value);

    const select = $('question-lesson');

    const oldValue = select.value;

    select.replaceChildren();

    $('question-add').disabled = true;
    $('question-form').hidden = true;
    $('question-list').replaceChildren();

    const { data, error } = await supabase
        .from('lessons')
        .select('lesson_key, lesson_number, title')
        .eq('level', level)
        .order('lesson_number');

    if (version !== loadVersion) return;

    if (error) {
        message(error.message, true);
        return;
    }

    if (!data.length) {

        select.add(new Option('Chưa có bài học', ''));

        $('question-count').textContent = '0 câu hỏi';

        message('Hãy tạo bài học cho cấp độ này trước.');

        return;
    }

    data.forEach(lesson => {

        select.add(new Option(
            `Bài ${lesson.lesson_number} - ${lesson.title}`,
            lesson.lesson_key
        ));
    });

    if (data.some(l => l.lesson_key === oldValue)) {
        select.value = oldValue;
    }

    $('question-add').disabled = false;

    message('');

    await loadQuestions();
}

// ================================
// TẢI CÂU HỎI
// ================================

async function loadQuestions() {

    const version = ++loadVersion;
    const lessonKey = $('question-lesson').value;

    questions = [];

    if (!lessonKey) {
        renderQuestions();
        return;
    }

    const { data, error } = await supabase
        .from('quiz_questions')
        .select('*')
        .eq('lesson_key', lessonKey)
        .eq('question_type', 'multiple_choice')
        .order('position')
        .order('id');

    if (version !== loadVersion) return;

    if (error) {
        message(error.message, true);
        return;
    }

    questions = data || [];

    renderQuestions();
}

// ================================
// HIỂN THỊ CÂU HỎI
// ================================

function renderQuestions() {

    const tbody = $('question-list');

    tbody.replaceChildren();

    $('question-count').textContent =
        `${questions.length} câu hỏi`;

    if (!questions.length) {

        const row = tbody.insertRow();
        const cell = row.insertCell();

        cell.colSpan = 5;
        cell.textContent = 'Chưa có câu hỏi.';
        cell.style.textAlign = 'center';

        return;
    }

    questions.forEach(question => {

        const row = tbody.insertRow();

        row.insertCell().textContent =
            `Câu ${question.position}`;

        row.insertCell().textContent =
            question.question;

        row.insertCell().textContent =
            question.points;

        const status = document.createElement('span');

        status.className = question.published
            ? 'lesson-status-published'
            : 'lesson-status-draft';

        status.textContent = question.published
            ? 'Đã xuất bản'
            : 'Bản nháp';

        row.insertCell().appendChild(status);

        const actions = row.insertCell();

        const edit = document.createElement('button');

        edit.type = 'button';
        edit.textContent = 'Sửa';
        edit.className = 'lesson-edit';

        edit.onclick = () => editQuestion(question);

        const toggle = document.createElement('button');

        toggle.type = 'button';

        toggle.textContent = question.published
            ? 'Ẩn'
            : 'Xuất bản';

        toggle.className = question.published
            ? 'lesson-hide'
            : 'lesson-publish';

        toggle.onclick = () => togglePublish(question);

        actions.append(
            edit,
            document.createTextNode(' '),
            toggle
        );
    });
}

// ================================
// TẠO CÂU HỎI
// ================================

function newQuestion() {

    if (busy || !$('question-lesson').value) return;

    $('question-form').reset();

    $('question-id').value = '';

    $('question-form-title').textContent =
        'Tạo câu hỏi mới';

    const nextPosition = Math.max(
        0,
        ...questions.map(q => Number(q.position) || 0)
    ) + 1;

    $('question-position').value = nextPosition;

    $('question-points').value = 1;

    $('question-form').hidden = false;

    message('');

    $('question-text').focus();
}

// ================================
// SỬA CÂU HỎI
// ================================

async function editQuestion(question) {

    if (busy) return;

    const lessonKey = $('question-lesson').value;

    const { data, error } = await supabase
        .from('quiz_answer_keys')
        .select('correct_option, explanation')
        .eq('question_id', question.id)
        .single();

    if (lessonKey !== $('question-lesson').value) return;

    if (error) {
        message(error.message, true);
        return;
    }

    $('question-id').value = question.id;
    $('question-text').value = question.question;

    $('option-a').value = question.options[0] || '';
    $('option-b').value = question.options[1] || '';
    $('option-c').value = question.options[2] || '';
    $('option-d').value = question.options[3] || '';

    $('question-correct').value = data.correct_option;

    $('question-explanation').value =
        data.explanation || '';

    $('question-position').value = question.position;
    $('question-points').value = question.points;

    $('question-published').value =
        String(question.published);

    $('question-form-title').textContent =
        'Chỉnh sửa câu hỏi';

    $('question-form').hidden = false;

    message('');
}

// ================================
// LƯU CÂU HỎI
// ================================

async function saveQuestion(event) {

    event.preventDefault();

    if (busy) return;

    const options = [
        $('option-a').value.trim(),
        $('option-b').value.trim(),
        $('option-c').value.trim(),
        $('option-d').value.trim()
    ];

    const question = $('question-text').value.trim();

    if (!question || options.some(option => !option)) {

        message('Vui lòng nhập đầy đủ nội dung.', true);

        return;
    }

    const position = Number($('question-position').value);
    const points = Number($('question-points').value);

    if (
        !Number.isInteger(position) || position < 1 ||
        !Number.isInteger(points) || points < 1
    ) {
        message('Thứ tự và điểm phải là số nguyên dương.', true);
        return;
    }

    busy = true;

    $('question-save').disabled = true;
    $('question-level').disabled = true;
    $('question-lesson').disabled = true;

    try {

        const { error } = await supabase.rpc(
            'admin_save_question',
            {
                p_id: $('question-id').value || null,
                p_lesson_key: $('question-lesson').value,
                p_question: question,
                p_options: options,
                p_correct_option:
                    Number($('question-correct').value),
                p_explanation:
                    $('question-explanation').value.trim(),
                p_position: position,
                p_points: points,
                p_published:
                    $('question-published').value === 'true'
            }
        );

        if (error) throw error;

        $('question-form').reset();

        $('question-form').hidden = true;

        message('Lưu câu hỏi thành công!');

        await loadQuestions();

    } catch (error) {

        message('Lỗi: ' + error.message, true);

    } finally {

        busy = false;

        $('question-save').disabled = false;
        $('question-level').disabled = false;
        $('question-lesson').disabled = false;
    }
}

// ================================
// XUẤT BẢN / ẨN
// ================================

async function togglePublish(question) {

    if (busy) return;

    if (!confirm('Bạn muốn thay đổi trạng thái câu hỏi?')) {
        return;
    }

    busy = true;

    try {

        const next = !question.published;

        if (next) {

            const { data, error } = await supabase
                .from('quiz_answer_keys')
                .select('correct_option')
                .eq('question_id', question.id)
                .single();

            if (error) throw error;

            if (
                !Number.isInteger(data.correct_option) ||
                data.correct_option < 0 ||
                data.correct_option > 3
            ) {
                throw new Error('Chưa có đáp án đúng hợp lệ.');
            }
        }

        const { error } = await supabase
            .from('quiz_questions')
            .update({
                published: next
            })
            .eq('id', question.id)
            .select('id')
            .single();

        if (error) throw error;

        message('Đã cập nhật trạng thái!');

        await loadQuestions();

    } catch (error) {

        message(error.message, true);

    } finally {

        busy = false;
    }
}

// ================================
// KHỞI TẠO
// ================================

async function initQuiz() {

    const { data: { user }, error: authError } =
        await supabase.auth.getUser();

    if (authError || !user || user.is_anonymous) return;

    const { data: isAdmin, error } =
        await supabase.rpc('is_admin');

    if (error || isAdmin !== true) return;

    $('question-level').onchange = loadLessons;

    $('question-lesson').onchange = () => {

        $('question-form').hidden = true;
        message('');
        loadQuestions();
    };

    $('question-add').onclick = newQuestion;

    $('question-form').onsubmit = saveQuestion;

    $('question-cancel').onclick = () => {

        if (!busy) {
            $('question-form').hidden = true;
        }
    };

    const observer = new MutationObserver(() => {

        if (!$('quiz').hidden && !busy) {

            loadLessons();
        }
    });

    observer.observe($('quiz'), {
        attributes: true,
        attributeFilter: ['hidden']
    });

    await loadLessons();
}

initQuiz().catch(error => {
    message(error.message, true);
});
