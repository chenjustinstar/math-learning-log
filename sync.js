(() => {
  const app = window.practiceStore;
  const status = document.querySelector('#cloud-status');
  const refresh = document.querySelector('#cloud-refresh');
  let user = null, epoch = 0, busy = false, loaded = false, conflict = false;
  const controls = ['#check-in-button', '#save-note', '#cloud-refresh', '#cloud-import', '#cloud-logout'];
  const lock = value => controls.forEach(id => { const el = document.querySelector(id); if (el) el.disabled = value; });
  const client = () => window.practiceAuth?.client;
  const table = () => client().from('practice_records');
  const rows = data => data.map(r => ({ date: r.practice_date, note: r.note, revision: r.revision }));
  const query = async () => {
    let all = [];
    for (let start = 0; ; start += 1000) {
      const { data, error } = await table().select('practice_date,note,revision').eq('user_id', user.id)
        .order('practice_date', { ascending: false }).range(start, start + 999);
      if (error) throw error;
      all.push(...data);
      if (data.length < 1000) return rows(all);
    }
  };
  async function read(reset = false) {
    if (!user || busy) return;
    const generation = epoch;
    busy = true; lock(true);
    status.textContent = '正在讀取雲端紀錄…';
    try {
      const data = await query();
      if (generation !== epoch) return;
      loaded = true;
      app.show(data, reset);
      status.textContent = '雲端紀錄已更新。手機與電腦請登入同一個信箱。';
    } catch {
      if (generation === epoch) status.textContent = '暫時無法讀取雲端，請確認網路後按「更新雲端紀錄」。本機資料仍保留。';
    } finally {
      if (generation === epoch) { busy = false; lock(false); }
    }
  }
  async function save(record, isUpdate) {
    if (!user || !loaded || busy) {
      status.textContent = '請先成功讀取雲端紀錄，再儲存。'; return false;
    }
    if (conflict && !window.confirm('其他裝置已更新這一天的筆記。請先比較下方紀錄，確定以輸入框的內容覆寫嗎？')) return false;
    const generation = epoch, owner = user.id;
    busy = true; lock(true);
    status.textContent = '正在儲存到雲端…';
    try {
      const current = app.records().find(r => r.date === record.date);
      let result;
      if (isUpdate) {
        result = await table().update({ note: record.note }).eq('user_id', owner)
          .eq('practice_date', record.date).eq('revision', current.revision).select('practice_date,note,revision');
      } else {
        result = await table().insert({ user_id: owner, practice_date: record.date, note: record.note }).select('practice_date,note,revision');
      }
      if (generation !== epoch) return false;
      if ((result.error && result.error.code === '23505') || (!result.error && result.data.length === 0)) {
        const latest = await query();
        if (generation !== epoch) return false;
        app.show(latest, false); conflict = true;
        status.textContent = '另一個裝置已更新紀錄。已載入最新紀錄，輸入中的筆記保留；請比較後再按更新筆記。';
        return false;
      }
      if (result.error) throw result.error;
      const saved = rows(result.data)[0];
      app.show([...app.records().filter(r => r.date !== saved.date), saved], false);
      conflict = false;
      status.textContent = '已儲存到雲端。另一個裝置可按「更新雲端紀錄」查看。';
      return true;
    } catch {
      if (generation === epoch) status.textContent = '雲端儲存未確認成功；筆記仍在輸入框。請連線後更新雲端紀錄，再確認是否需要重試。';
      return false;
    } finally {
      if (generation === epoch) { busy = false; lock(false); }
    }
  }
  app.cloudSave = save;
  lock(true);
  window.addEventListener('practice-auth', event => {
    const next = event.detail.user;
    if ((next?.id || null) === (user?.id || null) && app.authReady) return;
    epoch += 1; busy = false; loaded = false; conflict = false;
    user = next; app.authReady = true; app.cloudMode = !!user;
    refresh.hidden = !user;
    const importer = document.querySelector('#cloud-import');
    if (importer) importer.hidden = !user;
    document.querySelector('#storage-description').textContent = user
      ? '目前顯示此帳號的雲端紀錄。儲存需要網路；舊的本機紀錄仍保留在原瀏覽器。'
      : '目前顯示本機紀錄；清除網站資料會刪除這些紀錄。';
    app.show(user ? [] : app.local(), true);
    if (user) read(true);
    else { lock(false); status.textContent = '未登入：目前使用本機紀錄。'; }
  });
  refresh.addEventListener('click', () => read(false));
  window.practiceSync = {
    get user() { return user; }, get ready() { return loaded && !busy; },
    async importLocal() {
      if (!user || !loaded || busy) return;
      const local = app.local();
      if (!local.length) { status.textContent = '這個瀏覽器沒有可匯入的舊紀錄。'; return; }
      if (!window.confirm(`將這個瀏覽器的 ${local.length} 天紀錄匯入目前登入的帳號？同日期的雲端紀錄會保留，原本機資料也會保留。`)) return;
      const generation = epoch, owner = user.id;
      busy = true; lock(true);
      try {
        const payload = local.map(r => ({ user_id: owner, practice_date: r.date, note: (r.note || '').slice(0, 1000) }));
        const { data, error } = await table().upsert(payload, { onConflict: 'user_id,practice_date', ignoreDuplicates: true }).select('practice_date');
        if (error) throw error;
        const latest = await query();
        if (generation !== epoch) return;
        app.show(latest, false);
        status.textContent = `已匯入 ${data.length} 天；${local.length - data.length} 天已有雲端紀錄而略過。本機原始紀錄完整保留。`;
      } catch {
        if (generation === epoch) status.textContent = '匯入未確認成功，請更新雲端紀錄後重試；本機原始資料仍保留。';
      } finally { if (generation === epoch) { busy = false; lock(false); } }
    }
  };
})();
