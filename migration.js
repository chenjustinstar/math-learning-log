document.querySelector('#cloud-import').addEventListener('click', () => window.practiceSync.importLocal());
document.querySelector('#cloud-export').addEventListener('click', () => {
  const data = window.practiceStore.local();
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'english-practice-local-backup.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
