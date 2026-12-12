(() => {
  const key = "appamada.theme.v1";
  const root = document.documentElement;
  let dark = window.matchMedia?.("(prefers-color-scheme: dark)").matches;
  try {
    const saved = localStorage.getItem(key);
    if (saved) dark = saved === "dark";
  } catch {}
  function apply() { root.dataset.theme = dark ? "dark" : "light"; }
  apply();
  document.addEventListener("DOMContentLoaded", () => {
    const button = document.createElement("button");
    button.className = "theme-switch";
    button.type = "button";
    const label = () => {
      button.textContent = dark ? "ライト" : "ダーク";
      button.title = button.textContent + "モードに切り替え";
      button.setAttribute("aria-label", button.title);
    };
    label();
    button.onclick = () => {
      dark = !dark;
      apply(); label();
      try { localStorage.setItem(key,root.dataset.theme); } catch {}
    };
    document.querySelector(".site-nav")?.append(button);
  });
})();
