import { supabase } from './supabase.js';

const $ = id => document.getElementById(id);

let questions = [];
let busy = false;

// Chỉ bật sau khi nâng cấp giao diện học sinh
const ALLOW_NEW_TYPES_PUBLISH = true;

const typeNames = {
    multiple_choice: 'Trắc nghiệm',
    fill_blank: 'Điền từ',
    sentence_order: 'Sắp xếp câu'
};

function currentType() {
    return $('question-type').value;
}

function message(text, error = false) {
    $('question-message').textContent = text;

    $('question-message').classList.toggle(
        'question-error', error
    );
}

function canPublish() {
    return currentType() === 'multiple_choice'
        || ALLOW_NEW_TYPES_PUBLISH;
}

// Khóa thao tác trong lúc xử lý

async function runTask(task) {

    if (busy) return;

    busy = true;

    const controls = [
        'question-level',
        'question-lesson',
        'question-type',
        'question-add',
        'question-save',
        'question-cancel'
    ];

    controls.forEach(id => {
        $(id).disabled = true;
    });

    try {
        await task();
    } catch (error) {
        message(error.message, true);
    } finally {

        busy = false;

        controls.forEach(id => {
            $(id).disabled = false;
        });

        $('question-add').disabled =
            !$('question-lesson').value;
    }
}

// Hiển thị đúng loại câu hỏi

function updateFields() {

    const type = currentType();

    $('multiple-choice-fields').hidden =
        type !== 'multiple_choice';

    $('fill-blank-fields').hidden =
        type !== 'fill_blank';

    $('sentence-order-fields').hidden =
        type !== 'sentence_order';

    ['option-a', 'option-b', 'option-c', 'option-d']
        .forEach(id => {
            $(id).required = type === 'multiple_choice';
        });

    $('fill-answers').required =
        type === 'fill_blank';

    $('sentence-answers').required =
        type === 'sentence_order';

    const publishOption = $('question-published')
        .querySelector('option[value="true"]');

    publishOption.disabled = !canPublish();

    if (!canPublish()) {
        $('question-published').value = 'false';
    }
}

// Tải danh sách bài học

async function loadLessons() {

    $('question-form').hidden = true;

    const level = Number($('question-level').value);
    const select = $('question-lesson');
    const oldValue = select.value;

    select.replaceChildren();

    questions = [];
    renderQuestions();

    const { data, error } = await supabase
        .from('lessons')
        .select('lesson_key, lesson_number, title')
        .eq('level', level)
        .order('lesson_number');

    if (error) throw error;

    if (!data.length) {

        select.add(
            new Option('Chưa có bài học', '')
        );

        message('Hãy tạo bài học trước.');
        return;
    }

    for (const lesson of data) {

        select.add(new Option(
            `Bài ${lesson.lesson_number} - ${lesson.title}`,
            lesson.lesson_key
        ));
    }

    if (data.some(l => l.lesson_key === oldValue)) {
        select.value = oldValue;
    }

    message('');

    await loadQuestions();
}

// Tải danh sách câu hỏi

async function loadQuestions() {

    questions = [];

    $('question-list').replaceChildren();
    $('question-count').textContent = 'Đang tải...';

    const lessonKey = $('question-lesson').value;

    if (!lessonKey) {
        renderQuestions();
        return;
    }

    const pageSize = 500;

    for (let start = 0; ; start += pageSize) {

        const { data, error } = await supabase
            .from('quiz_questions')
            .select('*')
            .eq('lesson_key', lessonKey)
            .eq('level', Number($('question-level').value))
            .eq('question_type', currentType())
            .order('position')
            .order('id')
            .range(start, start + pageSize - 1);

        if (error) {
            questions = [];
            renderQuestions();
            throw error;
        }

        questions.push(...data);

        if (data.length < pageSize) break;
    }

    renderQuestions();
}

// Tạo nút thao tác

function actionButton(label, className, action) {

    const button = document.createElement('button');

    button.type = 'button';
    button.textContent = label;
    button.className = className;

    button.onclick = () => {
        if (!busy) action();
    };

    return button;
}

// Hiển thị bảng câu hỏi

