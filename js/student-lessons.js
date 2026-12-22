
import { supabase } from './supabase.js';

const $ = id => document.getElementById(id);

let currentLevel = 1;
let allLessons = [];

// =====================================
// TẢI BÀI HỌC TỪ SUPABASE
// =====================================

async function loadLessons() {

    $('lessonStatus').textContent =
        'Đang tải danh sách bài học...';

    const result = [];
    const pageSize = 500;

    for (let start = 0; ; start += pageSize) {

        const { data, error } = await supabase
            .from('lessons')
            .select(
                'lesson_key, level, lesson_number, title, description'
            )
            .eq('published', true)
            .in('level', [1, 2, 3, 4])
            .order('level')
            .order('lesson_number')
            .range(start, start + pageSize - 1);

        if (error) throw error;

        result.push(...data);

        if (data.length < pageSize) break;
    }

    allLessons = result;

    renderLessons();
}

// =====================================
// HIỂN THỊ BÀI HỌC
// =====================================

function renderLessons() {

    const lessons = allLessons.filter(
        lesson => Number(lesson.level) === currentLevel
    );

    const container = $('studentLessonList');

    container.replaceChildren();

    $('lessonStatus').textContent =
        `HSK ${currentLevel} - ${lessons.length} bài học`;

    if (!lessons.length) {

        const empty = document.createElement('div');

        empty.className = 'lesson-empty';

        const title = document.createElement('h3');
        title.textContent = 'Chưa có bài học';

        const description = document.createElement('p');

        description.textContent =
            'Bài học sẽ xuất hiện khi được quản trị viên xuất bản.';

        empty.append(title, description);

        container.appendChild(empty);

        return;
    }

    lessons.forEach(lesson => {

        const card = document.createElement('article');

        card.className = 'student-lesson-card';

        const badge = document.createElement('span');

        badge.className = 'student-lesson-badge';

        badge.textContent = `HSK ${lesson.level}`;

        const title = document.createElement('h3');

        title.textContent =
            `Bài ${lesson.lesson_number}: ${lesson.title}`;

        const description = document.createElement('p');

        description.textContent =
            lesson.description || 'Luyện tập bài học này.';

        const link = document.createElement('a');

        link.className = 'btn btn-primary';

        const params = new URLSearchParams({
            level: String(lesson.level),
            lesson: lesson.lesson_key
        });

        link.href = `quiz.html?${params.toString()}`;

        link.textContent = 'Làm bài tập →';

        card.append(
            badge,
            title,
            description,
            link
        );

        container.appendChild(card);
    });
}

// =====================================
// KHỞI TẠO
// =====================================

async function initLessons() {

    const {
        data: { user },
        error
    } = await supabase.auth.getUser();

    if (error || !user || user.is_anonymous) {

        window.location.replace('./login.html');

        return;
    }

    const buttons = document.querySelectorAll(
        '#studentLevelTabs .tab'
    );

    buttons.forEach(button => {
        button.disabled = true;
    });

    await loadLessons();

    buttons.forEach(button => {

        button.disabled = false;

        button.addEventListener('click', () => {

            currentLevel = Number(button.dataset.level);

            buttons.forEach(tab => {

                tab.classList.toggle(
                    'active', tab === button
                );
            });

            renderLessons();
        });
    });
}

initLessons().catch(error => {

    $('lessonStatus').textContent =
        'Lỗi tải bài học: ' + error.message;

    console.error(error);
});
