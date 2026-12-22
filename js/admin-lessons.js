
import { supabase } from './supabase.js';

const $ = id => document.getElementById(id);

let lessons = [];
let busy = false;

// =====================================
// THÔNG BÁO
// =====================================

function message(text, error = false) {
    $('lesson-message').textContent = text;

    $('lesson-message').classList.toggle(
        'lesson-error', error
    );
}

// =====================================
// TẢI DANH SÁCH BÀI HỌC
// =====================================

async function loadLessons() {

    try {
        const result = [];
        const size = 500;

        for (let start = 0; ; start += size) {

            const { data, error } = await supabase
                .from('lessons')
                .select('*')
                .in('level', [1, 2, 3, 4])
                .order('level')
                .order('lesson_number')
                .range(start, start + size - 1);

            if (error) throw error;

            result.push(...data);

            if (data.length < size) break;
        }

        lessons = result;

        renderLessons();

    } catch (error) {
        message('Lỗi tải bài học: ' + error.message, true);
    }
}

// =====================================
// HIỂN THỊ DANH SÁCH
// =====================================

function renderLessons() {

    const level = $('lesson-filter').value;

    const keyword = $('lesson-search')
        .value.trim().toLowerCase();

    const filtered = lessons.filter(lesson => {

        const matchLevel =
            level === 'all' ||
            Number(lesson.level) === Number(level);

        const matchSearch =
            lesson.title.toLowerCase().includes(keyword) ||
            String(lesson.lesson_number).includes(keyword);

        return matchLevel && matchSearch;
    });

    $('lesson-count').textContent =
        `Hiển thị ${filtered.length}/${lessons.length} bài học`;

    const tbody = $('lesson-list');

    tbody.replaceChildren();

    if (!filtered.length) {

        const row = tbody.insertRow();
        const cell = row.insertCell();

        cell.colSpan = 5;
        cell.textContent = 'Chưa có bài học. Hãy tạo bài học mới.';
        cell.style.textAlign = 'center';

        return;
    }

    filtered.forEach(lesson => {

        const row = tbody.insertRow();

        row.insertCell().textContent = `HSK ${lesson.level}`;

        row.insertCell().textContent =
            `Bài ${lesson.lesson_number}`;

        row.insertCell().textContent = lesson.title;

        const statusCell = row.insertCell();
        const status = document.createElement('span');

        status.className = lesson.published
            ? 'lesson-status-published'
            : 'lesson-status-draft';

        status.textContent = lesson.published
            ? 'Đã xuất bản'
            : 'Bản nháp';

        statusCell.appendChild(status);

        const actions = row.insertCell();

        const editButton = document.createElement('button');

        editButton.type = 'button';
        editButton.className = 'lesson-edit';
        editButton.textContent = 'Sửa';
        editButton.onclick = () => editLesson(lesson);

        const publishButton = document.createElement('button');

        publishButton.type = 'button';

        publishButton.className = lesson.published
            ? 'lesson-hide'
            : 'lesson-publish';

        publishButton.textContent = lesson.published
            ? 'Ẩn bài'
            : 'Xuất bản';

        publishButton.onclick = () => togglePublish(lesson);

        actions.append(
            editButton,
            document.createTextNode(' '),
            publishButton
        );
    });
}

// =====================================
// TẠO BÀI HỌC MỚI
// =====================================

function newLesson() {

    if (busy) return;

    $('lesson-form').reset();
    $('lesson-edit-id').value = '';
    $('lesson-level').disabled = false;

    const filter = $('lesson-filter').value;

    if (filter !== 'all') {
        $('lesson-level').value = filter;
    }

    $('lesson-form-title').textContent = 'Tạo bài học mới';
    $('lesson-form').hidden = false;

    message('');

    $('lesson-number').focus();
}

// =====================================
// CHỈNH SỬA BÀI HỌC
// =====================================

function editLesson(lesson) {

    if (busy) return;

    $('lesson-edit-id').value = lesson.id;
    $('lesson-level').value = lesson.level;
    $('lesson-number').value = lesson.lesson_number;
    $('lesson-title').value = lesson.title;
    $('lesson-description').value = lesson.description || '';

    $('lesson-level').disabled = true;

    $('lesson-form-title').textContent = 'Chỉnh sửa bài học';

    $('lesson-form').hidden = false;

    message('');

    $('lesson-form').scrollIntoView({ behavior: 'smooth' });
}

