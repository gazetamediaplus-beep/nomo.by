/*
 * assistant-widget.js — плавающий ИИ-агент подбора для nomo.by
 * Версия: 2026-12-27 (rev. 6)
 *
 * Подключение (одна строка перед </body> на всех страницах):
 *   <script src="js/assistant-widget.js?v=6" defer></script>
 *
 * Поведение:
 *   · на экране — только круглая иконка внизу справа (без подписи);
 *   · при наведении или фокусе с клавиатуры появляется подсказка «ИИ-агент»;
 *   · по клику создаётся и открывается окно подбора (assistant.html в iframe).
 *   · модальное окно НЕ существует в DOM, пока пользователь не кликнул,
 *     и скрыто по умолчанию — на странице ничего само не выскакивает;
 *   · всплывающее приглашение выключено (включается data-delay="секунды").
 *
 * Настройки — атрибуты тега <script>:
 *   data-src="assistant.html"  — путь к странице агента
 *   data-label="ИИ-агент"      — текст подсказки при наведении
 *   data-delay="0"             — 0 (по умолчанию) приглашений нет;
 *                                число >0 — предложить подбор через N секунд
 *
 * Отключение: в админке (вкладка «ИИ-ассистент» → «ИИ-агент на сайте») владелец
 * может скрыть агента. Перед показом виджет спрашивает api/ai-assistant.php?action=status;
 * если там widget=false — иконка и окно не создаются, ссылки на assistant.html скрываются.
 * Если сервер не ответил (статический хостинг, сбой) — виджет показывается как раньше.
 *
 * Внешних зависимостей нет: только DOM. Работает при их CSP
 * (script-src 'self'); iframe грузит страницу того же источника.
 */
