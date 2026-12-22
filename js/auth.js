const form = document.getElementById('login-form');
const message = document.getElementById('message');

form.addEventListener('submit', async (e) => {
    e.preventDefault();

    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;
    const button = form.querySelector('button');

    button.disabled = true;
    button.textContent = 'Đang đăng nhập...';
    message.textContent = '';

    try {
        const { supabase } = await import('./supabase.js');

        const { data, error } = await supabase.auth.signInWithPassword({
            email,
            password
        });

        if (error) throw error;

        if (!data.session) {
            throw new Error('Không tạo được phiên đăng nhập.');
        }

        message.textContent = 'Đăng nhập thành công!';
        message.className = 'success';

        window.location.replace('./index.html');

    } catch (error) {
        message.textContent = 'Lỗi: ' + error.message;
        message.className = 'error';
    } finally {
        button.disabled = false;
        button.textContent = 'Đăng nhập';
    }
});