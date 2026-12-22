import { supabase } from './supabase.js';

const $ = id => document.getElementById(id);

let currentLevel = 1;
let currentPage = 1;
let allWords = [];

let loading = false;
let saving = false;
let managing = false;

const pageSize = 30;

// KIỂM TRA QUYỀN ADMIN

async function checkVocabAdmin() {

    const {
        data: { user },
        error: authError
    } = await supabase.auth.getUser();

    if (authError || !user || user.is_anonymous) {
        return false;
    }

    const { data, error } =
        await supabase.rpc('is_admin');

    return !error && data === true;
}

// TẠO KHÓA TỪ VỰNG

function createWordKey(level, hanzi, pinyin) {

    return JSON.stringify([
        Number(level),
        hanzi.trim().normalize('NFC'),
        pinyin.trim().normalize('NFC').toLowerCase()
    ]);
}

// THỐNG KÊ SỐ LƯỢNG

async function loadVocabStats() {

    for (let level = 1; level <= 4; level++) {

        const { count, error } = await supabase
            .from('vocab')
            .select('id', {
                count: 'exact',
                head: true
            })
            .eq('level', level);

        $('vocab-count-' + level).textContent =
            error ? '—' : count;
    }
}

// TẢI DANH SÁCH TỪ VỰNG

async function loadVocabulary() {

    if (loading) return;

    loading = true;

    $('vocab-message').textContent =
        'Đang tải từ vựng...';

    $('refresh-vocab').disabled = true;

    const requestedLevel = currentLevel;

    try {

        const result = [];
        const batchSize = 500;

        let from = 0;

        while (true) {

            const { data, error } = await supabase
                .from('vocab')
                .select('*')
                .eq('level', requestedLevel)
                .order('sort_order', { ascending: true })
                .order('id', { ascending: true })
                .range(from, from + batchSize - 1);

            if (error) throw error;

            result.push(...data);

            if (data.length < batchSize) break;

            from += batchSize;
        }

        if (requestedLevel !== currentLevel) return;

        allWords = result;

        currentPage = 1;

        renderVocabulary();

    } catch (error) {

        console.error(error);

        allWords = [];

        renderVocabulary();

        $('vocab-message').textContent =
            'Lỗi: ' + error.message;

    } finally {

        loading = false;

        $('refresh-vocab').disabled = false;

        if (requestedLevel !== currentLevel) {
            loadVocabulary();
        }
    }
}

// TÌM KIẾM KHÔNG PHÂN BIỆT DẤU

function normalizeText(value) {

    return String(value ?? '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd');
}

function getFilteredWords() {

    const keyword = normalizeText(
        $('vocab-search').value.trim()
    );

    return allWords.filter(word => {

        const text = normalizeText([
            word.hanzi,
            word.pinyin,
            word.han_viet,
            word.meaning_vi,
            word.word_type
        ].join(' '));

        return text.includes(keyword);
    });
}

// HIỂN THỊ BẢNG

function renderVocabulary() {

    const tbody = $('vocab-list');

    tbody.replaceChildren();

    const filtered = getFilteredWords();

    const totalPages = Math.max(
        1,
        Math.ceil(filtered.length / pageSize)
    );

    currentPage = Math.min(currentPage, totalPages);

    const start = (currentPage - 1) * pageSize;

    const pageWords = filtered.slice(
        start,
        start + pageSize
    );

    if (pageWords.length === 0) {

        const row = tbody.insertRow();

        const cell = row.insertCell();

        cell.colSpan = 8;

        cell.textContent = 'Không tìm thấy từ vựng.';
    }

    pageWords.forEach((word, index) => {

        const row = tbody.insertRow();

        const values = [
            start + index + 1,
            word.hanzi,
            word.pinyin,
            word.han_viet || '—',
            word.meaning_vi,
            word.word_type || '—',
            word.published ? 'Hiển thị' : 'Đang ẩn'
        ];

        values.forEach((value, i) => {

            const cell = row.insertCell();

            cell.textContent = value;

            if (i === 1) {
                cell.className = 'vocab-hanzi-cell';
            }

            if (i === 2) {
                cell.className = 'vocab-pinyin-cell';
            }

            if (i === 6) {

                cell.className = word.published
                    ? 'vocab-visible'
                    : 'vocab-hidden';
            }
        });

        const actionCell = row.insertCell();

        const actions = document.createElement('div');

        actions.className = 'vocab-actions';

        const edit = document.createElement('button');

        edit.textContent = '✏ Sửa';

        edit.className = 'vocab-edit';

        edit.onclick = () => openVocabModal(word);

        const toggle = document.createElement('button');

        toggle.textContent = word.published
            ? 'Ẩn'
            : 'Hiện';

        toggle.className = 'vocab-toggle';

        toggle.onclick = () => toggleVocabulary(word);

        const remove = document.createElement('button');

        remove.textContent = 'Xóa';

        remove.className = 'vocab-delete';

        remove.onclick = () => deleteVocabulary(word);

        actions.append(edit, toggle, remove);

        actionCell.appendChild(actions);
    });

    $('vocab-page-info').textContent =
        'Trang ' + currentPage + '/' + totalPages;

    $('vocab-prev').disabled = currentPage <= 1;

    $('vocab-next').disabled = currentPage >= totalPages;

    $('vocab-message').textContent =
        'HSK ' + currentLevel +
        ' — ' + filtered.length + ' từ vựng';
}

