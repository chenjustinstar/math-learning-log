(() => {
  const status = document.querySelector('#cloud-status');
  const form = document.querySelector('#cloud-login');
  const logout = document.querySelector('#cloud-logout');
  const send = document.querySelector('#cloud-send');
  if (!window.supabase) {
    status.textContent = '登入功能載入失敗，請重新整理；本機打卡仍可使用。';
    send.disabled = true;
    window.dispatchEvent(new CustomEvent("practice-auth", { detail: { user: null } }));
    return;
  }
  const client = window.supabase.createClient(
    'https://jiqfjffposnrlameusad.supabase.co',
    'sb_publishable_ei4xw8uGKY0SBc9H3HxdDA_fekDLMrX'
  );
  window.practiceAuth = { client, user: null, initialized: false };
  client.auth.onAuthStateChange((event, session) => {
    window.practiceAuth.user = session?.user || null;
    window.practiceAuth.initialized = true;
    form.hidden = !!session;
    logout.hidden = !session;
    document.querySelector('#cloud-account').textContent = session ? `已登入：${session.user.email}` : '尚未登入';
    window.dispatchEvent(new CustomEvent('practice-auth', { detail: { event, user: session?.user || null } }));
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    send.disabled = true;
    status.textContent = '正在寄送登入連結…';
    try {
      const { error } = await client.auth.signInWithOtp({
        email: document.querySelector('#cloud-email').value.trim(),
        options: { emailRedirectTo: new URL('./', location.href).href }
      });
      if (error) throw error;
      status.textContent = '已要求寄送登入連結，請檢查信箱與垃圾郵件，在這個裝置開啟連結。';
    } catch {
      status.textContent = '寄送失敗，請稍後重試。此個人版目前僅支援專案擁有者信箱；寄信有頻率限制。';
    } finally { send.disabled = false; }
  });
  logout.addEventListener('click', async () => {
    logout.disabled = true;
    const { error } = await client.auth.signOut({ scope: 'local' });
    if (error) status.textContent = '登出失敗，請重新連線後再試。';
    logout.disabled = false;
  });
})();
