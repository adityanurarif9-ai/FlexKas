// Set enabled to false to restore the application on the next deployment.
export const maintenance = { enabled: false };

if (maintenance.enabled) {
  document.title = "Sedang maintenance - FlexKas";
  document.querySelector("#app").innerHTML = `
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
      .maintenance { position: relative; overflow: hidden; isolation: isolate; }
      .maintenance::before { content: ''; position: absolute; z-index: -1; width: min(95vw,760px); height: min(95vw,760px); top: -25%; left: -30%; border: 1px solid #ffffff75; border-radius: 46%; background: linear-gradient(135deg,#80b4ff90,#ceeaff28 60%,#fff0); transform: rotate(-24deg); box-shadow: inset 12px 8px 50px #ffffffb0,0 20px 90px #779bda18; }
      .maintenance::after { content: ''; position: absolute; z-index: -1; width: 500px; height: 500px; bottom: -32%; right: -60%; border: 1px solid #ffffff80; border-radius: 45%; background: linear-gradient(145deg,#d9d7ff90,#ab94e760); transform: rotate(30deg); box-shadow: inset 20px 0 70px #ffffffa0; }
      .maintenance-card { position: relative; isolation: isolate; background: linear-gradient(140deg,#ffffff9e,#ffffff35 45%,#f3edff52); border-radius: 38px; border-color: #ffffffe6; padding: 38px 26px 32px; box-shadow: inset 0 2px 1px #fff,inset 1px 0 1px #ffffffd9,inset 0 -1px 1px #a9b7d233,0 26px 70px #45628d24; }
      .maintenance-card::before { content: ''; position: absolute; z-index: -1; inset: 1px; border-radius: inherit; pointer-events: none; background: linear-gradient(125deg,#ffffff90,#ffffff00 38%,#ffffff00 70%,#ffffff50); }
      .maintenance-card img { width: 120px; height: 126px; filter: drop-shadow(2px 18px 12px #294b7736); }
      .maintenance-brand { margin-top: 24px; color: #356d9f; letter-spacing: -.4px; font-size: 18px; }
      .maintenance-card h1 { font-size: clamp(26px,7.2vw,31px); letter-spacing: -1px; margin-bottom: 16px; }
      .maintenance-card p { color: #536b85; max-width: 310px; margin: 0 auto 27px; }
      .maintenance-card button { border-radius: 18px; min-width: 136px; min-height: 50px; background: linear-gradient(145deg,#76b4ff,#3f89f1 48%,#2e6cda); border: 1px solid #ffffff99; box-shadow: inset 0 1.5px 1px #ffffffb8,inset 0 -1px 0 #2158ac3b,0 10px 24px #3172cd30; transition: transform .18s ease,box-shadow .18s ease; }
      .maintenance-card button:active { transform: scale(.97); }
      @media(prefers-reduced-transparency:reduce) { .maintenance-card { background:#f1f7ff; -webkit-backdrop-filter:none; backdrop-filter:none; } }
      .maintenance-card button:focus-visible { outline: 3px solid #e8b93d; outline-offset: 4px; }
    </style>
    <main class="maintenance"><section class="maintenance-card" aria-labelledby="maintenance-title">
      <img src="/assets/flexbox-3d.svg" alt="Logo Flexbox 3D" width="120" height="126">
      <div class="maintenance-brand">FlexKas</div>
      <h1 id="maintenance-title">Sedang maintenance</h1>
      <p>FlexKas sedang diperbarui agar lebih nyaman digunakan. Silakan kembali lagi nanti.</p>
      <button type="button" id="maintenance-reload">Cek lagi</button>
    </section></main>`;
  document
    .querySelector("#maintenance-reload")
    .addEventListener("click", () => location.reload());
  // Keep installed applications up to date while the wallet interface is closed.
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker
      .register("/sw.js", { updateViaCache: "none" })
      .catch(() => {});
  }
} else {
  import("./main.js");
}
