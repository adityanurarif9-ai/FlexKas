const pages = [
  "overview",
  "transactions",
  "dues",
  "reports",
  "notifications",
  "members",
];
const spring = "cubic-bezier(.22, 1, .36, 1)";
const reduced = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function animate(element, frames, options) {
  if (!element || reduced() || typeof element.animate !== "function")
    return null;
  return element.animate(frames, options);
}

export function captureScreen() {
  return {
    page: document.querySelector(".layout main")?.dataset.screen,
    selections: [...document.querySelectorAll(".bottom-nav, .desktop-nav")].map(
      (nav) => ({
        name: nav.className,
        rect: nav.querySelector("button.active")?.getBoundingClientRect(),
      }),
    ),
  };
}

function placeSelections(previous = []) {
  for (const nav of document.querySelectorAll(".bottom-nav, .desktop-nav")) {
    const button = nav.querySelector("button.active");
    if (!button || !nav.getClientRects().length) continue;
    let selection = nav.querySelector(".nav-selection");
    if (!selection) {
      selection = document.createElement("span");
      selection.className = "nav-selection";
      selection.setAttribute("aria-hidden", "true");
      nav.prepend(selection);
    }
    const outer = nav.getBoundingClientRect();
    const rect = button.getBoundingClientRect();
    Object.assign(selection.style, {
      left: rect.left - outer.left - nav.clientLeft + "px",
      top: rect.top - outer.top - nav.clientTop + "px",
      width: rect.width + "px",
      height: rect.height + "px",
    });
    const old = previous.find((item) => item.name === nav.className)?.rect;
    if (
      old &&
      Math.abs(old.left - rect.left) + Math.abs(old.top - rect.top) > 1
    ) {
      animate(
        selection,
        [
          {
            transform:
              "translate(" +
              (old.left - rect.left) +
              "px," +
              (old.top - rect.top) +
              "px) scale(.96)",
          },
          { transform: "translate(0,0) scale(1)" },
        ],
        { duration: 420, easing: spring },
      );
    }
  }
}

export function animateScreen(previous, page) {
  const main = document.querySelector(".layout main");
  if (!main) return;
  main.dataset.screen = page;
  placeSelections(previous.selections);
  if (previous.page === page) return;
  const direction =
    pages.indexOf(page) >= pages.indexOf(previous.page) ? 1 : -1;
  animate(
    main,
    [
      {
        opacity: 0.3,
        transform: previous.page
          ? "translateX(" + direction * 16 + "px)"
          : "translateY(12px)",
      },
      { opacity: 1, transform: "translate(0,0)" },
    ],
    { duration: 360, easing: spring },
  );
  const cards = [
    ...main.querySelectorAll(
      ":scope > .summary > *, :scope > .home-grid > *, :scope > .page-heading",
    ),
  ].slice(0, 8);
  cards.forEach((card, index) =>
    animate(
      card,
      [
        { opacity: 0.45, transform: "translateY(10px) scale(.99)" },
        { opacity: 1, transform: "translateY(0) scale(1)" },
      ],
      { duration: 400, delay: index * 22, easing: spring, fill: "backwards" },
    ),
  );
}

export function openPanel(backdrop) {
  animate(backdrop, [{ opacity: 0 }, { opacity: 1 }], {
    duration: 220,
    easing: "ease-out",
  });
  const mobile = window.matchMedia("(max-width: 599px)").matches;
  animate(
    backdrop?.querySelector(".modal"),
    [
      {
        opacity: 0.5,
        transform: mobile
          ? "translateY(70px) scale(.98)"
          : "translateY(16px) scale(.96)",
      },
      { opacity: 1, transform: "translateY(0) scale(1)" },
    ],
    { duration: 460, easing: spring },
  );
}

export function closePanel(backdrop, done) {
  if (!backdrop || backdrop.dataset.closing) return;
  backdrop.dataset.closing = "true";
  backdrop.inert = true;
  backdrop.style.pointerEvents = "none";
  const finish = () => {
    backdrop.remove();
    done();
  };
  const animation = animate(backdrop, [{ opacity: 1 }, { opacity: 0 }], {
    duration: 190,
    easing: "ease-in",
  });
  if (!animation) {
    finish();
    return;
  }
  animate(
    backdrop.querySelector(".modal"),
    [
      { transform: "translateY(0) scale(1)" },
      {
        transform: window.matchMedia("(max-width: 599px)").matches
          ? "translateY(32px) scale(.99)"
          : "translateY(10px) scale(.97)",
      },
    ],
    { duration: 190, easing: "ease-in", fill: "forwards" },
  );
  animation.finished.then(finish, finish);
}

let resizeFrame;
window.addEventListener("resize", () => {
  cancelAnimationFrame(resizeFrame);
  resizeFrame = requestAnimationFrame(() => placeSelections());
});