// =====================================
// LƯU BÀI HỌC
// =====================================

async function saveLesson(event) {

    event.preventDefault();

    if (busy) return;

    const id = $('lesson-edit-id').value;
    const level = Number($('lesson-level').value);
    const number = Number($('lesson-number').value);
    const title = $('lesson-title').value.trim();
    const description = $('lesson-description').value.trim();

    if (
        ![1, 2, 3, 4].includes(level) ||
        !Number.isInteger(number) ||
        number < 1 ||
        number > 2147483647 ||
        !title
    ) {
        message('Vui lòng nhập đầy đủ thông tin.', true);
        return;
    }

    busy = true;
    $('lesson-save').disabled = true;

    try {

        const payload = {
            lesson_number: number,
            title: title,
            description: description
        };

        let result;

        if (id) {

            result = await supabase
                .from('lessons')
                .update(payload)
                .eq('id', id)
                .select('id')
                .single();

        } else {

            result = await supabase
                .from('lessons')
                .insert({
                    ...payload,
                    level: level,
                    lesson_key: `hsk${level}-${crypto.randomUUID()}`,
                    content: {},
                    published: false
                })
                .select('id')
                .single();
        }

        if (result.error) throw result.error;

        $('lesson-form').hidden = true;
        $('lesson-form').reset();

        message(id
            ? 'Cập nhật bài học thành công!'
            : 'Tạo bài học thành công!'
        );

        await loadLessons();

    } catch (error) {

        if (error.code === '23505') {

            message('Số bài học đã tồn tại trong cấp độ này.', true);

        } else {

            message('Lỗi lưu bài học: ' + error.message, true);
        }

    } finally {

        busy = false;
        $('lesson-save').disabled = false;
    }
}

// =====================================
// XUẤT BẢN / ẨN BÀI HỌC
// =====================================

async function togglePublish(lesson) {

    if (busy) return;

    const nextStatus = !lesson.published;

    busy = true;

    try {

        if (nextStatus) {

            const { count, error } = await supabase
                .from('quiz_questions')
                .select('id', {
                    count: 'exact',
                    head: true
                })
                .eq('lesson_key', lesson.lesson_key)
                .eq('published', true);

            if (error) throw error;

            if (!count) {

                message(
                    'Bài học chưa có câu hỏi được xuất bản.',
                    true
                );

                return;
            }
        }

        const question = nextStatus
            ? 'Bạn có muốn xuất bản bài học này?'
            : 'Bạn có muốn ẩn bài học này?';

        if (!confirm(question)) return;

        const { error } = await supabase
            .from('lessons')
            .update({ published: nextStatus })
            .eq('id', lesson.id)
            .select('id')
            .single();

        if (error) throw error;

        message(nextStatus
            ? 'Xuất bản bài học thành công!'
            : 'Đã ẩn bài học.'
        );

        await loadLessons();

    } catch (error) {

        message(error.message, true);

    } finally {

        busy = false;
    }
}

// =====================================
// KHỞI TẠO
// =====================================

async function initLessons() {

    const {
        data: { user },
        error: authError
    } = await supabase.auth.getUser();

    if (authError || !user || user.is_anonymous) return;

    const { data: isAdmin, error } =
        await supabase.rpc('is_admin');

    if (error || isAdmin !== true) return;

    $('lesson-add').addEventListener('click', newLesson);

    $('lesson-form').addEventListener('submit', saveLesson);

    $('lesson-cancel').addEventListener('click', () => {
        if (!busy) $('lesson-form').hidden = true;
    });

    $('lesson-filter').addEventListener(
        'change', renderLessons
    );

    $('lesson-search').addEventListener(
        'input', renderLessons
    );

    const section = $('lessons');

    const observer = new MutationObserver(() => {

        if (!section.hidden) {
            loadLessons();
        }
    });

    observer.observe(section, {
        attributes: true,
        attributeFilter: ['hidden']
    });

    await loadLessons();
}

initLessons().catch(error => {
    message(error.message, true);
});
