import { supabase } from './supabase.js';

// =================================
// KHỞI TẠO TRANG QUẢN TRỊ
// =================================

async function initAdmin() {

    // Kiểm tra đăng nhập
    const { data: { user }, error: authError } =
        await supabase.auth.getUser();

    if (authError || !user || user.is_anonymous) {
        window.location.replace('./login.html');
        return;
    }

    // Kiểm tra quyền quản trị
    const { data: isAdmin, error } =
        await supabase.rpc('is_admin');

    if (error) {
        console.error('Lỗi kiểm tra Admin:', error);
        alert('Lỗi Supabase: ' + error.message);
        window.location.replace('./index.html');
        return;
    }

    if (isAdmin !== true) {
        alert('Tài khoản chưa có quyền Admin: ' + user.email);
        window.location.replace('./index.html');
        return;
    }

    // Hiển thị thông tin Admin
    document.getElementById('welcome').textContent =
        'Chào mừng, ' + user.email;

    // Chuyển đổi menu
    const titles = {
        dashboard: 'Tổng quan',
        users: 'Quản lý tài khoản',
        vocab: 'Quản lý từ vựng',
        lessons: 'Quản lý bài học',
        quiz: 'Quản lý trắc nghiệm',
        statistics: 'Thống kê học tập'
    };

    function openPage(page) {

        document.querySelectorAll('.admin-page')
            .forEach(section => {
                section.hidden = section.id !== page;
            });

        document.querySelectorAll('.menu-item')
            .forEach(button => {
                button.classList.toggle(
                    'active',
                    button.dataset.page === page
                );
            });

        document.getElementById('page-title')
            .textContent = titles[page];
    }

    document.querySelectorAll('.menu-item')
        .forEach(button => {
            button.addEventListener('click', () => {
                openPage(button.dataset.page);
            });
        });

    document.querySelectorAll('[data-target]')
        .forEach(button => {
            button.addEventListener('click', () => {

                openPage(button.dataset.target);

                document.getElementById('vocab-level')
                    .textContent = 'HSK ' + button.dataset.level;
            });
        });

    // Đăng xuất
    document.getElementById('admin-logout')
        .addEventListener('click', async () => {

            if (!confirm('Bạn có muốn đăng xuất không?')) return;

            const { error } = await supabase.auth.signOut({
                scope: 'local'
            });

            if (error) {
                alert(error.message);
                return;
            }

            window.location.replace('./login.html');
        });

    supabase.auth.onAuthStateChange((event) => {
        if (event === 'SIGNED_OUT') {
            window.location.replace('./login.html');
        }
    });

    // Kích hoạt quản lý tài khoản
    document.querySelector('[data-page="users"]')
        .addEventListener('click', loadUsers);

    document.getElementById('refresh-users')
        .addEventListener('click', loadUsers);

    document.getElementById('user-search')
        .addEventListener('input', filterUsers);

    initCreateUser();

    document.documentElement.style.visibility = 'visible';
}

// =================================
// QUẢN LÝ DANH SÁCH TÀI KHOẢN
// =================================

let allUsers = [];
let loadingUsers = false;

function formatDate(value) {

    if (!value) return 'Chưa có';

    return new Date(value).toLocaleString('vi-VN');
}

