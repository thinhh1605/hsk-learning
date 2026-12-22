try {
    const { supabase } = await import('./supabase.js');

    const { data: { user }, error } =
        await supabase.auth.getUser();

    if (error || !user || user.is_anonymous) {
        window.location.replace('./login.html');
    } else {
        document.documentElement.style.visibility = 'visible';
    }

    supabase.auth.onAuthStateChange((event) => {
        if (event === 'SIGNED_OUT') {
            window.location.replace('./login.html');
        }
    });

} catch (error) {
    console.error(error);
    window.location.replace('./login.html');
}