// MỞ CỬA SỔ THÊM / SỬA

function openVocabModal(word = null) {

    if (saving || managing || loading) return;

    $('vocab-form').reset();

    $('vocab-form-message').textContent = '';

    $('vocab-id').value = word?.id ?? '';

    $('vocab-modal-title').textContent = word
        ? 'Chỉnh sửa từ vựng'
        : 'Thêm từ vựng mới';

    $('vocab-level').value =
        word?.level ?? currentLevel;

    $('vocab-hanzi').value =
        word?.hanzi ?? '';

    $('vocab-pinyin').value =
        word?.pinyin ?? '';

    $('vocab-han-viet').value =
        word?.han_viet ?? '';

    $('vocab-word-type').value =
        word?.word_type ?? '';

    $('vocab-meaning').value =
        word?.meaning_vi ?? '';

    $('vocab-example-zh').value =
        word?.example_zh ?? '';

    $('vocab-example-py').value =
        word?.example_py ?? '';

    $('vocab-example-vi').value =
        word?.example_vi ?? '';

    $('vocab-published').checked =
        word?.published ?? true;

    $('vocab-modal').showModal();
}

// LƯU TỪ VỰNG

async function saveVocabulary(event) {

    event.preventDefault();

    if (saving || managing) return;

    const id = $('vocab-id').value;

    const level = Number($('vocab-level').value);

    const hanzi = $('vocab-hanzi').value.trim();

    const pinyin = $('vocab-pinyin').value.trim();

    const meaning = $('vocab-meaning').value.trim();

    if (!hanzi || !pinyin || !meaning) {

        $('vocab-form-message').textContent =
            'Vui lòng nhập đầy đủ thông tin bắt buộc.';

        return;
    }

    saving = true;

    $('save-vocab').disabled = true;

    $('vocab-form-message').textContent =
        'Đang lưu dữ liệu...';

    try {

        if (!await checkVocabAdmin()) {
            throw new Error('Không có quyền quản trị.');
        }

        const word = {

            level: level,

            hanzi: hanzi,

            pinyin: pinyin,

            meaning_vi: meaning,

            han_viet:
                $('vocab-han-viet').value.trim() || null,

            word_type:
                $('vocab-word-type').value.trim() || null,

            example_zh:
                $('vocab-example-zh').value.trim() || null,

            example_py:
                $('vocab-example-py').value.trim() || null,

            example_vi:
                $('vocab-example-vi').value.trim() || null,

            published:
                $('vocab-published').checked,

            updated_at:
                new Date().toISOString()
        };

        // KIỂM TRA TỪ TRÙNG

        let duplicateQuery = supabase
            .from('vocab')
            .select('id')
            .eq('level', level)
            .eq('hanzi', hanzi)
            .eq('pinyin', pinyin);

        if (id) {
            duplicateQuery = duplicateQuery.neq('id', id);
        }

        const {
            data: duplicates,
            error: duplicateError
        } = await duplicateQuery.limit(1);

        if (duplicateError) throw duplicateError;

        if (duplicates.length > 0) {
            throw new Error('Từ vựng này đã tồn tại.');
        }

        let result;

        if (id) {

            // GIỮ NGUYÊN WORD_KEY KHI SỬA
            // ĐỂ BẢO TOÀN LIÊN KẾT DỮ LIỆU HỌC

            result = await supabase
                .from('vocab')
                .update(word)
                .eq('id', id)
                .select('id')
                .single();

        } else {

            word.word_key = createWordKey(
                level,
                hanzi,
                pinyin
            );

            const { data, error } = await supabase
                .from('vocab')
                .select('sort_order')
                .eq('level', level)
                .order('sort_order', {
                    ascending: false,
                    nullsFirst: false
                })
                .limit(1);

            if (error) throw error;

            word.sort_order =
                Number(data[0]?.sort_order ?? 0) + 1;

            result = await supabase
                .from('vocab')
                .insert(word)
                .select('id')
                .single();
        }

        if (result.error) throw result.error;

        $('vocab-modal').close();

        alert(
            id
                ? 'Cập nhật từ vựng thành công!'
                : 'Thêm từ vựng thành công!'
        );

        await loadVocabStats();

        await loadVocabulary();

    } catch (error) {

        console.error(error);

        $('vocab-form-message').textContent =
            'Lỗi: ' + error.message;

    } finally {

        saving = false;

        $('save-vocab').disabled = false;
    }
}