function renderUsers(users) {

    const tbody =
        document.getElementById('users-list');

    tbody.replaceChildren();

    if (users.length === 0) {

        const row = tbody.insertRow();
        const cell = row.insertCell();

        cell.colSpan = 7;
        cell.textContent = 'Không tìm thấy tài khoản.';

        return;
    }

    users.forEach((user, index) => {

        const row = tbody.insertRow();

        const isLocked =
            user.banned_until &&
            new Date(user.banned_until) > new Date();

        const values = [
            index + 1,
            user.email || 'Không có email',
            user.role === 'admin'
                ? 'Quản trị viên'
                : 'Người học',
            isLocked ? 'Đã khóa' : 'Hoạt động',
            formatDate(user.created_at),
            formatDate(user.last_sign_in_at)
        ];

        values.forEach((value, i) => {

            const cell = row.insertCell();

            cell.textContent = value;

            if (i === 2) {
                cell.className =
                    user.role === 'admin'
                        ? 'role-admin'
                        : 'role-student';
            }

            if (i === 3) {
                cell.className =
                    isLocked
                        ? 'status-locked'
                        : 'status-active';
            }
        });

        // Cột thao tác
        const actionCell = row.insertCell();

        // Bảo vệ tài khoản Admin
        if (user.role === 'admin') {

            actionCell.textContent = '🛡 Được bảo vệ';
            actionCell.className = 'protected-account';

            return;
        }

        const actions = document.createElement('div');

        actions.className = 'user-actions';

        // Nút khóa và mở khóa
        const lockButton =
            document.createElement('button');

        lockButton.textContent =
            isLocked ? '🔓 Mở khóa' : '🔒 Khóa';

        lockButton.className =
            isLocked ? 'btn-unban' : 'btn-ban';

        lockButton.addEventListener('click', () => {

            manageUser(
                user,
                isLocked ? 'unban' : 'ban'
            );

        });

        // Nút xóa tài khoản
        const deleteButton =
            document.createElement('button');

        deleteButton.textContent = '🗑 Xóa';

        deleteButton.className = 'btn-delete';

        deleteButton.addEventListener('click', () => {

            manageUser(user, 'delete');

        });

        actions.append(lockButton, deleteButton);

        actionCell.appendChild(actions);

    });
}

// =================================
// TÌM KIẾM TÀI KHOẢN
// =================================

function filterUsers() {

    const keyword = document
        .getElementById('user-search')
        .value.trim()
        .toLowerCase();

    const filtered = allUsers.filter(user =>
        (user.email || '')
            .toLowerCase()
            .includes(keyword)
    );

    renderUsers(filtered);
}

// =================================
// TẢI DANH SÁCH TÀI KHOẢN
// =================================

async function loadUsers() {

    if (loadingUsers) return;

    loadingUsers = true;

    const message =
        document.getElementById('users-message');

    const refreshButton =
        document.getElementById('refresh-users');

    message.textContent = 'Đang tải tài khoản...';

    refreshButton.disabled = true;

    try {

        const { data, error } =
            await supabase.functions.invoke(
                'dynamic-task',
                {
                    body: {
                        action: 'list'
                    }
                }
            );

        if (error) {

            console.error(error);

            let detail = error.message;

            if (error.context instanceof Response) {

                const result = await error.context
                    .json()
                    .catch(() => null);

                detail = result?.error || detail;
            }

            throw new Error(detail);
        }

        if (!Array.isArray(data?.users)) {

            throw new Error('Dữ liệu không hợp lệ.');

        }

        allUsers = data.users;

        document.getElementById('user-count')
            .textContent = allUsers.length;

        filterUsers();

        message.textContent =
            'Đã tải danh sách tài khoản.';

    } catch (error) {

        console.error(error);

        allUsers = [];

        renderUsers([]);

        document.getElementById('user-count')
            .textContent = '—';

        message.textContent =
            'Lỗi: ' + error.message;

    } finally {

        loadingUsers = false;

        refreshButton.disabled = false;

    }
}

// =================================
// CẤP TÀI KHOẢN NGƯỜI HỌC
// =================================