function renderQuestions() {

    const tbody = $('question-list');

    tbody.replaceChildren();

    $('question-count').textContent =
        `${questions.length} câu hỏi - ${typeNames[currentType()]}`;

    if (!questions.length) {

        const row = tbody.insertRow();
        const cell = row.insertCell();

        cell.colSpan = 5;
        cell.textContent = 'Chưa có câu hỏi.';
        cell.style.textAlign = 'center';

        return;
    }

    for (const q of questions) {

        const row = tbody.insertRow();

        row.insertCell().textContent =
            `Câu ${q.position}`;

        row.insertCell().textContent =
            q.question;

        row.insertCell().textContent =
            q.points;

        const status = document.createElement('span');

        status.className = q.published
            ? 'lesson-status-published'
            : 'lesson-status-draft';

        status.textContent = q.published
            ? 'Đã xuất bản'
            : 'Bản nháp';

        row.insertCell().appendChild(status);

        const actions = row.insertCell();

        actions.className = 'question-table-actions';

        actions.append(

            actionButton(
                'Sửa',
                'lesson-edit',
                () => editQuestion(q)
            ),

            actionButton(
                q.published ? 'Ẩn' : 'Xuất bản',
                q.published ? 'lesson-hide' : 'lesson-publish',
                () => togglePublish(q)
            ),

            actionButton(
                'Xóa',
                'question-delete',
                () => deleteQuestion(q)
            )
        );
    }
}

// Tạo câu hỏi mới

function newQuestion() {

    if (busy || !$('question-lesson').value) return;

    $('question-form').reset();

    $('question-id').value = '';

    $('question-form-title').textContent =
        'Tạo câu hỏi - ' + typeNames[currentType()];

    $('question-position').value =
        Math.max(0, ...questions.map(
            q => Number(q.position) || 0
        )) + 1;

    $('question-points').value = 1;

    $('question-published').value = 'false';

    updateFields();

    $('question-form').hidden = false;

    message('');

    $('question-text').focus();
}

// Lấy đáp án từ Supabase

async function getAnswerKey(id) {

    const { data, error } = await supabase
        .from('quiz_answer_keys')
        .select('correct_option, accepted_answers, explanation')
        .eq('question_id', id)
        .single();

    if (error) throw error;

    return data;
}

// Sửa câu hỏi

function editQuestion(q) {

    return runTask(async () => {

        const answer = await getAnswerKey(q.id);

        $('question-form').reset();

        $('question-id').value = q.id;

        $('question-text').value = q.question;

        $('question-position').value = q.position;

        $('question-points').value = q.points;

        $('question-explanation').value =
            answer.explanation || '';

        $('question-published').value =
            String(q.published);

        if (q.question_type === 'multiple_choice') {

            $('option-a').value = q.options[0] || '';
            $('option-b').value = q.options[1] || '';
            $('option-c').value = q.options[2] || '';
            $('option-d').value = q.options[3] || '';

            $('question-correct').value =
                answer.correct_option ?? '';

        } else if (q.question_type === 'fill_blank') {

            $('fill-answers').value =
                (answer.accepted_answers || []).join('\n');

        } else if (q.question_type === 'sentence_order') {

            $('sentence-answers').value =
                (answer.accepted_answers?.[0] || [])
                    .join(' / ');
        }

        $('question-form-title').textContent =
            'Chỉnh sửa câu hỏi';

        updateFields();

        $('question-form').hidden = false;

        message('');
    });
}

// Đảo thứ tự từ vựng

function shuffleWords(words) {

    const result = [...words];

    for (let i = result.length - 1; i > 0; i--) {

        const j = Math.floor(Math.random() * (i + 1));

        [result[i], result[j]] =
            [result[j], result[i]];
    }

    // Tránh hiện nguyên câu đúng nếu có thể

    if (JSON.stringify(result) === JSON.stringify(words)) {

        const j = result.findIndex(
            word => word !== result[0]
        );

        if (j > 0) {
            [result[0], result[j]] =
                [result[j], result[0]];
        }
    }

    return result;
}

// Chuẩn bị nội dung và đáp án

