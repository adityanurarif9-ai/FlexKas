// Set enabled to false to restore the application on the next deployment.
export const maintenance = { enabled: true };

if (maintenance.enabled) {
  document.title = 'Sedang maintenance - FlexKas';
  document.querySelector('#app').innerHTML = `
    <style>
      * { box-sizing: border-box; }
      body { margin: 0; background: #f4f7fc; color: #22364d; font-family: Arial, sans-serif; }
      .maintenance { min-height: 100vh; min-height: 100dvh; display: grid; place-items: center; padding: 24px; }
      .maintenance-card { width: 100%; max-width: 440px; padding: 40px 28px; text-align: center; background: #fff; border: 1px solid #e0e8f3; border-radius: 28px; box-shadow: 0 16px 50px #213c5a09; }
      .maintenance-card img { width: 88px; height: 88px; border-radius: 22px; }
      .maintenance-brand { color: #4486c6; font-size: 15px; font-weight: 700; margin: 18px 0 12px; }
      .maintenance-card h1 { font-size: 28px; line-height: 1.25; margin: 0 0 14px; }
      .maintenance-card p { color: #71839b; font-size: 15px; line-height: 1.7; margin: 0 0 24px; }
      .maintenance-card button { min-height: 48px; border: 0; border-radius: 13px; padding: 12px 24px; background: #347cf0; color: #fff; font: 700 14px Arial, sans-serif; cursor: pointer; }
      .maintenance-card button:focus-visible { outline: 3px solid #e8b93d; outline-offset: 4px; }
    </style>
    <main class="maintenance"><section class="maintenance-card" aria-labelledby="maintenance-title">
      <img src="/assets/flexkas-icon-192.png" alt="Logo FlexKas" width="88" height="88">
      <div class="maintenance-brand">FlexKas</div>
      <h1 id="maintenance-title">Sedang maintenance</h1>
      <p>FlexKas sedang diperbarui agar lebih nyaman digunakan. Silakan kembali lagi nanti.</p>
      <button type="button" id="maintenance-reload">Cek lagi</button>
    </section></main>`;
  document.querySelector('#maintenance-reload').addEventListener('click', () => location.reload());
  // Keep installed applications up to date while the wallet interface is closed.
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => {});
  }
} else {
  import('./main.js');
}