// ẨN / HIỆN TỪ VỰNG

async function toggleVocabulary(word) {

    if (managing || saving || loading) return;

    const action = word.published ? 'ẩn' : 'hiện';

    if (!confirm(
        'Bạn có muốn ' + action +
        ' từ "' + word.hanzi + '" không?'
    )) return;

    managing = true;

    try {

        if (!await checkVocabAdmin()) {
            throw new Error('Không có quyền quản trị.');
        }

        const { error } = await supabase
            .from('vocab')
            .update({
                published: !word.published,
                updated_at: new Date().toISOString()
            })
            .eq('id', word.id)
            .select('id')
            .single();

        if (error) throw error;

        await loadVocabulary();

    } catch (error) {

        alert('Lỗi: ' + error.message);

    } finally {

        managing = false;
    }
}

// XÓA TỪ VỰNG

async function deleteVocabulary(word) {

    if (managing || saving || loading) return;

    const confirmed = confirm(
        'Bạn có chắc muốn xóa từ "' +
        word.hanzi +
        '" không?\n\n' +
        'Thao tác này có thể ảnh hưởng đến dữ liệu học tập.'
    );

    if (!confirmed) return;

    managing = true;

    try {

        if (!await checkVocabAdmin()) {
            throw new Error('Không có quyền quản trị.');
        }

        const { error } = await supabase
            .from('vocab')
            .delete()
            .eq('id', word.id)
            .select('id')
            .single();

        if (error) throw error;

        alert('Đã xóa từ vựng.');

        await loadVocabStats();

        await loadVocabulary();

    } catch (error) {

        alert('Lỗi: ' + error.message);

    } finally {

        managing = false;
    }
}

// KHỞI TẠO CHỨC NĂNG

async function initVocabAdmin() {

    if (!$('vocab-list')) return;

    if (!await checkVocabAdmin()) return;

    document
        .querySelectorAll('[data-page="vocab"]')
        .forEach(button => {

            button.addEventListener('click', () => {

                loadVocabStats();

                loadVocabulary();
            });
        });

    document
        .querySelectorAll('[data-vocab-level]')
        .forEach(button => {

            button.addEventListener('click', () => {

                currentLevel = Number(
                    button.dataset.vocabLevel
                );

                currentPage = 1;

                allWords = [];

                document
                    .querySelectorAll('[data-vocab-level]')
                    .forEach(item => {

                        item.classList.remove('active');
                    });

                button.classList.add('active');

                renderVocabulary();

                loadVocabulary();
            });
        });

    $('vocab-search').addEventListener('input', () => {

        currentPage = 1;

        renderVocabulary();
    });

    $('refresh-vocab').onclick = () => {

        loadVocabStats();

        loadVocabulary();
    };

    $('vocab-prev').onclick = () => {

        if (currentPage > 1) {

            currentPage--;

            renderVocabulary();
        }
    };

    $('vocab-next').onclick = () => {

        currentPage++;

        renderVocabulary();
    };

    $('add-vocab').onclick = () => openVocabModal();

    $('close-vocab-modal').onclick = () => {

        if (!saving) $('vocab-modal').close();
    };

    $('cancel-vocab').onclick = () => {

        if (!saving) $('vocab-modal').close();
    };

    $('vocab-modal').addEventListener('cancel', event => {

        if (saving) event.preventDefault();
    });

    $('vocab-form').addEventListener(
        'submit',
        saveVocabulary
    );

    if (!$('vocab').hidden) {

        loadVocabStats();

        loadVocabulary();
    }
}

initVocabAdmin().catch(error => {

    console.error(error);

    if ($('vocab-message')) {

        $('vocab-message').textContent =
            'Lỗi khởi tạo: ' + error.message;
    }
});