function buildPayload() {

    const type = currentType();

    const question = $('question-text').value.trim();

    if (!question) {
        throw new Error('Hãy nhập nội dung câu hỏi.');
    }

    let options = [];
    let acceptedAnswers = [];
    let correctOption = null;

    if (type === 'multiple_choice') {

        options = [
            $('option-a').value.trim(),
            $('option-b').value.trim(),
            $('option-c').value.trim(),
            $('option-d').value.trim()
        ];

        if (options.some(o => !o)) {
            throw new Error('Hãy nhập đủ 4 đáp án.');
        }

        if (new Set(options).size !== 4) {
            throw new Error('Các lựa chọn không được trùng nhau.');
        }

        if ($('question-correct').value === '') {
            throw new Error('Hãy chọn đáp án đúng.');
        }

        correctOption =
            Number($('question-correct').value);

    } else if (type === 'fill_blank') {

        acceptedAnswers = [
            ...new Set(
                $('fill-answers').value
                    .split('\n')
                    .map(a => a.trim())
                    .filter(Boolean)
            )
        ];

        if (!acceptedAnswers.length) {
            throw new Error('Hãy nhập đáp án điền từ.');
        }

    } else if (type === 'sentence_order') {

        const words = $('sentence-answers').value
            .split('/')
            .map(w => w.trim())
            .filter(Boolean);

        if (words.length < 2) {

            throw new Error(
                'Nhập ít nhất 2 từ, phân cách bằng dấu /.'
            );
        }

        acceptedAnswers = [words];
        options = shuffleWords(words);
    }

    const position =
        Number($('question-position').value);

    const points =
        Number($('question-points').value);

    if (
        !Number.isInteger(position) || position < 1 ||
        !Number.isInteger(points) || points < 1
    ) {
        throw new Error('Thứ tự và điểm phải là số nguyên dương.');
    }

    return {

        p_id: $('question-id').value || null,

        p_lesson_key: $('question-lesson').value,

        p_question_type: type,

        p_question: question,

        p_options: options,

        p_correct_option: correctOption,

        p_accepted_answers: acceptedAnswers,

        p_explanation:
            $('question-explanation').value.trim(),

        p_position: position,

        p_points: points,

        p_published: canPublish() &&
            $('question-published').value === 'true'
    };
}

// Lưu câu hỏi

function saveQuestion(event) {

    event.preventDefault();

    return runTask(async () => {

        const payload = buildPayload();

        const { error } = await supabase.rpc(
            'admin_save_question_v2',
            payload
        );

        if (error) throw error;

        $('question-form').reset();

        $('question-form').hidden = true;

        await loadQuestions();

        message('Lưu câu hỏi thành công!');
    });
}

// Xuất bản hoặc ẩn câu hỏi

function togglePublish(q) {

    if (!q.published && !canPublish()) {

        message(
            'Dạng bài này chưa thể xuất bản. ' +
            'Cần nâng cấp giao diện học sinh trước.',
            true
        );

        return;
    }

    if (!confirm('Thay đổi trạng thái câu hỏi này?')) {
        return;
    }

    return runTask(async () => {

        const answer = await getAnswerKey(q.id);

        const { error } = await supabase.rpc(
            'admin_save_question_v2',
            {
                p_id: q.id,
                p_lesson_key: q.lesson_key,
                p_question_type: q.question_type,
                p_question: q.question,
                p_options: q.options,
                p_correct_option: answer.correct_option,
                p_accepted_answers:
                    answer.accepted_answers || [],
                p_explanation: answer.explanation || '',
                p_position: q.position,
                p_points: q.points,
                p_published: !q.published
            }
        );

        if (error) throw error;

        $('question-form').hidden = true;

        await loadQuestions();

        message('Đã cập nhật trạng thái!');
    });
}

// Xóa câu hỏi

function deleteQuestion(q) {

    if (!confirm(
        'Bạn có chắc chắn muốn xóa vĩnh viễn câu hỏi này?'
    )) {
        return;
    }

    return runTask(async () => {

        const { error } = await supabase
            .from('quiz_questions')
            .delete()
            .eq('id', q.id)
            .select('id')
            .single();

        if (error) throw error;

        $('question-form').hidden = true;

        await loadQuestions();

        message('Đã xóa câu hỏi!');
    });
}

// Khởi tạo trang Admin

async function initQuiz() {

    const {
        data: { user },
        error: authError
    } = await supabase.auth.getUser();

    if (authError || !user || user.is_anonymous) {
        return;
    }

    const { data: isAdmin, error } =
        await supabase.rpc('is_admin');

    if (error || isAdmin !== true) {
        return;
    }

    $('question-level').onchange =
        () => runTask(loadLessons);

    $('question-lesson').onchange = () => {

        $('question-form').hidden = true;

        message('');

        runTask(loadQuestions);
    };

    $('question-type').onchange = () => {

        $('question-form').hidden = true;

        updateFields();

        message('');

        runTask(loadQuestions);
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

            runTask(loadLessons);
        }
    });

    observer.observe($('quiz'), {
        attributes: true,
        attributeFilter: ['hidden']
    });

    updateFields();

    await runTask(loadLessons);
}

initQuiz().catch(error => {
    message(error.message, true);
});