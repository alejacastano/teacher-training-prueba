/* Teacher Training · script común de todos los recursos.
   - Guarda el avance en el navegador (localStorage), por curso y capítulo.
   - Marca cada recurso como completado (ícono arriba a la derecha).
   - Da a la portada los datos de "Continúa donde ibas".
   - Muestra el aviso para celulares y le informa a Arukay el alto del contenido. */
(function () {
  var script = document.currentScript;
  var BASE = script ? script.src.replace(/teacher-training\.js.*$/, '') : '';
  var TT = (window.TT = {});
  var cfg = null;

  function key(c) { return 'tt:' + c.curso + ':c' + c.capitulo; }
  function load(c) {
    try { var s = JSON.parse(localStorage.getItem(key(c))); if (s && s.done) return s; } catch (e) {}
    return { done: [], last: null };
  }
  function save(c, s) { try { localStorage.setItem(key(c), JSON.stringify(s)); } catch (e) {} }

  function paintDone() {
    var el = document.querySelector('.tt-done');
    if (!el || !cfg || !cfg.recurso) return;
    var d = load(cfg).done.indexOf(cfg.recurso) >= 0;
    el.textContent = d ? 'check_circle' : 'radio_button_unchecked';
    el.classList.toggle('is-done', d);
    el.setAttribute('aria-label', d ? 'Recurso completado' : 'Recurso sin completar');
    el.setAttribute('role', 'img');
  }

  function mobileNotice() {
    if (document.querySelector('.tt-movil')) return;
    var m = document.createElement('div');
    m.className = 'tt-movil';
    m.innerHTML =
      '<img src="' + BASE + 'img/logo.png" alt="Arukay AI Campus" style="height:72px">' +
      '<div class="tt-franja" aria-hidden="true"><span class="e"></span><span class="d"></span><span class="i"></span><span class="p"></span><span class="v"></span></div>' +
      '<p style="font:600 18px/26px var(--font-display);margin:0">Este curso está pensado para tablet o computador.</p>' +
      '<p style="color:var(--ink-muted);margin:0">Ábrelo en uno de ellos para aprovechar todos los recursos.</p>';
    document.body.insertBefore(m, document.body.firstChild);
  }

  function reportHeight() {
    var h = Math.ceil(document.documentElement.scrollHeight);
    try { parent.postMessage({ tipo: 'tt-alto', alto: h }, '*'); } catch (e) {}
  }

  TT.init = function (c) {
    cfg = c;
    if (c.recurso) { var s = load(c); s.last = c.recurso; save(c, s); }
    paintDone();
    mobileNotice();
    reportHeight();
    window.addEventListener('resize', reportHeight);
  };

  /* Llamar cuando el docente termina la actividad del recurso. */
  TT.complete = function () {
    if (!cfg || !cfg.recurso) return;
    var s = load(cfg);
    if (s.done.indexOf(cfg.recurso) < 0) s.done.push(cfg.recurso);
    save(cfg, s);
    paintDone();
  };

  /* Avance del capítulo: { hechos, total, siguiente } para la portada y el menú. */
  TT.progress = function (c, nombres) {
    var s = load(c), total = nombres.length, sig = null;
    for (var i = 1; i <= total; i++) { if (s.done.indexOf(i) < 0) { sig = { n: i, nombre: nombres[i - 1] }; break; } }
    return { hechos: s.done.length, total: total, siguiente: sig, ultimo: s.last };
  };

  /* Ejecuta Python real en el navegador con Pyodide (se descarga la primera vez). */
  var pyReady = null;
  TT.runPython = function (code) {
    if (!pyReady) {
      pyReady = new Promise(function (ok, ko) {
        var s = document.createElement('script');
        s.src = 'https://cdn.jsdelivr.net/pyodide/v0.26.2/full/pyodide.js';
        s.onload = function () { window.loadPyodide().then(ok, ko); };
        s.onerror = ko;
        document.head.appendChild(s);
      });
    }
    return pyReady.then(function (py) {
      var out = [];
      py.setStdout({ batched: function (t) { out.push(t); } });
      return py.runPythonAsync(code).then(function () { return { ok: true, text: out.join('\n') }; }, function (e) {
        var msg = String(e && e.message || e).trim().split('\n').pop();
        return { ok: false, text: msg };
      });
    });
  };

  /* Traduce los errores más comunes de Python a un mensaje de colega. */
  TT.explainError = function (msg) {
    var m;
    if ((m = msg.match(/NameError: name '(.+?)' is not defined/))) return 'Python no conoce "' + m[1] + '". ¿Lo escribiste igual que arriba?';
    if (/IndentationError/.test(msg)) return 'Revisa la sangría: las líneas dentro del ciclo van con 4 espacios.';
    if (/SyntaxError/.test(msg)) return 'Python no entiende una línea. Revisa los dos puntos (:) al final del for y los paréntesis.';
    if (/IndexError/.test(msg)) return 'Pediste una posición que no existe en la lista. ¿Cuántas vueltas da tu ciclo?';
    if (/TypeError/.test(msg)) return 'Estás mezclando tipos de datos, por ejemplo texto con números.';
    return msg;
  };

  TT.base = BASE;
})();