function initCreateUser() {

    const modal =
        document.getElementById('create-user-modal');

    const form =
        document.getElementById('create-user-form');

    const message =
        document.getElementById('create-user-message');

    const submitButton =
        document.getElementById('submit-create-user');

    const passwordInput =
        document.getElementById('new-user-password');

    let creating = false;

    function closeModal() {

        if (creating) return;

        form.reset();

        passwordInput.type = 'password';

        message.textContent = '';

        modal.close();
    }

    // Mở cửa sổ cấp tài khoản
    document.getElementById('open-create-user')
        .addEventListener('click', () => {

            form.reset();

            passwordInput.type = 'password';

            message.textContent = '';

            modal.showModal();

        });

    // Đóng cửa sổ
    document.getElementById('close-create-user')
        .addEventListener('click', closeModal);

    document.getElementById('cancel-create-user')
        .addEventListener('click', closeModal);

    modal.addEventListener('cancel', event => {

        event.preventDefault();

        closeModal();

    });

    // Hiển thị hoặc ẩn mật khẩu
    document.getElementById('show-new-password')
        .addEventListener('change', event => {

            passwordInput.type =
                event.target.checked
                    ? 'text'
                    : 'password';

        });

    // Xử lý tạo tài khoản
    form.addEventListener('submit', async event => {

        event.preventDefault();

        if (creating) return;

        const email = document
            .getElementById('new-user-email')
            .value.trim();

        const password = passwordInput.value;

        creating = true;

        submitButton.disabled = true;

        submitButton.textContent = 'Đang tạo...';

        message.textContent = '';

        try {

            const { data, error } =
                await supabase.functions.invoke(
                    'dynamic-task',
                    {
                        body: {
                            action: 'create',
                            email: email,
                            password: password
                        }
                    }
                );

            if (error) {

                let detail = error.message;

                if (error.context instanceof Response) {

                    const result = await error.context
                        .json()
                        .catch(() => null);

                    detail = result?.error || detail;
                }

                throw new Error(detail);
            }

            if (!data?.success) {

                throw new Error(
                    data?.error || 'Tạo tài khoản thất bại'
                );

            }

            form.reset();

            passwordInput.type = 'password';

            modal.close();

            alert('Cấp tài khoản thành công!');

            await loadUsers();

        } catch (error) {

            message.textContent =
                'Lỗi: ' + error.message;

        } finally {

            creating = false;

            submitButton.disabled = false;

            submitButton.textContent = 'Tạo tài khoản';

        }

    });

}

// =================================
// KHÓA, MỞ KHÓA, XÓA TÀI KHOẢN
// =================================

let managingUser = false;

async function manageUser(user, action) {

    if (managingUser) return;

    const labels = {
        ban: 'khóa',
        unban: 'mở khóa',
        delete: 'xóa'
    };

    // Xác nhận trước khi xóa
    if (action === 'delete') {

        const confirmation = prompt(
            'CẢNH BÁO: Xóa tài khoản có thể làm mất dữ liệu học tập.\n\n' +
            'Nhập email sau để xác nhận:\n' +
            user.email
        );

        if (
            !confirmation ||
            confirmation.trim() !== user.email
        ) {
            return;
        }

    } else {

        // Xác nhận khóa hoặc mở khóa
        const confirmed = confirm(
            'Bạn có muốn ' +
            labels[action] +
            ' tài khoản:\n' +
            user.email +
            ' không?'
        );

        if (!confirmed) return;
    }

    managingUser = true;

    document.querySelectorAll('.user-actions button')
        .forEach(button => {
            button.disabled = true;
        });

    try {

        const { data, error } =
            await supabase.functions.invoke(
                'dynamic-task',
                {
                    body: {
                        action: action,
                        user_id: user.id
                    }
                }
            );

        if (error) {

            let detail = error.message;

            if (error.context instanceof Response) {

                const result = await error.context
                    .json()
                    .catch(() => null);

                detail = result?.error || detail;
            }

            throw new Error(detail);
        }

        if (!data?.success) {

            throw new Error(
                data?.error || 'Thao tác thất bại'
            );

        }

        alert(data.message);

        await loadUsers();

    } catch (error) {

        alert('Lỗi: ' + error.message);

    } finally {

        managingUser = false;

        document.querySelectorAll('.user-actions button')
            .forEach(button => {
                button.disabled = false;
            });

    }
}

// =================================
// KHỞI CHẠY HỆ THỐNG ADMIN
// =================================

initAdmin().catch(error => {

    console.error(error);

    alert('Không thể xác minh quyền quản trị.');

    window.location.replace('./index.html');

});