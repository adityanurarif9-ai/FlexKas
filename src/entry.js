// Set enabled to false to restore the application on the next deployment.
export const maintenance = { enabled: true };

if (maintenance.enabled) {
  document.title = 'Sedang maintenance - FlexKas';
  document.querySelector('#app').innerHTML = `
    <style>
      * { box-sizing: border-box; }
      body { margin: 0; background: radial-gradient(ellipse at 15% 20%, #b3d6ff, transparent 50%), radial-gradient(ellipse at 85% 85%, #d9c8f4, transparent 52%), linear-gradient(145deg, #eef6ff, #e5edf9); color: #22364d; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; }
      .maintenance { min-height: 100vh; min-height: 100dvh; display: grid; place-items: center; padding: 24px; }
      .maintenance-card { width: 100%; max-width: 440px; padding: 40px 28px; text-align: center; background: #ffffff80; border: 1px solid #ffffffd9; border-radius: 36px; -webkit-backdrop-filter: blur(30px) saturate(160%); backdrop-filter: blur(30px) saturate(160%); box-shadow: inset 0 1px 0 #fff, 0 24px 80px #3258841c; }
      .maintenance-card img { width: 94px; height: 100px; object-fit: contain; filter: drop-shadow(0 12px 14px #32558420); }
      .maintenance-brand { color: #4486c6; font-size: 15px; font-weight: 700; margin: 18px 0 12px; }
      .maintenance-card h1 { font-size: 28px; line-height: 1.25; margin: 0 0 14px; }
      .maintenance-card p { color: #71839b; font-size: 15px; line-height: 1.7; margin: 0 0 24px; }
      .maintenance-card button { min-height: 48px; border: 0; border-radius: 13px; padding: 12px 24px; background: linear-gradient(155deg,#5799f8,#2870df); box-shadow: inset 0 1px 0 #ffffff80, 0 8px 22px #347cf030; color: #fff; font: 700 14px Arial, sans-serif; cursor: pointer; }
      .maintenance-card button:focus-visible { outline: 3px solid #e8b93d; outline-offset: 4px; }
    </style>
    <main class="maintenance"><section class="maintenance-card" aria-labelledby="maintenance-title">
      <img src="/assets/flexbox-mark.svg" alt="Logo kubus Flexbox" width="94" height="100">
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
