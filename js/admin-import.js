import { supabase } from './supabase.js';

const $ = id => document.getElementById(id);

let preparedWords = [];
let importing = false;
let reading = false;

// KIỂM TRA QUYỀN ADMIN

async function checkAdmin() {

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

// GHI NHẬT KÝ

function writeLog(message) {

    $('import-log').textContent += message + '\n';

    $('import-log').scrollTop =
        $('import-log').scrollHeight;
}

// TẠO WORD KEY

function createWordKey(level, hanzi, pinyin) {

    return JSON.stringify([
        Number(level),
        hanzi.trim().normalize('NFC'),
        pinyin.trim().normalize('NFC').toLowerCase()
    ]);
}

// TẢI FILE EXCEL MẪU

function downloadTemplate() {

    if (!window.XLSX) {
        alert('Không tải được thư viện Excel.');
        return;
    }

    const sample = [
        {
            hanzi: '爱护',
            pinyin: 'àihù',
            han_viet: 'Ái hộ',
            meaning_vi: 'Yêu quý, bảo vệ',
            word_type: 'v',
            example_zh: '我们应该爱护环境。',
            example_py: 'Wǒmen yīnggāi àihù huánjìng.',
            example_vi: 'Chúng ta nên bảo vệ môi trường.'
        }
    ];

    const worksheet =
        XLSX.utils.json_to_sheet(sample);

    worksheet['!cols'] = [
        { wch: 12 },
        { wch: 18 },
        { wch: 18 },
        { wch: 35 },
        { wch: 12 },
        { wch: 35 },
        { wch: 45 },
        { wch: 45 }
    ];

    const workbook = XLSX.utils.book_new();

    XLSX.utils.book_append_sheet(
        workbook,
        worksheet,
        'Vocabulary'
    );

    XLSX.writeFile(
        workbook,
        'HSK-vocab-template.xlsx'
    );
}

// ĐỌC FILE

async function readFile(file) {

    const extension =
        file.name.split('.').pop().toLowerCase();

    if (extension === 'json') {

        const content = await file.text();

        const data = JSON.parse(
            content.replace(/^\uFEFF/, '')
        );

        if (Array.isArray(data)) {
            return data;
        }

        const level = $('import-level').value;

        const key = Object.keys(data).find(k => {

            const normalized = k
                .toLowerCase()
                .replace(/[\s_-]/g, '');

            return normalized === level ||
                   normalized === 'hsk' + level;
        });

        if (key && Array.isArray(data[key])) {
            return data[key];
        }

        throw new Error(
            'Không tìm thấy danh sách từ của cấp HSK đã chọn.'
        );
    }

    if (extension === 'xlsx' || extension === 'csv') {

        if (!window.XLSX) {
            throw new Error(
                'Không tải được thư viện Excel.'
            );
        }

        const buffer = await file.arrayBuffer();

        const workbook = XLSX.read(buffer, {
            type: 'array',
            codepage: 65001
        });

        const sheetName = workbook.SheetNames[0];

        const worksheet = workbook.Sheets[sheetName];

        return XLSX.utils.sheet_to_json(worksheet, {
            defval: '',
            raw: false
        });
    }

    throw new Error('Định dạng file không được hỗ trợ.');
}

// CHUẨN HÓA DỮ LIỆU

function clean(value) {

    return String(value ?? '').trim();
}

function prepareRows(rawRows) {

    const level = Number($('import-level').value);

    const published = $('import-published').checked;

    const words = [];
    const errors = [];
    const keys = new Set();

    let duplicates = 0;

    rawRows.forEach((raw, index) => {

        if (!raw || typeof raw !== 'object') {
            errors.push('Dòng ' + (index + 1) + ': sai định dạng.');
            return;
        }

        const row = {};

        Object.entries(raw).forEach(([key, value]) => {

            row[key.trim().toLowerCase()] = value;
        });

        const hanzi = clean(
            row.hanzi || row['chữ hán']
        );

        const pinyin = clean(row.pinyin);

        const meaning = clean(
            row.meaning_vi ||
            row.meaning ||
            row['nghĩa tiếng việt']
        );

        if (!hanzi || !pinyin || !meaning) {

            errors.push(
                'Mục ' + (index + 1) +
                ': thiếu chữ Hán, Pinyin hoặc nghĩa.'
            );

            return;
        }

        const key = createWordKey(
            level,
            hanzi,
            pinyin
        );

        if (keys.has(key)) {
            duplicates++;
            return;
        }

        keys.add(key);

        words.push({

            word_key: key,

            level: level,

            hanzi: hanzi,

            pinyin: pinyin,

            meaning_vi: meaning,

            han_viet: clean(
                row.han_viet || row['hán việt']
            ) || null,

            word_type: clean(
                row.word_type || row.pos
            ) || null,

            example_zh: clean(
                row.example_zh || row.example?.cn
            ) || null,

            example_py: clean(
                row.example_py || row.example?.py
            ) || null,

            example_vi: clean(
                row.example_vi || row.example?.vi
            ) || null,

            published: published
        });
    });

    return {
        words,
        errors,
        duplicates
    };
}

// HIỂN THỊ DỮ LIỆU XEM TRƯỚC

function renderPreview(words) {

    const container = $('import-preview');

    container.replaceChildren();

    const title = document.createElement('strong');

    title.textContent =
        'Dữ liệu hợp lệ: ' + words.length + ' từ';

    container.appendChild(title);

    if (words.length === 0) return;

    const table = document.createElement('table');

    const header = table.insertRow();

    ['Chữ Hán', 'Pinyin', 'Nghĩa'].forEach(value => {

        const th = document.createElement('th');

        th.textContent = value;

        header.appendChild(th);
    });

    words.slice(0, 5).forEach(word => {

        const row = table.insertRow();

        [
            word.hanzi,
            word.pinyin,
            word.meaning_vi
        ].forEach(value => {

            const cell = row.insertCell();

            cell.textContent = value;
        });
    });

    container.appendChild(table);

    const note = document.createElement('p');

    note.textContent =
        'Xem trước tối đa 5 từ đầu tiên.';

    container.appendChild(note);
}

// KIỂM TRA FILE TRƯỚC KHI NHẬP

async function prepareFile() {

    if (importing || reading) return;

    reading = true;

    preparedWords = [];

    $('start-import-vocab').disabled = true;
    $('import-file').disabled = true;
    $('import-level').disabled = true;
    $('import-published').disabled = true;

    $('import-log').textContent = '';
    $('import-preview').replaceChildren();
    $('import-progress').value = 0;
    $('import-percent').textContent = '0%';

    try {

        const file = $('import-file').files[0];

        if (!file) return;

        if (file.size > 10 * 1024 * 1024) {
            throw new Error('File vượt quá 10 MB.');
        }

        writeLog('Đang đọc file: ' + file.name);

        const rawRows = await readFile(file);

        if (rawRows.length > 10000) {
            throw new Error(
                'Mỗi lần chỉ nhập tối đa 10.000 mục từ.'
            );
        }

        const result = prepareRows(rawRows);

        preparedWords = result.words;

        writeLog('Tổng số mục: ' + rawRows.length);

        writeLog(
            'Hợp lệ: ' + preparedWords.length
        );

        writeLog(
            'Trùng trong file: ' + result.duplicates
        );

        writeLog(
            'Không hợp lệ: ' + result.errors.length
        );

        result.errors.slice(0, 20).forEach(writeLog);

        renderPreview(preparedWords);

        if (result.errors.length > 0) {

            writeLog(
                'Hãy sửa các mục lỗi trong file rồi chọn lại.'
            );

            return;
        }

        $('start-import-vocab').disabled =
            preparedWords.length === 0;

    } catch (error) {

        writeLog('LỖI: ' + error.message);

    } finally {

        reading = false;

        $('import-file').disabled = false;
        $('import-level').disabled = false;
        $('import-published').disabled = false;
    }
}

// NHẬP LÊN SUPABASE

async function startImport() {

    if (
        importing ||
        reading ||
        preparedWords.length === 0 ||
        $('start-import-vocab').disabled
    ) return;

    const confirmed = confirm(
        'Bạn muốn nhập ' +
        preparedWords.length +
        ' từ vào HSK ' +
        $('import-level').value +
        ' không?'
    );

    if (!confirmed) return;

    importing = true;

    const controls = [
        'start-import-vocab',
        'import-file',
        'import-level',
        'import-published',
        'cancel-import-vocab',
        'close-import-vocab'
    ];

    controls.forEach(id => {
        $(id).disabled = true;
    });

    let processed = 0;
    let inserted = 0;
    let skipped = 0;

    try {

        if (!await checkAdmin()) {
            throw new Error('Không có quyền quản trị.');
        }

        const level = Number($('import-level').value);

        // ĐỌC TỪ VỰNG HIỆN CÓ

        const existingKeys = new Set();

        let from = 0;

        let maxOrder = 0;

        while (true) {

            const { data, error } = await supabase
                .from('vocab')
                .select(
                    'id,word_key,hanzi,pinyin,sort_order'
                )
                .eq('level', level)
                .order('id', { ascending: true })
                .range(from, from + 499);

            if (error) throw error;

            data.forEach(word => {

                existingKeys.add(word.word_key);

                existingKeys.add(
                    createWordKey(
                        level,
                        word.hanzi,
                        word.pinyin
                    )
                );

                maxOrder = Math.max(
                    maxOrder,
                    Number(word.sort_order || 0)
                );
            });

            if (data.length < 500) break;

            from += 500;
        }

        // CHIA THÀNH NHÓM 100 TỪ

        const batchSize = 100;

        for (
            let i = 0;
            i < preparedWords.length;
            i += batchSize
        ) {

            const originalBatch = preparedWords.slice(
                i,
                i + batchSize
            );

            const batch = [];

            originalBatch.forEach(word => {

                if (existingKeys.has(word.word_key)) {

                    skipped++;

                    return;
                }

                maxOrder++;

                batch.push({
                    ...word,
                    sort_order: maxOrder
                });
            });

            if (batch.length > 0) {

                const { data, error } = await supabase
                    .from('vocab')
                    .upsert(batch, {
                        onConflict: 'word_key',
                        ignoreDuplicates: true
                    })
                    .select('word_key');

                if (error) throw error;

                inserted += data.length;

                skipped += batch.length - data.length;

                data.forEach(word => {
                    existingKeys.add(word.word_key);
                });
            }

            processed += originalBatch.length;

            const percent = Math.round(
                processed / preparedWords.length * 100
            );

            $('import-progress').value = percent;

            $('import-percent').textContent =
                percent + '%';

            writeLog(
                'Đã xử lý: ' +
                processed + '/' +
                preparedWords.length
            );
        }

        writeLog('-------------------------');
        writeLog('HOÀN THÀNH');
        writeLog('Đã thêm mới: ' + inserted);
        writeLog('Đã bỏ qua: ' + skipped);

        preparedWords = [];

        $('refresh-vocab').click();

        alert(
            'Nhập từ vựng thành công!\n\n' +
            'Thêm mới: ' + inserted + '\n' +
            'Bỏ qua: ' + skipped
        );

    } catch (error) {

        console.error(error);

        writeLog('LỖI: ' + error.message);

        writeLog(
            'Số từ đã thêm được xác nhận: ' + inserted
        );

        writeLog(
            'Có thể đã lưu một phần dữ liệu. ' +
            'Bạn có thể chạy lại để tiếp tục.'
        );

    } finally {

        importing = false;

        controls.forEach(id => {
            $(id).disabled = false;
        });

        $('start-import-vocab').disabled =
            preparedWords.length === 0;
    }
}

// MỞ CỬA SỔ

function openImportModal() {

    if (importing || reading) return;

    preparedWords = [];

    $('import-file').value = '';

    $('import-log').textContent = '';

    $('import-preview').replaceChildren();

    $('import-progress').value = 0;

    $('import-percent').textContent = '0%';

    $('start-import-vocab').disabled = true;

    const activeTab = document.querySelector(
        '[data-vocab-level].active'
    );

    $('import-level').value =
        activeTab?.dataset.vocabLevel || '4';

    $('import-vocab-modal').showModal();
}

// KHỞI TẠO

async function initImport() {

    if (!$('open-import-vocab')) return;

    if (!await checkAdmin()) return;

    $('open-import-vocab').onclick = openImportModal;

    $('download-vocab-template').onclick =
        downloadTemplate;

    $('import-file').onchange = prepareFile;

    $('import-level').onchange = prepareFile;

    $('import-published').onchange = prepareFile;

    $('start-import-vocab').onclick = startImport;

    $('close-import-vocab').onclick = () => {

        if (!importing && !reading) {
            $('import-vocab-modal').close();
        }
    };

    $('cancel-import-vocab').onclick = () => {

        if (!importing && !reading) {
            $('import-vocab-modal').close();
        }
    };

    $('import-vocab-modal').addEventListener(
        'cancel',
        event => {

            if (importing || reading) {
                event.preventDefault();
            }
        }
    );
}

initImport().catch(error => {
    console.error('Lỗi khởi tạo nhập từ vựng:', error);
});