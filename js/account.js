import { supabase } from './supabase.js';

async function showAccount() {
    const { data: { user }, error } =
        await supabase.auth.getUser();

    if (error || !user || user.is_anonymous) return;

    const sidebar = document.querySelector('.sidebar');

    if (!sidebar) {
        console.error('Không tìm thấy thanh menu sidebar.');
        return;
    }

    if (document.getElementById('account-box')) return;

    const name =
        user.user_metadata?.display_name ||
        user.user_metadata?.full_name ||
        user.email ||
        'Thành viên';

    const account = document.createElement('div');

    account.id = 'account-box';
    account.className = 'account-box';

    account.innerHTML = `
        <div class="account-info">
            <div class="account-avatar">👤</div>
            <div class="account-details">
                <div id="account-name"></div>
                <div class="account-role">Thành viên</div>
            </div>
        </div>

        <button id="logout-btn">
            ↪ Đăng xuất
        </button>
    `;

    sidebar.appendChild(account);

    document.getElementById('account-name').textContent = name;

    const logoutButton = document.getElementById('logout-btn');

    logoutButton.addEventListener('click', async () => {

        if (!confirm('Bạn có muốn đăng xuất không?')) return;

        logoutButton.disabled = true;

        const { error } = await supabase.auth.signOut({
            scope: 'local'
        });

        if (error) {
            alert('Lỗi đăng xuất: ' + error.message);
            logoutButton.disabled = false;
            return;
        }

        window.location.replace('./login.html');
    });
}

showAccount().catch(console.error);