(function () {
  "use strict";

  if (window.bmAssistant && window.bmAssistant.ready) return;
  // На самой странице агента виджет не нужен
  if (/assistant\.html$/i.test(location.pathname)) return;
  if (!document.body) {
    document.addEventListener("DOMContentLoaded", init, { once: true });
    return;
  }
  init();

  /* Спрашиваем сервер, не отключил ли владелец ИИ-агента. Нет ответа — показываем. */
  function init() {
    var done = false;
    function go(enabled) {
      if (done) return;
      done = true;
      if (enabled) build(); else hideAgent();
    }
    if (!window.fetch) { go(true); return; }
    var timer = setTimeout(function () { go(true); }, 4000);
    fetch("api/ai-assistant.php?action=status", { cache: "no-store", credentials: "same-origin" })
      .then(function (r) { return r.json(); })
      .then(function (d) { clearTimeout(timer); go(!(d && d.widget === false)); })
      .catch(function () { clearTimeout(timer); go(true); });
  }

  /* Агент отключён: ничего не создаём и убираем ссылки, которые ведут на страницу агента */
  function hideAgent() {
    window.bmAssistant = { ready: true, disabled: true, open: function () {}, close: function () {}, config: {} };
    var st = document.createElement("style");
    st.id = "bmaw-off";
    st.textContent = 'a[href$="assistant.html"],a[href*="assistant.html?"],[data-assistant]{display:none !important}';
    document.head.appendChild(st);
  }

  function build() {
    var script = document.currentScript || (function () {
      var all = document.getElementsByTagName("script");
      for (var i = all.length - 1; i >= 0; i--) {
        if ((all[i].src || "").indexOf("assistant-widget") !== -1) return all[i];
      }
      return null;
    })();

    var cfg = {
      src: (script && script.getAttribute("data-src")) || "assistant.html",
      label: (script && script.getAttribute("data-label")) || "ИИ-агент",
      delay: parseInt((script && script.getAttribute("data-delay")) || "0", 10) || 0
    };

    var opened = false, ready = false, pendingSeed = null;
    var modal = null, frame = null, teaser = null, lastFocus = null;

    /* ---------------- стили ---------------- */
    var css = [
      /* иконка */
      ".bmaw-btn{position:fixed;right:18px;bottom:86px;z-index:9998;width:56px;height:56px;",
      "display:flex;align-items:center;justify-content:center;border:0;border-radius:50%;background:#2563eb;color:#fff;",
      "box-shadow:0 10px 28px rgba(37,99,235,.38);cursor:pointer;padding:0;",
      "transition:transform .18s ease,box-shadow .18s ease}",
      ".bmaw-btn:hover{transform:translateY(-3px) scale(1.03);box-shadow:0 16px 34px rgba(37,99,235,.46)}",
      ".bmaw-btn:active{transform:translateY(-1px) scale(.98)}",
      ".bmaw-btn:focus-visible{outline:3px solid #93c5fd;outline-offset:3px}",
      ".bmaw-btn>svg{width:27px;height:27px;display:block;pointer-events:none}",
      ".bmaw-live{position:absolute;top:2px;right:2px;width:11px;height:11px;border-radius:50%;background:#22c55e;border:2px solid #fff}",
      /* подсказка при наведении */
      ".bmaw-tip{position:absolute;right:calc(100% + 14px);top:50%;white-space:nowrap;",
      "transform:translateY(-50%) translateX(8px);background:#0b1220;color:#fff;font:600 12.5px/1 system-ui,sans-serif;",
      "padding:9px 12px;border-radius:10px;opacity:0;pointer-events:none;",
      "transition:opacity .16s ease,transform .16s ease;box-shadow:0 8px 22px rgba(15,23,42,.25)}",
      ".bmaw-tip::after{content:\"\";position:absolute;left:100%;top:50%;transform:translateY(-50%);",
      "border:6px solid transparent;border-left-color:#0b1220}",
      ".bmaw-tip small{display:block;font-weight:500;color:#94a3b8;margin-top:4px;font-size:11px}",
      ".bmaw-btn:hover .bmaw-tip,.bmaw-btn:focus-visible .bmaw-tip{opacity:1;transform:translateY(-50%) translateX(0)}",
      /* оверлей: скрыт всегда, пока JS не добавит класс .bmaw-on */
      ".bmaw-back{position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,.55);",
      "display:none;align-items:center;justify-content:center;padding:10px}",
      ".bmaw-back[hidden]{display:none !important}",
      ".bmaw-back.bmaw-on{display:flex;backdrop-filter:blur(2px)}",
      ".bmaw-dlg{width:min(920px,96vw);height:min(88vh,860px);background:#fff;border-radius:18px;overflow:hidden;",
      "display:flex;flex-direction:column;box-shadow:0 30px 80px rgba(0,0,0,.35)}",
      ".bmaw-hd{display:flex;align-items:center;gap:10px;padding:11px 14px;background:#0b1220;color:#fff;flex:0 0 auto}",
      ".bmaw-hd b{font-size:14px;font-weight:700}",
      ".bmaw-hd span{font-size:11.5px;color:#94a3b8;flex:1;text-align:right}",
      ".bmaw-close{border:0;background:rgba(255,255,255,.14);color:#fff;border-radius:9px;width:30px;height:30px;",
      "font-size:18px;line-height:1;cursor:pointer;flex:0 0 auto}",
      ".bmaw-close:hover{background:rgba(255,255,255,.26)}",
      ".bmaw-frame{flex:1 1 auto;width:100%;border:0;background:#f8fafc}",
      ".bmaw-ft{flex:0 0 auto;padding:7px 14px;border-top:1px solid #f1f5f9;font-size:11.5px;color:#94a3b8;background:#fff}",
      /* мобильный */
      "@media (max-width:640px){.bmaw-btn{right:12px;bottom:80px;width:52px;height:52px}.bmaw-btn>svg{width:24px;height:24px}",
      ".bmaw-tip{display:none}.bmaw-dlg{width:100vw;height:94vh;border-radius:0}.bmaw-ft{display:none}}",
      /* приглашение (только если data-delay > 0) */
      ".bmaw-teaser{position:fixed;right:18px;bottom:152px;z-index:9998;max-width:280px;background:#fff;",
      "border:1px solid #e2e8f0;border-radius:14px;padding:12px 34px 12px 14px;box-shadow:0 12px 34px rgba(15,23,42,.16);",
      "font:13.5px/1.45 system-ui,sans-serif;color:#334155}",
      ".bmaw-teaser b{display:block;color:#0f172a;margin-bottom:3px}",
      ".bmaw-teaser .bmaw-x{position:absolute;top:6px;right:7px;border:0;background:transparent;color:#94a3b8;",
      "font-size:18px;line-height:1;cursor:pointer;padding:3px}",
      ".bmaw-teaser .bmaw-go{margin-top:9px;border:0;background:#eff6ff;color:#1d4ed8;font:700 13px system-ui,sans-serif;",
      "padding:7px 12px;border-radius:9px;cursor:pointer}",
      "@media (prefers-reduced-motion:reduce){.bmaw-btn,.bmaw-tip,.bmaw-teaser{transition:none}}"
    ].join("");

    var style = document.createElement("style");
    style.id = "bmaw-style";
    style.textContent = css;
    document.head.appendChild(style);

    /* ---------------- только иконка ---------------- */
    var ICON =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<rect x="4" y="7" width="16" height="12" rx="3.2"></rect>' +
      '<path d="M12 7V3.6"></path><circle cx="12" cy="2.6" r="1.1" fill="currentColor" stroke="none"></circle>' +
      '<circle cx="9" cy="13" r="1.25" fill="currentColor" stroke="none"></circle>' +
      '<circle cx="15" cy="13" r="1.25" fill="currentColor" stroke="none"></circle>' +
      '<path d="M9.6 16.2c1.5 1.1 3.3 1.1 4.8 0"></path>' +
      '<path d="M2.2 11.5v3M21.8 11.5v3"></path></svg>';

    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "bmaw-btn";
    btn.setAttribute("aria-label", cfg.label + ": подбор печати и оснастки");
    btn.setAttribute("aria-haspopup", "dialog");
    btn.setAttribute("aria-expanded", "false");
    btn.innerHTML =
      ICON +
      '<i class="bmaw-live" aria-hidden="true"></i>' +
      '<span class="bmaw-tip" aria-hidden="true">' + cfg.label +
      "<small>Подбор печати и оснастки</small></span>";
    document.body.appendChild(btn);

    btn.addEventListener("click", function () { open(""); });

    /* ---------------- окно создаётся по первому клику ---------------- */
    function buildModal() {
      if (modal) return;
      modal = document.createElement("div");
      modal.className = "bmaw-back";
      modal.setAttribute("hidden", "");
      modal.setAttribute("role", "dialog");
      modal.setAttribute("aria-modal", "true");
      modal.setAttribute("aria-label", "Ассистент подбора печати и оснастки");
      modal.innerHTML =
        '<div class="bmaw-dlg">' +
        '<div class="bmaw-hd"><b>Подбор печати и оснастки</b>' +
        "<span>макет предварительный · эскиз согласуем</span>" +
        '<button type="button" class="bmaw-close" aria-label="Закрыть">×</button></div>' +
        '<iframe class="bmaw-frame" title="Ассистент подбора" src="' + embedSrc() + '"></iframe>' +
        '<div class="bmaw-ft">Не поместилось или не загрузилось? <a href="' + cfg.src + '" style="color:#2563eb;font-weight:700;text-decoration:none">Открыть подбор отдельной страницей</a> · Telegram: @brendmedia · +375 (29) 224-32-43</div>' +
        "</div>";
      document.body.appendChild(modal);
      frame = modal.querySelector("iframe");

      frame.addEventListener("load", function () {
        ready = true;
        if (pendingSeed !== null) { pushSeed(pendingSeed); pendingSeed = null; }
      });
      modal.addEventListener("click", function (e) {
        if (e.target === modal || (e.target.closest && e.target.closest(".bmaw-close"))) close();
      });
      document.addEventListener("keydown", function (e) {
        if (e.key === "Escape" && modal && modal.classList.contains("bmaw-on")) close();
      });
    }

    function embedSrc() {
      return cfg.src + (cfg.src.indexOf("?") === -1 ? "?embed=1" : "&embed=1");
    }

    function originFor() {
      return location.origin && location.origin !== "null" ? location.origin : "*";
    }
    function pushSeed(text) {
      try {
        if (frame && frame.contentWindow) {
          frame.contentWindow.postMessage({ type: "bm-seed", text: String(text || "") }, originFor());
        }
      } catch (e) {}
    }
    function goal(id, params) {
      try { if (typeof window.bmGoal === "function") window.bmGoal(id, params); } catch (e) {}
    }

    function open(seed) {
      buildModal();
      lastFocus = document.activeElement;
      modal.removeAttribute("hidden");
      // класс навешиваем в следующем кадре — анимация появления без мерцания
      requestAnimationFrame(function () { modal.classList.add("bmaw-on"); });
      document.body.style.overflow = "hidden";
      btn.setAttribute("aria-expanded", "true");
      goal("open_assistant", seed ? { seed: seed } : {});
      if (seed) {
        goal("assistant_seed");
        if (ready) pushSeed(seed); else pendingSeed = seed;
      }
      hideTeaser();
      opened = true;
      setTimeout(function () { try { frame.focus(); } catch (e) {} }, 80);
    }

    function close() {
      if (!modal) return;
      modal.classList.remove("bmaw-on");
      modal.setAttribute("hidden", "");
      document.body.style.overflow = "";
      btn.setAttribute("aria-expanded", "false");
      try { if (lastFocus && lastFocus.focus) lastFocus.focus(); } catch (e) {}
    }

    /* сообщения от страницы агента */
    window.addEventListener("message", function (e) {
      var d = e.data;
      if (!d || typeof d !== "object" || String(d.type || "").indexOf("bm-agent:") !== 0) return;
      if (d.type === "bm-agent:ready") {
        ready = true;
        if (pendingSeed !== null) { pushSeed(pendingSeed); pendingSeed = null; }
      } else if (d.type === "bm-agent:order") {
        goal("assistant_order");
      } else if (d.type === "bm-agent:close") {
        close();
      }
    });

    /* ссылки и кнопки с data-assistant: без JS это обычные ссылки */
    document.addEventListener("click", function (e) {
      var a = e.target && e.target.closest ? e.target.closest("[data-assistant]") : null;
      if (!a) return;
      e.preventDefault();
      open(a.getAttribute("data-assistant") || "");
    }, true);

    /* ---------------- приглашение: по умолчанию выключено ---------------- */
    function showTeaser() {
      if (teaser || opened || !cfg.delay) return;
      teaser = document.createElement("div");
      teaser.className = "bmaw-teaser";
      teaser.innerHTML =
        '<button type="button" class="bmaw-x" aria-label="Скрыть">×</button>' +
        "<b>Не знаете, что именно нужно?</b>" +
        "Печать, штамп, только клише или оснастка — пара вопросов, макет, цена и срок." +
        '<button type="button" class="bmaw-go">Подобрать</button>';
      document.body.appendChild(teaser);
      goal("assistant_teaser");
      teaser.querySelector(".bmaw-go").addEventListener("click", function () { open(""); });
      teaser.querySelector(".bmaw-x").addEventListener("click", hideTeaser);
      setTimeout(hideTeaser, 20000);
    }
    function hideTeaser() {
      if (teaser && teaser.parentNode) teaser.parentNode.removeChild(teaser);
      teaser = null;
    }
    if (cfg.delay > 0) setTimeout(showTeaser, cfg.delay * 1000);

    window.bmAssistant = { ready: true, open: open, close: close, config: cfg };
  }
})();
