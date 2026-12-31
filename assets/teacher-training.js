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
    /* El aviso depende del dispositivo (pantalla del teléfono), no del ancho del iframe: en un iPad el marco puede ser angosto */
    try { var lado = Math.min(screen.width, screen.height); if (lado && lado < 600) document.documentElement.classList.add('tt-es-movil'); } catch (e) {}
    if (document.querySelector('.tt-movil')) return;
    var m = document.createElement('div');
    m.className = 'tt-movil';
    m.innerHTML =
      '<img src="' + BASE + 'img/logo.webp" alt="Arukay AI Campus" style="height:72px">' +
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
    if (TT._pendiente) { TT._pendiente = false; TT.complete(); }
    paintDone();
    mobileNotice();
    reportHeight();
    window.addEventListener('resize', reportHeight);
  };

  /* Llamar cuando el docente termina la actividad del recurso. */
  TT.complete = function () {
    if (!cfg || !cfg.recurso) { TT._pendiente = true; return; } /* se llamó antes de init: se guarda al iniciar */
    var s = load(cfg);
    var nuevo = s.done.indexOf(cfg.recurso) < 0;
    if (nuevo) s.done.push(cfg.recurso);
    save(cfg, s);
    paintDone();
    if (nuevo) avisarPlataforma(s);
  };

  /* Aviso para la plataforma (Arukay): el docente terminó este recurso. Va a la ventana de más arriba;
     si nadie lo escucha, no pasa nada. Es orientación, no evidencia: el certificado sigue dependiendo del quiz nativo. */
  function avisarPlataforma(s) {
    try {
      if (window.top === window) return;
      window.top.postMessage({ tipo: 'tt-terminado', version: 1, curso: cfg.curso, capitulo: cfg.capitulo || null,
        recurso: cfg.recurso, titulo: document.title, hechos: s.done.length, fecha: new Date().toISOString() }, '*');
    } catch (e) {}
  }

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

/* Íconos por punto de código: en algunos iPad la fuente de íconos no aplica la ligadura (se veía «ac» o «ch» en vez del ícono).
   Se reemplaza el nombre por su carácter; el nombre queda en data-i. */
(function () {
  var CP = {"open_in_new":"e89e","alarm":"e855","bakery_dining":"ea53","bedtime":"f159","casino":"eb40","celebration":"ea65","coffee":"efef","computer":"e31e","egg":"eacc","keyboard":"e312","list_alt":"e0ee","person_remove":"ef66","radio":"e03e","restaurant_menu":"e561","sort_by_alpha":"e053","speed":"e9e4","swap_horiz":"e8d4","volume_off":"e04f","water_drop":"e798","chat_bubble":"e0cb","cookie":"eaac","directions_bus":"eff6","event_upcoming":"f238","hourglass_top":"ea5b","local_activity":"e553","lunch_dining":"ea61","smartphone":"e7ba","south":"f1e3","storefront":"ea12","sync_alt":"ea18","tune":"e429","undo":"e166","visibility_off":"e8f5","account_balance_wallet":"e850","add":"e145","ads_click":"e762","alt_route":"f184","anchor":"f1cd","animation":"e71c","apps":"e5c3","arrow_back":"e5c4","arrow_downward":"e5db","arrow_forward":"e5c8","arrow_upward":"e5d8","article":"ef42","assessment":"f0cc","auto_stories":"e666","back_hand":"e764","backspace":"e14a","balance":"eaf6","block":"f08c","bookmark":"e8e7","box":"f5a4","bug_report":"e868","build":"f8cd","calculate":"ea5f","calendar_month":"ebcc","call":"f0d4","cancel":"e888","cards":"e991","category":"e72c","chat":"e0c9","check":"e668","check_circle":"f0be","checklist":"e6b1","chevron_left":"e5cb","chevron_right":"e5cc","chips":"e993","circle":"ef4a","class":"e86e","clear":"e5cd","close":"e5cd","closed_caption":"e996","code":"e86f","comment":"e24c","compare":"e3b9","compare_arrows":"e915","construction":"ea3c","content_copy":"e14d","create":"f097","css":"eb93","data_object":"ead3","dataset":"f8ee","description":"e873","devices":"e326","done":"e876","download":"f090","drag_indicator":"e945","edit_note":"e745","emoji_events":"ea23","ent":"e0aa","error":"f8b6","event_available":"e614","event_note":"e616","exercise":"f6e6","expand_more":"e5cf","explore":"e87a","extension":"e87b","eyebrow":"eeb3","fact_check":"f0c5","feedback":"e87f","filter":"e3d3","flag":"f0c6","floor":"f6e4","format_quote":"e244","forum":"e8af","forward":"f57a","fullscreen":"e5d0","function":"f866","functions":"e24a","gradient":"e3e9","grid_view":"e9b0","group":"ea21","groups":"f233","headphones":"f01f","hearing":"e023","height":"ea16","help":"e8fd","history":"e8b3","home":"e9b2","html":"eb7e","http":"e902","https":"e899","iframe":"f71b","image":"e3f4","info":"e88e","input":"e890","inventory_2":"e1a1","join":"f84f","key":"e73c","label":"e893","lan":"eb2f","laptop":"e31e","left_panel_close":"f717","left_panel_open":"f716","light":"f02a","lightbulb":"e90f","link":"e250","list":"e896","lock":"e899","loop":"e863","map":"e55b","margin":"e9bb","markdown":"f552","menu":"e5d2","menu_book":"ea19","message":"e0c9","mms":"e618","mobile":"e7ba","mode":"f097","money":"e57d","neurology":"e10e","note":"e66d","opacity":"e91c","overview":"e4a7","pace":"f6b8","padding":"e9c8","payments":"ef63","percent":"eb58","photo":"e693","pill":"e11f","pivot_table_chart":"e9ce","place":"f1db","play_arrow":"e037","play_circle":"e1c4","polyline":"ebbb","pool":"eb48","post":"e705","precision_manufacturing":"f049","print":"e8ad","psychology_alt":"f8ea","quiz":"f04c","radio_button_unchecked":"e836","receipt_long":"ef6e","refresh":"e5d5","remove":"e15b","repeat":"e040","replay":"e042","report":"f052","resize":"f707","restart_alt":"f053","resume":"f7d0","robot":"f882","rocket_launch":"eb9b","rule":"f1c2","save":"e161","savings":"e2eb","scale":"eb5f","schedule":"efd6","school":"e80c","science":"ea4b","script":"f45f","search":"ef7a","select":"f74d","send":"e163","serif":"f4ac","settings":"e8b8","shadow":"e9df","smart_toy":"f06c","solar_power":"ec0f","sort":"e164","spellcheck":"e8ce","stack":"f609","stacks":"f500","start":"e089","step":"f6fe","sticky_note_2":"f1fc","stop":"e047","storage":"e1db","style":"e41d","sync":"e627","tab":"e8d8","table":"f191","table_chart":"e265","table_rows":"f101","tablet":"e32f","tabs":"e9ee","tag":"e9ef","tapas":"f1e9","target":"e719","task_alt":"e2e6","terminal":"eb8e","text_fields":"e262","timer_off":"e426","tips_and_updates":"e79a","title":"e264","token":"ea25","touch_app":"e913","tour":"ef75","traffic":"e565","transform":"e428","translate":"e8e2","travel_explore":"e2db","trending_up":"e8e5","try":"f07c","update":"e923","uppercase":"f488","variables":"f851","view_column":"e8ec","view_in_ar":"efc9","view_module":"e8f0","visibility":"e8f4","water":"f084","weight":"e13d","width":"f730","window":"f088","workspace_premium":"e7af"};
  function fix(raiz) {
    if (!raiz || !raiz.querySelectorAll) return;
    var l = raiz.classList && raiz.classList.contains('tt-icon') ? [raiz] : [];
    l = l.concat([].slice.call(raiz.querySelectorAll('.tt-icon')));
    l.forEach(function (s) {
      if (s.children.length) return;
      var t = (s.textContent || '').trim(); if (!CP[t]) return;
      s.setAttribute('data-i', t); s.textContent = String.fromCodePoint(parseInt(CP[t], 16));
    });
  }
  function arranca() {
    fix(document.body);
    try { new MutationObserver(function (ms) { ms.forEach(function (m) { if (m.type === 'characterData') { fix(m.target.parentNode); return; } m.addedNodes.forEach(function (n) { if (n.nodeType === 1) fix(n); else if (n.parentNode) fix(n.parentNode); }); }); }).observe(document.body, { childList: true, subtree: true, characterData: true }); } catch (e) {}
  }
  if (document.body) arranca(); else document.addEventListener('DOMContentLoaded', arranca);
})();
/* ===== El búho de Arukay: compañero del curso, uno por línea =====
   Personaje vectorial con piezas separadas para animarlas (cuerpo, alas, ojos, pupilas, accesorio).
   Máquina de estados como la de Gentle Dot: el contenedor .tt-pet lleva data-estado =
   "" (reposo) | senala | piensa | saluda | celebra. Lo único que cambia por línea es el accesorio. */
(function () {
  var AZ = '#3d84d9', AZ2 = '#2a63b8', AZ3 = '#1f4f99', CARA = '#eef5fe', NAR = '#f4b982', NAR2 = '#e07f2e', TINTA = '#0f1e3d';
  function defs(id) {
    return '<defs>' +
      '<linearGradient id="' + id + 'c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5aa0ec"/><stop offset=".55" stop-color="' + AZ + '"/><stop offset="1" stop-color="' + AZ2 + '"/></linearGradient>' +
      '<linearGradient id="' + id + 'a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + AZ2 + '"/><stop offset="1" stop-color="' + AZ3 + '"/></linearGradient>' +
      '<radialGradient id="' + id + 'p" cx=".5" cy=".42" r=".6"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#dcebfd"/></radialGradient>' +
      '<radialGradient id="' + id + 'o" cx=".38" cy=".35" r=".7"><stop offset="0" stop-color="#2b3f6e"/><stop offset="1" stop-color="' + TINTA + '"/></radialGradient>' +
      '</defs>';
  }
  var ACC = {
    /* Script: las llaves de la marca, flotando y brillando */
    script: '<g class="b-acc b-acc--flota"><path d="M24 74c-11 0-9 15-9 22 0 8-6 10-10 10 4 0 10 2 10 10 0 7-2 22 9 22" fill="none" stroke="#94d4f1" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path d="M176 74c11 0 9 15 9 22 0 8 6 10 10 10-4 0-10 2-10 10 0 7 2 22-9 22" fill="none" stroke="#94d4f1" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></g>',
    /* Bloques + Robótica: dos bloques que encajan */
    bloques: '<g class="b-acc b-acc--mano"><rect x="146" y="152" width="34" height="22" rx="5" fill="#92b77d"/><rect x="152" y="130" width="34" height="22" rx="5" fill="' + NAR + '"/><circle cx="169" cy="129" r="5" fill="' + NAR + '"/>' +
      '<rect x="146" y="152" width="34" height="22" rx="5" fill="none" stroke="#5b9450" stroke-width="2.5"/><rect x="152" y="130" width="34" height="22" rx="5" fill="none" stroke="' + NAR2 + '" stroke-width="2.5"/><path d="M158 136h10" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".7"/></g>',
    /* Iconográfico: un crayón */
    iconografico: '<g class="b-acc b-acc--mano" transform="rotate(-28 168 150)"><rect x="158" y="128" width="18" height="50" rx="4" fill="#f3d85f"/><path d="M158 128l9-20 9 20z" fill="#e8b52a"/><path d="M164 114l3-6 3 6z" fill="#eb473d"/>' +
      '<rect x="158" y="160" width="18" height="10" fill="' + AZ2 + '"/><rect x="161" y="132" width="4" height="22" rx="2" fill="#fff" opacity=".55"/></g>',
    /* Diseño: un lápiz y un cubo 3D */
    diseno: '<g class="b-acc b-acc--flota"><path d="M168 38l16 9v18l-16 9-16-9V47z" fill="#b89af0"/><path d="M168 56l16-9v18l-16 9z" fill="#8a63d2"/><path d="M152 47l16 9v18l-16-9z" fill="#9f7ee3"/><path d="M152 47l16-9 16 9-16 9z" fill="#d4c2f8"/></g>' +
      '<g class="b-acc b-acc--mano" transform="rotate(-35 168 150)"><rect x="162" y="124" width="14" height="48" rx="3" fill="#eb473d"/><path d="M162 172l7 14 7-14z" fill="#f3d2a2"/><path d="M167 182l2 4 2-4z" fill="' + TINTA + '"/><rect x="162" y="124" width="14" height="8" rx="2" fill="#f4b982"/></g>',
    /* Ofimática: una moneda y una mini gráfica */
    ofimatica: '<g class="b-acc b-acc--mano"><circle cx="168" cy="150" r="17" fill="#f3d85f"/><circle cx="168" cy="150" r="12" fill="none" stroke="#e8b52a" stroke-width="3"/><path d="M172 143c-2-2-8-2-8 2s8 2 8 6-6 4-9 2M168 139v22" fill="none" stroke="#a87a10" stroke-width="2.5" stroke-linecap="round"/></g>' +
      '<g class="b-acc b-acc--flota"><rect x="160" y="52" width="7" height="16" rx="2" fill="#92b77d"/><rect x="170" y="42" width="7" height="26" rx="2" fill="#1aa3db"/><rect x="180" y="32" width="7" height="36" rx="2" fill="' + NAR + '"/></g>'
  };
  function buho(linea, id) {
    return '<svg class="tt-buho" viewBox="0 0 200 222" role="img" aria-label="Búho de Arukay">' + defs(id) +
      '<ellipse class="b-sombra" cx="100" cy="212" rx="48" ry="6" fill="' + TINTA + '" opacity=".14"/>' +
      '<g class="b-todo">' +
      '<g class="b-pies"><ellipse cx="82" cy="200" rx="12" ry="6" fill="' + NAR + '"/><ellipse cx="118" cy="200" rx="12" ry="6" fill="' + NAR + '"/></g>' +
      '<g class="b-ala b-ala--i"><path d="M38 112c-20 16-22 52 2 70 10-16 14-44 8-70z" fill="url(#' + id + 'a)"/><path d="M34 140c4 4 8 4 12 0M33 154c4 4 8 4 12 0" fill="none" stroke="#5aa0ec" stroke-width="2.5" stroke-linecap="round" opacity=".7"/></g>' +
      '<path d="M54 62c-10-16-14-32-8-46 14 10 28 22 36 32z" fill="url(#' + id + 'a)"/><path d="M146 62c10-16 14-32 8-46-14 10-28 22-36 32z" fill="url(#' + id + 'a)"/>' +
      '<path class="b-cuerpo" d="M100 38c52 0 72 40 70 84-2 48-30 78-70 78s-68-30-70-78c-2-44 18-84 70-84z" fill="url(#' + id + 'c)"/>' +
      '<path d="M62 56c10-10 24-14 38-14" fill="none" stroke="#9cc8f6" stroke-width="5" stroke-linecap="round" opacity=".7"/>' +
      '<ellipse cx="100" cy="162" rx="40" ry="30" fill="#d6e7fb"/>' +
      '<path d="M84 152q6 7 12 0M104 152q6 7 12 0M94 167q6 7 12 0M74 166q5 6 10 0M116 166q5 6 10 0" fill="none" stroke="#a9c8ef" stroke-width="3" stroke-linecap="round"/>' +
      '<path d="M100 72c-18-20-58-14-56 22 2 30 28 42 56 32 28 10 54-2 56-32 2-36-38-42-56-22z" fill="' + CARA + '"/>' +
      '<g class="b-ojos">' +
      '<circle cx="73" cy="94" r="22" fill="url(#' + id + 'p)" stroke="' + AZ2 + '" stroke-width="3"/><circle cx="127" cy="94" r="22" fill="url(#' + id + 'p)" stroke="' + AZ2 + '" stroke-width="3"/>' +
      '<g class="b-pupilas"><circle cx="75" cy="96" r="12" fill="url(#' + id + 'o)"/><circle cx="125" cy="96" r="12" fill="url(#' + id + 'o)"/>' +
      '<circle cx="80" cy="90" r="4.5" fill="#fff"/><circle cx="130" cy="90" r="4.5" fill="#fff"/><circle cx="71" cy="101" r="2" fill="#fff"/><circle cx="121" cy="101" r="2" fill="#fff"/></g></g>' +
      '<ellipse cx="56" cy="120" rx="8" ry="4.5" fill="#ff8fab" opacity=".55"/><ellipse cx="144" cy="120" rx="8" ry="4.5" fill="#ff8fab" opacity=".55"/>' +
      '<path d="M91 112q9-9 18 0-9 16-18 0z" fill="' + NAR + '"/><path d="M95 112q5-4 10 0" fill="none" stroke="#ffd0a3" stroke-width="2" stroke-linecap="round"/>' +
      '<g class="b-ala b-ala--d"><path d="M162 112c20 16 22 52-2 70-10-16-14-44-8-70z" fill="url(#' + id + 'a)"/><path d="M154 140c4 4 8 4 12 0M155 154c4 4 8 4 12 0" fill="none" stroke="#5aa0ec" stroke-width="2.5" stroke-linecap="round" opacity=".7"/></g>' +
      (ACC[linea] || ACC.script) +
      '</g>' +
      '<g class="b-extra b-extra--piensa"><circle cx="158" cy="36" r="5" fill="#fff" stroke="' + AZ2 + '" stroke-width="2"/><circle cx="172" cy="24" r="7" fill="#fff" stroke="' + AZ2 + '" stroke-width="2"/><circle cx="190" cy="8" r="9" fill="#fff" stroke="' + AZ2 + '" stroke-width="2"/></g>' +
      '<g class="b-extra b-extra--celebra"><path d="M30 30l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill="#f3d85f"/><path d="M170 20l2.5 6 6 2.5-6 2.5-2.5 6-2.5-6-6-2.5 6-2.5z" fill="#94d4f1"/><path d="M180 90l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#eb473d"/></g>' +
      '</svg>';
  }

  /* Versión sobria: misma silueta de marca, geometría del logo, marino plano,
     ojos serenos con párpado y gafas de profesor. Sin mejillas ni brillos grandes. */
  var M1 = '#1b3363', M2 = '#2a4a86', M3 = '#13254a', CL = '#e9eef7';
  function sobrio(linea, id) {
    return '<svg class="tt-buho tt-buho--sobrio" viewBox="0 0 200 222" role="img" aria-label="Búho de Arukay">' +
      '<defs><linearGradient id="' + id + 'c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + M2 + '"/><stop offset="1" stop-color="' + M1 + '"/></linearGradient>' +
      '<radialGradient id="' + id + 'p" cx=".5" cy=".42" r=".6"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#dcebfd"/></radialGradient>' +
      '<radialGradient id="' + id + 'o" cx=".38" cy=".35" r=".7"><stop offset="0" stop-color="#2b3f6e"/><stop offset="1" stop-color="' + TINTA + '"/></radialGradient></defs>' +
      '<ellipse class="b-sombra" cx="100" cy="212" rx="44" ry="5" fill="' + TINTA + '" opacity=".14"/>' +
      '<g class="b-todo">' +
      '<g class="b-pies"><path d="M74 196h18l-3 8h-12z" fill="' + NAR2 + '"/><path d="M108 196h18l-3 8h-12z" fill="' + NAR2 + '"/></g>' +
      '<g class="b-ala b-ala--i"><path d="M38 110c-18 18-20 52 0 72 10-18 14-46 10-72z" fill="' + M3 + '"/><path d="M36 146l8 6M36 160l8 6" stroke="' + M2 + '" stroke-width="2.5" stroke-linecap="round"/></g>' +
      '<path d="M58 60L46 16l40 30z" fill="' + M3 + '"/><path d="M142 60l12-44-40 30z" fill="' + M3 + '"/>' +
      '<path class="b-cuerpo" d="M100 36c50 0 70 36 68 82-2 50-30 82-68 82s-66-32-68-82c-2-46 18-82 68-82z" fill="url(#' + id + 'c)"/>' +
      '<path d="M100 140c22 0 38 14 38 32 0 14-16 26-38 26s-38-12-38-26c0-18 16-32 38-32z" fill="' + M2 + '"/>' +
      '<path d="M86 154l7 6 7-6 7 6 7-6M80 170l7 6 7-6 7 6 7-6 7 6 7-6" fill="none" stroke="#94d4f1" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" opacity=".55"/>' +
      '<path d="M100 74c-14-16-54-16-54 18 0 26 24 38 54 32 30 6 54-6 54-32 0-34-40-34-54-18z" fill="' + CL + '"/>' +
      '<g class="b-ojos">' +
      '<circle cx="73" cy="94" r="22" fill="url(#' + id + 'p)" stroke="' + M1 + '" stroke-width="3"/><circle cx="127" cy="94" r="22" fill="url(#' + id + 'p)" stroke="' + M1 + '" stroke-width="3"/>' +
      '<g class="b-pupilas"><circle cx="75" cy="96" r="12" fill="url(#' + id + 'o)"/><circle cx="125" cy="96" r="12" fill="url(#' + id + 'o)"/>' +
      '<circle cx="80" cy="90" r="4.5" fill="#fff"/><circle cx="130" cy="90" r="4.5" fill="#fff"/><circle cx="71" cy="101" r="2" fill="#fff"/><circle cx="121" cy="101" r="2" fill="#fff"/></g></g>' +
      '<path d="M94 112l6-5 6 5-6 11z" fill="' + NAR + '"/>' +
      '<g class="b-ala b-ala--d"><path d="M162 110c18 18 20 52 0 72-10-18-14-46-10-72z" fill="' + M3 + '"/><path d="M164 146l-8 6M164 160l-8 6" stroke="' + M2 + '" stroke-width="2.5" stroke-linecap="round"/></g>' +
      (ACC[linea] || ACC.script) +
      '</g>' +
      '<g class="b-extra b-extra--piensa"><circle cx="160" cy="34" r="4" fill="#fff" stroke="' + M1 + '" stroke-width="2"/><circle cx="174" cy="22" r="6" fill="#fff" stroke="' + M1 + '" stroke-width="2"/></g>' +
      '<g class="b-extra b-extra--celebra"><path d="M172 22l2.5 6 6 2.5-6 2.5-2.5 6-2.5-6-6-2.5 6-2.5z" fill="#94d4f1"/><path d="M30 34l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#f3d85f"/></g>' +
      '</svg>';
  }
  var NOMBRES = { script: 'Aru', bloques: 'Aru', iconografico: 'Aru', diseno: 'Aru', ofimatica: 'Aru' };
  var M = {};
  var ESTILO = (document.documentElement.getAttribute('data-buho') || '');
  /* Diseño elegido (10 dic 2026): colores, orejas y alas del sobrio + ojos del tierno, sin gafas.
     buho() (tierno original) queda como referencia. */
  function dibuja(l, id, estilo) { return (estilo === 'tierno' ? buho : sobrio)(l, id); }
  ['script', 'bloques', 'iconografico', 'diseno', 'ofimatica'].forEach(function (l) { M[l] = { nombre: NOMBRES[l], svg: dibuja(l, 'bh' + l, ESTILO), buho: true }; });
  window.TT_MASCOTAS = M;
  window.TT_BUHO = dibuja;
})();
/* Ilustraciones de unDraw (undraw.co, licencia libre sin atribución), recoloreadas a la paleta del curso */
(function (G) {
  var ALIAS = { cohete: 'design-thinking', idea: 'new-ideas', trofeo: 'winners', caja: 'data-processing', camino: 'decide', ciclo: 'process', diana: 'target', escenario: 'progress-overview', guia: 'document-ready', herramientas: 'code-deployed', kay: 'chat-bot', lupa: 'searching', plano: 'prototyping-process', reciclaje: 'code-review', mochila: 'documents' };
  G.TT_ILUS = function (n) {
    var f = ALIAS[n] || n || 'new-ideas';
    var base = (typeof TT !== 'undefined' && TT.base) || '../../assets/';
    var dir = (document.documentElement.getAttribute('data-ilus') || '');
    return '<img class="tt-ilus" src="' + base + 'img/ilus' + (dir ? '-' + dir : '') + '/' + f + '.svg" alt="" aria-hidden="true" loading="lazy">';
  };
})(window);
/* Fórmulas de hoja de cálculo para los retos de la línea Ofimática.
   Acepta los nombres en español y en inglés, y ; o , entre argumentos (como Excel según la región).
   TT.formula('=SUMAR.SI.CONJUNTO(D2:D7;C2:C7;"Efectivo")', celda) → número, texto o booleano.
   celda('B3') devuelve el valor de la celda (número, texto o null). */
(function () {
  var TT = window.TT;
  function Err(msg) { var e = new Error(msg); e.ayuda = msg; return e; }
  var NOMBRES = {
    SUM: 'SUMA', AVERAGE: 'PROMEDIO', COUNT: 'CONTAR', COUNTA: 'CONTARA', IF: 'SI', SUMIF: 'SUMAR.SI', COUNTIF: 'CONTAR.SI',
    SUMIFS: 'SUMAR.SI.CONJUNTO', COUNTIFS: 'CONTAR.SI.CONJUNTO', ROUND: 'REDONDEAR', FV: 'VF', PMT: 'PAGO', AND: 'Y', OR: 'O', IFS: 'SI.CONJUNTO'
  };
  function num(v) { if (typeof v === 'number') return v; if (typeof v === 'boolean') return v ? 1 : 0; if (v == null || v === '') return 0; var sv = String(v).trim(), pct = /%$/.test(sv), n = Number(sv.replace('%', '').replace(',', '.')); if (pct && !isNaN(n)) return n / 100; return isNaN(n) ? 0 : n; }
  function plano(a) { return Array.isArray(a) ? a : [a]; }
  function cumple(v, crit) {
    var c = String(crit), m = c.match(/^(<=|>=|<>|<|>|=)(.*)$/);
    var op = m ? m[1] : '=', ref = m ? m[2] : c, rn = Number(String(ref).replace(',', '.'));
    if (ref !== '' && !isNaN(rn) && (typeof v === 'number' || (v != null && v !== '' && !isNaN(Number(v))))) {
      v = Number(v);
      return { '=': v === rn, '<>': v !== rn, '<': v < rn, '>': v > rn, '<=': v <= rn, '>=': v >= rn }[op];
    }
    var a = String(v == null ? '' : v).trim().toLowerCase(), b = String(ref).trim().toLowerCase();
    return op === '<>' ? a !== b : op === '=' ? a === b : false;
  }
  var F = {
    'SUMA': function (x) { return x.reduce(function (s, a) { return s + plano(a).reduce(function (t, v) { return t + (typeof v === 'number' ? v : 0); }, 0); }, 0); },
    'PROMEDIO': function (x) { var v = [].concat.apply([], x.map(plano)).filter(function (n) { return typeof n === 'number'; }); if (!v.length) throw Err('El rango del promedio no tiene números.'); return v.reduce(function (s, n) { return s + n; }, 0) / v.length; },
    'MAX': function (x) { return Math.max.apply(null, [].concat.apply([], x.map(plano)).filter(function (n) { return typeof n === 'number'; })); },
    'MIN': function (x) { return Math.min.apply(null, [].concat.apply([], x.map(plano)).filter(function (n) { return typeof n === 'number'; })); },
    'CONTAR': function (x) { return [].concat.apply([], x.map(plano)).filter(function (n) { return typeof n === 'number'; }).length; },
    'CONTARA': function (x) { return [].concat.apply([], x.map(plano)).filter(function (n) { return n != null && n !== ''; }).length; },
    'SI': function (x) { if (x.length < 2) throw Err('SI necesita al menos dos partes: `=SI(prueba;valor_si_verdadero;valor_si_falso)`.'); return (x[0] === true || (typeof x[0] === 'number' && x[0] !== 0)) ? x[1] : (x.length > 2 ? x[2] : false); },
    'SI.CONJUNTO': function (x) { for (var k = 0; k + 1 < x.length; k += 2) if (x[k] === true || (typeof x[k] === 'number' && x[k] !== 0)) return x[k + 1]; throw Err('Ninguna condición de SI.CONJUNTO se cumple (Excel mostraría #N/A). Revisa cómo está escrito el país.'); },
    'Y': function (x) { return x.every(function (v) { return v === true || (typeof v === 'number' && v !== 0); }); },
    'O': function (x) { return x.some(function (v) { return v === true || (typeof v === 'number' && v !== 0); }); },
    'REDONDEAR': function (x) { var p = Math.pow(10, num(x[1])); return Math.round(num(x[0]) * p) / p; },
    'SUMAR.SI': function (x) {
      var r = plano(x[0]), s = x.length > 2 ? plano(x[2]) : r;
      if (s.length !== r.length) throw Err('Los dos rangos de SUMAR.SI deben tener el mismo tamaño.');
      return r.reduce(function (t, v, i) { return t + (cumple(v, x[1]) ? num(s[i]) : 0); }, 0);
    },
    'CONTAR.SI': function (x) { return plano(x[0]).filter(function (v) { return cumple(v, x[1]); }).length; },
    'SUMAR.SI.CONJUNTO': function (x) {
      var s = plano(x[0]);
      if (x.length < 3 || x.length % 2 === 0) throw Err('SUMAR.SI.CONJUNTO va así: primero el rango que se suma y después pares de rango y criterio: `=SUMAR.SI.CONJUNTO(D2:D7;C2:C7;"Efectivo")`.');
      for (var k = 1; k < x.length; k += 2) if (plano(x[k]).length !== s.length) throw Err('Todos los rangos de SUMAR.SI.CONJUNTO deben tener el mismo número de filas.');
      return s.reduce(function (t, v, i) { for (var k = 1; k < x.length; k += 2) if (!cumple(plano(x[k])[i], x[k + 1])) return t; return t + num(v); }, 0);
    },
    'CONTAR.SI.CONJUNTO': function (x) {
      if (x.length % 2 === 1) throw Err('CONTAR.SI.CONJUNTO va en pares de rango y criterio: `=CONTAR.SI.CONJUNTO(C2:C7;"Efectivo")`.');
      var n = plano(x[0]).length, c = 0;
      for (var i = 0; i < n; i++) { var ok = true; for (var k = 0; k < x.length; k += 2) if (!cumple(plano(x[k])[i], x[k + 1])) { ok = false; break; } if (ok) c++; }
      return c;
    },
    'VF': function (x) { var r = num(x[0]), n = num(x[1]), p = num(x[2]), va = num(x[3]); return r === 0 ? -(va + p * n) : -(va * Math.pow(1 + r, n) + p * (Math.pow(1 + r, n) - 1) / r); },
    'PAGO': function (x) { var r = num(x[0]), n = num(x[1]), va = num(x[2]); return r === 0 ? -va / n : -va * r / (1 - Math.pow(1 + r, -n)); }
  };

  TT.formula = function (texto, celda) {
    var s = String(texto).trim().replace(/^=/, ''), i = 0;
    function esp() { while (s[i] === ' ') i++; }
    function ref(r) { var v = celda(r); return v; }
    function rango(a, b) {
      var c1 = a.charCodeAt(0), c2 = b.charCodeAt(0), r1 = +a.slice(1), r2 = +b.slice(1), out = [];
      for (var c = Math.min(c1, c2); c <= Math.max(c1, c2); c++) for (var r = Math.min(r1, r2); r <= Math.max(r1, r2); r++) out.push(ref(String.fromCharCode(c) + r));
      return out;
    }
    function primario() {
      esp(); var ch = s[i], m;
      if (ch === '(') { i++; var v = expr(); esp(); if (s[i] !== ')') throw Err('Falta cerrar un paréntesis.'); i++; return v; }
      if (ch === '"') { var j = s.indexOf('"', i + 1); if (j < 0) throw Err('Falta cerrar unas comillas.'); var t = s.slice(i + 1, j); i = j + 1; return t; }
      if ((m = s.slice(i).match(/^\d+(\.\d+)?/))) { i += m[0].length; return Number(m[0]); }
      if ((m = s.slice(i).match(/^([A-Za-z][A-Za-z.]*)\s*\(/))) {
        var nom = m[1].toUpperCase(); nom = NOMBRES[nom] || nom; i += m[0].length;
        if (!F[nom]) throw Err('Esta hoja no conoce la función **' + m[1].toUpperCase() + '**. Revisa cómo se escribe.');
        var args = []; esp();
        if (s[i] !== ')') { for (;;) { args.push(expr()); esp(); if (s[i] === ';' || s[i] === ',') { i++; continue; } break; } }
        esp(); if (s[i] !== ')') throw Err('Revisa la fórmula: separa cada parte con punto y coma (;) y cierra el paréntesis.'); i++;
        return F[nom](args);
      }
      if ((m = s.slice(i).match(/^\$?([A-Za-z])\$?(\d+)(?::\$?([A-Za-z])\$?(\d+))?/))) {
        i += m[0].length;
        var a = m[1].toUpperCase() + m[2];
        return m[3] ? rango(a, m[3].toUpperCase() + m[4]) : ref(a);
      }
      if ((m = s.slice(i).match(/^(VERDADERO|FALSO|TRUE|FALSE)\b/i))) { i += m[0].length; return /^(VERDADERO|TRUE)$/i.test(m[1]); }
      throw Err('No entiendo esta parte de la fórmula: «' + s.slice(i, i + 12) + '».');
    }
    function postfijo() { var v = primario(); esp(); if (s[i] === '%') { i++; v = num(v) / 100; } return v; }
    function unario() { esp(); if (s[i] === '-') { i++; return -num(unario()); } if (s[i] === '+') { i++; return unario(); } return postfijo(); }
    function potencia() { var v = unario(); esp(); while (s[i] === '^') { i++; v = Math.pow(num(v), num(unario())); esp(); } return v; }
    function producto() { var v = potencia(); esp(); while (s[i] === '*' || s[i] === '/') { var o = s[i++], w = num(potencia()); if (o === '/' && w === 0) throw Err('Estás dividiendo entre cero (Excel mostraría #¡DIV/0!).'); v = o === '*' ? num(v) * w : num(v) / w; esp(); } return v; }
    function suma() { var v = producto(); esp(); while (s[i] === '+' || s[i] === '-' || s[i] === '&') { var o = s[i++], w = producto(); v = o === '&' ? String(v == null ? '' : v) + String(w == null ? '' : w) : o === '+' ? num(v) + num(w) : num(v) - num(w); esp(); } return v; }
    function expr() {
      var v = suma(); esp(); var m = s.slice(i).match(/^(<=|>=|<>|=|<|>)/);
      if (m) { i += m[1].length; var w = suma(); var a = typeof v === 'string' ? v.toLowerCase() : num(v), b = typeof w === 'string' ? w.toLowerCase() : num(w);
        return { '=': a === b, '<>': a !== b, '<': a < b, '>': a > b, '<=': a <= b, '>=': a >= b }[m[1]]; }
      return v;
    }
    var r = expr(); esp();
    if (i < s.length) throw Err(s[i] === ')' ? 'Sobra un paréntesis de cierre.' : 'Revisa la fórmula cerca de «' + s.slice(i, i + 12) + '».');
    if (Array.isArray(r)) throw Err('Un rango solo no da un resultado: úsalo dentro de una función, como `=SUMA(B2:B5)`.');
    return r;
  };
})();
/* Generado por src/espejo/construir_espejo.py: no editar aquí */
window.TT_ESPEJO={};
window.TT_SIM={n:'Leo',q:null,esc:function(t){return t.replace(/&/g,'&amp;').replace(/</g,'&lt;')},
pide:function(){return '<small class="simp">Elige una respuesta y verás una simulación de lo que hace '+this.n+' con ella.</small>'},
marca:function(a){var e=document.querySelector('.tt-esp');if(e)e.classList.toggle('sim',!!this.q&&!a)},
html:function(h,a){var f=a&&a.length;this.marca(f);if(!this.q)return h;var ic=function(x){return '<span class="tt-icon" aria-hidden="true">'+x+'</span>'};
return '<small class="simt'+(f?' fin':'')+'"><b>'+ic(f?'check_circle':'play_circle')+(f?'Fin de la simulación':'Simulación: avanza sola')+'</b><span class="simq">Tú: «'+this.esc(this.q)+'»</span>'+ic('chevron_right')+'<span class="'+(f?'':'ya')+'">'+this.n+' actúa</span>'+ic('chevron_right')+'<span class="'+(f?'ya':'')+'">Lo que pasa después</span></small>'+h}};
TT_ESPEJO["mes"]={html:"<header class=\"cab\"><h1>Ayuda a Leo a llegar a fin de mes</h1><nav class=\"pasos\" id=\"pasos\" aria-label=\"Momentos del laboratorio\"></nav></header><section class=\"voz\"><svg class=\"tt-buho tt-buho--sobrio\" viewBox=\"0 0 200 222\" role=\"img\" aria-label=\"Búho de Arukay\"><defs><linearGradient id=\"bhofimaticac\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#2a4a86\"></stop><stop offset=\"1\" stop-color=\"#1b3363\"></stop></linearGradient><radialGradient id=\"bhofimaticap\" cx=\".5\" cy=\".42\" r=\".6\"><stop offset=\"0\" stop-color=\"#ffffff\"></stop><stop offset=\"1\" stop-color=\"#dcebfd\"></stop></radialGradient><radialGradient id=\"bhofimaticao\" cx=\".38\" cy=\".35\" r=\".7\"><stop offset=\"0\" stop-color=\"#2b3f6e\"></stop><stop offset=\"1\" stop-color=\"#0f1e3d\"></stop></radialGradient></defs><ellipse class=\"b-sombra\" cx=\"100\" cy=\"212\" rx=\"44\" ry=\"5\" fill=\"#0f1e3d\" opacity=\".14\"></ellipse><g class=\"b-todo\"><g class=\"b-pies\"><path d=\"M74 196h18l-3 8h-12z\" fill=\"#e07f2e\"></path><path d=\"M108 196h18l-3 8h-12z\" fill=\"#e07f2e\"></path></g><g class=\"b-ala b-ala--i\"><path d=\"M38 110c-18 18-20 52 0 72 10-18 14-46 10-72z\" fill=\"#13254a\"></path><path d=\"M36 146l8 6M36 160l8 6\" stroke=\"#2a4a86\" stroke-width=\"2.5\" stroke-linecap=\"round\"></path></g><path d=\"M58 60L46 16l40 30z\" fill=\"#13254a\"></path><path d=\"M142 60l12-44-40 30z\" fill=\"#13254a\"></path><path class=\"b-cuerpo\" d=\"M100 36c50 0 70 36 68 82-2 50-30 82-68 82s-66-32-68-82c-2-46 18-82 68-82z\" fill=\"url(#bhofimaticac)\"></path><path d=\"M100 140c22 0 38 14 38 32 0 14-16 26-38 26s-38-12-38-26c0-18 16-32 38-32z\" fill=\"#2a4a86\"></path><path d=\"M86 154l7 6 7-6 7 6 7-6M80 170l7 6 7-6 7 6 7-6 7 6 7-6\" fill=\"none\" stroke=\"#94d4f1\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" opacity=\".55\"></path><path d=\"M100 74c-14-16-54-16-54 18 0 26 24 38 54 32 30 6 54-6 54-32 0-34-40-34-54-18z\" fill=\"#e9eef7\"></path><g class=\"b-ojos\"><circle cx=\"73\" cy=\"94\" r=\"22\" fill=\"url(#bhofimaticap)\" stroke=\"#1b3363\" stroke-width=\"3\"></circle><circle cx=\"127\" cy=\"94\" r=\"22\" fill=\"url(#bhofimaticap)\" stroke=\"#1b3363\" stroke-width=\"3\"></circle><g class=\"b-pupilas\"><circle cx=\"75\" cy=\"96\" r=\"12\" fill=\"url(#bhofimaticao)\"></circle><circle cx=\"125\" cy=\"96\" r=\"12\" fill=\"url(#bhofimaticao)\"></circle><circle cx=\"80\" cy=\"90\" r=\"4.5\" fill=\"#fff\"></circle><circle cx=\"130\" cy=\"90\" r=\"4.5\" fill=\"#fff\"></circle><circle cx=\"71\" cy=\"101\" r=\"2\" fill=\"#fff\"></circle><circle cx=\"121\" cy=\"101\" r=\"2\" fill=\"#fff\"></circle></g></g><path d=\"M94 112l6-5 6 5-6 11z\" fill=\"#f4b982\"></path><g class=\"b-ala b-ala--d\"><path d=\"M162 110c18 18 20 52 0 72-10-18-14-46-10-72z\" fill=\"#13254a\"></path><path d=\"M164 146l-8 6M164 160l-8 6\" stroke=\"#2a4a86\" stroke-width=\"2.5\" stroke-linecap=\"round\"></path></g><g class=\"b-acc b-acc--mano\"><circle cx=\"168\" cy=\"150\" r=\"17\" fill=\"#f3d85f\"></circle><circle cx=\"168\" cy=\"150\" r=\"12\" fill=\"none\" stroke=\"#e8b52a\" stroke-width=\"3\"></circle><path d=\"M172 143c-2-2-8-2-8 2s8 2 8 6-6 4-9 2M168 139v22\" fill=\"none\" stroke=\"#a87a10\" stroke-width=\"2.5\" stroke-linecap=\"round\"></path></g><g class=\"b-acc b-acc--flota\"><rect x=\"160\" y=\"52\" width=\"7\" height=\"16\" rx=\"2\" fill=\"#92b77d\"></rect><rect x=\"170\" y=\"42\" width=\"7\" height=\"26\" rx=\"2\" fill=\"#1aa3db\"></rect><rect x=\"180\" y=\"32\" width=\"7\" height=\"36\" rx=\"2\" fill=\"#f4b982\"></rect></g></g><g class=\"b-extra b-extra--piensa\"><circle cx=\"160\" cy=\"34\" r=\"4\" fill=\"#fff\" stroke=\"#1b3363\" stroke-width=\"2\"></circle><circle cx=\"174\" cy=\"22\" r=\"6\" fill=\"#fff\" stroke=\"#1b3363\" stroke-width=\"2\"></circle></g><g class=\"b-extra b-extra--celebra\"><path d=\"M172 22l2.5 6 6 2.5-6 2.5-2.5 6-2.5-6-6-2.5 6-2.5z\" fill=\"#94d4f1\"></path><path d=\"M30 34l2 5 5 2-5 2-2 5-2-5-5-2 5-2z\" fill=\"#f3d85f\"></path></g></svg><p id=\"voz\" aria-live=\"polite\"></p><div class=\"accs\" id=\"accs\"></div></section><section class=\"esp\"><div class=\"vida\" id=\"vida\"><div class=\"tit\"><span>La vida de Leo</span><span>Le quedan <b id=\"queda\"></b></span></div><div class=\"bill\" id=\"bill\" aria-hidden=\"true\"></div><div class=\"cal\" id=\"cal\"></div></div><div class=\"eje\" aria-hidden=\"true\"><span class=\"tt-icon i\" id=\"eje\">sync_alt</span></div><div class=\"hoja\" id=\"hoja\"></div></section>",iniciar:function(){
const $=s=>document.querySelector(s), pesos=n=>(n<0?'−':'')+'$'+Math.abs(n).toLocaleString('de-DE');
const ico={Transporte:'directions_bus',Comida:'lunch_dining',Recargas:'smartphone',Salidas:'local_activity',Antojos:'cookie'};
const quieto=matchMedia('(prefers-reduced-motion:reduce)').matches, esperar=ms=>new Promise(r=>setTimeout(r,quieto&&ms<2000?0:ms));
// Un mes de Leo: con sus hábitos de siempre, $400.000 se acaban justo el día 17
const MES=400000, META=50000, rango=(a,b)=>Array.from({length:b-a+1},(_,i)=>a+i);
const fijos=[[1,'Bus','Transporte',45000],[2,'Almuerzos','Comida',30000],[4,'Recarga','Recargas',15000],[9,'Almuerzos','Comida',30000],[15,'Bus','Transporte',45000],[16,'Almuerzos','Comida',30000],[18,'Recarga','Recargas',15000],[23,'Almuerzos','Comida',30000]];
const SAL={4:[6,13,20,27],2:[6,20],1:[13],0:[]}, ANT={diario:rango(1,30),'dia de por medio':rango(1,30).filter(d=>d%2),viernes:[5,12,19,26],nunca:[]};
const FILAS=[[[1],'Bus','Transporte',45000],[rango(1,7),'7 antojos','Antojos',35000],[[2],'Almuerzos','Comida',30000],[[4],'Recarga','Recargas',15000],[[6],'Cine','Salidas',60000],[rango(8,14),'7 antojos','Antojos',35000],[[9],'Almuerzos','Comida',30000],[[13],'Concierto','Salidas',60000],[[15],'Bus','Transporte',45000],[rango(15,17),'3 antojos','Antojos',15000],[[16],'Almuerzos','Comida',30000]];
const total=c=>FILAS.filter(f=>!c||f[2]===c).reduce((s,f)=>s+f[3],0);
function simular(sal,ant){let q=MES,fin=0;const dias=[];for(let d=1;d<=30;d++){const g=fijos.filter(f=>f[0]===d).map(f=>[f[2],f[3]]);if(SAL[sal].includes(d))g.push(['Salidas',60000]);if(ANT[ant].includes(d))g.push(['Antojos',5000]);const c=g.reduce((s,x)=>s+x[1],0);if(fin||c>q){if(!fin)fin=d-1;dias.push({d,g:[],q:fin?q:0,sin:1});continue}q-=c;dias.push({d,g,q});if(!q&&d<30&&!fin)fin=d}return{dias,fin,q}}
const REAL=simular(4,'diario');
// Lo que el docente ve en el calendario al responder: días que se iluminan y lectura
const PISTA={Antojos:[Array.from({length:17},(_,i)=>i+1),'Buena pista: los <b>antojos</b> aparecen <b>los 17 días</b>. Es lo que más se repite.'],
  Comida:[[2,9,16],'Puede ser: la <b>comida</b> aparece <b>3 días</b>.'],
  Salidas:[[6,13],'Puede ser: las <b>salidas</b> aparecen solo <b>2 días</b>.'],
  Transporte:[[1,15],'Puede ser: el <b>transporte</b> aparece solo <b>2 días</b>.']};
let vistas=new Set(), paso=0, hecho=0, vuelta=0, pred=0, intuye='', anot=new Set(), sal=4, ant='diario', probadas=new Set();

$('#bill').innerHTML=rango(0,39).map(k=>`<i style="--k:${k%8}"></i>`).join('');
function dinero(n,{hueco=false,via=false}={}){$('#queda').textContent=pesos(n);[...$('#bill').children].forEach((e,i)=>{const si=i<Math.ceil(n/10000);e.className=si?(via?'via':''):hueco?'hueco':'no'})}
function calendario(dias,{boton=false,hasta=30,fin=0}={}){
  $('#cal').innerHTML='LMMJVSD'.split('').map(l=>`<em aria-hidden="true">${l}</em>`).join('')+rango(1,30).map(d=>{const x=dias&&d<=hasta?dias[d-1]:null,g=x?x.g:[],p=g.filter(y=>y[0]!=='Antojos'),a=g.some(y=>y[0]==='Antojos');
    const tag=boton?'button':'div';return `<${tag} class="d ${x?(x.sin?'sin':'viv'):''} ${d===pred&&paso===0?'pred':''} ${d===fin?'fin':''}" data-d="${d}" ${boton?`aria-label="Día ${d}${p.length?': '+p[0][0]:a?': antojos':''}"`:''}><small>${d}</small>${p.map(y=>`<span class="tt-icon i">${ico[y[0]]}</span>`).join('')}${a?`<span class="tt-icon i a">${ico.Antojos}</span>`:''}</${tag}>`}).join('')}
const celda=(t,c='',a='')=>`<div class="${c}" ${a}>${t}</div>`;
function lista({cols=false,ocultas=false,fx='',haz='',crit='',res='',resC='',et='Total',hasta=99}={}){
  const L=['A','B','C','D'];
  $('#hoja').innerHTML=`<div class="fx" id="fx"><em>fx</em><span>${fx}</span><em class="ses">Sesión 1 · Tabla de gastos</em></div><div class="gr" id="gr" style="grid-template-columns:30px 62px minmax(0,1.15fr) minmax(0,1.25fr) minmax(0,1.1fr);grid-template-rows:${cols?'minmax(30px,1.5fr)':'minmax(0,.9fr)'} repeat(12,minmax(0,1fr)) minmax(0,1.35fr)">`+
   celda('','k')+L.map(l=>cols?`<button class="k" data-col="${l}" aria-label="Sumar la columna ${l}">${l}</button>`:celda(l,'k')).join('')+
   celda(1,'k')+['Día','Ítem','Categoría Gasto','Valor'].map((t,i)=>celda(t,'h'+(i===3?' n':''))).join('')+
   FILAS.map((f,i)=>{const v=!ocultas||anot.has(i),dd=f[0].length>1?f[0][0]+' a '+f[0].at(-1):f[0][0],at=`data-f="${i}"`,z=l=>' fila'+(haz===l&&i<hasta?' haz':'')+(crit===l?' crit':'');
     return celda(i+2,'k')+celda(v?dd:'',z('A'),at)+celda(v?f[1]:'',z('B'),at)+celda(v?f[2]:'',(v?'cat':'')+z('C'),at+` style="--c:var(--${f[2]})"`)+celda(v?pesos(f[3]):'','n'+z('D'),at)}).join('')+
   celda(13,'k')+celda(et,'tot et')+celda(res,'tot n '+resC,'id="res"')+'</div>'}
function presupuesto(){const v={Transporte:90000,Comida:120000,Recargas:30000,Salidas:sal*60000,Antojos:ANT[ant].length*5000},r=MES-Object.values(v).reduce((a,b)=>a+b);
  $('#hoja').innerHTML=`<div class="pal"><fieldset><legend><b>Salidas</b></legend>${[[4,'4 al mes'],[2,'2 al mes'],[1,'1 al mes'],[0,'Ninguna']].map(([k,t])=>`<label><input type="radio" name="sal" value="${k}" ${k==sal?'checked':''}><span>${t}</span></label>`).join('')}</fieldset><fieldset><legend><b>Antojos</b></legend>${[['diario','Cada día'],['dia de por medio','Día de por medio'],['viernes','Solo viernes'],['nunca','Ninguno']].map(([k,t])=>`<label><input type="radio" name="ant" value="${k}" ${k===ant?'checked':''}><span>${t}</span></label>`).join('')}</fieldset>
  <div style="display:grid;grid-template-rows:auto minmax(0,1fr);gap:7px"><div class="fx"><em>fx</em><span>B8 =B1-B7</span><em class="ses">Sesiones 2 y 3 · Presupuesto y meta</em></div><div class="gr" style="grid-template-columns:30px minmax(0,1.3fr) minmax(0,1fr);grid-template-rows:repeat(8,minmax(0,1fr))">`+
   [['Mesada',MES,''],...Object.entries(v).map(([k,n])=>[k,n,'cat']),['Total de gastos',MES-r,''],['Dinero restante',r,'tot']].map(([k,n,c],i)=>celda(i+1,'k')+celda(k,c||(i===0||i===6?'h':''),`style="--c:var(--${k})"`)+celda(pesos(n),'n '+(i===7?'tot '+(r<0?'mal':'bien'):i===0||i===6?'h':(k==='Salidas'||k==='Antojos')?'haz':''),i===7?'id="res"':'')).join('')+'</div></div></div>';return r}
function decir(html,accs=[]){if(window.TT_SIM)html=TT_SIM.html(html,accs);$('#voz').innerHTML=html;$('#accs').innerHTML='';accs.forEach(([t,f,c,i])=>{const b=document.createElement('button');b.className='b '+(c||'');b.innerHTML=(i?`<span class="tt-icon i">${i}</span>`:'')+`<span>${t}</span>`;b.onclick=f;$('#accs').append(b)})}
function barra(){const N=[['Vívelo','hourglass_top'],['Anótalo','edit_note'],['Planéalo','tune'],['Guíalo','forum']];$('#pasos').innerHTML=N.map(([t,i],k)=>`<button ${k===paso?'aria-current="step"':''} class="${k<hecho?'ok':''}" ${k>hecho?'disabled':''} data-p="${k}"><span class="tt-icon i">${k<hecho?'check_circle':i}</span>${t}</button>`).join('')}
const luces=(ds,fs)=>{document.querySelectorAll('.d').forEach(e=>e.classList.toggle('luz',ds.includes(+e.dataset.d)));document.querySelectorAll('#gr .fila').forEach(e=>e.classList.toggle('luz',fs.includes(+e.dataset.f)))};
function ir(k){vuelta++;if(window.TT_SIM)TT_SIM.q=null;paso=k;hecho=Math.max(hecho,k);barra();[vivir,anotar,cambiar,guiar][k]()}

// 1. Vívelo: predecir y ver cómo se evapora, sin registro
function vivir(){pred=0;dinero(MES);calendario(null,{boton:true});lista({ocultas:true});$('#hoja').insertAdjacentHTML('beforeend','<div class="vac"><span class="tt-icon i">visibility_off</span>Nadie está anotando</div>');[...document.querySelectorAll('#gr .fila')].forEach(e=>e.textContent='');
  decir('Leo, de 15 años, recibe <b>$400.000</b> el día 1. ¿Hasta qué día crees que le alcanzan? <b>Selecciona un día del calendario.</b>')}
async function correr(){const v=vuelta;decir('Pasan los días. Mira el dinero…');
  for(let d=1;d<=17;d++){if(v!==vuelta)return;calendario(REAL.dias,{hasta:d});$(`[data-d="${d}"]`).classList.add('hoy');dinero(REAL.dias[d-1].q);await esperar(d<4?420:270)}
  if(v!==vuelta)return;calendario(REAL.dias,{fin:17});$('.d.fin').classList.add('cero');dinero(0);await esperar(500);if(v!==vuelta)return;
  const dif=pred-17;decir(`${dif===0?'¡Exacto! Se acabó el <b>día 17</b>.':`Dijiste día ${pred}. Se acabó el <b>día 17</b>.`} «Profe, mi plata se evapora», dice Leo. ¿En qué se le fue <b>más dinero</b>?`,['Comida','Salidas','Transporte','Antojos'].map(c=>[c,()=>{intuye=c;luces(PISTA[c][0],[]);decir(`${PISTA[c][1]} El calendario muestra <b>cuántas veces</b> gastó, pero no <b>cuánto</b>. ¿Y si los hubiera anotado?`,[['Ver el mes anotando los gastos',()=>ir(1),'p','edit_note']])},'',ico[c]]))}
// 2. Anótalo: el mismo mes, ahora cada gasto cae en su fila
async function anotar(){const v=vuelta;anot=new Set();$('#eje').classList.add('gira');lista({ocultas:true});decir('Volvemos al día 1: el mismo mes, pero ahora Leo anota…');
  for(let d=17;d>=0;d-=2){if(v!==vuelta)return;calendario(REAL.dias,{hasta:d});dinero(d>0?REAL.dias[d-1].q:MES);await esperar(110)}
  if(v!==vuelta)return;$('#eje').classList.remove('gira');dinero(MES);calendario(REAL.dias,{hasta:17,boton:true});
  decir('Son los mismos gastos, pero ahora van a la hoja. <b>Selecciona un día con gasto</b> y mira en qué fila queda.',[['Anotar los demás',resto,'p','edit_note']])}
async function escribir(i,ms=520){if(anot.has(i))return;const v=vuelta,f=FILAS[i];anot.add(i);luces(f[0],[]);
  const a=$(`[data-d="${f[0][Math.floor(f[0].length/2)]}"]`).getBoundingClientRect(),z=document.querySelectorAll(`#gr [data-f="${i}"]`),b=z[1].getBoundingClientRect();
  if(!quieto){const e=document.createElement('div');e.className='vuela';e.innerHTML=`<span class="tt-icon i">${ico[f[2]]}</span>${pesos(f[3])}`;document.body.append(e);await e.animate([{left:a.left+'px',top:a.top+'px',transform:'scale(1)'},{left:(a.left+b.left)/2+'px',top:Math.min(a.top,b.top)-46+'px',transform:'scale(1.15)',offset:.5},{left:b.left+'px',top:b.top-4+'px',transform:'scale(.85)'}],{duration:ms,easing:'ease-in-out'}).finished;e.remove()}
  if(v!==vuelta)return;[f[0].length>1?f[0][0]+' a '+f[0].at(-1):f[0][0],f[1],f[2],pesos(f[3])].forEach((t,j)=>{z[j].textContent=t;if(j===2)z[j].classList.add('cat')});luces(f[0],[i]);dinero(MES-[...anot].reduce((s,k)=>s+FILAS[k][3],0));if(anot.size===FILAS.length)setTimeout(()=>v===vuelta&&sumar(),quieto?0:500)}
async function resto(){const v=vuelta;$('#accs').innerHTML='';for(let i=0;i<FILAS.length;i++){if(v!==vuelta)return;await escribir(i,300)}}
function sumar(){vistas=new Set();luces([],[]);lista({cols:true,fx:'D13 =SUMA(…)',res:'?'});decir('Ya hay registro. ¿Qué columna tiene que sumar Excel para saber cuánto gastó Leo? <b>Selecciona una letra.</b>')}
// Bastan dos hallazgos, en cualquier orden: la columna que da el total y una que da cero
function columna(l){vistas.add(l);const total=vistas.has('D'),cero=vistas.has('B')||vistas.has('C'),R={A:['66','mal'],B:['0','mal'],C:['0','mal'],D:['$400.000','bien']};
  lista({cols:true,fx:`D13 =SUMA(${l}2:${l}12)`,haz:l,res:R[l][0],resC:R[l][1]});
  document.querySelectorAll('[data-col]').forEach(b=>{const k=b.dataset.col;if(vistas.has(k))b.innerHTML=`${k}<small>${k==='D'?'✓ total':'da '+R[k][0]}</small>`});$(`[data-col="${l}"]`).focus({preventScroll:true});
  const dice={A:'Sumó los números de los <b>días</b>: 66. No responde la pregunta.',B:'Da <b>cero</b>: en la B solo hay palabras y SUMA no encuentra números. No sale ningún aviso, y por eso confunde tanto.',C:'Da <b>cero</b>: las categorías son palabras y SUMA no encuentra números. No sale ningún aviso, y por eso confunde tanto.',D:'¡Esa es! La D tiene los valores: Leo gastó <b>$400.000</b>.'}[l];
  if(total&&cero)return decir(`${dice} ${l==='D'?'':'El total estaba en la D: $400.000. '}Guarda ese cero: es un error frecuente en clase.`,[['Ver en qué se le fue',enque,'p','search']]);
  decir(`${dice} ${total?'Ahora <b>prueba la C</b>, para ver un error frecuente.':'<b>Prueba otra letra</b> hasta encontrar el total.'}`)}
function enque(){lista({fx:'D13 =SUMA(D2:D12)',haz:'D',res:'$400.000',resC:'bien'});const g=intuye||'Comida',sale='<b>2 salidas, $120.000</b>',poco='<b>17 antojos</b> de $5.000 suman <b>$85.000</b>';luces([6,13],[4,7]);
  const dice={Antojos:`Viste bien lo que más se repite: ${poco}. Eso es un <b>gasto hormiga</b>. Lo que más pesó fueron ${sale}.`,
    Salidas:`Así fue: lo que más pesó fueron ${sale}. Y ojo con el <b>gasto hormiga</b>: ${poco}.`}[g]||`${g}: ${pesos(total(g))}. Lo que más pesó fueron ${sale}. Y ojo con el <b>gasto hormiga</b>: ${poco}.`;
  decir(`${dice} Ese mes ya pasó. ¿Y si Leo decide <b>antes</b> de gastar?`,[['Planear el próximo mes',()=>ir(2),'p','event_upcoming']])}
// 3. Cámbialo: una decisión mueve la hoja y la vida a la vez
function cambiar(){sal=4;ant='diario';revivir()}
function revivir(){const r=presupuesto(),s=simular(sal,ant);calendario(s.dias,{fin:s.fin&&s.fin<30?s.fin:0});const llega=!s.fin||s.fin>=30;dinero(s.q,{hueco:true,via:llega&&s.q>=META});
  if(sal===4&&ant==='diario')return decir('Así sería el próximo mes <b>si Leo sigue igual</b>: el dinero llega al día 17 y le faltarían <b>$230.000</b>. Su meta es guardar <b>$50.000 al mes</b>, para tener $300.000 para el viaje antes del 15 de diciembre. <b>Cambia sus salidas y sus antojos.</b>');
  if(!llega)return decir(`Llega hasta el <b>día ${s.fin}</b>: ${s.q?`le quedan ${pesos(s.q)} y el siguiente gasto no cabe`:'no le queda nada'}. ${r<0?`Al mes le faltarían ${pesos(-r)}.`:''} Prueba otra combinación.`);
  if(r<META)return decir(`Llega al día 30 y le quedan <b>${pesos(r)}</b>. Para el viaje necesita $50.000 cada mes. ¿Qué más moverías?`);
  decir(`¡Lo logró! Guarda <b>${pesos(r)}</b> al mes. De julio a diciembre son ${pesos(r*6)}, y su meta era $300.000. Hay más de una forma de llegar: la decide él, no la hoja.`,[['Leo te llama',()=>ir(3),'p','back_hand']])}
// 4. Guíalo: la pregunta del docente cambia lo que Leo hace en la hoja
const F=(c,h=12)=>`D13 =SUMA(${c}2:${c}${h})`;
const OPC=[['¿Qué hay en la columna que sumaste?',preg],['Cambia la C por la D',dar],['Súmalo a mano',mano]];
const ops=()=>OPC.map(([t,f],i)=>[t,()=>{if(window.TT_SIM)TT_SIM.q=t;f()},'',probadas.has(i)?'check':'chat_bubble']);
function guiar(){dinero(0,{hueco:true});calendario(REAL.dias,{fin:17});$('.d.fin').classList.add('cero');lista({fx:F('C'),haz:'C',res:'0',resC:'mal'});
  decir('<span class="leo">Leo:</span> «Profe, quiero saber cuánto gasté en total y me da <b>cero</b>. Y no hice nada mal». ¿Qué le dices?'+(window.TT_SIM?TT_SIM.pide():''),ops())}
const otra=['Probar otra respuesta',()=>{vuelta++;if(window.TT_SIM)TT_SIM.q=null;guiar()},'','undo'];
async function preg(){const v=++vuelta;probadas.add(0);decir('Leo pone el dedo en la columna C y la recorre fila por fila…');await esperar(2400);if(v!==vuelta)return;
  lista({fx:F('D'),haz:'D',res:'$400.000',resC:'bien'});decir('<span class="leo">Leo:</span> «¡Son palabras! Los valores están en la D». Al día siguiente quiere saber cuánto gastó la primera semana…');await esperar(4400);if(v!==vuelta)return;
  lista({fx:F('D',6),haz:'D',hasta:5,res:'$185.000',resC:'bien',et:'Semana 1'});luces(rango(1,7),[]);hecho=4;barra();if(window.TT&&TT.complete)TT.complete();decir('…y lo resuelve <b>sin llamarte</b>. No le diste la fórmula: le hiciste mirar qué columna sumaba. Lo mismo que descubriste tú hace un momento.'+(window.TT?' Avanza con la flecha.':''),[otra,['Empezar de nuevo',()=>{hecho=0;probadas.clear();ir(0)},'','replay']])}
async function dar(){const v=++vuelta;probadas.add(1);lista({fx:F('D'),haz:'D',res:'$400.000',resC:'bien'});decir('Funciona: $400.000. Leo te da las gracias. Al día siguiente quiere saber cuánto gastó la primera semana…');await esperar(4400);if(v!==vuelta)return;
  lista({fx:F('C',6),haz:'C',hasta:5,res:'0',resC:'mal',et:'Semana 1'});decir('…y otra vez da <b>cero</b>. Le diste la respuesta, pero no sabe por qué funcionaba.',[otra])}
async function mano(){const v=++vuelta;probadas.add(2);lista({fx:'D13 400000',res:'$400.000'});decir('Escribe 400.000 con el teclado. Después recuerda que uno de esos antojos se lo regalaron y corrige la fila 11…');await esperar(4400);if(v!==vuelta)return;
  luces([15,16,17],[9]);document.querySelectorAll('#gr [data-f="9"]')[3].textContent='$10.000';$('#res').classList.add('mal');decir('…y el total <b>sigue en $400.000</b>, aunque ya son $395.000. Resolvió hoy, pero la hoja dejó de calcular por él.',[otra])}

document.addEventListener('click',e=>{const p=e.target.closest('[data-p]'),d=e.target.closest('[data-d]'),c=e.target.closest('[data-col]'),f=e.target.closest('#gr .fila');
  if(p&&!p.disabled)return ir(+p.dataset.p);
  if(c)return columna(c.dataset.col);
  if(d&&d.tagName==='BUTTON'){const n=+d.dataset.d;
    if(paso===0){pred=n;document.querySelectorAll('.d').forEach(x=>x.classList.toggle('pred',+x.dataset.d===n));return decir(`Tu predicción: <b>día ${n}</b>. Ahora deja que Leo viva su mes como siempre.`,[['Vivir el mes',correr,'p','play_arrow']])}
    if(paso===1){let i=FILAS.findIndex((x,k)=>x[0].includes(n)&&x[0].length===1&&!anot.has(k));if(i<0)i=FILAS.findIndex((x,k)=>x[0].includes(n)&&!anot.has(k));if(i>=0)return escribir(i);const fs=FILAS.map((x,k)=>x[0].includes(n)?k:-1).filter(k=>k>=0);luces([n],fs)}}
  if(f&&paso===1&&(anot.has(+f.dataset.f)))luces(FILAS[f.dataset.f][0],[+f.dataset.f])});
document.addEventListener('change',e=>{if(e.target.name==='sal')sal=+e.target.value;else if(e.target.name==='ant')ant=e.target.value;else return;const n=e.target.name;revivir();$(`[name=${n}]:checked`).focus()});
ir(0);
}};
TT_ESPEJO["cuotas"]={html:"<header class=\"cab\"><h1>¿A dónde va cada cuota?</h1><nav class=\"pasos\" id=\"pasos\" aria-label=\"Momentos de la actividad\"></nav></header><section class=\"voz\"><svg class=\"tt-buho tt-buho--sobrio\" viewBox=\"0 0 200 222\" role=\"img\" aria-label=\"Búho de Arukay\"><defs><linearGradient id=\"bhofimaticac\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#2a4a86\"></stop><stop offset=\"1\" stop-color=\"#1b3363\"></stop></linearGradient><radialGradient id=\"bhofimaticap\" cx=\".5\" cy=\".42\" r=\".6\"><stop offset=\"0\" stop-color=\"#ffffff\"></stop><stop offset=\"1\" stop-color=\"#dcebfd\"></stop></radialGradient><radialGradient id=\"bhofimaticao\" cx=\".38\" cy=\".35\" r=\".7\"><stop offset=\"0\" stop-color=\"#2b3f6e\"></stop><stop offset=\"1\" stop-color=\"#0f1e3d\"></stop></radialGradient></defs><ellipse class=\"b-sombra\" cx=\"100\" cy=\"212\" rx=\"44\" ry=\"5\" fill=\"#0f1e3d\" opacity=\".14\"></ellipse><g class=\"b-todo\"><g class=\"b-pies\"><path d=\"M74 196h18l-3 8h-12z\" fill=\"#e07f2e\"></path><path d=\"M108 196h18l-3 8h-12z\" fill=\"#e07f2e\"></path></g><g class=\"b-ala b-ala--i\"><path d=\"M38 110c-18 18-20 52 0 72 10-18 14-46 10-72z\" fill=\"#13254a\"></path><path d=\"M36 146l8 6M36 160l8 6\" stroke=\"#2a4a86\" stroke-width=\"2.5\" stroke-linecap=\"round\"></path></g><path d=\"M58 60L46 16l40 30z\" fill=\"#13254a\"></path><path d=\"M142 60l12-44-40 30z\" fill=\"#13254a\"></path><path class=\"b-cuerpo\" d=\"M100 36c50 0 70 36 68 82-2 50-30 82-68 82s-66-32-68-82c-2-46 18-82 68-82z\" fill=\"url(#bhofimaticac)\"></path><path d=\"M100 140c22 0 38 14 38 32 0 14-16 26-38 26s-38-12-38-26c0-18 16-32 38-32z\" fill=\"#2a4a86\"></path><path d=\"M86 154l7 6 7-6 7 6 7-6M80 170l7 6 7-6 7 6 7-6 7 6 7-6\" fill=\"none\" stroke=\"#94d4f1\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" opacity=\".55\"></path><path d=\"M100 74c-14-16-54-16-54 18 0 26 24 38 54 32 30 6 54-6 54-32 0-34-40-34-54-18z\" fill=\"#e9eef7\"></path><g class=\"b-ojos\"><circle cx=\"73\" cy=\"94\" r=\"22\" fill=\"url(#bhofimaticap)\" stroke=\"#1b3363\" stroke-width=\"3\"></circle><circle cx=\"127\" cy=\"94\" r=\"22\" fill=\"url(#bhofimaticap)\" stroke=\"#1b3363\" stroke-width=\"3\"></circle><g class=\"b-pupilas\"><circle cx=\"75\" cy=\"96\" r=\"12\" fill=\"url(#bhofimaticao)\"></circle><circle cx=\"125\" cy=\"96\" r=\"12\" fill=\"url(#bhofimaticao)\"></circle><circle cx=\"80\" cy=\"90\" r=\"4.5\" fill=\"#fff\"></circle><circle cx=\"130\" cy=\"90\" r=\"4.5\" fill=\"#fff\"></circle><circle cx=\"71\" cy=\"101\" r=\"2\" fill=\"#fff\"></circle><circle cx=\"121\" cy=\"101\" r=\"2\" fill=\"#fff\"></circle></g></g><path d=\"M94 112l6-5 6 5-6 11z\" fill=\"#f4b982\"></path><g class=\"b-ala b-ala--d\"><path d=\"M162 110c18 18 20 52 0 72-10-18-14-46-10-72z\" fill=\"#13254a\"></path><path d=\"M164 146l-8 6M164 160l-8 6\" stroke=\"#2a4a86\" stroke-width=\"2.5\" stroke-linecap=\"round\"></path></g><g class=\"b-acc b-acc--mano\"><circle cx=\"168\" cy=\"150\" r=\"17\" fill=\"#f3d85f\"></circle><circle cx=\"168\" cy=\"150\" r=\"12\" fill=\"none\" stroke=\"#e8b52a\" stroke-width=\"3\"></circle><path d=\"M172 143c-2-2-8-2-8 2s8 2 8 6-6 4-9 2M168 139v22\" fill=\"none\" stroke=\"#a87a10\" stroke-width=\"2.5\" stroke-linecap=\"round\"></path></g><g class=\"b-acc b-acc--flota\"><rect x=\"160\" y=\"52\" width=\"7\" height=\"16\" rx=\"2\" fill=\"#92b77d\"></rect><rect x=\"170\" y=\"42\" width=\"7\" height=\"26\" rx=\"2\" fill=\"#1aa3db\"></rect><rect x=\"180\" y=\"32\" width=\"7\" height=\"36\" rx=\"2\" fill=\"#f4b982\"></rect></g></g><g class=\"b-extra b-extra--piensa\"><circle cx=\"160\" cy=\"34\" r=\"4\" fill=\"#fff\" stroke=\"#1b3363\" stroke-width=\"2\"></circle><circle cx=\"174\" cy=\"22\" r=\"6\" fill=\"#fff\" stroke=\"#1b3363\" stroke-width=\"2\"></circle></g><g class=\"b-extra b-extra--celebra\"><path d=\"M172 22l2.5 6 6 2.5-6 2.5-2.5 6-2.5-6-6-2.5 6-2.5z\" fill=\"#94d4f1\"></path><path d=\"M30 34l2 5 5 2-5 2-2 5-2-5-5-2 5-2z\" fill=\"#f3d85f\"></path></g></svg><p id=\"voz\" aria-live=\"polite\"></p><div class=\"accs\" id=\"accs\"></div></section><section class=\"esp\"><div class=\"vida\"><div class=\"tit\"><span><span id=\"t2\"></span><b id=\"queda\"></b></span><span id=\"lt\"></span></div><div class=\"lin\" id=\"lin\" aria-hidden=\"true\"></div><div class=\"esc\" id=\"esc\"><div class=\"parte p1\"><p><span id=\"c1\">Paga el celular</span><b id=\"pag\">$0</b></p><div class=\"cuerpo\"><svg viewBox=\"0 0 100 202\" preserveAspectRatio=\"none\" aria-hidden=\"true\"><defs><linearGradient id=\"fa\" x1=\"0\" y1=\"0\" x2=\".35\" y2=\"1\"><stop offset=\"0\" stop-color=\"#2a1bd6\"/><stop offset=\".45\" stop-color=\"#b013b8\"/><stop offset=\".75\" stop-color=\"#ff3d77\"/><stop offset=\"1\" stop-color=\"#ffa531\"/></linearGradient><clipPath id=\"cx\"><rect width=\"100\" height=\"202\" rx=\"13\"/></clipPath></defs><rect width=\"100\" height=\"202\" rx=\"13\" fill=\"url(#fa)\"/><g clip-path=\"url(#cx)\"><circle cx=\"70\" cy=\"93\" r=\"23\" fill=\"#ffd84a\"/><path d=\"M0 118c22-20 38-14 55-2s28 8 45-8v94H0z\" fill=\"#ff5fa2\" opacity=\".85\"/><path d=\"M0 142c20-14 40-10 58 2s30 4 42-4v62H0z\" fill=\"#6a1fe0\" opacity=\".85\"/><path d=\"M0 168c28-12 58 6 100-8v42H0z\" fill=\"#1fc8db\"/><text x=\"50\" y=\"44\" text-anchor=\"middle\" font-family=\"Google Sans,sans-serif\" font-weight=\"700\" font-size=\"25\" fill=\"#fff\">10:24</text><text x=\"50\" y=\"55\" text-anchor=\"middle\" font-family=\"Google Sans,sans-serif\" font-size=\"8\" fill=\"#fff\">lunes, 6 de julio</text><g><rect x=\"9\" y=\"176\" width=\"17\" height=\"17\" rx=\"5\" fill=\"#ffe600\"/><circle cx=\"17.500\" cy=\"184.500\" r=\"4\" fill=\"#2b0a6e\"/><rect x=\"31\" y=\"176\" width=\"17\" height=\"17\" rx=\"5\" fill=\"#fff\"/><path d=\"M36 188v-7l8 3.500z\" fill=\"#ff2d6f\"/><rect x=\"53\" y=\"176\" width=\"17\" height=\"17\" rx=\"5\" fill=\"#ff2d6f\"/><path d=\"M57 188l3-6 3 4 2-2 2 4z\" fill=\"#fff\"/><rect x=\"75\" y=\"176\" width=\"17\" height=\"17\" rx=\"5\" fill=\"#2b0a6e\"/><path d=\"M80 181h7v5h-4l-3 3z\" fill=\"#1fc8db\"/></g></g></svg><span class=\"isla\"></span><div class=\"tel\" id=\"tel\"></div></div><div class=\"aud\"><svg viewBox=\"0 0 120 130\" aria-hidden=\"true\"><defs><linearGradient id=\"fb\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop offset=\"0\" stop-color=\"#ff2d6f\"/><stop offset=\"1\" stop-color=\"#ff9a2e\"/></linearGradient></defs><path d=\"M18 84V62a42 42 0 0 1 84 0v22\" fill=\"none\" stroke=\"#fff\" stroke-width=\"9\" stroke-linecap=\"round\"/><path d=\"M18 74V62a42 42 0 0 1 84 0v12\" fill=\"none\" stroke=\"url(#fb)\" stroke-width=\"5\" stroke-linecap=\"round\"/><rect x=\"6\" y=\"72\" width=\"27\" height=\"46\" rx=\"13\" fill=\"url(#fb)\"/><rect x=\"87\" y=\"72\" width=\"27\" height=\"46\" rx=\"13\" fill=\"url(#fb)\"/><rect x=\"25\" y=\"77\" width=\"11\" height=\"36\" rx=\"5\" fill=\"#2b0a6e\"/><rect x=\"84\" y=\"77\" width=\"11\" height=\"36\" rx=\"5\" fill=\"#2b0a6e\"/></svg></div></div><div class=\"parte p2\"><p><span>Pagado de más</span><b id=\"ext\">$0</b></p><div class=\"mon\" id=\"mon\" aria-hidden=\"true\"></div></div></div></div><div class=\"eje\" aria-hidden=\"true\"><span class=\"tt-icon i\" id=\"eje\">sync_alt</span></div><div class=\"hoja\" id=\"hoja\"></div></section>",iniciar:function(){
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)], pesos=n=>(n<0?'−':'')+'$'+Math.abs(Math.round(n)).toLocaleString('de-DE');
const quieto=matchMedia('(prefers-reduced-motion:reduce)').matches, esperar=ms=>new Promise(r=>setTimeout(r,quieto&&ms<2000?0:ms)), rango=(a,b)=>Array.from({length:b-a+1},(_,i)=>a+i);
const PRECIO=1500000, TASA=.02, PUEDE=150000, TOPE=100000;
const pago=(p,n)=>p?p*TASA/(1-(1+TASA)**-n):0;
function tabla(p,n){const c=pago(p,n);let s=p,i=0;return rango(1,n).map(m=>{const x=s*TASA,k=c-x,f={m,saldo:s,int:x,cap:k,cuota:c,fin:s-k};s-=k;i+=x;return{...f,pagado:p-s,intAc:i}})}
const T=tabla(PRECIO,24), VER=[1,2,3,4,5,6,12,18,24];
let paso=0,hecho=0,vuelta=0,pred=0,espera=0,cuotas=24,vistas=new Set(),probadas=new Set(),listo=false;

$('#tel').innerHTML=rango(0,149).map(()=>'<i></i>').join('');$('#mon').innerHTML=rango(0,62).map(()=>'<i class="no"></i>').join('');
// Cada cuadro del celular y cada moneda de la tienda valen $10.000
function vida({cel=0,ahorro=0,ext=0,precio=PRECIO,t2='',v='',txt=''}){$('#esc').classList.toggle('chi',precio<PRECIO);const P=$$('#tel>i'),n=Math.round(precio/1e4);P.forEach((e,i)=>{const k=(14-Math.floor(i/10))*10+i%10;e.className=k>=n?'no':k<Math.round(ahorro/1e4)?'aho':k<Math.round((ahorro+cel)/1e4)?'ya':''});
  $$('#mon i').forEach((e,i)=>e.className=(62-i)<Math.ceil(ext/1e4-.01)?'':'no');$('#ext').textContent=typeof ext==='number'?pesos(ext):ext;$('#t2').textContent=t2;$('#queda').textContent=v;$('#c1').textContent=precio<PRECIO?'Pagan los audífonos':'Paga el celular';$('#pag').textContent=pesos(ahorro+cel);$('#lt').innerHTML=txt}
function linea(n,f){$('#lin').innerHTML=rango(1,n).map(m=>`<i class="${f(m)}"></i>`).join('')}
const mes=(m,o={})=>{const f=T[m-1];vida({cel:f?f.pagado:0,ext:f?f.intAc:0,t2:'Ha entregado',v:pesos(f?f.cuota*m:0),txt:m?`Mes ${m} de 24`:'Antes de la primera cuota',...o});linea(24,k=>(k<=m?'pag':'')+(k===m?' hoy':''))};
const celda=(t,c='',a='')=>`<div class="${c}" ${a}>${t}</div>`, barraFx=(fx,s)=>`<div class="fx"><em>fx</em><span>${fx}</span><em class="ses">${s}</em></div>`;
const S7='Sesión 7 · Tabla de amortización', ANUNCIO=(luz)=>`<div class="anu ${luz?'lupa':''}"><span class="ray"></span><div class="txt"><span class="cin">¡SOLO POR HOY!</span><b class="tt">¡ESTRENA<br>CELULAR!</b><span class="de">24 cuotas de</span><span class="g">$79.307<small>al mes</small></span></div><svg class="mv" viewBox="-6 -6 112 214" aria-hidden="true"><rect x="-6" y="-6" width="112" height="214" rx="17" fill="#e9ecf5"/><rect x="-3" y="-3" width="106" height="208" rx="15" fill="#12151f"/><svg x="0" y="0" width="100" height="202" viewBox="0 0 100 202"><defs><linearGradient id="fc" x1="0" y1="0" x2=".35" y2="1"><stop offset="0" stop-color="#2a1bd6"/><stop offset=".45" stop-color="#b013b8"/><stop offset=".75" stop-color="#ff3d77"/><stop offset="1" stop-color="#ffa531"/></linearGradient><clipPath id="cx"><rect width="100" height="202" rx="13"/></clipPath></defs><rect width="100" height="202" rx="13" fill="url(#fc)"/><g clip-path="url(#cx)"><circle cx="70" cy="93" r="23" fill="#ffd84a"/><path d="M0 118c22-20 38-14 55-2s28 8 45-8v94H0z" fill="#ff5fa2" opacity=".85"/><path d="M0 142c20-14 40-10 58 2s30 4 42-4v62H0z" fill="#6a1fe0" opacity=".85"/><path d="M0 168c28-12 58 6 100-8v42H0z" fill="#1fc8db"/><text x="50" y="44" text-anchor="middle" font-family="Google Sans,sans-serif" font-weight="700" font-size="25" fill="#fff">10:24</text><text x="50" y="55" text-anchor="middle" font-family="Google Sans,sans-serif" font-size="8" fill="#fff">lunes, 6 de julio</text><g><rect x="9" y="176" width="17" height="17" rx="5" fill="#ffe600"/><circle cx="17.500" cy="184.500" r="4" fill="#2b0a6e"/><rect x="31" y="176" width="17" height="17" rx="5" fill="#fff"/><path d="M36 188v-7l8 3.500z" fill="#ff2d6f"/><rect x="53" y="176" width="17" height="17" rx="5" fill="#ff2d6f"/><path d="M57 188l3-6 3 4 2-2 2 4z" fill="#fff"/><rect x="75" y="176" width="17" height="17" rx="5" fill="#2b0a6e"/><path d="M80 181h7v5h-4l-3 3z" fill="#1fc8db"/></g></g></svg><rect x="35" y="5" width="30" height="8" rx="4" fill="#05060a"/><path d="M13 0h21L0 92V13A13 13 0 0 1 13 0z" fill="#fff" opacity=".16"/></svg><div class="est"><svg viewBox="0 0 100 100" aria-hidden="true"><polygon points="100.0,50.0 90.2,58.0 96.2,69.1 84.1,72.8 85.4,85.4 72.8,84.1 69.1,96.2 58.0,90.2 50.0,100.0 42.0,90.2 30.9,96.2 27.2,84.1 14.6,85.4 15.9,72.8 3.8,69.1 9.8,58.0 0.0,50.0 9.8,42.0 3.8,30.9 15.9,27.2 14.6,14.6 27.2,15.9 30.9,3.8 42.0,9.8 50.0,0.0 58.0,9.8 69.1,3.8 72.8,15.9 85.4,14.6 84.1,27.2 96.2,30.9 90.2,42.0" fill="#19f0e0"/></svg><span>¡SIN<br>CUOTA<br>INICIAL!</span></div><div class="p"><span class="tt-icon i" aria-hidden="true">search</span><span>Tasa de interés: 2 % mensual<small><i> · </i>Precio de contado: $1.500.000</small></span></div></div>`;
function crono({hasta=24,fx='',letras=false,c3='',elegir=false,haz='',res='',resC='',s=S7}={}){const L=['A','B','C','D','E','F'],K=['m','saldo','cuota','int','cap','fin'];
  $('#hoja').innerHTML=barraFx(fx,s)+`<div class="gr cr" id="gr" style="grid-template-columns:26px minmax(31px,.42fr) minmax(0,1.14fr) minmax(0,1fr) minmax(0,.95fr) minmax(0,.95fr) minmax(0,1.12fr);grid-template-rows:${letras?'minmax(30px,1.4fr)':'minmax(0,.9fr)'} var(--rh,27px) repeat(9,minmax(0,1fr)) minmax(0,1.3fr)">`+
   celda('','k')+L.map(l=>letras&&l!=='A'?`<button class="k" data-col="${l}" aria-label="Sumar la columna ${l}">${l}</button>`:celda(l,'k')).join('')+
   celda(1,'k')+['Mes','Saldo inicial','Pago mensual fijo','Intereses','Abono a capital','Saldo final'].map((t,i)=>celda(t,'h'+(i?' n':''))).join('')+
   VER.map((m,q)=>{const f=T[m-1],sal=q>5?' salto':'';return celda(m+1,'k'+sal)+K.map((k,i)=>{let t=i?pesos(f[k]):m,cl='fila'+(i?' n':'')+sal+(haz===L[i]?' haz':'');
      if(m>hasta)t=i?'':m; if(m===2&&hasta===1&&elegir){if(k==='saldo'||k==='cuota')t=pesos(f[k]);if(k==='int'){t=c3||'?';cl+=' haz'}}
      const id=L[i]+(m+1);if(elegir&&['B2','B3','C3'].includes(id))return `<button class="cel" data-cel="${id}" aria-label="Celda ${id}: ${t}">${t}</button>`;
      return celda(t,cl,`data-f="${m}"`)}).join('')}).join('')+
   celda(26,'k')+celda('Total','tot tl')+['B','C','D','E','F'].map(l=>celda(haz===l?res:'','tot n '+(haz===l?resC:''))).join('')+'</div>'}
function decir(html,accs=[]){if(window.TT_SIM)html=TT_SIM.html(html,accs);$('#voz').innerHTML=html;$('#accs').innerHTML='';accs.forEach(([t,f,c,i])=>{const b=document.createElement('button');b.className='b '+(c||'');b.innerHTML=(i?`<span class="tt-icon i">${i}</span>`:'')+`<span>${t}</span>`;b.onclick=f;$('#accs').append(b)})}
function barra(){$('#pasos').innerHTML=[['Vívelo','hourglass_top'],['Calcúlalo','calculate'],['Decídelo','tune'],['Guíalo','forum']].map(([t,i],k)=>`<button ${k===paso?'aria-current="step"':''} class="${k<hecho?'ok':''}" ${k>hecho?'disabled':''} data-p="${k}"><span class="tt-icon i">${k<hecho?'check_circle':i}</span>${t}</button>`).join('')}
function ir(k){vuelta++;if(window.TT_SIM)TT_SIM.q=null;paso=k;hecho=Math.max(hecho,k);$$('.niv,.raya').forEach(e=>e.remove());$('#eje').classList.remove('gira');$('.esp').classList.remove('conanu');barra();[vivir,calcular,decidir,guiar][k]()}

// 1. Vívelo: a mitad del plazo, ¿cuánto celular ha pagado?
function vivir(){pred=0;listo=false;mes(0);$('#hoja').innerHTML=ANUNCIO();$('.esp').classList.add('conanu');
  $('#tel').insertAdjacentHTML('beforeend','<div class="niv">'+[15,12,9,6,3].map(n=>`<button data-n="${n}">${pesos(n*1e5)}</button>`).join('')+'</div>');
  decir('Leo, de 15 años, quiere este celular. De contado vale <b>$1.500.000</b>. En un año habrá entregado 12 cuotas: <b>$951.680</b>. ¿Cuánto del celular habrá pagado? <b>Selecciona un valor dentro del celular.</b>')}
async function correr(){const v=vuelta;$('.niv').remove();$('#tel').insertAdjacentHTML('beforeend',`<div class="raya" style="bottom:${pred/15*100}%"><b>Tu predicción</b></div>`);
  decir('Leo ya usa su celular y cada mes paga una cuota. Mira cómo se reparte…');for(let m=1;m<=12;m++){if(v!==vuelta)return;mes(m);await esperar(m<4?620:380)}if(v!==vuelta)return;
  const d=pred*1e5;decir(`${pred===6?'¡Muy cerca!':`Dijiste ${pesos(d)}.`} Ha pagado <b>$661.305</b> del celular: menos de la mitad. Pero entregó $951.680. ¿Qué son los otros <b>$290.375</b>?`,[['Intereses','Eso es: son <b>intereses</b>.','percent'],['El IVA','El IVA ya viene en el precio. Son <b>intereses</b>.','receipt_long'],['Un error de la tienda','Vale la pena dudar, pero la cuenta está bien. Son <b>intereses</b>.','error']].map(([t,r,i])=>[t,()=>{$('#hoja').innerHTML=ANUNCIO(1);decir(`${r} El anuncio lo decía, en letra pequeña: <b>2 % mensual</b>, el precio de usar dinero prestado. ¿Cómo lo cobra la tienda?`,[['Ver el crédito mes a mes',()=>ir(1),'p','table_chart']])},'',i]))}
// 2. Calcúlalo: el cronograma de pagos de la sesión 7
function calcular(){listo=false;vistas=new Set();mes(1);crono({hasta:1,elegir:true,fx:'D3 =?*2%'});decir('Mes 1: Leo debe $1.500.000 y el 2 % son <b>$30.000</b> de interés. El resto de la cuota es <b>abono a capital</b>: paga el celular. En el mes 2, ¿sobre qué valor le cobran el 2 %? <b>Selecciona una de las tres celdas subrayadas.</b>')}
function base(id){const R={B2:['$30.000','Ese es el saldo del mes 1. Si el 2 % fuera siempre sobre el precio, lo que Leo ya pagó no le serviría de nada. <b>¿Cuánto debe al empezar el mes 2?</b>'],C3:['$1.586','Ese es el 2 % de la cuota. Pero el interés no se cobra por lo que paga, sino por lo que <b>todavía debe</b>. Prueba otra celda.'],B3:['$29.014','¡Sí! El interés se cobra sobre el <b>saldo</b>, lo que todavía debe. Como el saldo baja, el interés baja un poco cada mes. En el reto, tus estudiantes lo calculan con <b>PAGOINT</b>.']}[id];
  crono({hasta:id==='B3'?2:1,elegir:id!=='B3',c3:R[0],fx:`D3 =${id}*2%`});if(id==='B3')mes(2);else $(`[data-cel="${id}"]`).focus({preventScroll:true});decir(R[1],id==='B3'?[['Llenar los 24 meses',llenar,'p','south']]:[])}
async function llenar(){const v=vuelta;decir('La misma fórmula, copiada hacia abajo. Mira la hoja y el celular a la vez…');for(let m=3;m<=24;m++){if(v!==vuelta)return;mes(m);crono({hasta:m,fx:`D${m+1} =B${m+1}*2%`});await esperar(170)}if(v!==vuelta)return;
  crono({letras:true,fx:'=SUMA(…)',s:'Sesión 7 · Intereses totales'});decir('Terminó de pagar. La hoja oculta algunas filas para que quepa. <b>¿Qué columna suma lo que Leo pagó de más?</b> Selecciona una letra.')}
const NADA='Sumar los saldos de meses distintos da un número enorme que no significa nada: es la misma deuda contada muchas veces. <b>Prueba otra letra.</b>';
const SUM={B:[T.reduce((s,f)=>s+f.saldo,0),'mal',NADA],F:[T.reduce((s,f)=>s+f.fin,0),'mal',NADA],D:[T[23].intAc,'bien','¡Esa es! Los intereses suman <b>$403.360</b>. El celular de $1.500.000 le costó <b>$1.903.360</b>.'],E:[PRECIO,'','Los abonos a capital suman <b>$1.500.000</b>: es el precio del celular. ¿Dónde está lo que pagó de más?'],C:[T[23].cuota*24,'','Los pagos suman <b>$1.903.360</b>: es todo lo que entregó, con celular incluido. ¿Qué columna tiene solo lo de más?']};
const seguir=[['Buscar otra forma de comprarlo',()=>ir(2),'p','alt_route']];
function columna(l){const [n,c,t]=SUM[l];if(l==='D')listo=true;crono({letras:true,haz:l,res:pesos(n),resC:c,fx:`${l}26 =SUMA(${l}2:${l}25)`,s:'Sesión 7 · Intereses totales'});$(`[data-col="${l}"]`).focus({preventScroll:true});decir(t+(l==='D'?' Selecciona el mes 1 y el mes 24: ¿cuánto de la cuota es interés en cada uno?':''),listo?seguir:[])}
function verMes(m){const f=T[m-1];mes(m);$$('#gr .fila').forEach(e=>e.classList.toggle('luz',+e.dataset.f===m));decir(`<b>Mes ${m}.</b> De la cuota de $79.307, <b>${pesos(f.int)}</b> son interés y <b>${pesos(f.cap)}</b> pagan el celular. ${m===1?'Al comienzo, buena parte es interés.':m===24?'Al final, casi todo es celular.':''}${listo?'':' Ahora selecciona la letra que suma lo que pagó de más.'}`,listo?seguir:[])}
// 3. Decídelo: esperar, endeudarse o combinar
function decidir(){espera=0;cuotas=24;opciones()}
function opciones(){const aho=espera*PUEDE,d=PRECIO-aho,c=pago(d,cuotas),mas=d?c*cuotas-d:0,n=d?cuotas:0;
  const radio=(nom,tit,ops,val,no)=>`<fieldset ${no?'disabled style="opacity:.4"':''}><legend><b>${tit}</b></legend>${ops.map(([k,t])=>`<label><input type="radio" name="${nom}" value="${k}" ${k===val?'checked':''}><span>${t}</span></label>`).join('')}</fieldset>`;
  $('#hoja').innerHTML=`<div class="pal">${radio('esp','Ahorra antes',[[0,'Nada'],[3,'3 meses'],[6,'6 meses'],[10,'10 meses']],espera)}${radio('cuo','Cuotas',[6,12,24,36].map(k=>[k,k+'']),d?cuotas:null,!d)}
  <div style="display:grid;grid-template-rows:auto minmax(0,1fr);gap:7px">${barraFx(d?'B6 =PAGO(B4;B5;-B3)':'B3 =B1-B2','Sesión 7 · Probar escenarios')}<div class="gr" style="grid-template-columns:30px minmax(0,1.3fr) minmax(0,1fr);grid-template-rows:repeat(8,minmax(0,1fr))">`+
  [['Precio',pesos(PRECIO),'h'],['Ahorro',pesos(aho),espera?'haz':''],['Préstamo',pesos(d),''],['Tasa mensual','2 %',''],['Número de cuotas',d?cuotas:'—',d?'haz':''],['Pago mensual fijo',pesos(c),c>PUEDE?'mal':''],['Total pagado',pesos(PRECIO+mas),'h'],['Paga de más',pesos(mas),'tot '+(mas>TOPE?'mal':'bien')]].map(([k,x,q])=>celda([...'12345678'][['Precio','Ahorro','Préstamo','Tasa mensual','Número de cuotas','Pago mensual fijo','Total pagado','Paga de más'].indexOf(k)],'k')+celda(k,q.includes('tot')?'tot':q==='h'?'h':'')+celda(x,'n '+q)).join('')+'</div></div></div>';
  vida({cel:d,ahorro:aho,ext:mas,t2:'Le cuesta',v:pesos(PRECIO+mas),txt:`<i class="leyenda" style="background:#ffd34d;flex:none"></i>Ahorra ${espera} meses${n?` · <i class="leyenda" style="background:#ff9a56;flex:none"></i>Paga ${n} cuotas`:''}`});linea(42,m=>m<=espera?'aho':m<=espera+n?'pag':'');
  if(!espera&&cuotas===24)return decir('Esta es la oferta de la tienda. Si casi deja las salidas y los antojos, Leo puede apartar hasta <b>$150.000 al mes</b>. Y no quiere pagar más de <b>$100.000 de intereses</b>. <b>Cambia cuánto ahorra antes y en cuántas cuotas paga.</b>');
  if(c>PUEDE)return decir(`La cuota sería de <b>${pesos(c)}</b>, y Leo solo puede apartar $150.000 al mes. No le alcanza. ¿Más meses de ahorro o más cuotas?`);
  if(mas>TOPE)return decir(`La cuota le alcanza: ${pesos(c)}. Pero pagaría <b>${pesos(mas)} de más</b>. ¿Menos cuotas o un poco más de espera?`);
  decir(d?`¡Le alcanza! Espera ${espera} meses, termina de pagar en el mes ${espera+n} y paga <b>${pesos(mas)}</b> de más. Hay más de una salida: esperar o pagar por no esperar. <b>Lo decide él.</b>`:'Compra <b>de contado</b>: espera 10 meses y no paga nada de más. Hay más de una salida: esperar o pagar por no esperar. <b>Lo decide él.</b>',[['Leo te llama',()=>ir(3),'p','back_hand']])}
// 4. Guíalo: la cuota más baja parece la más barata
function ofertas({p=PRECIO,o=[[24,pago(PRECIO,24)],[36,pago(PRECIO,36)]],tot='',haz='',fx='',q='Celular'}){const R=[[q,...o.map(x=>x[0]+' cuotas')],['Precio',pesos(p),pesos(p)],['Número de cuotas',o[0][0],o[1][0]],['Pago mensual fijo',pesos(o[0][1]),pesos(o[1][1])],['Total pagado',...(tot?o.map(x=>pesos(x[0]*x[1])):['',''])]];
  $('#hoja').innerHTML=barraFx(fx,'Sesión 7 · Comparar créditos')+`<div class="gr" id="gr" style="grid-template-columns:30px minmax(0,1.3fr) minmax(0,1fr) minmax(0,1fr);grid-template-rows:28px repeat(5,minmax(0,1fr))">`+celda('','k')+['A','B','C'].map(l=>celda(l,'k')).join('')+R.map((r,i)=>celda(i+1,'k')+r.map((t,j)=>celda(t,(i===0?'h':'')+(j?' n':'')+(i===4?' tot':'')+(haz===i+'-'+j?' luz':'')+(tot&&i===4&&j?(j===1?' bien':' mal'):''))).join('')).join('')+'</div>'}
const OPC=[['¿Cuánto habrás pagado al terminar?',preg],['Elige la de 24, es mejor',dar],['Yo te hago la cuenta',cuenta]];
function guiar(){vida({cel:PRECIO,ext:'?',t2:'Cuota',v:'$58.849',txt:'36 cuotas: 3 años pagando'});linea(36,()=>'pag');ofertas({haz:'3-2',fx:'C4 =PAGO(2%;36;-C2)'});
  decir('<span class="leo">Leo:</span> «Profe, antes de decidirme: también me ofrecen 36 cuotas. Pago $58.849 en vez de $79.307: <b>¡me sale más barato!</b>». ¿Qué le dices?'+(window.TT_SIM?TT_SIM.pide():''),OPC.map(([t,f],i)=>[t,()=>{if(window.TT_SIM)TT_SIM.q=t;f()},'',probadas.has(i)?'check':'chat_bubble']))}
const otra=['Probar otra respuesta',()=>{vuelta++;if(window.TT_SIM)TT_SIM.q=null;guiar()},'','undo'], AUD={p:200000,o:[[6,38000],[12,21000]],q:'Audífonos'};
function audi(t,v,n,ext){vida({precio:200000,cel:200000,ext,t2:t,v,txt:`${n} cuotas`});linea(36,m=>m<=n?'pag':'')}
const verTotal=()=>{vida({cel:PRECIO,ext:pago(PRECIO,36)*36-PRECIO,t2:'Le cuesta',v:pesos(pago(PRECIO,36)*36),txt:'36 cuotas: 3 años pagando'});ofertas({tot:1,fx:'C5 =C3*C4'})};
async function preg(){const v=++vuelta;probadas.add(0);decir('Leo se queda pensando y agrega una fila: cuotas por valor de la cuota…');await esperar(2400);if(v!==vuelta)return;verTotal();decir('<span class="leo">Leo:</span> «¡Son <b>$215.214 más</b>! La cuota es más baja, pero la pago más veces». Al otro día ve unos audífonos a cuotas…');await esperar(4400);if(v!==vuelta)return;
  audi('Le cuestan','$228.000',6,28000);ofertas({...AUD,tot:1,fx:'C5 =C3*C4'});hecho=4;barra();if(window.TT&&TT.complete)TT.complete();decir('…y calcula el total <b>sin llamarte</b>. No le dijiste cuál elegir: le hiciste mirar lo que el anuncio no muestra.'+(window.TT?' Avanza con la flecha.':''),[otra,['Empezar de nuevo',()=>{hecho=0;probadas.clear();ir(0)},'','replay']])}
async function dar(){const v=++vuelta;probadas.add(1);vida({cel:PRECIO,ext:T[23].intAc,t2:'Cuota',v:'$79.307',txt:'24 cuotas: 2 años pagando'});linea(36,m=>m<=24?'pag':'');ofertas({haz:'3-1',fx:'B4 =PAGO(2%;24;-B2)'});decir('Leo te hace caso. Al otro día ve unos audífonos a cuotas…');await esperar(4400);if(v!==vuelta)return;
  audi('Cuota','$21.000',12,'?');ofertas({...AUD,haz:'3-2',fx:'C4 21000'});decir('…y elige <b>12 cuotas de $21.000</b>, porque «salen más baratas». Escogió bien ayer, pero no supo por qué.',[otra])}
async function cuenta(){const v=++vuelta;probadas.add(2);verTotal();decir('Le muestras los dos totales y Leo ve la diferencia: $215.214. Al otro día ve unos audífonos a cuotas…');await esperar(4400);if(v!==vuelta)return;
  audi('Cuota','$21.000',12,'?');ofertas({...AUD,fx:''});decir('<span class="leo">Leo:</span> «Profe, ¿me haces la cuenta otra vez?». Entendió el resultado, pero <b>la cuenta sigue siendo tuya</b>.',[otra])}

document.addEventListener('click',e=>{const g=s=>e.target.closest(s),p=g('[data-p]'),n=g('[data-n]'),c=g('[data-cel]'),l=g('[data-col]'),f=g('#gr .fila');
  if(p&&!p.disabled)return ir(+p.dataset.p);
  if(n){pred=+n.dataset.n;$$('.niv button').forEach(b=>{b.classList.toggle('sel',+b.dataset.n===pred);b.classList.toggle('dentro',+b.dataset.n<=pred)});return decir(`Tu predicción: <b>${pesos(pred*1e5)}</b> del celular, después de 12 cuotas. Ahora deja pasar el año.`,[['Pasar 12 meses',correr,'p','play_arrow']])}
  if(c)return base(c.dataset.cel);if(l)return columna(l.dataset.col);if(f&&paso===1&&$('[data-col]'))verMes(+f.dataset.f)});
document.addEventListener('change',e=>{const n=e.target.name;if(n==='esp')espera=+e.target.value;else if(n==='cuo')cuotas=+e.target.value;else return;opciones();$(`[name=${n}]:checked`).focus()});
ir(0);
}};
window.TT_ESPEJO_ARU_PY="<svg class=\"tt-buho tt-buho--sobrio\" viewBox=\"0 0 200 222\" role=\"img\" aria-label=\"Búho de Arukay\"><defs><linearGradient id=\"bhscriptc\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#2a4a86\"></stop><stop offset=\"1\" stop-color=\"#1b3363\"></stop></linearGradient><radialGradient id=\"bhscriptp\" cx=\".5\" cy=\".42\" r=\".6\"><stop offset=\"0\" stop-color=\"#ffffff\"></stop><stop offset=\"1\" stop-color=\"#dcebfd\"></stop></radialGradient><radialGradient id=\"bhscripto\" cx=\".38\" cy=\".35\" r=\".7\"><stop offset=\"0\" stop-color=\"#2b3f6e\"></stop><stop offset=\"1\" stop-color=\"#0f1e3d\"></stop></radialGradient></defs><ellipse class=\"b-sombra\" cx=\"100\" cy=\"212\" rx=\"44\" ry=\"5\" fill=\"#0f1e3d\" opacity=\".14\"></ellipse><g class=\"b-todo\"><g class=\"b-pies\"><path d=\"M74 196h18l-3 8h-12z\" fill=\"#e07f2e\"></path><path d=\"M108 196h18l-3 8h-12z\" fill=\"#e07f2e\"></path></g><g class=\"b-ala b-ala--i\"><path d=\"M38 110c-18 18-20 52 0 72 10-18 14-46 10-72z\" fill=\"#13254a\"></path><path d=\"M36 146l8 6M36 160l8 6\" stroke=\"#2a4a86\" stroke-width=\"2.5\" stroke-linecap=\"round\"></path></g><path d=\"M58 60L46 16l40 30z\" fill=\"#13254a\"></path><path d=\"M142 60l12-44-40 30z\" fill=\"#13254a\"></path><path class=\"b-cuerpo\" d=\"M100 36c50 0 70 36 68 82-2 50-30 82-68 82s-66-32-68-82c-2-46 18-82 68-82z\" fill=\"url(#bhscriptc)\"></path><path d=\"M100 140c22 0 38 14 38 32 0 14-16 26-38 26s-38-12-38-26c0-18 16-32 38-32z\" fill=\"#2a4a86\"></path><path d=\"M86 154l7 6 7-6 7 6 7-6M80 170l7 6 7-6 7 6 7-6 7 6 7-6\" fill=\"none\" stroke=\"#94d4f1\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" opacity=\".55\"></path><path d=\"M100 74c-14-16-54-16-54 18 0 26 24 38 54 32 30 6 54-6 54-32 0-34-40-34-54-18z\" fill=\"#e9eef7\"></path><g class=\"b-ojos\"><circle cx=\"73\" cy=\"94\" r=\"22\" fill=\"url(#bhscriptp)\" stroke=\"#1b3363\" stroke-width=\"3\"></circle><circle cx=\"127\" cy=\"94\" r=\"22\" fill=\"url(#bhscriptp)\" stroke=\"#1b3363\" stroke-width=\"3\"></circle><g class=\"b-pupilas\"><circle cx=\"75\" cy=\"96\" r=\"12\" fill=\"url(#bhscripto)\"></circle><circle cx=\"125\" cy=\"96\" r=\"12\" fill=\"url(#bhscripto)\"></circle><circle cx=\"80\" cy=\"90\" r=\"4.5\" fill=\"#fff\"></circle><circle cx=\"130\" cy=\"90\" r=\"4.5\" fill=\"#fff\"></circle><circle cx=\"71\" cy=\"101\" r=\"2\" fill=\"#fff\"></circle><circle cx=\"121\" cy=\"101\" r=\"2\" fill=\"#fff\"></circle></g></g><path d=\"M94 112l6-5 6 5-6 11z\" fill=\"#f4b982\"></path><g class=\"b-ala b-ala--d\"><path d=\"M162 110c18 18 20 52 0 72-10-18-14-46-10-72z\" fill=\"#13254a\"></path><path d=\"M164 146l-8 6M164 160l-8 6\" stroke=\"#2a4a86\" stroke-width=\"2.5\" stroke-linecap=\"round\"></path></g><g class=\"b-acc b-acc--flota\"><path d=\"M24 74c-11 0-9 15-9 22 0 8-6 10-10 10 4 0 10 2 10 10 0 7-2 22 9 22\" fill=\"none\" stroke=\"#94d4f1\" stroke-width=\"7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path><path d=\"M176 74c11 0 9 15 9 22 0 8 6 10 10 10-4 0-10 2-10 10 0 7 2 22-9 22\" fill=\"none\" stroke=\"#94d4f1\" stroke-width=\"7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></g></g><g class=\"b-extra b-extra--piensa\"><circle cx=\"160\" cy=\"34\" r=\"4\" fill=\"#fff\" stroke=\"#1b3363\" stroke-width=\"2\"></circle><circle cx=\"174\" cy=\"22\" r=\"6\" fill=\"#fff\" stroke=\"#1b3363\" stroke-width=\"2\"></circle></g><g class=\"b-extra b-extra--celebra\"><path d=\"M172 22l2.5 6 6 2.5-6 2.5-2.5 6-2.5-6-6-2.5 6-2.5z\" fill=\"#94d4f1\"></path><path d=\"M30 34l2 5 5 2-5 2-2 5-2-5-5-2 5-2z\" fill=\"#f3d85f\"></path></g></svg>";
/* Espejos de Python: base común (editor, consola, momentos) y una escena por capítulo */
(function(){
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],R=(a,b)=>Array.from({length:Math.max(0,b-a+1)},(_,i)=>a+i),ico=i=>`<span class="tt-icon i" aria-hidden="true">${i}</span>`;
const quieto=matchMedia('(prefers-reduced-motion:reduce)').matches,esperar=ms=>new Promise(r=>setTimeout(r,quieto&&ms<2000?0:ms)),esc=t=>t.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const hl=t=>t.split(/("[^"]*"|⟦[^⟧]*⟧|#.*$)/).map(p=>{if(p[0]==='⟦'){const [i,x]=p.slice(1,-1).split('|');return `<button type="button" data-t="${i}">${hl(x)}</button>`}if(p[0]==='"')return `<span class="s">${esc(p)}</span>`;if(p[0]==='#')return `<span class="co">${esc(p)}</span>`;
  return esc(p).replace(/\b(if|elif|else|while|for|in|or|and|not|True|False|None|break)\b|\b(print|input|int|float|str|type|append|remove|sort|sorted)\b(?=\()|\b(\d+(?:\.\d+)?)\b/g,(m,k,f,n)=>`<span class="${k?'kw':f?'fu':'nu'}">${m}</span>`)}).join('');
const shell=a=>`<header class="cab"><h1></h1><nav class="pasos" id="pasos" aria-label="Momentos de la actividad"></nav></header><section class="voz">${window.TT_ESPEJO_ARU_PY||''}<p id="voz" aria-live="polite"></p><div class="accs" id="accs"></div></section><section class="esp"><div class="vida" id="vida"></div><div class="eje" aria-hidden="true"><span class="tt-icon i">sync_alt</span></div><div class="hoja" id="hoja"></div></section>`;
function motor(N,F){TT_SIM.n='Sofía';TT_SIM.q=null;const E={paso:0,hecho:0,vuelta:0,probadas:new Set(),
  decir(h,accs=[]){h=TT_SIM.html(h,accs);$('#voz').innerHTML=h;$('#accs').innerHTML='';accs.forEach(([t,f,c,i])=>{const b=document.createElement('button');b.type='button';b.className='b '+(c||'');b.innerHTML=(i?ico(i):'')+`<span>${t}</span>`;b.onclick=f;$('#accs').append(b)})},
  barra(){$('#pasos').innerHTML=N.map(([t,i],k)=>`<button type="button" ${k===E.paso?'aria-current="step"':''} class="${k<E.hecho?'ok':''}" ${k>E.hecho?'disabled':''} data-p="${k}">${ico(k<E.hecho?'check_circle':i)}${t}</button>`).join('')},
  ir(k){E.vuelta++;TT_SIM.q=null;E.paso=k;E.hecho=Math.max(E.hecho,k);E.barra();F[k]()},
  editor({arch,ses,cod,hi=[],er=[],con='',tip={},top=''}){hi=[].concat(hi);er=[].concat(er);$('#hoja').innerHTML=(top?`<div class="top">${top}</div>`:'')+(cod?`<div class="ed${top.split('<fieldset').length>2?' den':''}"><div class="ed-t"><s></s>${arch}<em>${ses}</em></div><div class="cod">${cod.map((l,i)=>`<div class="${hi.includes(i+1)?'hi':''} ${er.includes(i+1)?'er':''}">${hl(l)}${tip[i+1]?`<span class="tip">${tip[i+1]}</span>`:''}</div>`).join('')}</div></div>`:'')+`<div class="con"><b>Consola</b><span>${con}</span></div>`},
  tapa(i,t){$('#hoja').innerHTML=`<div class="tapa">${ico(i)}<span>${t}</span></div>`},
  radios(nom,tit,ops,val,cl=''){return `<fieldset><legend><b>${tit}</b></legend><div class="ops ${cl}">${ops.map(([k,t])=>`<label><input type="radio" name="${nom}" value="${k}" ${String(k)===String(val)?'checked':''}><span><bdi>${t}</bdi></span></label>`).join('')}</div></fieldset>`},
  guiar(html,ops,volver){E.volver=volver;E.decir(html+TT_SIM.pide(),ops.map(([t,f],i)=>[t,async()=>{const v=++E.vuelta;E.probadas.add(i);TT_SIM.q=t;await f(()=>v===E.vuelta)},'',E.probadas.has(i)?'check':'chat_bubble']))},
  otra(){return ['Probar otra respuesta',()=>{E.vuelta++;TT_SIM.q=null;E.volver()},'','undo']},
  fin(h){E.hecho=4;E.barra();if(window.TT&&TT.complete)TT.complete();E.decir(h+' Avanza con la flecha.',[E.otra(),['Empezar de nuevo',()=>{E.hecho=0;E.probadas.clear();E.ir(0)},'','replay']])}};
  document.addEventListener('click',e=>{const p=e.target.closest('[data-p]');if(p&&!p.disabled)E.ir(+p.dataset.p);const t=e.target.closest('[data-t]');if(t&&E.alTocar)E.alTocar(t.dataset.t)});
  document.addEventListener('change',e=>{if(e.target.type==='radio'&&E.alElegir&&$('#hoja').contains(e.target)){const n=e.target.name,v=e.target.value;E.alElegir(n,v);const x=$(`#hoja [name="${n}"][value="${v}"]`);if(x)x.focus({preventScroll:true})}});
  return E}
const ok=t=>`<span class="g">${t}</span>`,mal=t=>`<span class="e">${t}</span>`,S=t=>`<b style="color:#22407f">${t}</b>`,c=t=>`<code style="font:600 .92em 'JetBrains Mono',monospace;background:#e7edf8;border-radius:5px;padding:1px 5px;white-space:nowrap">${esc(t)}</code>`;

/* ---------- C01 · ¿Cuántas empanadas recibirá Sofía? ---------- */
const EMP='<path d="M4 30C4 12 17 4 30 4s26 8 26 26c0 4-52 4-52 0z" fill="#e8962e"/><path d="M4 30c0 4 52 4 52 0 2 6-54 6-52 0z" fill="#b8651a"/><path d="M8 27a4 4 0 0 1 6-3 4 4 0 0 1 7-1 4 4 0 0 1 9 0 4 4 0 0 1 9 0 4 4 0 0 1 7 1 4 4 0 0 1 6 3" fill="none" stroke="#b8651a" stroke-width="2.200"/><path d="M17 14c4-4 9-5 14-5" fill="none" stroke="#ffd08a" stroke-width="3" stroke-linecap="round"/>',JAR='<path d="M34 22 42 3h9" fill="none" stroke="#e23b5a" stroke-width="3.500" stroke-linecap="round" stroke-linejoin="round"/><path d="M13 14h34l-4 43H17z" fill="#fff" opacity=".75"/><path d="M14.500 24h31L42.500 55h-25z" fill="#ff9d1f"/><path d="M13 14h34l-4 43H17z" fill="none" stroke="#a4480c" stroke-width="2.500" stroke-linejoin="round"/><circle cx="14" cy="15" r="10" fill="#ffc53d" stroke="#e07b00" stroke-width="2.500"/><path d="M14 7v16M6 15h16" stroke="#e07b00" stroke-width="1.500"/>';
function empanadas(){let q=[1,1],conv='no',ped='emp',listos=new Set(),vioErr=false;
  const escena=(t,v,tick,n,o={})=>{const col=o.jugo?Math.max(3,n):n>20?11:5;$('#vida').innerHTML=`<div class="tit"><span>${t}</span><b>${v}</b></div><div class="tick">${tick.map(x=>`<span>${x}</span>`).join('')}</div><div class="band" style="--c:${col};--w:${n>20?44:o.jugo?84:78}px">${n?R(1,n).map(k=>`<svg viewBox="0 0 60 ${o.jugo?60:36}" style="--k:${k}" aria-hidden="true">${o.jugo?JAR:EMP}</svg>`).join(''):`<p>${o.vacia||'La bandeja está vacía'}</p>`}</div>`};
  const PED=['5 de carne','5 de pollo'];
  const E=motor([['Vívelo','hourglass_top'],['Escríbelo','code'],['Decídelo','tune'],['Guíalo','forum']],[vivir,escribir,decidir,guiar]);
  function vivir(){q=[1,1];E.alTocar=E.alElegir=null;escena('La cafetería del colegio','',PED,0,{vacia:'Esperando el pedido…'});E.tapa('lock','El programa de Sofía envía el pedido');
    E.decir('Sofía, de 13 años, hizo un programa que envía los pedidos de su curso a la cafetería. Hoy son <b>5 empanadas de carne y 5 de pollo</b>. ¿Cuántas van a llegar?',[10,25,55].map(n=>[n+'',()=>llegan(n)]))}
  async function llegan(n){const v=E.vuelta;E.decir('El pedido va en camino…');await esperar(900);if(v!==E.vuelta)return;escena('Llegó el pedido','55 empanadas',PED,55);await esperar(1500);if(v!==E.vuelta)return;
    E.decir(`${n===55?'¡Lo viste venir! Llegaron <b>55</b>.':(n===10?'Tiene sentido: 5 y 5 son 10.':`Dijiste ${n}.`)+' Pero llegaron <b>55</b>.'} «¡Yo pedí 5 y 5!», dice Sofía. ¿Dónde crees que está el error?`,[['En la cafetería','La cafetería entregó justo lo que decía el pedido.','storefront'],['En Python','Python hizo exactamente lo que le pidieron.','computer'],['En el programa de Sofía','Buena pista: hay que mirar qué le pidió Sofía a Python.','edit_note']].map(([t,r,i])=>[t,()=>E.decir(r+' El pedido salió del programa. Vamos a leerlo.',[['Abrir el programa',()=>E.ir(1),'p','code']]),'',i]))}
  const lin=(n,i)=>`${n} = ⟦q${i}|${q[i]?'"5"':'5'}⟧`,COD=()=>[lin('carne',0),lin('pollo',1),'','print("Empanadas:", carne + pollo)'];
  function pinta(){const s=q[0]+q[1],err=s===1;E.editor({arch:'pedido.py',ses:'Sesión 6 · Tipos de datos',cod:COD(),hi:err?[]:[4],er:err?[4]:[],tip:{1:q[0]?'texto · str':'número · int',2:q[1]?'texto · str':'número · int'},con:s===2?'Empanadas: 55':s===0?ok('Empanadas: 10'):mal(q[0]?'TypeError: can only concatenate str (not "int") to str':"TypeError: unsupported operand type(s) for +: 'int' and 'str'")});
    escena(err?'El pedido no salió':'Llega el pedido',s===2?'55 empanadas':s===0?'10 empanadas':'0 empanadas',PED,s===2?55:s===0?10:0,{vacia:'El programa se detuvo antes de enviar'})}
  function escribir(){q=[1,1];vioErr=false;E.alElegir=null;pinta();E.alTocar=t=>{q[+t[1]]^=1;pinta();const x=$(`[data-t="${t}"]`);if(x)x.focus({preventScroll:true});const s=q[0]+q[1];
      if(s===1){vioErr=true;return E.decir('Ahora hay un <b>texto</b> y un <b>número</b>. Python no sabe cómo juntarlos y se detiene con un <b>TypeError</b>. ¿Qué harías con el otro 5?')}
      if(s===0)return E.decir('¡Llegaron 10! Sin comillas son <b>números</b> y Python los suma. Con comillas eran <b>textos</b>, y los pegó uno al lado del otro: «5» y «5» forman «55». Y no avisó.',[['Que cada quien escriba su pedido',()=>E.ir(2),'p','keyboard']]);
      E.decir('Con comillas, cada 5 es un <b>texto</b>. Python los pega: «5» y «5» forman «55». <b>Selecciona un 5</b> para quitarle las comillas.')};
    E.decir('Este es el programa. Parece correcto, y Python no mostró ningún error. <b>Selecciona cada 5</b> y mira qué cambia en la bandeja.')}
  const RES={emp:{no:['55',55],int:['10',10],float:['10.0',10]},jugo:{no:['1.51.5',0],int:[null,0],float:['3.0',3]}};
  function decidir(){conv='no';ped='emp';listos=new Set();E.alTocar=null;E.alElegir=(n,v)=>{if(n==='conv')conv=v;else ped=v;opciones()};opciones()}
  function opciones(){const j=ped==='jugo',[r,n]=RES[ped][conv],w=x=>conv==='no'?`input("${x}: ")`:`${conv}(input("${x}: "))`,bien=conv!=='no'&&r;
    E.editor({arch:'pedido.py',ses:'Sesión 6 · Tipos de datos',top:E.radios('ped','Pedido',[['emp','5 y 5 empanadas'],['jugo','1.5 y 1.5 litros de jugo']],ped)+E.radios('conv','Convertir',[['no','Sin convertir'],['int','int()'],['float','float()']],conv),
      cod:j?[`lunes = ${w('Litros del lunes')}`,`martes = ${w('Litros del martes')}`,'print("Jugo:", lunes + martes)']:[`carne = ${w('Carne')}`,`pollo = ${w('Pollo')}`,'print("Empanadas:", carne + pollo)'],hi:r?3:[],er:r?[]:1,con:r===null?mal("ValueError: invalid literal for int() with base 10: '1.5'"):bien?ok((j?'Jugo: ':'Empanadas: ')+r):(j?'Jugo: ':'Empanadas: ')+r});
    escena(r===null?'El pedido no salió':'Llega el pedido',j?(r==='3.0'?'3 litros':r?'¿1.51.5?':'0 litros'):n+' empanadas',j?['1.5 el lunes','1.5 el martes']:PED,n,{jugo:j,vacia:r===null?'El programa se detuvo':'La cafetería no entiende «1.51.5»'});
    if(bien)listos.add(ped);const ya=listos.size===2?[['Sofía te llama',()=>E.ir(3),'p','back_hand']]:[];
    if(conv==='no')return E.decir(`Ahora cada estudiante escribe su pedido, e <b>input() siempre entrega texto</b>, aunque escriban un número. ${j?'Por eso junta «1.5» y «1.5».':'Por eso vuelve el 55.'} <b>Elige cómo convertirlo</b> para que sirvan los dos pedidos.`,ya);
    if(r===null)return E.decir('int() solo acepta números enteros, y 1.5 tiene decimales. El programa se detiene. <b>¿Qué otra conversión probarías?</b>',ya);
    E.decir((j?'Con float() sí: 1.5 + 1.5 son <b>3.0 litros</b>.':conv==='int'?'Con int() llegan <b>10</b>.':'Con float() también llegan <b>10</b>: Python escribe 10.0 porque trabaja con decimales.')+(ya.length?' Ya resolviste los dos. <b>La conversión depende del dato</b>: las empanadas se cuentan enteras y los litros pueden tener decimales.':` Ahora prueba con el pedido de ${j?'empanadas':'jugo'}.`),ya)}
  const G={arch:'pedido.py',ses:'Sesión 6 · Tipos de datos'};
  function guiar(){E.alTocar=E.alElegir=null;q=[1,1];E.editor({...G,cod:['carne = "5"','pollo = "5"','','print("Empanadas:", carne + pollo)'],hi:4,con:'Empanadas: 55'});escena('Llegó el pedido','55 empanadas',PED,55);
    E.guiar(`${S('Sofía:')} «Profe, <b>¡Python no sabe sumar!</b> 5 + 5 me dio 55 y no salió ningún error». ¿Qué le dices?`,[['¿Qué tipo de dato es cada 5?',preg],['Quítale las comillas',dar],['Escribe el total en el print',diez]],guiar)}
  const arepas=(conv)=>{E.editor({arch:'arepas.py',ses:'Al día siguiente',cod:conv?['queso = int(input("Queso: "))','maiz = int(input("Maíz: "))','print("Arepas:", queso + maiz)']:['queso = input("Queso: ")','maiz = input("Maíz: ")','print("Arepas:", queso + maiz)'],hi:conv?[1,2]:3,con:conv?ok('Arepas: 7'):'Arepas: 34'});$('#vida').innerHTML=`<div class="tit"><span>Un pedido nuevo</span><b>${conv?7:34} arepas</b></div><div class="tick"><span>3 de queso</span><span>4 de maíz</span></div><div class="band" style="--c:${conv?4:10};--w:${conv?80:42}px">${R(1,conv?7:34).map(k=>`<svg viewBox="0 0 60 60" style="--k:${k}" aria-hidden="true"><circle cx="30" cy="30" r="26" fill="#f6d27a"/><circle cx="30" cy="30" r="26" fill="none" stroke="#cf9330" stroke-width="3"/><path d="M18 24l8-5M30 40l10-6M36 22l7 2" stroke="#b9751d" stroke-width="3" stroke-linecap="round"/></svg>`).join('')}</div>`};
  async function preg(v){E.decir('Sofía le pregunta a Python con type()…');E.editor({...G,cod:['carne = "5"','pollo = "5"','print(type(carne))'],hi:3,con:"&lt;class 'str'&gt;"});await esperar(3000);if(!v())return;
    E.editor({...G,cod:['carne = 5','pollo = 5','','print("Empanadas:", carne + pollo)'],hi:[1,2],con:ok('Empanadas: 10')});escena('Llega el pedido','10 empanadas',PED,10);E.decir(`${S('Sofía:')} «¡Son textos! Por eso los pegó». Al día siguiente el pedido llega por teclado…`);await esperar(4400);if(!v())return;arepas(1);E.fin('…revisa el tipo y convierte <b>sin llamarte</b>. No le dijiste qué borrar: le enseñaste qué preguntarse cuando un dato se comporta raro.')}
  async function dar(v){E.editor({...G,cod:['carne = 5','pollo = 5','','print("Empanadas:", carne + pollo)'],hi:[1,2],con:ok('Empanadas: 10')});escena('Llega el pedido','10 empanadas',PED,10);E.decir('Funciona: 10. Sofía te da las gracias. Al día siguiente el pedido llega por teclado…');await esperar(4400);if(!v())return;arepas(0);E.decir('…y 3 y 4 dan <b>34</b>. Sofía busca comillas para quitar en los datos, pero esta vez <b>no hay ninguna</b>.',[E.otra()])}
  async function diez(v){E.editor({...G,cod:['print("Empanadas:", 10)'],hi:1,con:'Empanadas: 10'});escena('Llega el pedido','10 empanadas',PED,10);E.decir('Llegan 10. Al día siguiente piden 6 de carne y 6 de pollo…');await esperar(4400);if(!v())return;escena('Llega el pedido','10 empanadas',['6 de carne','6 de pollo'],10);E.decir('…y siguen llegando <b>10</b>. El programa ya no calcula: ahora calcula Sofía, y dos estudiantes se quedan sin empanada.',[E.otra()])}
  E.ir(0)}

/* ---------- C02 · ¿Por qué no sonó la alarma? ---------- */
function alarma(){const D=['lunes','martes','miércoles','jueves','viernes','sábado','domingo'];let el=new Set(),foco=0,partes=new Set(),regla='';
  const semana=(t,v,f,o={})=>{$('#vida').innerHTML=`<div class="tit"><span>${t}</span><b>${v}</b></div><div class="sem">${D.map((d,i)=>{const s=f?f(i):null,x=o.x?o.x(i):'',tag=o.boton?'button type="button"':'div';return `<${tag} class="dia ${i>4||(o.fest&&!i)?'fin':''} ${s?'son':''} ${o.mal&&o.mal(i)?'mal':''} ${o.sel&&o.sel(i)?'sel':''}" data-t="d${i}" ${o.boton?`aria-pressed="${!!(o.sel&&o.sel(i))}"`:''}><b>${d.slice(0,3)}</b>${ico(s===null?'schedule':s?'alarm':'bedtime')}<small>${x||(s===null?'':s?'¡Riiing!':'duerme')}</small></${tag.split(' ')[0]}>`}).join('')}</div>`};
  const E=motor([['Vívelo','hourglass_top'],['Escríbelo','code'],['Decídelo','tune'],['Guíalo','forum']],[vivir,escribir,decidir,guiar]),A={arch:'alarma.py',ses:'Sesiones 4 y 7 · Condicionales'};
  const MALO='if dia == "sábado" or "domingo":';
  function vivir(){el=new Set();E.alElegir=null;const p=()=>semana('La semana de Sofía',el.size?`${el.size} ${el.size===1?'día':'días'}`:'',null,{boton:1,sel:i=>el.has(i)});p();E.tapa('lock','El programa de la alarma');
    E.alTocar=t=>{if(t[0]!=='d')return;const i=+t[1];el.has(i)?el.delete(i):el.add(i);p();$(`[data-t="${t}"]`).focus({preventScroll:true});E.decir('Sofía quiere dormir el sábado y el domingo. Marca <b>todos los días en que va a sonar</b> la alarma.',el.size?[['Vivir la semana',correr,'p','play_arrow']]:[])};
    E.decir('Sofía programó su alarma: el <b>sábado y el domingo</b> la deja dormir; los demás días suena para no perder el bus. <b>Selecciona los días en que va a sonar.</b>')}
  async function correr(){const v=E.vuelta;E.alTocar=null;E.decir('Amanece cada día…');for(let k=0;k<7;k++){if(v!==E.vuelta)return;semana('La semana de Sofía',D[k],i=>i<=k?false:null,{x:i=>i<=k&&i<5?'perdió el bus':'',mal:i=>i<=k&&i<5});await esperar(480)}if(v!==E.vuelta)return;
    semana('La semana de Sofía','0 alarmas',()=>false,{x:i=>i<5?'perdió el bus':'',mal:i=>i<5});const n=el.size;E.decir(`Marcaste ${n} ${n===1?'día':'días'}. <b>No sonó ninguno.</b> «Lo escribí tal como se dice», dice Sofía. ¿Qué crees que pasó?`,[['El volumen estaba apagado','El volumen estaba bien.','volume_off'],['El programa siempre la deja dormir','Bien visto: hace lo mismo todos los días.','bedtime'],['Falta programar cada día','No hace falta: una sola condición puede servir para toda la semana.','calendar_month']].map(([t,r,i])=>[t,()=>E.decir(r+' Hay que ver qué responde su condición cada día.',[['Abrir el programa',()=>E.ir(1),'p','code']]),'',i]))}
  const cod=cond=>[`dia = "${D[foco]}"`,cond,'    print("Dormir")','else:','    print("¡Riiing!")'];
  function escribir(){foco=0;partes=new Set();E.alElegir=null;
    const p=(con='Dormir',tip='')=>{E.editor({...A,cod:cod('if ⟦a|dia == "sábado"⟧ or ⟦b|"domingo"⟧:'),hi:2,con,tip:tip?{2:tip}:{}});semana('Hoy es '+D[foco],'Duerme',i=>i===foco?false:null,{x:i=>i===foco&&foco<5?'perdió el bus':'',mal:i=>i===foco&&foco<5})};p();
    E.alTocar=t=>{if(t!=='a'&&t!=='b')return;partes.add(t);p(t==='a'?`dia == "sábado" → <b style="font:inherit;color:#ff9a9a">False</b>`:`bool("domingo") → <b style="font:inherit;color:#8ef0ae">True</b>`,t==='a'?'¿Hoy es sábado? False':'cuenta como True');$(`[data-t="${t}"]`).focus({preventScroll:true});
      const fin=partes.size===2?[['Corregir la condición',arreglar,'p','build']]:[];
      E.decir((t==='a'?'Hoy es lunes. ¿Es sábado? <b>False</b>. Hasta aquí, todo bien.':`Esta parte no pregunta nada: solo dice «domingo». Para Python, un texto que no está vacío <b>siempre cuenta como True</b>.`)+(fin.length?' Y con <b>or</b> basta con que una parte sea True: por eso siempre duerme.':' Ahora revisa la otra parte.'),fin)};
    E.decir('Se lee bien: «si es sábado o domingo». Pero Python revisa <b>cada parte por separado</b>. Hoy es lunes. <b>Selecciona cada parte</b> de la condición y mira qué responde.')}
  const ARR=[['dia == "domingo"','ok'],['dia = "domingo"','SyntaxError: invalid syntax'],['== "domingo"','SyntaxError: invalid syntax']];
  function arreglar(){E.alTocar=null;let s='';const p=()=>{const a=ARR[s],b=a&&a[1]==='ok';E.editor({...A,top:E.radios('arr','Después<br>del or',ARR.map(([t],i)=>[i,hl(t)]),s,'cd'),cod:cod(`if dia == "sábado" or ${a?a[0]:'…'}:`),hi:a&&!b?[]:2,er:a&&!b?2:[],con:!a?'':b?ok('¡Riiing!'):mal(a[1])});semana('La semana de Sofía',b?'5 alarmas':'',b?i=>i<5:null)};p();
    E.alElegir=(n,v)=>{s=v;p();const b=ARR[v][1]==='ok';E.decir(b?'¡Suena 5 días! Ahora las dos partes son <b>preguntas completas</b>: ¿hoy es sábado?, ¿hoy es domingo? Python no completa lo que falta, como sí lo hacemos al hablar.':v==='1'?'Un solo = guarda un valor; no pregunta. Python se detiene. <b>Prueba otra opción.</b>':'¿Qué cosa es igual a domingo? A la pregunta le falta el comienzo. <b>Prueba otra opción.</b>',b?[['El próximo lunes es festivo',()=>E.ir(2),'p','celebration']]:[])};
    E.decir('¿Qué escribirías después del <b>or</b> para que también sea una pregunta completa?')}
  const REG=[['if dia == "sábado" or dia == "domingo" or festivo:','Dormir',(i)=>!(i===5||i===6||i===0)],['if dia == "sábado" or dia == "domingo" and festivo:','Dormir',(i)=>!(i===5)],['if dia != "sábado" and dia != "domingo" and not festivo:','¡Riiing!',(i)=>i<5&&i>0],['if dia != "sábado" or dia != "domingo":','¡Riiing!',()=>true]];
  function decidir(){regla='';E.alTocar=null;const p=()=>{const r=REG[regla];E.editor({...A,top:E.radios('reg','La regla',REG.map(([t,q],i)=>[i,hl(t)+`<br>    <em>${q==='Dormir'?'duerme':'suena'}; si no, ${q==='Dormir'?'suena':'duerme'}</em>`]),regla,'col cd'),cod:null,hi:r?1:[],con:r?`${D.filter((_,i)=>r[2](i)).length} alarmas`:''});
      semana('El lunes es festivo',r?`${D.filter((_,i)=>r[2](i)).length} alarmas`:'',r?r[2]:null,{fest:1,x:i=>!i?(r&&r[2](0)?'¡Riiing! festivo':'festivo'):'',mal:i=>r&&r[2](i)!==(i>0&&i<5)})};p();
    E.alElegir=(n,v)=>{regla=v;p();const si=v==='0'||v==='2';E.decir({0:'¡Funciona! Suena de martes a viernes. Agregaste una razón más para <b>dormir</b>. ¿Y si escribieras la regla al revés, para <b>sonar</b>?',1:'El domingo suena, y el lunes también. Python resuelve <b>and antes que or</b>: solo dormiría el domingo si además fuera festivo. Prueba otra.',2:'¡Funciona! Suena de martes a viernes. Aquí la regla dice cuándo <b>sonar</b>: no es sábado, ni domingo, ni festivo. <b>not</b> no está en las guías de este capítulo: preséntalo antes de usarlo.',3:'Suena los siete días. Todo día es distinto de sábado <b>o</b> distinto de domingo, así que siempre es True. Prueba otra.'}[v]+(si?' Hay más de una forma correcta.':''),si?[['Sofía te llama',()=>E.ir(3),'p','back_hand']]:[])};
    E.decir('El lunes es festivo: la alarma debe sonar <b>solo de martes a viernes</b>. La variable <b>festivo</b> vale True ese lunes y False los demás días. Hay más de una regla que funciona. <b>Elige una y mira la semana.</b>')}
  function guiar(){E.alTocar=E.alElegir=null;foco=0;E.editor({...A,cod:cod(MALO),hi:2,con:'Dormir'});semana('La semana de Sofía','0 alarmas',()=>false,{x:i=>i<5?'perdió el bus':'',mal:i=>i<5});
    E.guiar(`${S('Sofía:')} «Profe, lo escribí <b>como se dice</b>: si es sábado o domingo. Y nunca suena». ¿Qué le dices?`,[['Lee solo lo que va después del or: ¿qué pregunta?',preg],['Repite dia == después del or',dar],['Cambia or por and',yy]],guiar)}
  const menu=bien=>{E.editor({arch:'menu.py',ses:'Sesión 8 · Menú de alimentos',cod:['opcion = "postre"',bien?'if opcion == "comida" or opcion == "bebida":':'if opcion == "comida" or "bebida":','    print("Sí hay")','else:','    print("No está en el menú")'],hi:2,con:bien?ok('No está en el menú'):'Sí hay'});$('#vida').innerHTML=`<div class="tit"><span>Al día siguiente: el menú</span></div><div class="caja" style="flex:1;display:grid;place-content:center;justify-items:center;gap:8px;text-align:center;font-size:17px">${ico('restaurant_menu').replace('i"','i" style="font-size:64px;color:#ffd34d"')}<span>El menú tiene <b>comida</b> y <b>bebida</b>.<br>Alguien pide <b>postre</b>.</span><b style="font-size:23px;background:${bien?'#8ef0ae':'#ff9a9a'};color:#23156b;border-radius:10px;padding:4px 14px">${bien?'«No está en el menú»':'«Sí hay»'}</b></div>`};
  const cinco=()=>{E.editor({...A,cod:cod('if dia == "sábado" or dia == "domingo":'),hi:2,con:ok('¡Riiing!')});semana('La semana de Sofía','5 alarmas',i=>i<5)};
  async function preg(v){E.decir('Sofía tapa la primera parte con la mano y lee en voz alta: «si… domingo».');await esperar(3000);if(!v())return;cinco();E.decir(`${S('Sofía:')} «¡No le pregunté nada! Solo dije domingo». Al día siguiente programa el menú de la sesión 8…`);await esperar(4400);if(!v())return;menu(1);E.fin('…y escribe las dos preguntas completas <b>sin llamarte</b>. No le dictaste la línea: le hiciste leer lo que Python lee.')}
  async function dar(v){cinco();E.decir('Suena 5 días. Sofía te da las gracias. Al día siguiente programa el menú de la sesión 8…');await esperar(4400);if(!v())return;menu(0);E.decir('…y escribe <b>otra vez</b> la condición a medias: el menú acepta «postre». Copió tu línea, pero no supo por qué hacía falta.',[E.otra()])}
  async function yy(v){E.editor({...A,cod:['dia = "domingo"','if dia == "sábado" and "domingo":','    print("Dormir")','else:','    print("¡Riiing!")'],hi:2,con:'¡Riiing!'});semana('La semana de Sofía','6 alarmas',i=>i!==5,{mal:i=>i===6});E.decir('Ahora suena entre semana… <b>y también el domingo</b>, a las 5 de la mañana. Cambió el resultado, pero la condición sigue a medias y Sofía ya no sabe qué dice.',[E.otra()])}
  E.ir(0)}

/* ---------- C03 · Organiza la fila del desayuno ---------- */
const PEL={Ana:['#5b2a12','#ff6b8a','M12 34C8 8 72 8 68 34c4 14 2 26-4 30V36H16v28c-6-4-8-16-4-30z'],Luis:['#1d1a26','#ffd34d','M14 34C12 10 68 10 66 34l-6-8H20z'],'Tomás':['#c2701e','#7cc8ff','M12 36c-2-30 58-32 56 0l-8-12-10 4-10-6-12 8-8-4z'],Valeria:['#2b1736','#c78bff','M10 36C4 4 76 4 70 36c8 10 8 34-2 38l-4-38H16l-4 38C2 70 2 46 10 36z'],Nico:['#3a2414','#ff9a56','M16 32C14 12 66 12 64 32c-8-8-40-8-48 0z'],Camilo:['#0f1e3d','#8ef0ae','M13 34C10 6 70 6 67 34L58 22 40 28 24 20z']};
const cara=n=>{const [h,s,d]=PEL[n];return `<svg viewBox="0 0 80 112" aria-hidden="true"><path d="M8 112c0-26 14-34 32-34s32 8 32 34z" fill="${s}"/>${n==='Valeria'||n==='Ana'?`<path d="${d}" fill="${h}"/>`:''}<circle cx="40" cy="44" r="25" fill="#e9b48a"/>${n==='Valeria'||n==='Ana'?`<path d="M15 40c2-26 48-26 50 0-14-2-22-8-26-14-4 8-12 13-24 14z" fill="${h}"/>`:`<path d="${d}" fill="${h}"/>`}<circle cx="31" cy="46" r="2.800" fill="#22160f"/><circle cx="49" cy="46" r="2.800" fill="#22160f"/><path d="M33 56c4 4 10 4 14 0" fill="none" stroke="#8a4a2c" stroke-width="2.600" stroke-linecap="round"/></svg>`};
function fila(){const T0=['Ana','Luis','Tomás','Valeria','Nico'],T1=['Ana','Tomás','Valeria','Nico'],T2=[...T1,'Camilo'],AB=['Ana','Camilo','Nico','Tomás','Valeria'];let vis=new Set(),op='';
  const L=x=>'['+x.map(n=>`"${n}"`).join(', ')+']',P=x=>L(x).replace(/"/g,"'");
  const esc3=(t,v,g,o={})=>{$('#vida').innerHTML=`<div class="tit"><span>${t}</span><b>${v}</b></div><div class="fil"><div class="bar">${ico('bakery_dining')}desayuno</div>${g.map((n,i)=>n?`<div class="per ${o.no&&o.no.includes(n)?'no':''} ${o.nue===n?'nu2':''}">${cara(n)}<span>${n}</span><small>${o.et?o.et(i):i}</small></div>`:'').join('')}</div>${o.pie?`<div class="caja">${o.pie}</div>`:''}`};
  const E=motor([['Vívelo','hourglass_top'],['Escríbelo','code'],['Decídelo','tune'],['Guíalo','forum']],[vivir,escribir,decidir,guiar]),A={arch:'fila.py',ses:'Sesión 11 · Listas'},tur=g=>g.map((n,i)=>`turno${i+1} = "${n}"`);
  function vivir(){E.alTocar=E.alElegir=null;vis=new Set();E.editor({...A,cod:tur(T0)});esc3('La fila del desayuno','5 turnos',T0,{et:i=>'turno'+(i+1)});
    E.decir('Sofía organiza la fila del desayuno especial y guarda cada turno en una variable. <b>Luis se va.</b> Para que nadie pierda su puesto, ¿cuántas líneas tiene que cambiar?',[1,2,3,4].map(n=>[n+'',()=>corre(n)]))}
  async function corre(n){const v=E.vuelta;const g=[...T0];E.decir('Luis sale, y todos los de atrás avanzan un puesto…');esc3('La fila del desayuno','Luis se va',T0,{no:['Luis'],et:i=>'turno'+(i+1)});await esperar(900);
    for(let k=1;k<5;k++){if(v!==E.vuelta)return;g[k]=k<4?T0[k+1]:'';E.editor({...A,cod:tur(g),hi:R(2,k+1)});await esperar(620)}if(v!==E.vuelta)return;esc3('La fila del desayuno','4 líneas',T1,{et:i=>'turno'+(i+1)});
    E.decir(`${n===4?'¡Exacto! Fueron <b>4</b>.':`Dijiste ${n}. Fueron <b>4</b>.`} Se va una persona y cambia todo lo de atrás. ¿Y si en la fila hubiera 30?`,[['Guardar la fila en una lista',()=>E.ir(1),'p','list_alt']])}
  function escribir(){vis=new Set();E.alElegir=E.alTocar=null;E.editor({...A,cod:[`fila = ${L(T0)}`],hi:1,con:''});esc3('La fila del desayuno','5 en fila',T0);
    E.decir('Una sola variable guarda a los cinco, en orden. Debajo de cada uno está su posición: <b>empieza en 0</b>. Luis se va. <b>Ejecuta esta línea</b> y mira qué pasa con los demás.',[['fila.remove("Luis")',sacar,'p','person_remove']])}
  function sacar(){E.editor({...A,cod:[`fila = ${L(T0)}`,'fila.remove("Luis")','print(fila)'],hi:2,con:P(T1)});esc3('La fila del desayuno','4 en fila',T1);E.decir('<b>Una línea</b>, y todos avanzaron solos. Ahora llega Camilo y va al final. Estas dos líneas se parecen mucho. <b>Prueba las dos</b> y mira la fila.',lin())}
  const lin=()=>[['fila.append("Camilo")',()=>llega(1),'',vis.has(1)?'check':'play_arrow'],['fila = fila.append("Camilo")',()=>llega(0),'',vis.has(0)?'check':'play_arrow']];
  function llega(b){vis.add(b);E.editor({...A,cod:[`fila = ${L(T1)}`,b?'fila.append("Camilo")':'fila = fila.append("Camilo")','print(fila)'],hi:b?2:[],er:b?[]:2,con:b?ok(P(T2)):mal('None')});b?esc3('La fila del desayuno','5 en fila',T2,{nue:'Camilo'}):esc3('La fila del desayuno','None',T2,{no:T2,et:()=>'?'});
    const f=vis.size===2;E.decir((b?'Camilo quedó al final. <b>append() cambia la lista</b> y no devuelve nada.':'¡La fila desapareció! append() sí agregó a Camilo, pero <b>no devuelve nada</b>. Al escribir «fila =», guardaste ese «nada» (<b>None</b>) encima de la lista.')+(f?'':' Ahora prueba la otra línea.'),f?[['Elena necesita otra lista',()=>E.ir(2),'p','sort_by_alpha']]:lin().filter((_,i)=>!vis.has(i?0:1)))}
  const OP=[['fila.sort()'],['alfabetica = fila','alfabetica.sort()'],['alfabetica = sorted(fila)'],['alfabetica = []','for n in fila:','    alfabetica.append(n)','alfabetica.sort()']];
  function decidir(){op='';E.alTocar=null;const p=()=>{const o=OP[op],mal2=op==='0'||op==='1',g=mal2?AB:T2;E.editor({...A,top:E.radios('op','El orden',[[0,hl('fila.sort()')],[1,'Otro nombre y sort()'],[2,hl('sorted(fila)')],[3,'Lista nueva y sort()']],op),cod:[`fila = ${L(T2)}`,...(o||[])],hi:o?R(2,1+o.length):[],con:o?(mal2?mal('fila → '+P(AB)):ok('fila → '+P(T2))):''});
      esc3('El orden de llegada',o?(mal2?'¡Se desordenó!':'Intacto'):'',g,{nue:mal2?'Camilo':'',pie:`<div class="lis"><span>La lista de Elena:</span>${o?AB.map(n=>`<i>${n}</i>`).join(''):'<span>…</span>'}</div>`})};p();
    E.alElegir=(n,v)=>{op=v;p();const si=v>1;E.decir({0:'Elena tiene su lista, pero <b>la fila también se ordenó</b>: Camilo llegó de último y pasó al segundo puesto. sort() cambia la misma lista. Prueba otra.',1:'Parecen dos listas, pero <b>es la misma con dos nombres</b>. Al ordenar una, cambia la otra. Prueba otra.',2:'¡Funciona! <b>sorted()</b> entrega una lista nueva y deja la fila como estaba. No está en la guía de la sesión 11, pero es un buen dato para quien termine antes.',3:'¡Funciona! Creas una lista vacía, pasas cada nombre con append() y ordenas esa. Usa los métodos de la sesión 11 y un ciclo <b>for</b>, que tus estudiantes verán más adelante. Por ahora pueden agregar los nombres uno por uno con append().'}[v]+(si?' Hay más de una forma.':''),si?[['Sofía te llama',()=>E.ir(3),'p','back_hand']]:[])};
    E.decir('Elena necesita los nombres <b>en orden alfabético</b> para la planilla, pero en la fila cada quien conserva su puesto. <b>Elige cómo hacerlo</b> y revisa las dos listas.')}
  function guiar(){E.alTocar=E.alElegir=null;E.editor({...A,cod:[`fila = ${L(T1)}`,'fila = fila.append("Camilo")','print(fila)'],hi:3,con:'None'});esc3('La fila del desayuno','None',T2,{no:T2,et:()=>'?'});
    E.guiar(`${S('Sofía:')} «Profe, agregué a Camilo y <b>¡se borraron todos!</b> Solo dice None». ¿Qué le dices?`,[['¿Qué hay en fila antes y después de esa línea?',preg],['Quita «fila =»',dar],['Escribe la lista otra vez',otraVez]],guiar)}
  const compras=b=>{E.editor({arch:'desayuno.py',ses:'Sesión 11 · Al día siguiente',cod:['compras = ["pan", "huevos", "café"]',b?'compras.sort()':'compras = compras.sort()','print(compras)'],hi:b?2:[],er:b?[]:2,con:b?ok("['café', 'huevos', 'pan']"):mal('None')});$('#vida').innerHTML=`<div class="tit"><span>La lista de compras</span><b>${b?'3 productos':'None'}</b></div><div class="caja" style="flex:1;display:grid;grid-template-columns:repeat(3,1fr);place-items:center;font-size:17px;font-weight:700;text-align:center;opacity:${b?1:.25}">${[['coffee','café'],['egg','huevos'],['bakery_dining','pan']].map(([i,t])=>`<span>${ico(i).replace('i"','i" style="font-size:66px;display:block;color:#ffd34d"')}${t}</span>`).join('')}</div>`};
  const bien=()=>{E.editor({...A,cod:[`fila = ${L(T1)}`,'fila.append("Camilo")','print(fila)'],hi:2,con:ok(P(T2))});esc3('La fila del desayuno','5 en fila',T2,{nue:'Camilo'})};
  async function preg(v){E.decir('Sofía agrega un print(fila) antes y otro después…');E.editor({...A,cod:[`fila = ${L(T1)}`,'print(fila)','fila = fila.append("Camilo")','print(fila)'],hi:[2,4],con:P(T1)+'<br>'+mal('None')});await esperar(3000);if(!v())return;bien();E.decir(`${S('Sofía:')} «Antes estaban todos y después dice None. ¡Ese “fila =” la reemplazó!». Al día siguiente ordena su lista de compras…`);await esperar(4400);if(!v())return;compras(1);E.fin('…y mira qué cambia cada línea <b>sin llamarte</b>. No le diste la corrección: le mostraste cómo comprobar qué hace una línea.')}
  async function dar(v){bien();E.decir('Camilo aparece y la fila vuelve. Al día siguiente ordena su lista de compras…');await esperar(4400);if(!v())return;compras(0);E.decir('…y escribe <b>compras = compras.sort()</b>. Otra vez None. Aprendió qué borrar en una línea, no qué hacen estos métodos.',[E.otra()])}
  async function otraVez(v){E.editor({...A,cod:[`fila = ${L(T2)}`,'print(fila)'],hi:1,con:P(T2)});esc3('La fila del desayuno','5 en fila',T2);E.decir('Sofía vuelve a escribir los cinco nombres. Un minuto después llega Luis…');await esperar(4400);if(!v())return;E.editor({...A,cod:[`fila = ${L(T2)}`,'fila = fila.append("Luis")','print(fila)'],er:2,con:mal('None')});esc3('La fila del desayuno','None',[...T2,'Luis'],{no:[...T2,'Luis'],et:()=>'?'});E.decir('…y la fila <b>desaparece de nuevo</b>. Resolvió el momento, pero el error sigue en el programa.',[E.otra()])}
  E.ir(0)}

/* ---------- C04 · Llena el balde sin que se desborde ---------- */
function balde(){let jar=3,cond='a',dentro='';
  const bal=(t,v,n,o={})=>{const h=Math.min(n,10)*13.2,der=Math.max(0,n-10);$('#vida').innerHTML=`<div class="tit"><span>${t}</span><b>${v}</b></div><div class="hue"><div class="lad"><b>${Math.min(n,10)} L</b>en el balde${der?`<br><b style="color:#b3261e;font-size:18px">${der} L regados</b>`:''}</div><svg viewBox="0 0 190 210" role="img" aria-label="Balde con ${Math.min(n,10)} de 10 litros">${der?`<ellipse cx="95" cy="198" rx="${Math.min(92,58+der*7)}" ry="10" fill="#3fb3ff"/><path d="M30 52c-10 40-12 90-8 140M160 52c10 40 12 90 8 140" fill="none" stroke="#3fb3ff" stroke-width="9" stroke-linecap="round"/>`:''}<defs><clipPath id="bc"><path d="M32 50h126l-15 145H47z"/></clipPath></defs><path d="M36 50C40 2 150 2 154 50" fill="none" stroke="#6b7488" stroke-width="5"/><path d="M32 50h126l-15 145H47z" fill="#eef4fb"/><g clip-path="url(#bc)"><rect class="agua" x="20" y="${190-h}" width="150" height="${h+20}" fill="#1e90e6"/><path d="M20 ${190-h}q19-8 38 0t38 0 38 0 38 0v8H20z" fill="#5fbcff"/></g><path d="M32 50h126l-15 145H47z" fill="none" stroke="#2c3b57" stroke-width="5" stroke-linejoin="round"/>${[2,4,6,8,10].map(k=>`<path d="M${43-k*.6} ${190-k*13.2}h13" stroke="#2c3b57" stroke-width="2.500"/><text x="${60-k*.4}" y="${194.500-k*13.2}" font-family="Google Sans,sans-serif" font-size="12" font-weight="700" fill="${n>=k?'#fff':'#2c3b57'}">${k}</text>`).join('')}</svg><div class="lad ${o.al?'al':''}">${o.lado||''}</div></div>`};
  const E=motor([['Vívelo','hourglass_top'],['Escríbelo','code'],['Decídelo','tune'],['Guíalo','forum']],[vivir,escribir,decidir,guiar]),A={arch:'riego.py',ses:'Sesión 14 · Ciclo while'};
  const jl=(n,l)=>`<b>${n}</b>${n===1?'jarra':'jarras'} de ${l} L`,sabe=(r,a)=>`Vuelta<b>${r}</b>el programa cree que hay <b>${a} L</b>`;
  function vivir(){E.alTocar=E.alElegir=null;bal('La huerta del colegio','',0,{lado:jl(0,2)});E.tapa('visibility_off','Nadie está mirando el nivel');E.decir('Sofía llena el balde de la huerta: le caben <b>10 litros</b> y usa una jarra de <b>2 litros</b>. ¿Cuántas jarras necesita?',[3,4,5,6].map(n=>[n+'',()=>echa(n)]))}
  async function echa(n){const v=E.vuelta;E.decir('Sofía echa una jarra tras otra mientras conversa con Tomás…');for(let k=1;k<=7;k++){if(v!==E.vuelta)return;bal('La huerta del colegio',k>5?'¡Se desborda!':'',k*2,{lado:jl(k,2),al:k>5});await esperar(520)}if(v!==E.vuelta)return;
    E.decir(`${n===5?'Sí, eran <b>5</b>.':`Dijiste ${n}. Eran <b>5</b>.`} Pero echó 7 y regó 4 litros. Saber cuántas eran no bastó. ¿Qué le faltó hacer?`,[['Contar más rápido','Contar ayuda, pero si cambia la jarra, cambia la cuenta.','speed'],['Mirar el nivel antes de cada jarra','Exacto: mirar <b>antes</b> de cada jarra.','visibility'],['Usar un balde más grande','También se llenaría, solo que más tarde.','water_drop']].map(([t,r,i])=>[t,()=>E.decir(r+' Un programa puede hacerlo por ella: «<b>mientras</b> quepa agua, echa otra jarra».',[['Escribir el programa',()=>E.ir(1),'p','code']]),'',i]))}
  const DEN=['agua + jarra','agua = jarra','agua = agua + jarra'],ciclo=(l,j=2,c2='agua < 10')=>['agua = 0',`jarra = ${j}`,`while ${c2}:`,`    ${l}`,'print("Listo:", agua, "litros")'];
  function escribir(){dentro='';E.alTocar=null;const top=()=>E.radios('den','Dentro<br>del ciclo',DEN.map((t,i)=>[i,hl(t)]),dentro,'cd');E.editor({...A,top:top(),cod:ciclo('…'),hi:4});bal('La huerta del colegio','',0,{lado:sabe(0,0)});
    E.alElegir=async(n,x)=>{const v=++E.vuelta;dentro=x;const l=DEN[x],bien=x==='2';E.decir(bien?'Antes de cada vuelta, el programa pregunta: ¿hay menos de 10?':'El programa empieza a echar agua…');
      const tope=bien?5:9;for(let k=1;k<=tope;k++){if(v!==E.vuelta)return;const cree=bien?k*2:x==='0'?0:2;if(k===1){E.editor({...A,top:top(),cod:ciclo(l),hi:[3,4],con:''});const y=$(`[name=den][value="${x}"]`);if(y)y.focus({preventScroll:true})}$('.con span').textContent=bien?'':`(sin salida) vuelta ${k}…`;bal('La huerta del colegio',k*2>10?'¡Se desborda!':'',k*2,{lado:sabe(k,cree),al:!bien});await esperar(bien?560:330)}if(v!==E.vuelta)return;
      $('.con span').innerHTML=bien?ok('Listo: 10 litros'):mal('(sin salida) vuelta 9, 10, 11… no se detiene');E.decir(bien?'¡Se detuvo solo en la vuelta <b>5</b>! En cada vuelta <b>guarda</b> el nuevo nivel, y por eso la pregunta «¿hay menos de 10?» en algún momento responde que no.':x==='0'?'Calcula la suma, pero <b>no la guarda</b>. El balde ya se desbordó y el programa cree que sigue vacío: por eso no para nunca. Prueba otra línea.':'Guarda siempre <b>2</b>, como si el balde empezara de nuevo en cada vuelta. Nunca llega a 10 y no para. Prueba otra línea.',bien?[['Cambiar la jarra',()=>E.ir(2),'p','swap_horiz']]:[])};
    E.decir('El ciclo pregunta antes de cada vuelta si hay menos de 10 litros. <b>¿Qué línea va adentro</b> para que el programa sepa cuánta agua lleva?')}
  function decidir(){jar=3;cond='a';E.alTocar=null;E.alElegir=(n,v)=>{if(n==='jar')jar=+v;else cond=v;op()};op()}
  function op(){let a=0,k=0;const c2=cond==='a'?'agua < 10':'agua + jarra <= 10';while(cond==='a'?a<10:a+jar<=10){a+=jar;k++}const der=a-10;
    E.editor({...A,top:E.radios('jar','Jarra',[[2,'2 litros'],[3,'3 litros'],[5,'5 litros']],jar)+E.radios('con','Mientras',[['a',hl('agua < 10')],['b',hl('agua + jarra <= 10')]],cond,'cd'),cod:ciclo('agua = agua + jarra',jar,c2),hi:[2,3],con:der>0?mal(`Listo: ${a} litros`):ok(`Listo: ${a} litros`)});bal('La huerta del colegio',der>0?'¡Se desborda!':'Sin regar nada',a,{lado:`Vueltas<b>${k}</b>con jarra de ${jar} L`,al:der>0});
    if(der>0)return E.decir('Solo quedó la jarra de <b>3 litros</b>. Con 9 litros el programa pregunta: ¿hay menos de 10? Sí. Echa otra y llega a 12: <b>riega 2</b>. <b>Cambia la jarra o la condición</b> para que no se riegue nada.');
    E.decir((jar===3?`Se detiene en <b>9 litros</b> y no riega nada. Esta condición pregunta antes de echar: «¿<b>cabrá</b> otra jarra?». Queda un litro libre.`:`Con la jarra de ${jar} llega justo a 10 en ${k} vueltas${cond==='a'?'':', también con esta condición'}.`)+' Hay más de una salida: cambiar la jarra o cambiar la pregunta. <b>Lo decide Sofía.</b>',[['Sofía te llama',()=>E.ir(3),'p','back_hand']])}
  function guiar(){E.alTocar=E.alElegir=null;E.editor({...A,cod:ciclo('agua + jarra'),hi:[3,4],con:mal('(sin salida) vuelta 57, 58, 59… no se detiene')});bal('La huerta del colegio','¡Se desborda!',118,{lado:sabe(59,0),al:1});
    E.guiar(`${S('Sofía:')} «Profe, mi programa <b>se quedó pegado</b> y no puedo hacer nada». ¿Qué le dices?`,[['¿Qué dato revisa el while y qué línea lo cambia?',preg],['Escribe agua = agua + jarra',dar],['Ponle un break',brk]],guiar)}
  const juego=b=>{E.editor({arch:'adivina.py',ses:'Sesión 14 · Al día siguiente',cod:['secreto = 7','adivinado = False','while adivinado == False:','    numero = int(input("Número: "))','    if numero == secreto:','        print("¡Lo lograste!")',...(b?['        adivinado = True']:[])],hi:b?7:[],er:b?[]:3,con:b?'Número: 4<br>Número: 7<br>'+ok('¡Lo lograste!'):'Número: 7<br>¡Lo lograste!<br>'+mal('Número: …')});$('#vida').innerHTML=`<div class="tit"><span>Al día siguiente: adivina el número</span></div><div class="lad" style="flex:1;background:#ffffffd9;border-radius:16px;display:grid;place-content:center;justify-items:center;gap:6px;text-align:center;font-size:17px;padding:12px">${ico('casino').replace('i"','i" style="font-size:70px;color:#0b5c9e"')}<span>El número secreto es <b>7</b>.<br>Tomás ${b?'prueba con 4 y luego con 7':'escribe 7 y acierta'}.</span><b style="font-size:21px;border-radius:10px;padding:4px 14px;background:${b?'#8ef0ae':'#ffb3b3'}">${b?'El juego termina':'El juego le sigue pidiendo números'}</b></div>`};
  const bien=()=>{E.editor({...A,cod:ciclo('agua = agua + jarra'),hi:4,con:ok('Listo: 10 litros')});bal('La huerta del colegio','Sin regar nada',10,{lado:sabe(5,10)})};
  async function preg(v){E.decir('El while revisa agua. Sofía busca, línea por línea, dónde cambia… y no lo encuentra.');await esperar(3000);if(!v())return;bien();E.decir(`${S('Sofía:')} «¡Ninguna! La suma no se guarda en ningún lado». Al día siguiente programa el juego de la sesión 14…`);await esperar(4400);if(!v())return;juego(1);E.fin('…y se asegura de que algo cambie dentro del ciclo, <b>sin llamarte</b>. No le diste la línea: le diste una pregunta que también le sirve en otros ciclos.')}
  async function dar(v){bien();E.decir('Se detiene en 10. Sofía te da las gracias. Al día siguiente programa el juego de la sesión 14…');await esperar(4400);if(!v())return;juego(0);E.decir('…Tomás acierta, y el juego <b>le sigue pidiendo números</b>. Olvidó cambiar «adivinado». Arregló el balde, pero no supo qué detiene un ciclo.',[E.otra()])}
  async function brk(v){E.editor({...A,cod:['agua = 0','jarra = 2','while agua < 10:','    agua + jarra','    break','print("Listo:", agua, "litros")'],hi:5,con:'Listo: 0 litros'});bal('La huerta del colegio','Se detuvo',2,{lado:sabe(1,0),al:1});E.decir('Ya no se queda pegado: se detiene en la <b>primera vuelta</b>. El balde queda con 2 litros y el programa dice 0. Detuvo el ciclo, pero no corrigió la cuenta. Además, break no está en la guía de la sesión 14.',[E.otra()])}
  E.ir(0)}
Object.entries({empanadas,alarma,fila,balde}).forEach(([k,f])=>TT_ESPEJO[k]={html:shell(k),py:true,iniciar:f});
})();
/* Acuario de Coding 3. El agua es un sombreador WebGL (luz, cáusticas, turbiedad); los animales y los residuos se pintan en un lienzo.
   La actividad sigue moviendo elementos .pj con CSS: aquí solo se lee dónde están y se dibuja allí. Sin WebGL queda el degradado de c3.css. */
window.TT_AGUA=(function(){
const quieto=matchMedia('(prefers-reduced-motion:reduce)').matches,TAU=Math.PI*2,mez=(a,b,k)=>a+(b-a)*k,az=(()=>{let s=7;return()=>(s=(s*16807)%2147483647)/2147483647})();
const lienzo=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
const grad=(g,x0,y0,x1,y1,p)=>{const d=g.createLinearGradient(x0,y0,x1,y1);p.forEach(([o,c])=>d.addColorStop(o,c));return d};
const radial=(g,x,y,r0,r1,p)=>{const d=g.createRadialGradient(x,y,r0,x,y,r1);p.forEach(([o,c])=>d.addColorStop(o,c));return d};

/* ---------- Agua ---------- */
const FS=`precision highp float;uniform vec2 R;uniform float T,M,S;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*n(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return s;}
float ca(vec2 p){vec2 q=p;float s=0.;for(int i=0;i<3;i++){float k=float(i);q=p*(1.+k*.55)+vec2(n(p*1.3+T*.16+k*7.),n(p*1.3-T*.13+k*3.))*1.5;float a=n(q*2.+vec2(T*.22,-T*.17)*(1.+k*.3));s+=pow(1.-abs(a*2.-1.),9.);}return s*.55;}
void main(){vec2 u=gl_FragCoord.xy/R;float as=R.x/R.y;vec2 p=vec2(u.x*as,u.y);
vec3 c=mix(vec3(.012,.115,.215),vec3(.035,.33,.52),smoothstep(.0,.62,u.y));c=mix(c,vec3(.30,.72,.86),pow(smoothstep(.45,1.08,u.y),1.7));
float l=exp(-pow((u.x-.36+(1.-u.y)*.12)*1.9,2.));c+=vec3(.05,.13,.15)*l*u.y;
/* fondo lejano: dos cordones de roca que se pierden en el azul */
float r1=.30+.13*fb(vec2(p.x*1.6+4.,2.))-.05,r2=.22+.16*fb(vec2(p.x*2.6+11.,7.))-.05;
c=mix(c,vec3(.03,.25,.40),smoothstep(.012,-.012,u.y-r1)*.55);c=mix(c,vec3(.018,.17,.29)+.03*fb(p*9.),smoothstep(.007,-.007,u.y-r2)*.8);
/* arena en perspectiva */
float hz=.20+.018*sin(p.x*2.1+.6)+.012*sin(p.x*5.3);if(u.y<hz){float z=.10/(hz-u.y+.028);vec2 g=vec2((p.x-as*.5)*z*1.25,z*2.2);float o=.5+.5*sin(g.y*7.+3.*n(g*1.4)+g.x*.8);
vec3 a=mix(vec3(.80,.70,.50),vec3(.60,.52,.38),o*.55);a*=.80+.30*n(g*22.)+.12*n(g*70.);float f=exp(-z*.33);a=mix(vec3(.05,.27,.41),a*vec3(.80,.95,1.),f);a+=vec3(.95,1.,.90)*ca(g*.62)*.55*f*S;c=mix(c,a,smoothstep(0.,.014,hz-u.y));}
/* haces de luz */
float x=(u.x-.30)+(1.-u.y)*(-.22);float ra=pow(n(vec2(x*9.+T*.05,T*.09)),2.2)*.8+pow(n(vec2(x*21.-T*.07,T*.12+5.)),2.6)*.6;c+=vec3(.55,.86,.92)*ra*pow(u.y,1.5)*.42*S;
c+=vec3(.75,.95,1.)*pow(ca(vec2(p.x*1.4,3.+u.y)),1.4)*smoothstep(.90,1.02,u.y)*.55;
/* turbiedad: manchas que se extienden y apagan la luz */
if(M>.001){float t=fb(p*2.1+vec2(T*.05,-T*.03)+fb(p*3.+T*.04)*1.1);float k=clamp(M*(.50+t*.85),0.,.93);vec3 s=mix(vec3(.13,.145,.085),vec3(.37,.355,.215),u.y*.75+t*.35);c=mix(c,s,k);}
vec2 v=u-.5;c*=1.-dot(v,v)*.62;c+=(h(gl_FragCoord.xy+T)-.5)*.013;gl_FragColor=vec4(c,1.);}`;
function agua(cv){const g=cv.getContext('webgl',{antialias:false,depth:false,powerPreference:'low-power'});if(!g)return null;
  const sh=(t,s)=>{const o=g.createShader(t);g.shaderSource(o,s);g.compileShader(o);return g.getShaderParameter(o,g.COMPILE_STATUS)?o:null},v=sh(g.VERTEX_SHADER,'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'),f=sh(g.FRAGMENT_SHADER,FS);if(!v||!f)return null;
  const p=g.createProgram();g.attachShader(p,v);g.attachShader(p,f);g.linkProgram(p);if(!g.getProgramParameter(p,g.LINK_STATUS))return null;g.useProgram(p);
  g.bindBuffer(g.ARRAY_BUFFER,g.createBuffer());g.bufferData(g.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),g.STATIC_DRAW);g.enableVertexAttribArray(0);g.bindAttribLocation(p,0,'a');g.vertexAttribPointer(g.getAttribLocation(p,'a'),2,g.FLOAT,false,0,0);
  const U=n=>g.getUniformLocation(p,n),R=U('R'),T=U('T'),M=U('M'),S=U('S');return{pinta(t,m){g.viewport(0,0,cv.width,cv.height);g.uniform2f(R,cv.width,cv.height);g.uniform1f(T,t);g.uniform1f(M,m);g.uniform1f(S,1-m*.75);g.drawArrays(g.TRIANGLES,0,3)},fin(){const x=g.getExtension('WEBGL_lose_context');if(x)x.loseContext()}}}

/* ---------- Figuras: se pintan una vez, con volumen y textura ---------- */
const memo={},fig=(k,w,h,f)=>memo[k]||(memo[k]=(()=>{const c=lienzo(w,h);f(c.getContext('2d'),w,h);return c})());
const varillas=(g,n,f,c='rgba(90,25,0,.35)',a=1.6)=>{g.strokeStyle=c;g.lineWidth=a;for(let i=0;i<n;i++){const [x0,y0,cx,cy,x1,y1]=f(i/(n-1));g.beginPath();g.moveTo(x0,y0);g.quadraticCurveTo(cx,cy,x1,y1);g.stroke()}};
/* Burbujitas: pez de arrecife naranja con manchas azules. Mira a la derecha */
const pez=()=>fig('pez',640,420,g=>{
  const cola=new Path2D('M168 208C120 196 78 128 22 104 44 160 52 186 50 212 50 240 42 268 20 318 80 296 122 230 168 222Z'),dors=new Path2D('M232 118C262 58 340 28 430 52 452 60 470 84 486 116 420 96 320 92 232 124Z'),anal=new Path2D('M236 300C250 350 300 384 356 372 372 350 384 328 392 310 340 322 280 316 236 296Z'),
    cuerpo=new Path2D('M592 214C586 206 574 196 560 182 520 126 444 92 356 92 268 92 206 150 160 192 154 204 154 220 160 230 206 268 262 324 356 326 446 326 520 292 562 248 576 238 588 230 592 222Z');
  const aleta=(p,x0,y0,x1,y1)=>{g.fillStyle=grad(g,x0,y0,x1,y1,[[0,'#7a1d02'],[.35,'#d9540c'],[.8,'#ffa03a'],[1,'rgba(255,214,140,.82)']]);g.fill(p);g.save();g.clip(p)};
  aleta(cola,168,0,20,0);varillas(g,15,t=>[172,214,100,mez(196,232,t),16,mez(96,324,t)]);g.restore();
  aleta(dors,0,122,0,34);varillas(g,18,t=>[mez(238,480,t),126,mez(236,470,t),80,mez(222,462,t),26]);g.strokeStyle='rgba(120,210,255,.75)';g.lineWidth=5;g.stroke(dors);g.restore();
  aleta(anal,0,300,0,382);varillas(g,13,t=>[mez(244,390,t),296,mez(250,384,t),340,mez(262,360,t),392]);g.restore();
  g.save();g.clip(cuerpo);
  g.fillStyle=grad(g,0,90,0,330,[[0,'#8c2503'],[.16,'#d64d08'],[.42,'#ff8a1e'],[.68,'#ffb24c'],[.88,'#ffe0a6'],[1,'#f3c58a']]);g.fillRect(0,0,640,420);
  /* escamas: arcos claros y oscuros, más marcadas en el lomo */
  for(let y=96,f=0;y<330;y+=11,f++)for(let x=170+(f%2)*8;x<470;x+=16){const a=.20*(1-Math.abs(y-190)/170);g.strokeStyle=`rgba(110,30,0,${Math.max(a,.03)})`;g.lineWidth=1.3;g.beginPath();g.arc(x,y,9,-1.15,1.15);g.stroke();g.strokeStyle=`rgba(255,240,200,${Math.max(a*.8,.02)})`;g.beginPath();g.arc(x-1.6,y,9,-1,1);g.stroke()}
  /* manchas azules, con borde oscuro como en un pez real */
  [[250,196,19],[300,150,15],[318,236,22],[372,184,20],[392,132,13],[390,262,17],[262,252,12],[436,214,15],[446,160,11],[222,216,10],[338,290,11],[440,268,10],[342,112,8]].forEach(([x,y,r])=>{g.save();g.translate(x,y);g.scale(1.12,.92);g.fillStyle='rgba(90,24,0,.42)';g.beginPath();g.arc(0,1,r+3.500,0,TAU);g.fill();g.fillStyle=radial(g,-r*.3,-r*.35,1,r*1.15,[[0,'#d9f6ff'],[.45,'#5cc3f0'],[1,'#0f6fae']]);g.beginPath();g.arc(0,0,r,0,TAU);g.fill();g.restore()});
  g.fillStyle=radial(g,360,60,20,250,[[0,'rgba(255,255,255,.42)'],[.5,'rgba(255,240,210,.10)'],[1,'rgba(255,255,255,0)']]);g.fillRect(0,0,640,420);
  g.fillStyle=grad(g,0,240,0,330,[[0,'rgba(60,20,0,0)'],[1,'rgba(40,20,20,.42)']]);g.fillRect(0,0,640,420);
  g.fillStyle=radial(g,520,214,20,120,[[0,'rgba(255,196,110,.75)'],[1,'rgba(255,170,70,0)']]);g.fillRect(400,80,240,260);
  /* opérculo y boca */
  g.strokeStyle='rgba(110,32,0,.62)';g.lineWidth=4;g.beginPath();g.moveTo(478,142);g.bezierCurveTo(446,176,446,246,482,284);g.stroke();g.strokeStyle='rgba(255,226,170,.5)';g.lineWidth=2.500;g.beginPath();g.moveTo(484,144);g.bezierCurveTo(453,178,453,244,488,282);g.stroke();
  g.strokeStyle='rgba(96,28,6,.85)';g.lineWidth=3.500;g.lineCap='round';g.beginPath();g.moveTo(592,220);g.quadraticCurveTo(572,226,560,236);g.stroke();g.restore();
  g.strokeStyle='rgba(92,26,2,.55)';g.lineWidth=2.200;g.stroke(cuerpo);
  /* ojo */
  g.fillStyle='rgba(80,22,0,.5)';g.beginPath();g.arc(526,190,23,0,TAU);g.fill();g.fillStyle=radial(g,524,188,6,20,[[0,'#3a2206'],[.52,'#6d4310'],[.6,'#f7c94a'],[.92,'#d98a14'],[1,'#7a3a05']]);g.beginPath();g.arc(526,190,20,0,TAU);g.fill();g.fillStyle='#07090d';g.beginPath();g.arc(527,190,11.5,0,TAU);g.fill();g.fillStyle='rgba(255,255,255,.95)';g.beginPath();g.ellipse(521,183,5,3.800,-.5,0,TAU);g.fill();g.fillStyle='rgba(150,215,255,.5)';g.beginPath();g.arc(532,197,3.200,0,TAU);g.fill()});
const pectoral=()=>fig('pec',150,130,g=>{const p=new Path2D('M144 40C104 18 40 30 6 74 30 112 92 122 142 70Z');g.fillStyle=grad(g,144,40,6,90,[[0,'#c9480a'],[.5,'#ff9a35'],[1,'rgba(255,220,150,.8)']]);g.fill(p);g.save();g.clip(p);varillas(g,11,t=>[146,54,80,mez(34,100,t),0,mez(44,126,t)]);g.restore();g.strokeStyle='rgba(120,40,0,.45)';g.lineWidth=1.800;g.stroke(p)});
/* Marina: tortuga marina */
const piel=(g,p,x0,y0,x1,y1)=>{g.fillStyle=grad(g,x0,y0,x1,y1,[[0,'#5d6f49'],[.5,'#86986a'],[1,'#c3c79a']]);g.fill(p);g.save();g.clip(p)};
const placas=(g,x,y,w,h,s,c='rgba(38,52,30,.62)')=>{for(let j=0;j<h/s;j++)for(let i=0;i<w/s;i++){const a=x+i*s+(j%2)*s/2+az()*s*.3,b=y+j*s*.86+az()*s*.3;g.fillStyle=c;g.beginPath();for(let k=0;k<6;k++){const r=s*(.36+az()*.07),t=k/6*TAU;g[k?'lineTo':'moveTo'](a+Math.cos(t)*r,b+Math.sin(t)*r*.85)}g.fill()}};
const aletaT=(k,w,h,d)=>fig(k,w,h,g=>{const p=new Path2D(d);piel(g,p,w,0,0,h);placas(g,0,0,w,h,19);g.fillStyle=grad(g,0,0,0,h,[[0,'rgba(255,255,235,.30)'],[.5,'rgba(255,255,255,0)'],[1,'rgba(10,25,20,.40)']]);g.fillRect(0,0,w,h);g.restore();g.strokeStyle='rgba(222,224,184,.75)';g.lineWidth=2.500;g.stroke(p)});
const aletaDel=()=>aletaT('ad',250,190,'M232 16C196 6 150 30 104 78 66 118 30 150 8 176 52 184 112 162 160 122 200 90 232 62 244 40Z'),aletaTra=()=>aletaT('at',130,90,'M120 14C84 4 34 24 6 62 34 84 86 76 124 42Z');
const capar=()=>fig('cap',430,240,g=>{const p=new Path2D('M12 168C30 92 118 26 226 24 318 24 386 78 418 150 392 190 300 214 208 214 118 214 44 200 12 168Z'),v=new Path2D('M34 176C110 224 310 226 404 160 380 214 300 234 206 234 122 234 60 214 34 176Z');
  g.fillStyle=grad(g,0,180,0,236,[[0,'#e6dcae'],[1,'#9d9468']]);g.fill(v);g.fillStyle=grad(g,0,20,0,216,[[0,'#a8793a'],[.35,'#7b4f22'],[.75,'#4b3118'],[1,'#33230f']]);g.fill(p);g.save();g.clip(p);
  const E=(d,a)=>{const q=new Path2D(d);g.save();g.clip(q);g.fillStyle=radial(g,a[0],a[1],4,a[2],[[0,'rgba(232,178,92,.85)'],[.55,'rgba(150,92,40,.45)'],[1,'rgba(48,28,10,.55)']]);g.fillRect(0,0,430,240);g.strokeStyle='rgba(255,214,140,.22)';g.lineWidth=2;for(let i=0;i<14;i++){const t=i/14*TAU;g.beginPath();g.moveTo(a[0]+Math.cos(t)*a[2]*.2,a[1]+Math.sin(t)*a[2]*.15);g.lineTo(a[0]+Math.cos(t)*a[2],a[1]+Math.sin(t)*a[2]*.8);g.stroke()}g.restore();g.strokeStyle='rgba(236,210,150,.70)';g.lineWidth=3;g.stroke(q)};
  E('M96 60 160 34 178 84 128 112 78 98Z',[128,72,58]);E('M160 34 246 24 262 80 178 84Z',[212,54,58]);E('M246 24 326 46 340 90 262 80Z',[292,58,58]);E('M326 46 396 104 384 128 340 90Z',[356,88,46]);
  E('M20 158 78 98 128 112 116 172 48 186Z',[76,146,64]);E('M128 112 178 84 262 80 276 136 212 172 116 172Z',[196,126,84]);E('M262 80 340 90 366 150 300 180 212 172 276 136Z',[304,132,70]);E('M340 90 384 128 418 150 366 150Z',[380,132,40]);
  g.fillStyle=radial(g,200,30,10,210,[[0,'rgba(255,255,235,.50)'],[.6,'rgba(255,240,200,.08)'],[1,'rgba(255,255,255,0)']]);g.fillRect(0,0,430,240);g.fillStyle=grad(g,0,120,0,214,[[0,'rgba(10,20,20,0)'],[1,'rgba(8,18,22,.55)']]);g.fillRect(0,0,430,240);g.restore();g.strokeStyle='rgba(232,205,140,.75)';g.lineWidth=4;g.beginPath();g.moveTo(12,168);g.bezierCurveTo(44,200,118,214,208,214);g.bezierCurveTo(300,214,392,190,418,150);g.stroke()});
const cabeT=()=>fig('cab',190,130,g=>{const p=new Path2D('M4 58C36 40 66 14 112 12 154 12 180 38 184 62 182 78 164 90 138 96 98 104 50 112 6 104Z');piel(g,p,0,10,0,112);placas(g,0,6,150,70,21);g.fillStyle=grad(g,0,10,0,112,[[0,'rgba(255,255,230,.32)'],[.5,'rgba(255,255,255,0)'],[1,'rgba(20,34,26,.38)']]);g.fillRect(0,0,190,130);g.restore();g.strokeStyle='rgba(30,40,24,.55)';g.lineWidth=2;g.stroke(p);
  g.strokeStyle='rgba(40,46,28,.75)';g.lineWidth=3;g.beginPath();g.moveTo(184,66);g.quadraticCurveTo(160,74,134,76);g.stroke();g.fillStyle='rgba(30,36,20,.6)';g.beginPath();g.ellipse(132,46,15,13,0,0,TAU);g.fill();g.fillStyle='#0b0d0c';g.beginPath();g.ellipse(133,46,11,10,0,0,TAU);g.fill();g.fillStyle='rgba(255,255,255,.9)';g.beginPath();g.ellipse(129,42,3.500,2.600,-.4,0,TAU);g.fill()});
/* Estrellita: estrella de mar apoyada en la arena */
const estre=()=>fig('est',360,300,g=>{const P=(e)=>{g.beginPath();for(let i=0;i<=200;i++){const t=i/200*TAU,k=Math.pow(Math.abs(Math.cos(t*2.5)),2.1),r=(44+112*k)*e*(1+.05*Math.sin(t*2+1)),a=t-Math.PI/2+.12*Math.sin(t*1.5);g[i?'lineTo':'moveTo'](180+Math.cos(a)*r,152+Math.sin(a)*r*.80)}g.closePath()};
  g.save();g.translate(0,12);P(1.02);g.fillStyle='rgba(5,20,30,.45)';g.filter='blur(7px)';g.fill();g.restore();g.filter='none';P(1);g.fillStyle=radial(g,180,140,10,160,[[0,'#ff9a63'],[.45,'#e2573a'],[1,'#a32a26']]);g.fill();g.save();P(1);g.clip();
  for(let i=0;i<5;i++){const a=i/5*TAU-Math.PI/2;g.strokeStyle='rgba(255,205,160,.55)';g.lineWidth=9;g.lineCap='round';g.beginPath();g.moveTo(180,150);g.lineTo(180+Math.cos(a)*140,150+Math.sin(a)*112);g.stroke()}
  for(let i=0;i<520;i++){const a=az()*TAU,r=Math.sqrt(az())*158,x=180+Math.cos(a)*r,y=152+Math.sin(a)*r*.8,s=1.4+az()*2.6;g.fillStyle='rgba(90,14,14,.40)';g.beginPath();g.arc(x+1,y+1.400,s,0,TAU);g.fill();g.fillStyle='rgba(255,222,188,.72)';g.beginPath();g.arc(x,y,s*.72,0,TAU);g.fill()}
  g.fillStyle=radial(g,140,80,10,200,[[0,'rgba(255,255,255,.34)'],[1,'rgba(255,255,255,0)']]);g.fillRect(0,0,360,300);g.restore();P(1);g.strokeStyle='rgba(90,14,20,.5)';g.lineWidth=2.500;g.stroke()});
/* Residuos: botella, vaso y lata, con brillo y transparencia */
const res=[
()=>fig('bot',150,360,g=>{const p=new Path2D('M58 30H92V62C94 84 130 96 130 132V318C130 336 120 346 104 346H46C30 346 20 336 20 318V132C20 96 56 84 58 62Z');g.fillStyle=grad(g,20,0,130,0,[[0,'rgba(214,240,250,.72)'],[.22,'rgba(160,214,232,.38)'],[.6,'rgba(190,232,244,.34)'],[1,'rgba(226,246,252,.75)']]);g.fill(p);g.save();g.clip(p);
  g.fillStyle=grad(g,20,0,130,0,[[0,'#0c5b5f'],[.25,'#35b3ae'],[.55,'#1b8d8c'],[1,'#084548']]);g.fillRect(0,166,150,88);g.fillStyle='rgba(255,255,255,.88)';g.fillRect(0,182,150,5);g.fillRect(0,234,150,5);g.fillStyle='rgba(255,255,255,.22)';g.beginPath();g.ellipse(76,210,30,15,-.3,0,TAU);g.fill();
  g.strokeStyle='rgba(255,255,255,.55)';g.lineWidth=2.500;[274,292,310].forEach(y=>{g.beginPath();g.moveTo(18,y);g.quadraticCurveTo(75,y+9,132,y);g.stroke()});g.strokeStyle='rgba(20,80,110,.28)';[278,296,314].forEach(y=>{g.beginPath();g.moveTo(18,y);g.quadraticCurveTo(75,y+9,132,y);g.stroke()});
  g.fillStyle='rgba(255,255,255,.75)';g.beginPath();g.ellipse(40,150,5,46,.02,0,TAU);g.fill();g.fillStyle='rgba(255,255,255,.35)';g.fillRect(112,130,6,190);g.restore();g.strokeStyle='rgba(235,250,255,.85)';g.lineWidth=3;g.stroke(p);
  g.fillStyle=grad(g,54,0,96,0,[[0,'#12508a'],[.4,'#3b8fd0'],[1,'#0b3a66']]);g.beginPath();g.roundRect(53,6,44,28,5);g.fill();g.strokeStyle='rgba(255,255,255,.3)';g.lineWidth=2;for(let x=58;x<96;x+=6){g.beginPath();g.moveTo(x,9);g.lineTo(x,31);g.stroke()}}),
()=>fig('vas',210,360,g=>{g.strokeStyle=grad(g,120,0,140,0,[[0,'#fff'],[1,'#c9d3d8']]);g.lineWidth=11;g.lineCap='round';g.beginPath();g.moveTo(112,96);g.lineTo(132,26);g.lineTo(178,14);g.stroke();g.setLineDash([12,14]);g.strokeStyle='#d8334a';g.lineCap='butt';g.stroke();g.setLineDash([]);
  g.fillStyle=grad(g,22,0,188,0,[[0,'#b9c6cc'],[.3,'#fff'],[1,'#a9b7be']]);g.beginPath();g.roundRect(22,88,166,24,9);g.fill();const p=new Path2D('M32 112H178L156 340C154 348 146 352 138 352H72C64 352 56 348 54 340Z');g.fillStyle=grad(g,34,0,176,0,[[0,'#a9b2b4'],[.24,'#fbfbf7'],[.55,'#e9e9e2'],[1,'#8f9a9d']]);g.fill(p);g.save();g.clip(p);g.fillStyle=grad(g,34,0,176,0,[[0,'#6f2a10'],[.25,'#e0682f'],[.55,'#c9521f'],[1,'#5f210b']]);g.beginPath();g.moveTo(0,176);g.quadraticCurveTo(105,196,210,176);g.lineTo(210,268);g.quadraticCurveTo(105,288,0,268);g.fill();g.fillStyle='rgba(255,255,255,.30)';g.fillRect(66,112,13,240);
  g.fillStyle='rgba(30,40,40,.20)';g.beginPath();g.moveTo(120,300);g.lineTo(168,250);g.lineTo(150,352);g.fill();g.restore()}),
()=>fig('lat',190,330,g=>{const p=new Path2D('M36 30H154L166 54 160 130 150 160 164 196 166 280 150 308H40L24 280 28 200 42 168 30 128 24 54Z');g.fillStyle=grad(g,24,0,166,0,[[0,'#5d6a72'],[.16,'#e6eef2'],[.32,'#9fb0ba'],[.62,'#d9e4e9'],[.84,'#8b9aa3'],[1,'#4c5860']]);g.fill(p);g.save();g.clip(p);g.fillStyle=grad(g,24,0,166,0,[[0,'#0d4a2c'],[.2,'#46b27a'],[.45,'#1d8450'],[.8,'#2f9c66'],[1,'#0a3a22']]);g.fillRect(0,66,190,200);g.fillStyle='rgba(255,255,255,.85)';g.beginPath();g.moveTo(0,120);g.bezierCurveTo(60,88,120,170,190,122);g.lineTo(190,142);g.bezierCurveTo(120,192,60,108,0,142);g.fill();
  g.fillStyle='rgba(0,20,10,.34)';g.beginPath();g.moveTo(24,128);g.lineTo(98,162);g.lineTo(26,200);g.fill();g.beginPath();g.moveTo(166,130);g.lineTo(110,164);g.lineTo(168,196);g.fill();g.fillStyle='rgba(255,255,255,.28)';g.beginPath();g.moveTo(42,168);g.lineTo(100,164);g.lineTo(150,160);g.lineTo(150,168);g.lineTo(98,174);g.fill();g.fillStyle='rgba(255,255,255,.42)';g.fillRect(52,40,9,260);g.restore();g.fillStyle=grad(g,36,0,154,0,[[0,'#7e8c95'],[.4,'#f4f9fb'],[1,'#6d7a82']]);g.beginPath();g.ellipse(95,30,60,13,0,0,TAU);g.fill();g.strokeStyle='rgba(60,75,84,.8)';g.lineWidth=2.500;g.stroke();g.fillStyle='#2b363c';g.beginPath();g.ellipse(80,31,17,5,0,0,TAU);g.fill()})];
/* Delfín */
const delfin=()=>fig('del',760,330,g=>{const c=new Path2D('M744 186C730 176 700 172 676 168 652 128 590 96 508 90 380 82 250 116 150 170 110 192 80 200 58 200 80 214 110 218 150 214 240 236 380 262 500 246 590 236 660 212 690 198 712 198 736 196 744 186Z'),co=new Path2D('M74 206C44 190 22 150 4 130 8 172 14 192 24 208 12 226 6 250 6 284 30 260 58 232 84 212Z'),dor=new Path2D('M400 100C392 66 362 32 322 20 336 56 334 84 320 112Z'),pec=new Path2D('M520 226C500 262 456 296 404 306 416 268 440 236 466 220Z');
  const az2=(p,y0,y1)=>{g.fillStyle=grad(g,0,y0,0,y1,[[0,'#3c5a70'],[1,'#6f90a6']]);g.fill(p);g.strokeStyle='rgba(20,40,56,.35)';g.lineWidth=2;g.stroke(p)};az2(co,130,284);az2(dor,20,112);
  g.save();g.clip(c);g.fillStyle=grad(g,0,84,0,256,[[0,'#2f4a5f'],[.25,'#54758c'],[.5,'#8fabbd'],[.66,'#cddce4'],[1,'#f3f7f8']]);g.fillRect(0,0,760,330);g.fillStyle='rgba(66,92,112,.45)';g.beginPath();g.moveTo(640,176);g.bezierCurveTo(520,190,380,214,150,200);g.bezierCurveTo(320,166,500,150,640,160);g.fill();g.fillStyle=radial(g,460,70,10,260,[[0,'rgba(255,255,255,.55)'],[.5,'rgba(230,245,255,.12)'],[1,'rgba(255,255,255,0)']]);g.fillRect(0,0,760,330);g.fillStyle=grad(g,0,206,0,256,[[0,'rgba(20,50,70,0)'],[1,'rgba(20,50,70,.35)']]);g.fillRect(0,0,760,330);
  g.strokeStyle='rgba(28,48,62,.75)';g.lineWidth=3;g.lineCap='round';g.beginPath();g.moveTo(742,188);g.bezierCurveTo(710,190,676,190,648,180);g.stroke();g.restore();g.strokeStyle='rgba(24,44,60,.4)';g.lineWidth=2;g.stroke(c);az2(pec,220,306);
  g.fillStyle='rgba(30,48,62,.55)';g.beginPath();g.ellipse(630,160,15,10,.1,0,TAU);g.fill();g.fillStyle='#0a0e12';g.beginPath();g.ellipse(631,160,8,7,0,0,TAU);g.fill();g.fillStyle='rgba(255,255,255,.9)';g.beginPath();g.arc(628,157,2.300,0,TAU);g.fill()});

/* Dibuja una figura en franjas para que ondule. lado: el cuerpo gira hacia quien mira (pez); vert: sube y baja (delfín) */
function ondula(g,im,w,t,o){const n=o.n||64,iw=im.width/n,s=w/im.width,h=im.height*s;let x=w/2;for(let i=n-1;i>=0;i--){const u=i/(n-1),k=Math.pow(1-u,1.6),f=Math.sin(t*o.v-(1-u)*o.o),an=k*o.a*Math.cos(t*o.v-(1-u)*o.o),q=o.vert?1:Math.max(.42,Math.cos(an*1.25)),dw=iw*s*q;x-=dw;const y=(o.vert?f*k*o.a*w*.16:f*k*o.a*w*.03);g.drawImage(im,i*iw,0,iw+.8,im.height,x,y-h/2,dw+.7,h);if(!o.vert&&k>.06){}}return x}

/* ---------- Escena ---------- */
function monta(pec){
  if(pec.dataset.agua)return;pec.dataset.agua=1;const c1=lienzo(2,2),c2=lienzo(2,2);c1.className='agua fondo';c2.className='agua';pec.prepend(c2);pec.prepend(c1);const A=agua(c1);if(!A)c1.remove();const g=c2.getContext('2d');pec.classList.add('viva');
  let W=0,H=0,D=1,t0=performance.now(),ant=t0,T=0,turb=pec.classList.contains('turbia')?1:0;const est=new Map(),burb=[],nube=[];
  const mot=Array.from({length:70},()=>({x:az(),y:az(),z:.3+az()*.9,f:az()*TAU})),algas=[[.035,.52,1],[.075,.36,.8],[.115,.24,.7],[.955,.46,1],[.92,.30,.8],[.985,.62,1.1]].map(([x,h,z],i)=>({x,h,z,f:i*1.7}));
  function mide(){const r=pec.clientWidth,h=pec.clientHeight;if(!r||!h)return false;const d=Math.min(devicePixelRatio||1,2);if(r!==W||h!==H||d!==D){W=r;H=h;D=d;c2.width=W*d;c2.height=H*d;const k=Math.min(1,620/W);c1.width=Math.max(2,W*k);c1.height=Math.max(2,H*k)}return true}
  /* posición real del elemento, a mitad de su transición, y velocidad suavizada */
  function lee(e){const s=getComputedStyle(e),x=parseFloat(s.left),y=parseFloat(s.top)+(e.dataset.dy?+e.dataset.dy:0),a=est.get(e)||{x,y,vx:0,vy:0,gi:0,f:az()*TAU,sp:0};return[x,y,a]}
  function mueve(e,dt){const [x,y,a]=lee(e);if(dt>0){a.vx=mez(a.vx,(x-a.x)/dt,Math.min(1,dt*9));a.vy=mez(a.vy,(y-a.y)/dt,Math.min(1,dt*9))}a.x=x;a.y=y;const v=Math.hypot(a.vx,a.vy)/W;a.sp=mez(a.sp,Math.min(1,v*2.600),Math.min(1,dt*5));if(!quieto)a.f+=dt*(1.6+a.sp*13);est.set(e,a);return a}
  const sombra=(x,w,k)=>{g.save();g.fillStyle=radial(g,0,0,0,1,[[0,`rgba(3,22,34,${.42*k})`],[1,'rgba(3,22,34,0)']]);g.translate(x,H*.905);g.scale(w,w*.17);g.beginPath();g.arc(0,0,1,0,TAU);g.fill();g.restore()};
  function dibPez(e,dt){const a=mueve(e,dt),w=e.offsetWidth*1.28,mal=e.classList.contains('mal');a.m=mez(a.m||0,mal?1:0,Math.min(1,dt*2));sombra(a.x,w*.36,.6);g.save();g.translate(a.x,a.y+Math.sin(T*1.1+a.f*.02)*3-w*.06);g.rotate(Math.atan2(a.vy,Math.abs(a.vx)+60)*.5*Math.min(1,a.sp*2)+a.m*.16);if(a.m>.02)g.filter=`saturate(${1-a.m*.62}) brightness(${1-a.m*.18})`;
    ondula(g,pez(),w,a.f,{a:.42+a.sp*.45,v:1,o:3.4});g.filter='none';const p=pectoral(),k=w/640;g.translate(w*.5-w*.262,w*.035);g.rotate(-.18+Math.sin(T*(3+a.sp*7))*.22);g.scale(1,.72+.28*Math.sin(T*(3+a.sp*7)+1));g.drawImage(p,-150*k,-55*k,150*k,130*k);g.restore();if(!quieto&&Math.random()<dt*(a.sp>.2?5:.5))burb.push({x:a.x+w*.46,y:a.y-w*.04,r:1+Math.random()*2.4,v:26+Math.random()*26,f:Math.random()*9})}
  function dibTor(e,dt){const a=mueve(e,dt),w=e.offsetWidth*1.42,k=w/600,mal=e.classList.contains('mal');a.m=mez(a.m||0,mal?1:0,Math.min(1,dt*2));sombra(a.x,w*.44,.9);g.save();g.translate(a.x,a.y+Math.sin(T*.8)*2.5-w*.03);g.rotate(Math.atan2(a.vy,Math.abs(a.vx)+90)*.5*Math.min(1,a.sp*2)+a.m*.10-.03);g.scale(k,k);if(a.m>.02)g.filter=`saturate(${1-a.m*.6}) brightness(${1-a.m*.18})`;
    const f=Math.sin(a.f*.55),b=f*(.30+a.sp*.55),pon=(im,x,y,r,sx,sy,ox,oy,l)=>{g.save();g.translate(x,y);g.rotate(r);g.scale(sx,sy);g.globalAlpha=l||1;g.drawImage(im,-ox,-oy);g.restore()};
    g.save();g.filter=(g.filter==='none'?'':g.filter+' ')+'brightness(.62)';pon(aletaDel(),118,38,.35-b,.86,.70+.2*f,236,30);pon(aletaTra(),-168,48,.1+b*.5,.95,.9,120,28);g.restore();
    pon(cabeT(),150,-14,-.06+Math.sin(T*.6)*.05,1,1,14,66);g.drawImage(capar(),-215,-118);pon(aletaTra(),-150,62,.25-b*.5,1.1,1,120,28);pon(aletaDel(),130,46,-.10+b,1.02,.80-.24*f,236,30);g.restore()}
  function dibEst(e,dt){const a=mueve(e,dt),w=e.offsetWidth*1.55;a.m=mez(a.m||0,e.classList.contains('mal')?1:0,Math.min(1,dt*2));g.save();g.translate(a.x,a.y);g.rotate(Math.sin(T*.5)*.03+a.sp*Math.sin(T*9)*.12);if(a.m>.02)g.filter=`saturate(${1-a.m*.55}) brightness(${1-a.m*.18})`;g.drawImage(estre(),-w/2,-w*.42,w,w*300/360);g.restore()}
  function dibRes(e,dt,i){const a=mueve(e,dt);if(a.y<-H*.08)return;const im=res[+e.dataset.r||0](),h=e.offsetWidth*2.7,w=h*im.width/im.height,cae=Math.min(1,Math.abs(a.vy)/40),gi=parseFloat(e.style.getPropertyValue('--g'))||0;a.c=(a.c||0)+(quieto?0:dt*(.6+cae*1.6));g.save();g.translate(a.x+Math.sin(a.c*1.7+i*2)*(4+cae*9),a.y+Math.sin(a.c+i)*3);g.rotate((gi+Math.sin(a.c*1.3+i)*(6+cae*26))*Math.PI/180);g.drawImage(im,-w/2,-h/2,w,h);g.restore();if(!quieto&&cae>.4&&Math.random()<dt*6)burb.push({x:a.x+(Math.random()-.5)*w,y:a.y-h*.3,r:.8+Math.random()*2.600,v:30+Math.random()*40,f:Math.random()*9});
    if(pec.classList.contains('turbia')&&nube.length<90&&Math.random()<dt*9)nube.push({x:a.x+(Math.random()-.5)*w,y:a.y,vx:(Math.random()-.5)*16,vy:(Math.random()-.35)*12,r:4,v:0})}
  function dibDel(e,dt){const a=mueve(e,dt),w=e.offsetWidth*1.5,s=e.classList.contains('salta');if(!quieto)a.f+=dt*(s?4.5:.6);const c=s&&!quieto?T*1.5:0,x=a.x+(s?Math.sin(c*.8)*W*.07:0),y=a.y+(s?-Math.abs(Math.sin(c))*H*.13+H*.03:Math.sin(T*.8)*4);g.save();g.translate(x,y);g.rotate(s?-Math.cos(c)*Math.sign(Math.sin(c)||1)*.22:.02);ondula(g,delfin(),w,a.f,{a:s?.55:.22,v:1,o:2.6,vert:1,n:170});g.restore();
    if(s)for(let i=0;i<4;i++){const q=((quieto?.5:T*.55)+i/4)%1;g.strokeStyle=`rgba(214,246,255,${.65*(1-q)})`;g.lineWidth=2.500;g.beginPath();g.arc(x+w*.46,y+4,16+q*W*.24,-.55,.55);g.stroke()}else if(!quieto&&Math.random()<dt*2)burb.push({x:x+w*.40,y:y-w*.06,r:1+Math.random()*2.4,v:30+Math.random()*24,f:0})}
  function alga(q){const b=W*q.x,al=H*q.h,n=16;g.save();g.lineJoin='round';for(let k=0;k<3;k++){const des=(k-1)*W*.012,L=al*(1-k*.17),pt=[];for(let i=0;i<=n;i++){const u=i/n;pt.push([b+des+Math.sin(T*.9+q.f+u*3.1+k)*u*u*W*.026+Math.sin(u*9+k)*2,H*.93-L*u])}const an=u=>W*.0125*q.z*Math.sin(Math.PI*Math.min(1,u*.92+.09))*(1+.18*Math.sin(u*26+k));g.beginPath();pt.forEach(([x,y],i)=>g[i?'lineTo':'moveTo'](x-an(i/n),y));for(let i=n;i>=0;i--)g.lineTo(pt[i][0]+an(i/n),pt[i][1]);g.closePath();g.fillStyle=grad(g,0,H*.93,0,H*.93-L,[[0,'#12301f'],[.5,k===1?'#2f6b34':'#24582f'],[1,k===1?'#9bb24a':'#6d9440']]);g.fill();g.strokeStyle='rgba(214,232,150,.35)';g.lineWidth=1.2;g.beginPath();pt.forEach(([x,y],i)=>g[i?'lineTo':'moveTo'](x,y));g.stroke()}g.restore()}
  /* Cornisa de roca: explica por qué la basura no cae en esa zona */
  function roca(){const x0=W*.765;g.save();const p=new Path2D(`M${W+4} -4H${x0}C${x0+W*.01} ${H*.045} ${x0+W*.035} ${H*.05} ${x0+W*.05} ${H*.075}C${x0+W*.08} ${H*.118} ${x0+W*.12} ${H*.09} ${x0+W*.15} ${H*.125}C${x0+W*.18} ${H*.155} ${x0+W*.21} ${H*.13} ${W+4} ${H*.175}Z`);g.shadowColor='rgba(2,20,32,.65)';g.shadowBlur=18;g.shadowOffsetY=9;g.fillStyle=grad(g,0,0,0,H*.17,[[0,'#6f7f7c'],[.55,'#3e5257'],[1,'#1d333c']]);g.fill(p);g.shadowColor='transparent';g.clip(p);
    if(!roca.m)roca.m=Array.from({length:46},()=>[az(),az(),az(),az()]).sort((a,b)=>a[1]-b[1]);
    roca.m.forEach(([a,b,r,c])=>{const x=x0+a*W*.25,y=b*H*.16,q=W*(.012+r*.028);g.fillStyle=radial(g,x-q*.3,y-q*.45,0,q,[[0,`rgba(${mez(150,196,c)|0},${mez(170,196,c)|0},${mez(160,176,c)|0},.55)`],[.55,'rgba(70,92,96,.42)'],[1,'rgba(14,34,44,.05)']]);g.beginPath();g.ellipse(x,y,q,q*(.55+c*.3),c-.5,0,TAU);g.fill();g.strokeStyle='rgba(6,24,34,.35)';g.lineWidth=1.2;g.beginPath();g.ellipse(x,y+1,q*.96,q*(.52+c*.3),c-.5,.2,2.700);g.stroke()});
    g.fillStyle=grad(g,0,H*.03,0,H*.17,[[0,'rgba(6,30,44,0)'],[1,'rgba(6,30,44,.60)']]);g.fillRect(x0,0,W-x0,H*.2);g.restore()}
  /* Respaldo para equipos sin WebGL: arena, relieve y haces de luz pintados en 2D */
  function fondo2D(){if(!fondo2D.c||fondo2D.w!==W||fondo2D.h!==H){const c=fondo2D.c=lienzo(W,H),q=c.getContext('2d');fondo2D.w=W;fondo2D.h=H;q.fillStyle=grad(q,0,0,0,H,[[0,'#62bfdd'],[.35,'#1b7fb0'],[.72,'#0a4a72'],[1,'#052c47']]);q.fillRect(0,0,W,H);q.fillStyle='rgba(6,52,82,.75)';q.beginPath();q.moveTo(0,H*.8);for(let i=0;i<=40;i++)q.lineTo(W*i/40,H*(.755-.035*Math.sin(i*.42)-.02*Math.sin(i*1.1+2)));q.lineTo(W,H);q.lineTo(0,H);q.fill();
      const p=new Path2D();p.moveTo(0,H*.80);for(let i=0;i<=40;i++)p.lineTo(W*i/40,H*(.80-.012*Math.sin(i*.35)));p.lineTo(W,H);p.lineTo(0,H);q.fillStyle=grad(q,0,H*.79,0,H,[[0,'#3f7f8f'],[.3,'#8fa391'],[1,'#c0b083']]);q.fill(p);q.save();q.clip(p);for(let k=0;k<13;k++){const y=H*(.805+.2*Math.pow(k/12,1.6));q.strokeStyle=`rgba(${k%2?'255,248,214,.22':'60,62,44,.20'})`;q.lineWidth=1+k*.42;q.beginPath();for(let i=0;i<=50;i++)q[i?'lineTo':'moveTo'](W*i/50,y+Math.sin(i*(.75-k*.03)+k*2.1)*(1+k*.38));q.stroke()}q.restore()}
    g.drawImage(fondo2D.c,0,0,W,H);for(let i=0;i<6;i++){const x=W*(.05+i*.17+.03*Math.sin(T*.25+i)),a=(.10+.07*Math.sin(T*.7+i*2))*(1-turb*.8);g.fillStyle=grad(g,0,0,0,H*.85,[[0,`rgba(225,250,255,${a*1.7})`],[1,'rgba(225,250,255,0)']]);g.beginPath();g.moveTo(x,0);g.lineTo(x+W*.05,0);g.lineTo(x+W*.21,H*.85);g.lineTo(x+W*.09,H*.85);g.fill()}
    if(turb>.01){g.fillStyle=grad(g,0,0,0,H,[[0,`rgba(92,92,56,${.55*turb})`],[1,`rgba(44,46,26,${.72*turb})`]]);g.fillRect(0,0,W,H)}}
  function cuadro(ahora){if(!pec.isConnected){if(A)A.fin();return}requestAnimationFrame(cuadro);if(document.hidden||!mide()){ant=ahora;return}const dt=Math.max(0,Math.min(.05,(ahora-ant)/1000));if(dt<.012&&W>500&&ant!==t0)return;ant=ahora;if(!quieto)T+=dt;const m=pec.classList.contains('turbia');turb+=((m?1:0)-turb)*Math.min(1,dt*(m?.9:2.5));if(quieto)turb=m?1:0;
    if(A)A.pinta(T+20,turb*.80);g.setTransform(D,0,0,D,0,0);g.clearRect(0,0,W,H);if(!A)fondo2D();
    mot.forEach(q=>{if(!quieto){q.x=(q.x+dt*.006*q.z+1)%1;q.y=(q.y+dt*.004*Math.sin(T*.3+q.f)+1)%1}g.fillStyle=`rgba(214,240,248,${.16+.22*q.z*(.5+.5*Math.sin(T+q.f))})`;g.beginPath();g.arc(q.x*W,q.y*H,q.z*1.250,0,TAU);g.fill()});
    algas.forEach(alga);if(pec.querySelector('.zona'))roca();const v=s=>pec.querySelectorAll(s);v('.est').forEach(e=>dibEst(e,dt));v('.tor').forEach(e=>dibTor(e,dt));v('.pez').forEach(e=>dibPez(e,dt));v('.del').forEach(e=>dibDel(e,dt));v('.bot').forEach((e,i)=>dibRes(e,dt,i));
    /* la luz del agua también cae sobre los animales */
    g.save();g.globalCompositeOperation='source-atop';g.fillStyle=grad(g,0,0,0,H,[[0,'rgba(190,240,255,.10)'],[.6,'rgba(12,84,128,.16)'],[1,'rgba(6,52,86,.30)']]);g.fillRect(0,0,W,H);for(let i=0;i<7;i++){const x=((i/7+T*.018+Math.sin(T*.3+i)*.03)%1.1)*W;g.fillStyle=grad(g,x-22,0,x+22,0,[[0,'rgba(235,255,255,0)'],[.5,`rgba(235,255,255,${.15*(1-turb*.8)})`],[1,'rgba(235,255,255,0)']]);g.beginPath();g.moveTo(x-22,0);g.lineTo(x+22,0);g.lineTo(x+22+H*.2,H);g.lineTo(x-22+H*.2,H);g.fill()}if(A&&turb>.01){g.fillStyle=`rgba(92,90,52,${.36*turb})`;g.fillRect(0,0,W,H)}g.restore();
    for(let i=nube.length-1;i>=0;i--){const q=nube[i];q.v+=dt;q.x+=q.vx*dt;q.y+=q.vy*dt;q.r+=dt*9;const o=Math.max(0,Math.min(q.v*2,1)-q.v/7);if(q.v>7){nube.splice(i,1);continue}g.fillStyle=radial(g,q.x,q.y,0,q.r,[[0,`rgba(74,70,38,${.40*o})`],[1,'rgba(74,70,38,0)']]);g.beginPath();g.arc(q.x,q.y,q.r,0,TAU);g.fill()}
    for(let i=burb.length-1;i>=0;i--){const q=burb[i];q.y-=q.v*dt;q.x+=Math.sin(T*5+q.f)*.35;q.r+=dt*.35;if(q.y<4){burb.splice(i,1);continue}g.strokeStyle='rgba(230,250,255,.75)';g.lineWidth=.9;g.fillStyle='rgba(200,238,250,.20)';g.beginPath();g.arc(q.x,q.y,q.r,0,TAU);g.fill();g.stroke();g.fillStyle='rgba(255,255,255,.9)';g.beginPath();g.arc(q.x-q.r*.35,q.y-q.r*.35,q.r*.25,0,TAU);g.fill()}
  }
  requestAnimationFrame(cuadro)}
return monta})();
/* Fábrica de Coding 3: nave industrial, banda, cámara de inspección con láser y productos con volumen, pintados en un lienzo.
   Igual que agua.js: la actividad mueve elementos con CSS y aquí solo se lee dónde están. */
window.TT_NAVE=(function(){
const quieto=matchMedia('(prefers-reduced-motion:reduce)').matches,TAU=Math.PI*2,mez=(a,b,k)=>a+(b-a)*k,sua=k=>k*k*(3-2*k),az=(()=>{let s=11;return()=>(s=(s*16807)%2147483647)/2147483647})();
const lienzo=(w,h)=>{const c=document.createElement('canvas');c.width=Math.max(1,w|0);c.height=Math.max(1,h|0);return c};
const L=(g,x0,y0,x1,y1,p)=>{const d=g.createLinearGradient(x0,y0,x1,y1);p.forEach(([o,c])=>d.addColorStop(o,c));return d},Ra=(g,x,y,r0,r1,p)=>{const d=g.createRadialGradient(x,y,r0,x,y,r1);p.forEach(([o,c])=>d.addColorStop(o,c));return d};
const memo={},fig=(k,w,h,f)=>memo[k]||(memo[k]=(()=>{const c=lienzo(w,h);f(c.getContext('2d'));return c})()),P=d=>new Path2D(d),pon=(g,p,f,s,w)=>{if(f){g.fillStyle=f;g.fill(p)}if(s){g.strokeStyle=s;g.lineWidth=w||2;g.stroke(p)}},rr=(g,x,y,w,h,r)=>{g.beginPath();g.roundRect(x,y,w,h,r)};
/* ---------- Productos (lienzo de 240 × 300; asa: alto y ancho visibles para apoyarlos) ---------- */
const PR={
bombilla:{w:150,h:252,d:()=>fig('bom',240,300,g=>{const v=P('M120 24C176 24 202 66 200 106 198 146 166 166 158 204H82C74 166 42 146 40 106 38 66 64 24 120 24Z');g.fillStyle=Ra(g,120,104,10,96,[[0,'rgba(255,236,170,.95)'],[.45,'rgba(255,196,84,.50)'],[1,'rgba(255,255,255,.16)']]);g.fill(v);g.save();g.clip(v);g.strokeStyle='#8a5a1c';g.lineWidth=3;g.beginPath();g.moveTo(104,204);g.lineTo(94,112);g.moveTo(136,204);g.lineTo(146,112);g.stroke();g.shadowColor='#ffb21e';g.shadowBlur=22;g.strokeStyle='#fff6d8';g.lineWidth=5;g.beginPath();g.moveTo(94,112);for(let i=0;i<=26;i++)g.lineTo(94+i*2,112+(i%2?-9:9));g.stroke();g.shadowBlur=0;
  g.fillStyle='rgba(255,255,255,.72)';g.beginPath();g.ellipse(76,84,10,34,.42,0,TAU);g.fill();g.fillStyle='rgba(255,255,255,.28)';g.beginPath();g.ellipse(172,120,6,36,-.34,0,TAU);g.fill();g.restore();g.strokeStyle='rgba(255,244,214,.75)';g.lineWidth=3;g.stroke(v);
  g.fillStyle=L(g,80,0,160,0,[[0,'#56646d'],[.25,'#eef4f7'],[.5,'#9fb0ba'],[.8,'#dfe8ec'],[1,'#4c5860']]);rr(g,82,202,76,50,8);g.fill();g.strokeStyle='rgba(40,54,62,.55)';g.lineWidth=3;[214,226,238].forEach(y=>{g.beginPath();g.moveTo(82,y);g.quadraticCurveTo(120,y+9,158,y+1);g.stroke()});g.fillStyle='#2a343a';rr(g,100,251,40,14,6);g.fill();g.fillStyle='#b98a3a';rr(g,110,263,20,8,4);g.fill()})},
licuadora:{w:168,h:262,d:()=>fig('lic',240,300,g=>{g.fillStyle=L(g,72,0,164,0,[[0,'#14181b'],[.3,'#4d575d'],[1,'#101416']]);rr(g,76,18,86,20,7);g.fill();rr(g,102,8,34,14,5);g.fill();const j=P('M64 38H174L158 178H80Z');g.fillStyle=L(g,64,0,174,0,[[0,'rgba(214,240,248,.62)'],[.2,'rgba(240,252,255,.30)'],[.7,'rgba(180,220,232,.28)'],[1,'rgba(224,246,252,.66)']]);g.fill(j);g.save();g.clip(j);g.fillStyle=L(g,70,0,168,0,[[0,'#3c8a2c'],[.35,'#a6dc62'],[.7,'#6fb63f'],[1,'#2f6e22']]);g.beginPath();g.moveTo(50,96);g.bezierCurveTo(90,84,130,108,190,92);g.lineTo(190,190);g.lineTo(50,190);g.fill();g.fillStyle='rgba(236,255,200,.7)';g.beginPath();g.moveTo(50,96);g.bezierCurveTo(90,84,130,108,190,92);g.lineTo(190,98);g.bezierCurveTo(130,114,90,90,50,102);g.fill();for(let i=0;i<22;i++){g.fillStyle='rgba(255,255,255,.35)';g.beginPath();g.arc(80+az()*76,106+az()*66,1+az()*2.600,0,TAU);g.fill()}
  g.strokeStyle='rgba(20,60,70,.55)';g.lineWidth=2;for(let i=0;i<6;i++){g.beginPath();g.moveTo(142,60+i*18);g.lineTo(154,60+i*18);g.stroke()}g.fillStyle='rgba(255,255,255,.62)';g.beginPath();g.moveTo(76,46);g.lineTo(88,46);g.lineTo(96,168);g.lineTo(88,168);g.fill();g.restore();pon(g,j,null,'rgba(232,248,252,.9)',3);g.strokeStyle=L(g,170,0,214,0,[[0,'#2c3a42'],[.5,'#8fa2ad'],[1,'#26323a']]);g.lineWidth=13;g.lineJoin='round';g.beginPath();g.moveTo(172,60);g.lineTo(204,66);g.lineTo(198,136);g.lineTo(164,142);g.stroke();
  g.fillStyle=L(g,74,0,166,0,[[0,'#3a454c'],[.4,'#a9b8c0'],[1,'#323c42']]);rr(g,78,176,84,14,4);g.fill();const b=P('M78 190H162L180 262C181 268 176 272 170 272H70C64 272 59 268 60 262Z');g.fillStyle=L(g,60,0,180,0,[[0,'#6f0d1c'],[.24,'#f0475a'],[.42,'#d5283d'],[.8,'#a5152a'],[1,'#5c0a16']]);g.fill(b);g.fillStyle='rgba(255,255,255,.35)';g.beginPath();g.moveTo(90,194);g.lineTo(100,194);g.lineTo(90,266);g.lineTo(76,266);g.fill();g.fillStyle=Ra(g,116,228,2,20,[[0,'#fff'],[.4,'#c3d0d7'],[1,'#5c6b74']]);g.beginPath();g.arc(120,232,18,0,TAU);g.fill();g.strokeStyle='#28343b';g.lineWidth=4;g.beginPath();g.moveTo(120,232);g.lineTo(130,220);g.stroke();g.fillStyle='#8dffb0';g.beginPath();g.arc(152,238,4,0,TAU);g.fill()})},
peine:{w:84,h:268,d:()=>fig('pei',240,300,g=>{const c=P('M84 24C84 14 96 10 104 16 114 24 116 40 116 60V262C116 278 84 278 84 262Z');for(let i=0;i<44;i++){const y=34+i*5.300;g.fillStyle=L(g,112,0,164,0,[[0,'#6a3cc0'],[.6,'#a98af0'],[1,'#d9caff']]);g.beginPath();g.moveTo(112,y);g.lineTo(162,y+1);g.lineTo(162,y+2);g.lineTo(112,y+3.300);g.fill()}g.fillStyle=L(g,84,0,116,0,[[0,'#3c1f86'],[.3,'#a584f2'],[.55,'#7a50d6'],[1,'#44248f']]);g.fill(c);g.fillStyle='rgba(255,255,255,.55)';rr(g,90,34,5,220,3);g.fill();pon(g,c,null,'rgba(228,214,255,.5)',2)})},
cepillo:{w:96,h:268,d:()=>fig('cep',240,300,g=>{const m=P('M108 168H132L138 252C140 282 100 282 102 252Z');g.fillStyle=L(g,100,0,140,0,[[0,'#0a4d4f'],[.3,'#5fd0c8'],[.55,'#1f9a97'],[1,'#083c3e']]);g.fill(m);g.fillStyle='rgba(255,255,255,.4)';rr(g,110,176,5,80,3);g.fill();g.fillStyle='#0a2f33';g.beginPath();g.arc(120,262,5,0,TAU);g.fill();for(let i=0;i<360;i++){const y=22+az()*132,s=az()<.5?-1:1,l=30+az()*17,a=(az()-.5)*8;g.strokeStyle=['#1c1a1d','#37313a','#534b57','#0e0d10'][az()*4|0];g.lineWidth=2;g.beginPath();g.moveTo(120+s*10,y);g.lineTo(120+s*l,y+a);g.stroke();if(i%4===0){g.fillStyle='#d8cfe0';g.beginPath();g.arc(120+s*l,y+a,1.700,0,TAU);g.fill()}}g.fillStyle=L(g,96,0,144,0,[[0,'#26313a'],[.35,'#b7c4cc'],[.6,'#7e8d96'],[1,'#1e282f']]);rr(g,101,14,38,148,16);g.fill();for(let y=26;y<152;y+=12)for(let x=108;x<136;x+=9){g.fillStyle='rgba(14,20,26,.65)';g.beginPath();g.arc(x,y,2.400,0,TAU);g.fill()}g.fillStyle=L(g,104,0,136,0,[[0,'#55636c'],[.4,'#eef3f6'],[1,'#4c5960']]);rr(g,104,158,32,14,4);g.fill()})},
martillo:{w:190,h:266,d:()=>fig('mar',240,300,g=>{const m=P('M108 84H134L140 262C140 280 104 280 104 262Z');g.fillStyle=L(g,102,0,142,0,[[0,'#6b3a10'],[.3,'#e0a45a'],[.6,'#b87430'],[1,'#5a2e0a']]);g.fill(m);g.save();g.clip(m);g.strokeStyle='rgba(80,38,6,.35)';g.lineWidth=1.600;for(let i=0;i<7;i++){g.beginPath();g.moveTo(108+i*4,80);g.bezierCurveTo(104+i*5,150,112+i*4,200,106+i*5,280);g.stroke()}g.fillStyle='#1d2a33';g.fillRect(90,196,60,90);g.fillStyle='rgba(255,255,255,.22)';for(let y=204;y<274;y+=9)g.fillRect(90,y,60,3);g.restore();const c=P('M40 40H150C182 40 204 56 210 82 192 74 176 76 158 86H92L88 78H40C34 78 30 74 30 68V50C30 44 34 40 40 40Z');g.fillStyle=L(g,0,38,0,90,[[0,'#f4f8fa'],[.3,'#a9b7c0'],[.6,'#64747e'],[1,'#35434c']]);g.fill(c);g.fillStyle='rgba(255,255,255,.6)';rr(g,38,46,104,5,3);g.fill();g.fillStyle=L(g,26,0,46,0,[[0,'#dfe7eb'],[1,'#5d6c75']]);rr(g,24,34,20,50,5);g.fill();pon(g,c,null,'rgba(20,30,38,.45)',2)})},
destornillador:{w:64,h:268,d:()=>fig('des',240,300,g=>{g.fillStyle=L(g,112,0,128,0,[[0,'#4d5a62'],[.4,'#f2f6f8'],[1,'#46535b']]);g.fillRect(113,130,14,120);g.beginPath();g.moveTo(111,248);g.lineTo(129,248);g.lineTo(124,276);g.lineTo(116,276);g.fill();const m=P('M96 34C96 18 144 18 144 34L148 112C148 130 134 138 128 138H112C106 138 92 130 92 112Z');g.fillStyle=L(g,92,0,148,0,[[0,'#8a5200'],[.28,'#ffd766'],[.5,'#fab728'],[1,'#7a4600']]);g.fill(m);g.save();g.clip(m);g.fillStyle='rgba(60,30,0,.4)';[104,117,130].forEach(x=>{rr(g,x,34,6,84,3);g.fill()});g.fillStyle='rgba(255,255,255,.6)';rr(g,99,34,4,80,2);g.fill();g.restore()})}};
/* ---------- Nave: se pinta una vez por tamaño ---------- */
function nave(W,H,tipo){const c=lienzo(W*2,H*2),g=c.getContext('2d');g.scale(2,2);const p=H*(tipo==='taller'?.74:.60);g.fillStyle=L(g,0,0,0,p,[[0,'#081f31'],[.5,'#0f3f61'],[1,'#1a5b84']]);g.fillRect(0,0,W,p);
  /* ventanales */
  for(let i=0;i<4;i++){const x=W*(.03+i*.25),w=W*.17,y=H*.05,h=p*.62;g.fillStyle=L(g,0,y,0,y+h,[[0,'#d6f1fb'],[.6,'#79bfe0'],[1,'#3b83ad']]);g.globalAlpha=.62;g.fillRect(x,y,w,h);g.globalAlpha=1;g.strokeStyle='#0a2a40';g.lineWidth=3;g.strokeRect(x,y,w,h);g.lineWidth=1.600;for(let a=1;a<4;a++){g.beginPath();g.moveTo(x+w*a/4,y);g.lineTo(x+w*a/4,y+h);g.stroke()}for(let a=1;a<3;a++){g.beginPath();g.moveTo(x,y+h*a/3);g.lineTo(x+w,y+h*a/3);g.stroke()}}
  /* estantes al fondo */
  for(let i=0;i<3;i++){const x=W*(.0+i*.36),w=W*.27,y=p*.52,h=p*.48;g.fillStyle='rgba(8,32,50,.88)';g.fillRect(x,y,3,h);g.fillRect(x+w,y,3,h);[0,.5].forEach(k=>{const yy=y+h*(k+.40);let xx=x+6;while(xx<x+w-16){const a=10+az()*15,b=9+az()*h*.24;g.fillStyle=['#2b6a90','#3b7da3','#8b6a42','#6e5335','#245a7c'][az()*5|0];g.fillRect(xx,yy-b,a,b);g.fillStyle='rgba(255,255,255,.12)';g.fillRect(xx,yy-b,a,2);xx+=a+3+az()*7}g.fillStyle='#0a2c44';g.fillRect(x,yy,w+3,4)})}
  /* vigas */
  g.fillStyle='#071a29';g.fillRect(0,0,W,H*.028);for(let x=-10;x<W;x+=26){g.strokeStyle='#071a29';g.lineWidth=2.200;g.beginPath();g.moveTo(x,H*.028);g.lineTo(x+13,H*.062);g.lineTo(x+26,H*.028);g.stroke()}g.fillRect(0,H*.060,W,2.600);
  g.fillStyle=L(g,0,0,0,p,[[0,'rgba(8,34,54,.15)'],[1,'rgba(12,52,80,.62)']]);g.fillRect(0,0,W,p);
  if(tipo==='taller'){g.fillStyle=L(g,0,p,0,H,[[0,'#d9a566'],[.12,'#b67b3c'],[.13,'#7d4f22'],[1,'#4c2e12']]);g.fillRect(0,p,W,H-p);g.fillStyle='rgba(255,240,210,.55)';g.fillRect(0,p,W,1.500);for(let i=0;i<26;i++){g.strokeStyle='rgba(70,36,8,.25)';g.lineWidth=1;const y=p+3+az()*(H-p)*.10,x=az()*W;g.beginPath();g.moveTo(x,y);g.lineTo(x+W*.2,y+az()*2);g.stroke()}}
  else{g.fillStyle=L(g,0,p,0,H,[[0,'#0f3a57'],[.4,'#0b2c44'],[1,'#061b2b']]);g.fillRect(0,p,W,H-p);for(let i=0;i<4;i++){const x=W*(.03+i*.25);g.fillStyle=L(g,0,p,0,H,[[0,'rgba(150,215,240,.26)'],[1,'rgba(150,215,240,0)']]);g.beginPath();g.moveTo(x,p);g.lineTo(x+W*.17,p);g.lineTo(x+W*.20,H);g.lineTo(x-W*.03,H);g.fill()}g.strokeStyle='rgba(160,210,232,.10)';g.lineWidth=1;for(let i=-6;i<=6;i++){g.beginPath();g.moveTo(W/2+i*W*.09,p);g.lineTo(W/2+i*W*.2,H);g.stroke()}}
  return c}
function monta(fab){
  if(fab.dataset.nave)return;fab.dataset.nave=1;const c=lienzo(2,2);c.className='nave';fab.prepend(c);const g=c.getContext('2d');fab.classList.add('viva');const taller=fab.classList.contains('taller');
  let W=0,H=0,D=1,T=0,ant=performance.now(),nace=ant,fondo=null,giro=0;const est=new Map(),chis=[],mot=Array.from({length:36},()=>[az(),az(),.4+az(),az()*TAU]);
  function mide(){const w=fab.clientWidth,h=fab.clientHeight;if(!w||!h)return false;const d=Math.min(devicePixelRatio||1,2);if(w!==W||h!==H||d!==D){W=w;H=h;D=d;c.width=W*d;c.height=H*d;fondo=nave(W,H,taller?'taller':'')}return true}
  const caja=e=>{const f=fab.getBoundingClientRect(),r=e.getBoundingClientRect(),k=W/(f.width||1);return{x:(r.left+r.width/2-f.left)*k,y:(r.top+r.height/2-f.top)*k,w:r.width*k,h:r.height*k,l:(r.left-f.left)*k,t:(r.top-f.top)*k}};
  /* contenedor abierto: fondo, costados, piso y luz de color */
  function bahia(e,az1){const b=caja(e),x=b.l,y=b.t,w=b.w,h=b.h,m=Math.min(16,w*.06),q=h*.20,co=az1?['#1b7fc4','#0d5a91','#083f69','120,205,255']:['#7a868e','#4d5a63','#313c44','255,190,120'];g.save();g.shadowColor='rgba(0,8,16,.7)';g.shadowBlur=16;g.shadowOffsetY=8;g.fillStyle=co[2];rr(g,x,y,w,h,9);g.fill();g.restore();g.save();rr(g,x,y,w,h,9);g.clip();g.fillStyle=L(g,0,y,0,y+h,[[0,co[2]],[1,co[1]]]);g.fillRect(x+m,y,w-2*m,h-q);
    if(!az1){g.strokeStyle='rgba(190,205,214,.28)';g.lineWidth=1.200;for(let i=-10;i<40;i++){g.beginPath();g.moveTo(x+m+i*12,y);g.lineTo(x+m+i*12+h*.8,y+h*.8);g.moveTo(x+m+i*12+h*.8,y);g.lineTo(x+m+i*12,y+h*.8);g.stroke()}}
    g.fillStyle=L(g,x,0,x+m,0,[[0,co[0]],[1,co[2]]]);g.beginPath();g.moveTo(x,y);g.lineTo(x+m,y);g.lineTo(x+m,y+h-q);g.lineTo(x,y+h);g.fill();g.fillStyle=L(g,x+w-m,0,x+w,0,[[0,co[2]],[1,co[0]]]);g.beginPath();g.moveTo(x+w,y);g.lineTo(x+w-m,y);g.lineTo(x+w-m,y+h-q);g.lineTo(x+w,y+h);g.fill();
    g.fillStyle=L(g,0,y+h-q,0,y+h,[[0,co[1]],[1,co[0]]]);g.beginPath();g.moveTo(x+m,y+h-q);g.lineTo(x+w-m,y+h-q);g.lineTo(x+w,y+h);g.lineTo(x,y+h);g.fill();g.fillStyle=Ra(g,x+w/2,y+18,4,w*.55,[[0,`rgba(${co[3]},.40)`],[1,`rgba(${co[3]},0)`]]);g.fillRect(x,y,w,h);g.restore();g.strokeStyle=az1?'#6cc4f7':'#a9b6bd';g.lineWidth=2;rr(g,x+1,y+1,w-2,h-2,8);g.stroke();
    if(fab.classList.contains('seis')){g.fillStyle=L(g,0,y+h*.50,0,y+h*.56,[[0,'#d5e2e9'],[.3,az1?'#2c8fd3':'#8b99a2'],[1,az1?'#0a4a78':'#3a474f']]);g.fillRect(x+m*.5,y+h*.50,w-m,h*.045)}
    if(e.classList.contains('camion')){[[x+7,'#ff5548'],[x+w-13,'#ff5548']].forEach(([a,k])=>{g.fillStyle=k;g.shadowColor=k;g.shadowBlur=10;rr(g,a,y+h-26,6,15,3);g.fill();g.shadowBlur=0});g.fillStyle='#0a1117';g.beginPath();g.arc(x+w*.16,y+h+3,H*.035,Math.PI,0);g.arc(x+w*.84,y+h+3,H*.035,Math.PI,0);g.fill()}}
  function banda(){const y=H*.405,a=H*.05,h=H*.115;g.fillStyle='rgba(0,10,18,.45)';g.beginPath();g.ellipse(W/2,y+a+h+4,W*.55,H*.03,0,0,TAU);g.fill();g.fillStyle=L(g,0,y,0,y+a,[[0,'#39454d'],[1,'#171e23']]);g.fillRect(0,y,W,a);const s=W*.05,o=(giro*s)%s;for(let i=-2;i<24;i++){const x=i*s+o;g.strokeStyle='rgba(255,255,255,.10)';g.lineWidth=1.500;g.beginPath();g.moveTo(W/2+(x-W/2)*.94,y);g.lineTo(x,y+a);g.stroke()}g.fillStyle='rgba(190,230,248,.22)';g.fillRect(0,y,W,1.600);
    g.fillStyle=L(g,0,y+a,0,y+a+h,[[0,'#dbe5ea'],[.10,'#8b9ba5'],[.16,'#50616c'],[.8,'#33424c'],[1,'#1b272f']]);g.fillRect(0,y+a,W,h);for(let i=0;i<18;i++){const x=(i+.5)*W/18,r=h*.17,yy=y+a+h*.80;g.fillStyle=Ra(g,x-r*.3,yy-r*.3,1,r,[[0,'#f3f7f9'],[.5,'#8a99a2'],[1,'#26323a']]);g.beginPath();g.arc(x,yy,r,0,TAU);g.fill();g.strokeStyle='#1b252b';g.lineWidth=1.500;g.beginPath();g.moveTo(x,yy);g.lineTo(x+Math.cos(giro*3)*r*.8,yy+Math.sin(giro*3)*r*.8);g.stroke()}
    for(let x=0;x<W;x+=18){g.fillStyle='#fab728';g.beginPath();g.moveTo(x,y+a+h-1);g.lineTo(x+9,y+a+h-1);g.lineTo(x+14,y+a+h+4);g.lineTo(x+5,y+a+h+4);g.fill()}return y+a*.62}
  function producto(e,ahora,yb,dt){const s=e.firstElementChild;if(!s||s.tagName!=='svg')return;const q=caja(s),en=e.classList.contains('en'),k=parseFloat(getComputedStyle(e).getPropertyValue('--k'))||1,ro=(parseFloat(getComputedStyle(e).getPropertyValue('--r'))||0)*Math.PI/180,pr=PR[e.dataset.p];let a=est.get(e);const cl=e.style.left+e.style.top;
    if(!a){a={cl,t0:-9e9,n:0,m:0};est.set(e,a)}else if(a.cl!==cl){a.cl=cl;a.t0=ahora;a.cae=1}const p=Math.min(1,(ahora-a.t0)/430),seis=fab.classList.contains('seis')&&en,lado=(seis?Math.min(W*.115,H*.158):s.clientWidth*(W>620?1.50:1.34))*k,esc=lado/268,de=Math.abs(Math.sin(ro))>.7,alto=(de?pr.w:pr.h)*esc,entra=en||quieto?0:(1-sua(Math.min(1,(ahora-nace)/620)))*W*.9;
    let base=en?(seis?q.y+H*.075:q.y+s.clientHeight*.52):yb;if(p<1&&a.cae){base=en?mez(yb,base,sua(p)):base;base-=Math.sin(p*Math.PI)*H*.10}else if(a.cae===1){a.cae=2;for(let i=0;i<7&&!quieto;i++)chis.push({x:q.x+(Math.random()-.5)*alto*.6,y:base,vx:(Math.random()-.5)*70,vy:-20-Math.random()*40,v:.45})}
    const x=q.x-entra,y=base-alto/2;a.m=mez(a.m,e.classList.contains('mal')?1:0,Math.min(1,dt*6));g.fillStyle=Ra(g,x,base,1,alto*.5,[[0,'rgba(0,6,12,.60)'],[1,'rgba(0,6,12,0)']]);g.save();g.translate(x,base);g.scale(1,.18);g.translate(-x,-base);g.fillRect(x-alto,base-alto,alto*2,alto*2);g.restore();
    if(a.m>.02){const z=.55+.45*Math.sin(T*5);g.fillStyle=Ra(g,x,y,2,alto*.85,[[0,`rgba(255,70,50,${.55*a.m*z})`],[1,'rgba(255,70,50,0)']]);g.fillRect(x-alto,y-alto,alto*2,alto*2)}
    g.save();g.translate(x,y);g.rotate(ro+(p<1&&a.cae?Math.sin(p*Math.PI)*.18:0));g.scale(esc,esc);g.drawImage(pr.d(),-120,-150+(pr.h<260?4:0));g.restore();if(seis&&a.m>.05){g.strokeStyle=`rgba(255,106,85,${a.m})`;g.lineWidth=3;g.shadowColor='#ff5040';g.shadowBlur=12;const an=(de?pr.h:pr.w)*esc;rr(g,x-an/2-7,y-alto/2-7,an+14,alto+14,9);g.stroke();g.shadowBlur=0}const la=e.querySelector('small');if(la){la.style.opacity=p<1&&a.cae?0:1;la.style.transform=en?'':`translateY(${yb+H*.03-e.offsetTop-la.offsetTop}px)`}return{x,y,alto}}
  function camara(e,obj){const q=caja(e),x=q.x,s=Math.max(26,Math.min(44,W*.082)),y=H*.028+s*.12,on=e.classList.contains('escanea');g.fillStyle=L(g,0,H*.03,0,H*.055,[[0,'#eef4f7'],[1,'#5c6d78']]);g.fillRect(0,H*.034,W,H*.020);
    const yl=y+s*1.02,yf=H*.44,an=on?s*.95:s*.8;g.save();g.globalCompositeOperation='lighter';g.fillStyle=L(g,0,yl,0,yf,on?[[0,'rgba(255,90,70,.55)'],[1,'rgba(255,60,50,.10)']]:[[0,'rgba(170,228,255,.34)'],[1,'rgba(170,228,255,.03)']]);g.beginPath();g.moveTo(x-s*.12,yl);g.lineTo(x+s*.12,yl);g.lineTo(x+an,yf);g.lineTo(x-an,yf);g.fill();if(on){const k=.5+.5*Math.sin(T*7),yy=mez(yl+s*.5,yf,k),w=an*mez(.42,1,k);g.shadowColor='#ff4030';g.shadowBlur=14;g.strokeStyle='#ffd9d2';g.lineWidth=2.400;g.beginPath();g.moveTo(x-w,yy);g.lineTo(x+w,yy);g.stroke()}g.restore();
    g.fillStyle='#26343d';g.fillRect(x-s*.13,H*.05,s*.26,s*.3);g.fillStyle=L(g,x-s*.5,0,x+s*.5,0,[[0,'#51626c'],[.3,'#eef4f7'],[.6,'#a9b9c3'],[1,'#3f4f59']]);rr(g,x-s*.5,y+s*.26,s,s*.5,s*.1);g.fill();g.fillStyle='#0a4f80';rr(g,x-s*.42,y+s*.33,s*.5,s*.2,s*.05);g.fill();g.fillStyle=on?'#ff5a45':'#6dffa8';g.shadowColor=g.fillStyle;g.shadowBlur=8;g.beginPath();g.arc(x+s*.32,y+s*.43,s*.065,0,TAU);g.fill();g.shadowBlur=0;g.fillStyle='#1b252c';rr(g,x-s*.24,y+s*.74,s*.48,s*.24,s*.06);g.fill();g.fillStyle=Ra(g,x-s*.05,y+s*.92,1,s*.2,[[0,'#d5f4ff'],[.4,on?'#ff5a45':'#2f9bd8'],[1,'#06202f']]);g.beginPath();g.ellipse(x,y+s*.98,s*.19,s*.07,0,0,TAU);g.fill()}
  /* brazo de dos tramos: calcula codo y pinza */
  function brazo(e,dt){const toca=e.classList.contains('toca'),bx=W*(toca?.30:.17),by=H*.03,m=fab.querySelector('.hta.m'),q=caja(m);let tx=toca?q.x+q.w*.02:W*.25+Math.sin(T*.6)*W*.02,ty=toca?q.y-q.h*.30-Math.max(0,Math.sin(T*1.2))*H*.05:H*.50+Math.sin(T*.8)*H*.012;const a=est.get(e)||{x:tx,y:H*.35};a.x=mez(a.x,tx,Math.min(1,dt*4+(quieto?1:0)));a.y=mez(a.y,ty,Math.min(1,dt*4+(quieto?1:0)));est.set(e,a);const sx=bx,sy=by+H*.09,l1=H*.30,l2=H*.30,dx=a.x-sx,dy=a.y-H*.07-sy,di=Math.min(l1+l2-2,Math.hypot(dx,dy)),an=Math.atan2(dy,dx),co=Math.acos(Math.max(-1,Math.min(1,(l1*l1+di*di-l2*l2)/(2*l1*di)))),ex=sx+Math.cos(an+co)*l1,ey=sy+Math.sin(an+co)*l1,fx=sx+Math.cos(an)*di,fy=sy+Math.sin(an)*di,u=H*.062;
    const tramo=(x0,y0,x1,y1,w)=>{const n=Math.atan2(y1-y0,x1-x0),l=Math.hypot(x1-x0,y1-y0);g.save();g.translate(x0,y0);g.rotate(n);g.fillStyle=L(g,0,-w,0,w,[[0,'#ffe08a'],[.3,'#fab728'],[.75,'#c98306'],[1,'#7a4c00']]);g.beginPath();g.moveTo(0,-w);g.lineTo(l,-w*.7);g.lineTo(l,w*.7);g.lineTo(0,w);g.fill();g.fillStyle='rgba(20,24,28,.75)';rr(g,l*.3,-w*.28,l*.4,w*.56,w*.2);g.fill();g.restore()},junta=(x,y,r)=>{g.fillStyle=Ra(g,x-r*.3,y-r*.35,1,r,[[0,'#f4f8fa'],[.45,'#8798a3'],[1,'#26333b']]);g.beginPath();g.arc(x,y,r,0,TAU);g.fill();g.fillStyle='#17222a';g.beginPath();g.arc(x,y,r*.35,0,TAU);g.fill()};
    g.fillStyle=L(g,0,by,0,sy,[[0,'#6d7e88'],[1,'#2c3a43']]);rr(g,bx-u*1.300,by,u*2.600,sy-by,6);g.fill();tramo(sx,sy,ex,ey,u*.62);tramo(ex,ey,fx,fy,u*.5);junta(sx,sy,u*.85);junta(ex,ey,u*.70);junta(fx,fy,u*.5);const ab=toca?u*.40:u*.75;g.strokeStyle='#33434d';g.lineWidth=u*.26;g.lineJoin='round';g.lineCap='round';[-1,1].forEach(s=>{g.beginPath();g.moveTo(fx,fy+u*.4);g.lineTo(fx+s*ab*1.300,fy+u*.9);g.lineTo(fx+s*ab*.8,fy+u*1.700);g.stroke()});g.fillStyle=toca?'#6dffa8':'#ffb14a';g.shadowColor=g.fillStyle;g.shadowBlur=9;g.beginPath();g.arc(fx,fy,u*.15,0,TAU);g.fill();g.shadowBlur=0;return{x:fx,y:fy+u*1.500,toca}}
  function herramienta(e,su){const q=caja(e),n=e.classList.contains('m')?'martillo':'destornillador',pr=PR[n],al=e.classList.contains('m')?H*.40:H*.23,k=al/pr.h,base=H*.80;g.save();if(su&&su.toca&&n==='martillo'){const up=Math.max(0,Math.sin(T*1.2))*H*.05;g.translate(q.x,base-up-al*.42)}else{g.fillStyle=Ra(g,q.x,base,1,al*.6,[[0,'rgba(20,8,0,.6)'],[1,'rgba(20,8,0,0)']]);g.save();g.translate(q.x,base);g.scale(1,.14);g.translate(-q.x,-base);g.fillRect(q.x-al,base-al,al*2,al*2);g.restore();g.translate(q.x,base-(n==='martillo'?al*.40:al*.12));g.rotate(n==='martillo'?0:Math.PI/2-.06)}g.scale(k,k);g.drawImage(pr.d(),-120,-150);g.restore()}
  function cuadro(ahora){if(!fab.isConnected)return;requestAnimationFrame(cuadro);if(document.hidden||!mide()){ant=ahora;return}const dt=Math.max(0,Math.min(.05,(ahora-ant)/1000));ant=ahora;if(!quieto)T+=dt;const en=Math.min(1,Math.max(0,(ahora-nace)/620));if(!quieto&&en<1)giro+=dt*(1-en)*26;g.setTransform(D,0,0,D,0,0);g.drawImage(fondo,0,0,W,H);
    g.save();g.globalCompositeOperation='lighter';for(let i=0;i<4;i++){const x=W*(.06+i*.25),a=.08+.03*Math.sin(T*.5+i*1.7);g.fillStyle=L(g,0,H*.06,0,H*.62,[[0,`rgba(190,235,255,${a*1.6})`],[1,'rgba(190,235,255,0)']]);g.beginPath();g.moveTo(x,H*.05);g.lineTo(x+W*.12,H*.05);g.lineTo(x+W*.26,H*.62);g.lineTo(x+W*.05,H*.62);g.fill()}mot.forEach(m=>{const x=((m[0]+T*.008*m[2])%1)*W,y=((m[1]+Math.sin(T*.3+m[3])*.02+1)%1)*H*.6;g.fillStyle=`rgba(220,242,255,${.14+.14*Math.sin(T*1.1+m[3])})`;g.beginPath();g.arc(x,y,m[2]*1.200,0,TAU);g.fill()});g.restore();
    if(taller){const h=[...fab.querySelectorAll('.hta')],b=fab.querySelector('.bra'),t=b.classList.contains('toca');herramienta(h[1]);if(!t)herramienta(h[0]);else{herramienta(h[0],{toca:1})}brazo(b,dt);return}
    fab.querySelectorAll('.caja').forEach(e=>bahia(e,e.classList.contains('e')));const yb=banda(),s=fab.querySelector('#sen'),pz=[...fab.querySelectorAll('.pz')];pz.filter(e=>e.classList.contains('en')).forEach(e=>producto(e,ahora,yb,dt));pz.filter(e=>!e.classList.contains('en')).forEach(e=>producto(e,ahora,yb,dt));if(s)camara(s);
    for(let i=chis.length-1;i>=0;i--){const q=chis[i];q.v-=dt;if(q.v<=0){chis.splice(i,1);continue}q.x+=q.vx*dt;q.y+=q.vy*dt;q.vy+=dt*160;g.fillStyle=`rgba(215,238,250,${q.v*1.3})`;g.beginPath();g.arc(q.x,q.y,1.600,0,TAU);g.fill()}}
  requestAnimationFrame(cuadro)}
return monta})();
/* Parque solar de Coding 3 (y el edificio del proyecto): todo se pinta en un lienzo a partir de coordenadas de mBlock (x −240 a 240, y −180 a 180).
   TT_SOL(el,{edificio}) devuelve {pon(x,y), luz(0 a 1)}. */
window.TT_SOL=(function(){
const quieto=matchMedia('(prefers-reduced-motion:reduce)').matches,TAU=Math.PI*2,mez=(a,b,k)=>a+(b-a)*k,sem=s=>()=>(s=(s*16807)%2147483647)/2147483647;
const L=(g,x0,y0,x1,y1,p)=>{const d=g.createLinearGradient(x0,y0,x1,y1);p.forEach(([o,c])=>d.addColorStop(o,c));return d},Ra=(g,x,y,r0,r1,p)=>{const d=g.createRadialGradient(x,y,r0,x,y,Math.max(r0+.01,r1));p.forEach(([o,c])=>d.addColorStop(o,c));return d},lienzo=(w,h)=>{const c=document.createElement('canvas');c.width=Math.max(1,w|0);c.height=Math.max(1,h|0);return c};
/* Paisaje fijo */
function campo(W,H){const c=lienzo(W*2,H*2),g=c.getContext('2d'),z=sem(23),h=H*.46;g.scale(2,2);g.fillStyle=L(g,0,0,0,h,[[0,'#0c3f73'],[.38,'#2f7fb8'],[.66,'#8fc0d8'],[.84,'#ffd9a0'],[1,'#ffb565']]);g.fillRect(0,0,W,h+2);const sx=W*.30,sy=h*.80;g.fillStyle=Ra(g,sx,sy,2,W*.55,[[0,'rgba(255,248,214,1)'],[.07,'rgba(255,226,150,.90)'],[.25,'rgba(255,196,110,.38)'],[1,'rgba(255,190,100,0)']]);g.fillRect(0,0,W,h+2);g.fillStyle='#fffbe8';g.beginPath();g.arc(sx,sy,W*.026,0,TAU);g.fill();
  [[.10,'#6f93ad',.9],[.065,'#456f86',1.7],[.035,'#2c5a5c',2.900]].forEach(([a,k,f],n)=>{g.fillStyle=k;g.beginPath();g.moveTo(0,h+2);for(let i=0;i<=60;i++){const x=i/60;g.lineTo(x*W,h-H*a*(.55+.45*Math.sin(x*f*3.100+n*2.300)+.18*Math.sin(x*f*8+n)))}g.lineTo(W,h+2);g.fill();g.fillStyle='rgba(255,206,140,.16)';g.fill()});
  g.fillStyle=L(g,0,h,0,H,[[0,'#7fa356'],[.18,'#5d8f45'],[.55,'#3d7337'],[1,'#234f2b']]);g.fillRect(0,h,W,H-h);for(let i=0;i<11;i++){const y=h+(H-h)*Math.pow(i/11,1.7);g.fillStyle=i%2?'rgba(255,240,160,.055)':'rgba(8,40,20,.07)';g.fillRect(0,y,W,(H-h)*.10)}
  for(let i=0;i<2300;i++){const k=Math.pow(z(),.8),y=h+3+(H-h)*k,x=z()*W,l=1.500+k*7;g.strokeStyle=z()<.5?`rgba(196,220,120,${.10+k*.16})`:`rgba(16,52,26,${.12+k*.20})`;g.lineWidth=.6+k*.7;g.beginPath();g.moveTo(x,y);g.lineTo(x+(z()-.5)*3,y-l);g.stroke()}
  g.fillStyle=Ra(g,sx,h,4,W*.5,[[0,'rgba(255,226,150,.42)'],[1,'rgba(255,226,150,0)']]);g.fillRect(0,h,W,H*.3);
  for(let i=0;i<17;i++){const x=z()*W*.62+W*.02,r=H*(.012+z()*.018);if(Math.abs(x-sx)<W*.04)continue;g.fillStyle='#1f4a3a';g.beginPath();g.arc(x,h-r*.6,r,0,TAU);g.arc(x+r,h-r*.4,r*.8,0,TAU);g.fill()}return c}
function noche(W,H){const c=lienzo(W*2,H*2),g=c.getContext('2d'),z=sem(5);g.scale(2,2);g.fillStyle=L(g,0,0,0,H,[[0,'#050f22'],[.5,'#0d2b4f'],[.85,'#2b5a86'],[1,'#3f6f94']]);g.fillRect(0,0,W,H);for(let i=0;i<110;i++){g.fillStyle=`rgba(255,255,255,${.2+z()*.6})`;g.beginPath();g.arc(z()*W,z()*H*.6,.5+z()*.9,0,TAU);g.fill()}g.fillStyle=Ra(g,W*.86,H*.16,2,H*.3,[[0,'rgba(226,240,255,.75)'],[.2,'rgba(190,220,250,.22)'],[1,'rgba(190,220,250,0)']]);g.fillRect(0,0,W,H);g.fillStyle='#f3f7ff';g.beginPath();g.arc(W*.86,H*.16,H*.045,0,TAU);g.fill();
  [[.42,'#12304f',.5],[.30,'#0c2340',.8]].forEach(([a,k,d])=>{let x=-8;while(x<W){const w=W*(.06+z()*.07),y=H*(1-a*(.55+z()*.6));g.fillStyle=k;g.fillRect(x,y,w,H-y);for(let yy=y+7;yy<H*.9;yy+=9)for(let xx=x+5;xx<x+w-5;xx+=8)if(z()<.22*d){g.fillStyle=`rgba(255,214,130,${.25+z()*.35})`;g.fillRect(xx,yy,3,4)}x+=w+2}});g.fillStyle=L(g,0,H*.90,0,H,[[0,'#0a1c33'],[1,'#040b16']]);g.fillRect(0,H*.90,W,H*.1);return c}
/* Panel con estructura, celdas y reflejo */
const panel=(()=>{let c;return()=>{if(c)return c;c=lienzo(320,220);const g=c.getContext('2d');g.strokeStyle='#5c6b74';g.lineWidth=9;g.lineCap='round';[[92,120,86,200],[228,120,234,200],[92,120,120,196],[228,120,200,196]].forEach(([a,b,d,e])=>{g.beginPath();g.moveTo(a,b);g.lineTo(d,e);g.stroke()});g.strokeStyle='rgba(235,244,248,.55)';g.lineWidth=2.500;[[90,120,84,198],[226,120,232,198]].forEach(([a,b,d,e])=>{g.beginPath();g.moveTo(a,b);g.lineTo(d,e);g.stroke()});const p=new Path2D('M66 26H254L306 142H14Z');g.fillStyle='#dfe8ed';g.fill(p);g.fillStyle='#8d9ca6';g.fillRect(14,142,292,9);const q=new Path2D('M70 32H250L297 137H23Z');g.save();g.clip(q);g.fillStyle=L(g,20,137,290,30,[[0,'#07203f'],[.4,'#0f4a86'],[.7,'#1f73b8'],[1,'#7fc4ee']]);g.fillRect(0,0,320,220);const X=(u,v)=>mez(mez(70,23,v),mez(250,297,v),u),Y=v=>mez(32,137,v);g.strokeStyle='rgba(206,232,248,.75)';g.lineWidth=2.200;for(let i=0;i<=6;i++){g.beginPath();g.moveTo(X(i/6,0),Y(0));g.lineTo(X(i/6,1),Y(1));g.stroke()}for(let j=0;j<=4;j++){const v=Math.pow(j/4,1.120);g.beginPath();g.moveTo(X(0,v),Y(v));g.lineTo(X(1,v),Y(v));g.stroke()}g.fillStyle='rgba(255,236,190,.55)';g.beginPath();g.moveTo(200,30);g.lineTo(240,30);g.lineTo(150,140);g.lineTo(92,140);g.fill();g.fillStyle='rgba(255,255,255,.26)';g.beginPath();g.moveTo(252,30);g.lineTo(262,30);g.lineTo(186,140);g.lineTo(170,140);g.fill();g.restore();return c}})();
function monta(el,o={}){const c=document.createElement('canvas');c.className='nave';el.prepend(c);const g=c.getContext('2d'),P=[];let W=0,H=0,D=1,T=0,ant=performance.now(),fondo,luz=0,meta=0;const nub=[[.12,.16,1],[.52,.09,1.3],[.80,.22,.8]],puls=[];
  function mide(){const w=el.clientWidth,h=el.clientHeight;if(!w||!h)return false;const d=Math.min(devicePixelRatio||1,2);if(w!==W||h!==H||d!==D){W=w;H=h;D=d;c.width=W*d;c.height=H*d;fondo=(o.edificio?noche:campo)(W,H)}return true}
  /* del escenario al suelo en perspectiva */
  const suelo=(x,y)=>{const v=(40-y)/210,k=mez(.62,1.120,v);return[W*(.46+x/240*.44*k),H*(.53+.41*Math.pow(v,1.080)),k]};
  function casa(){const w=Math.min(W*.27,H*.52),x=W*.985-w,b=H*.555,h=w*.62;g.fillStyle=Ra(g,x+w*.5,b,2,w*.8,[[0,'rgba(8,30,18,.5)'],[1,'rgba(8,30,18,0)']]);g.save();g.translate(0,b);g.scale(1,.16);g.translate(0,-b);g.fillRect(x-w*.4,b-w,w*1.800,w*2);g.restore();g.fillStyle=L(g,x,0,x+w,0,[[0,'#ffe9c4'],[.55,'#e7cfa6'],[1,'#b99a72']]);g.fillRect(x+w*.06,b-h*.62,w*.88,h*.62);g.fillStyle='rgba(90,60,30,.18)';g.fillRect(x+w*.06,b-h*.05,w*.88,h*.05);
    g.fillStyle=L(g,0,b-h*1.080,0,b-h*.58,[[0,'#c1552e'],[1,'#7e2f17']]);g.beginPath();g.moveTo(x-w*.02,b-h*.60);g.lineTo(x+w*.22,b-h*1.080);g.lineTo(x+w*.80,b-h*1.080);g.lineTo(x+w*1.020,b-h*.60);g.fill();g.strokeStyle='rgba(60,18,6,.35)';g.lineWidth=1;for(let i=1;i<6;i++){const y=b-h*(.60+.08*i);g.beginPath();g.moveTo(x+w*.04*i,y);g.lineTo(x+w*(1.020-.036*i),y);g.stroke()}g.fillStyle='#8d5a3c';g.fillRect(x+w*.66,b-h*1.240,w*.09,h*.22);
    const V=[[.13,.50],[.31,.50],[.63,.50],[.81,.50],[.13,.27],[.31,.27],[.63,.27],[.81,.27]],on=luz*V.length;V.forEach(([a,q],i)=>{const k=Math.max(0,Math.min(1,on-i)),vx=x+w*(a-.055),vy=b-h*(q+.07),vw=w*.12,vh=h*.155;if(k>.02){g.fillStyle=Ra(g,vx+vw/2,vy+vh/2,1,w*.17,[[0,`rgba(255,214,110,${.75*k})`],[1,'rgba(255,200,90,0)']]);g.fillRect(vx-w*.12,vy-w*.12,vw+w*.24,vh+w*.24)}g.fillStyle='#fffaf0';g.fillRect(vx-1.500,vy-1.500,vw+3,vh+3);g.fillStyle=k>.02?`rgb(${mez(38,255,k)|0},${mez(58,222,k)|0},${mez(84,130,k)|0})`:'#263a54';g.fillRect(vx,vy,vw,vh);g.strokeStyle='#fffaf0';g.lineWidth=1.300;g.beginPath();g.moveTo(vx+vw/2,vy);g.lineTo(vx+vw/2,vy+vh);g.moveTo(vx,vy+vh/2);g.lineTo(vx+vw,vy+vh/2);g.stroke()});g.fillStyle='#6b3a20';g.fillRect(x+w*.425,b-h*.36,w*.12,h*.36);g.fillStyle='#ffd36b';g.beginPath();g.arc(x+w*.525,b-h*.17,1.600,0,TAU);g.fill();return[x+w*.10,b-h*.06]}
  function turbina(x,y,s,f){g.strokeStyle='#eef4f7';g.lineWidth=s*.055;g.lineCap='round';g.beginPath();g.moveTo(x,y);g.lineTo(x,y-s);g.stroke();for(let i=0;i<3;i++){const a=T*.9+f+i*TAU/3;g.fillStyle='#f7fbfd';g.beginPath();g.moveTo(x,y-s);g.quadraticCurveTo(x+Math.cos(a+.16)*s*.3,y-s+Math.sin(a+.16)*s*.3,x+Math.cos(a)*s*.56,y-s+Math.sin(a)*s*.56);g.lineTo(x,y-s);g.fill()}g.fillStyle='#cfdbe2';g.beginPath();g.arc(x,y-s,s*.045,0,TAU);g.fill()}
  function dibPanel(p,ah){const e=Math.max(0,Math.min(1,(ah-p.t)/320)),[x,y,k]=suelo(p.x,p.y),w=W*.132*k*(quieto?1:e<1?mez(.3,1,1-Math.pow(1-e,3)):1),h=w*220/320;g.globalAlpha=quieto?1:Math.min(1,e*2.500);g.fillStyle=Ra(g,x,y,1,w*.6,[[0,'rgba(6,28,14,.55)'],[1,'rgba(6,28,14,0)']]);g.save();g.translate(x+w*.10,y);g.scale(1,.24);g.translate(-x,-y);g.fillRect(x-w,y-w,w*2,w*2);g.restore();g.drawImage(panel(),x-w/2,y-h*.90,w,h);g.globalAlpha=1;if(e<1&&!quieto){g.strokeStyle=`rgba(255,240,180,${1-e})`;g.lineWidth=3*(1-e)+.5;g.beginPath();g.ellipse(x,y-h*.4,w*(.4+e*.5),h*(.4+e*.5),0,0,TAU);g.stroke()}const b=Math.sin(T*.8-p.x*.012-p.y*.02);if(b>.94){const m=(b-.94)/.06;g.fillStyle=Ra(g,x+w*.12,y-h*.66,0,w*.30,[[0,`rgba(255,252,230,${.85*m})`],[1,'rgba(255,240,190,0)']]);g.fillRect(x-w*.3,y-h*1.1,w*.8,h)}}
  function edificio(ah){const x0=W*.5-W*.175,x1=W*.5+W*.175,yt=H*.13,yb=H*.92,ex=(x,y)=>[W*.5+x/240*W*.5,H*.5-y/180*H*.47];g.fillStyle='rgba(0,6,16,.5)';g.fillRect(x1,yt+H*.05,W*.045,yb-yt-H*.05);g.fillStyle=L(g,x0,0,x1,0,[[0,'#5b7f9f'],[.5,'#3f6488'],[1,'#274766']]);g.fillRect(x0,yt,x1-x0,yb-yt);g.fillStyle='#1c3550';g.fillRect(x0-5,yt-5,x1-x0+10,8);for(let i=1;i<5;i++){g.fillStyle='rgba(12,32,54,.32)';g.fillRect(x0,mez(yt,yb,i/5),x1-x0,2)}g.fillStyle='#142a42';g.fillRect(W*.5-W*.03,yb-H*.10,W*.06,H*.10);g.fillStyle='rgba(255,214,120,.55)';g.fillRect(W*.5-W*.022,yb-H*.085,W*.044,H*.085);
    P.forEach(p=>{const e=quieto?1:Math.max(0,Math.min(1,(ah-p.t)/320)),[x,y]=ex(p.x,p.y),w=W*.060,h=H*.082;g.globalAlpha=e;g.fillStyle=Ra(g,x,y,1,w*1.250,[[0,'rgba(255,212,110,.60)'],[1,'rgba(255,200,90,0)']]);g.fillRect(x-w*1.300,y-w*1.300,w*2.600,w*2.600);g.fillStyle='#fff6df';g.fillRect(x-w/2-2,y-h/2-2,w+4,h+4);g.fillStyle=L(g,0,y-h/2,0,y+h/2,[[0,'#ffe7a0'],[1,'#ffc04a']]);g.fillRect(x-w/2,y-h/2,w,h);g.strokeStyle='#fff6df';g.lineWidth=2;g.beginPath();g.moveTo(x,y-h/2);g.lineTo(x,y+h/2);g.moveTo(x-w/2,y);g.lineTo(x+w/2,y);g.stroke();g.globalAlpha=1})}
  function cuadro(ah){if(!el.isConnected)return;requestAnimationFrame(cuadro);if(document.hidden||!mide()){ant=ah;return}const dt=Math.max(0,Math.min(.05,(ah-ant)/1000));ant=ah;if(!quieto)T+=dt;luz+=(meta-luz)*(quieto?1:Math.min(1,dt*2.200));g.setTransform(D,0,0,D,0,0);g.drawImage(fondo,0,0,W,H);if(o.edificio)return edificio(ah);
    g.save();nub.forEach(([a,b,s])=>{const x=((a+T*.004*s)%1.250-.12)*W,y=b*H*.8,r=H*.035*s;for(let i=0;i<5;i++){g.fillStyle=Ra(g,x+(i-2)*r*.900,y+Math.sin(i*2)*r*.25,0,r*(2-Math.abs(i-2)*.35),[[0,'rgba(255,246,228,.40)'],[.5,'rgba(255,244,224,.22)'],[1,'rgba(255,240,214,0)']]);g.fillRect(x-r*6,y-r*3,r*12,r*6)}});g.restore();turbina(W*.075,H*.445,H*.20,0);turbina(W*.155,H*.450,H*.145,1.300);turbina(W*.50,H*.445,H*.12,2.200);const cable=casa();
    const Q=P.slice().sort((a,b)=>b.y-a.y||a.t-b.t);if(Q.length){const [ux,uy]=suelo(170,-8);g.strokeStyle='rgba(20,40,30,.65)';g.lineWidth=2.500;g.beginPath();g.moveTo(cable[0],cable[1]);g.quadraticCurveTo(cable[0]-W*.03,uy,ux,uy);g.stroke();if(!quieto&&luz>.03)for(let i=0;i<4;i++){const u=1-((T*.6+i/4)%1),q=1-u,x=q*q*cable[0]+2*q*u*(cable[0]-W*.03)+u*u*ux,y=q*q*cable[1]+2*q*u*uy+u*u*uy;g.fillStyle=Ra(g,x,y,0,8,[[0,'rgba(255,240,150,.95)'],[1,'rgba(255,210,80,0)']]);g.fillRect(x-9,y-9,18,18)}}
    Q.forEach(p=>dibPanel(p,ah))}
  requestAnimationFrame(cuadro);
  return{pon(x,y){P.push({x:Math.max(-225,Math.min(225,x)),y:Math.max(-170,Math.min(170,y)),t:performance.now()})},luz(v){meta=v},distintos(){return new Set(P.map(p=>Math.round(p.x)+','+Math.round(p.y))).size},get n(){return P.length}}}
return monta})();
/* Espejos de Coding 3: base común (mBlock, momentos) y una escena por capítulo */
(function(){
const $=s=>document.querySelector(s),ico=i=>`<span class="tt-icon i" aria-hidden="true">${i}</span>`,bl=t=>TT.txtBloque(t);
const quieto=matchMedia('(prefers-reduced-motion:reduce)').matches,esperar=ms=>new Promise(r=>setTimeout(r,quieto&&ms<2000?0:ms)),M=t=>`<b class="max">${t}</b>`;
const shell=()=>`<header class="cab"><h1></h1><nav class="pasos" id="pasos" aria-label="Momentos de la actividad"></nav></header><section class="voz">${window.TT_MASCOTAS&&TT_MASCOTAS.bloques?TT_MASCOTAS.bloques.svg:''}<p id="voz" aria-live="polite"></p><div class="accs" id="accs"></div></section><section class="esp"><div class="vida" id="vida"></div><div class="eje" aria-hidden="true"><span class="tt-icon i">sync_alt</span></div><div class="hoja" id="hoja"></div></section>`;
function motor(N,F){TT_SIM.n='Max';TT_SIM.q=null;const E={paso:0,hecho:0,vuelta:0,probadas:new Set(),
  decir(h,accs=[]){const teclado=$('#accs').contains(document.activeElement)&&document.activeElement.matches(':focus-visible');h=TT_SIM.html(h,accs);$('#voz').innerHTML=h;$('#accs').innerHTML='';$('#accs').classList.remove('lista');accs.forEach(([t,f,c,i])=>{const b=document.createElement('button');b.type='button';b.className='b '+(c||'');b.innerHTML=(i?ico(i):'')+`<span>${t}</span>`;b.onclick=f;$('#accs').append(b)});if(teclado){const v=$('#voz');v.tabIndex=-1;v.focus({preventScroll:true})}},
  barra(){$('#pasos').innerHTML=N.map(([t,i],k)=>`<button type="button" ${k===E.paso?'aria-current="step"':''} class="${k<E.hecho?'ok':''}" ${k>E.hecho?'disabled':''} data-p="${k}">${ico(k<E.hecho?'check_circle':i)}${t}</button>`).join('')},
  ir(k){E.vuelta++;TT_SIM.q=null;E.paso=k;E.hecho=Math.max(E.hecho,k);E.barra();F[k]()},
  tapa(i,t){$('#hoja').innerHTML=`<div class="tapa">${ico(i)}<span>${t}</span></div>`},
  /* prog: [[cat, texto, nivel, clase]] · abajo: controles bajo el programa */
  mblock({obj,ses,prog,top='',abajo='',cls=''}){$('#hoja').innerHTML=(top?`<div class="top">${top}</div>`:'')+`<div class="mb ${cls}"><div class="mb-t"><b>mBlock</b><span>${obj}</span><em>${ses}</em></div><div class="mb-p">${prog}</div></div>`+(abajo?`<div class="mb-b">${abajo}</div>`:'')},
  pila(l){return `<div class="pila">${l.map(([c,t,n,k])=>`<span class="tt-bloque ${n?'dentro':''} ${k||''}" data-cat="${c}">${bl(t)}</span>`).join('')}</div>`},
  bandera(on=1,t='Presiona la bandera verde'){return `<button type="button" class="ban" data-t="run" ${on?'':'disabled'}>${bl('{bandera}')}<span>${t}</span></button>`},
  radios(nom,tit,ops,val){return `<fieldset><legend><b>${tit}</b></legend><div class="ops">${ops.map(([k,t])=>`<label><input type="radio" name="${nom}" value="${k}" ${String(k)===String(val)?'checked':''}><span>${t}</span></label>`).join('')}</div></fieldset>`},
  guiar(html,ops,volver){E.volver=volver;E.decir(html+TT_SIM.pide(),ops.map(([t,f],i)=>[t,async()=>{const v=++E.vuelta;E.probadas.add(i);TT_SIM.q=t;await f(()=>v===E.vuelta)},'',E.probadas.has(i)?'check':'chat_bubble']));$('#accs').classList.add('lista')},
  otra(){return ['Probar otra respuesta',()=>{E.vuelta++;TT_SIM.q=null;E.volver()},'','undo']},
  fin(h){E.hecho=4;E.barra();if(window.TT&&TT.complete)TT.complete();E.decir(h+' Avanza con la flecha.',[E.otra(),['Empezar de nuevo',()=>{E.hecho=0;E.probadas.clear();E.ir(0)},'','replay']])}};
  document.addEventListener('click',e=>{const p=e.target.closest('[data-p]');if(p&&!p.disabled)E.ir(+p.dataset.p);const t=e.target.closest('.tt-esp [data-t]');if(t&&!t.disabled&&E.alTocar)E.alTocar(t.dataset.t)});
  document.addEventListener('change',e=>{if(e.target.type==='radio'&&E.alElegir&&$('#hoja').contains(e.target)){const n=e.target.name,v=e.target.value;E.alElegir(n,v);const x=$(`#hoja [name="${n}"][value="${v}"]`);if(x)x.focus({preventScroll:true})}});
  return E}

/* ---------- C01 · De la pecera contaminada al primer programa ---------- */
const PEZ='<path class="cola" d="M22 34 4 18c-3 10-3 22 0 32z" fill="#ff8a1f" stroke="#b34700" stroke-width="2.5" stroke-linejoin="round"/><path d="M44 13c6-10 20-10 26-1z" fill="#ff8a1f" stroke="#b34700" stroke-width="2.5" stroke-linejoin="round"/><ellipse cx="54" cy="34" rx="36" ry="23" fill="#ffb02e" stroke="#b34700" stroke-width="2.5"/><g fill="#bfeaff" stroke="#2b8fc4" stroke-width="1.5"><circle cx="34" cy="28" r="5"/><circle cx="46" cy="42" r="6.5"/><circle cx="50" cy="22" r="4"/><circle cx="31" cy="42" r="3.5"/></g><path d="M50 36c8-3 13 2 13 7-6 3-12 0-13-7z" fill="#ff8a1f" stroke="#b34700" stroke-width="2"/><circle cx="73" cy="28" r="7.5" fill="#fff" stroke="#5c2b00" stroke-width="1.800"/><circle cx="75" cy="29" r="3.800" fill="#16213a"/><path class="feliz" d="M76 41q6 4 10-2" fill="none" stroke="#5c2b00" stroke-width="2.5" stroke-linecap="round"/><path class="triste" d="M76 45q5-6 10-1" fill="none" stroke="#5c2b00" stroke-width="2.5" stroke-linecap="round"/>',
TOR='<ellipse cx="24" cy="50" rx="13" ry="6" fill="#7fc46a" stroke="#2f6b2a" stroke-width="2" transform="rotate(24 24 50)"/><ellipse cx="66" cy="52" rx="13" ry="6" fill="#7fc46a" stroke="#2f6b2a" stroke-width="2" transform="rotate(-24 66 52)"/><circle cx="84" cy="32" r="12" fill="#9ad985" stroke="#2f6b2a" stroke-width="2"/><path d="M12 42C14 18 34 10 46 10s30 8 32 32z" fill="#3f9a56" stroke="#2f6b2a" stroke-width="2.5" stroke-linejoin="round"/><path d="M46 11 34 26l6 15h13l6-15zM34 26l-16 4M59 26l15 4" fill="none" stroke="#bfe8a8" stroke-width="2.5" stroke-linejoin="round"/><circle cx="87" cy="29" r="2.6" fill="#16213a"/><path d="M84 38q4 2 7-1" fill="none" stroke="#2f6b2a" stroke-width="2" stroke-linecap="round"/>',
EST='<path d="M35 5l8 18 20 2-15 13 5 20-18-11-18 11 5-20L7 25l20-2z" fill="#ff7d8e" stroke="#a82a44" stroke-width="2.5" stroke-linejoin="round"/><circle cx="29" cy="30" r="2.6" fill="#16213a"/><circle cx="41" cy="30" r="2.6" fill="#16213a"/><path d="M31 37q4 4 8 0" fill="none" stroke="#7a1830" stroke-width="2" stroke-linecap="round"/>',
BOT='<path d="M14 4h12v7l5 9v32a5 5 0 0 1-5 5H14a5 5 0 0 1-5-5V20l5-9z" fill="#e6f7ff" stroke="#4d6b80" stroke-width="2.5" stroke-linejoin="round"/><path d="M13 3h14v6H13z" fill="#e23b5a"/><path d="M9 28h22v13H9z" fill="#ffd34d" stroke="#4d6b80" stroke-width="1.5"/>',
VAS='<path d="M22 14 28 2h7" fill="none" stroke="#e23b5a" stroke-width="3" stroke-linecap="round"/><path d="M7 14h26l-4 42H11z" fill="#fff" stroke="#4d6b80" stroke-width="2.5" stroke-linejoin="round"/><path d="M8.5 26h23l-1.6 16H10z" fill="#f0532d"/>',LAT='<rect x="8" y="8" width="24" height="46" rx="5" fill="#9fb3c4" stroke="#4d6b80" stroke-width="2.5"/><rect x="9" y="20" width="22" height="20" fill="#2f9e5b"/><ellipse cx="20" cy="10" rx="9" ry="3" fill="#dfe8ef"/>',DEL='<path d="M8 44C18 20 48 8 74 20l20-1c5 0 5 6 0 7l-14 5c-8 16-34 20-52 15L10 58c-4 2-6-1-5-5l5-9z" fill="#7aa9d6" stroke="#234a73" stroke-width="2.5" stroke-linejoin="round"/><path d="M30 45c16 4 36 0 47-13-12 4-34 8-47 13z" fill="#e8f3fc"/><path d="M46 14c2-8 10-11 14-11-2 6-1 10 2 13z" fill="#5f90bf" stroke="#234a73" stroke-width="2.5" stroke-linejoin="round"/><circle cx="75" cy="25" r="2.800" fill="#16213a"/><path d="M82 29q5 1 9-3" fill="none" stroke="#234a73" stroke-width="2" stroke-linecap="round"/>';
const sv=(d,w,h)=>`<svg viewBox="0 0 ${w} ${h}" aria-hidden="true">${d}</svg>`;
function pecera(){
  const BAN=['evento','cuando clic en {bandera}'],DES=s=>['movimiento',`desliza en ‹${s}› segundos a x: ‹150›, y: ‹80›`],DI=s=>['apariencia',`di ‹¡Alerta de contaminación!› durante ‹${s}› segundos`];
  const S1='Sesión 1 · Reto, paso 1 (versión corta)',CAE=2.5,coma=n=>String(n).replace('.',',');
  let prim='des',arriba='',vioMal=false,des=3,di=2,primero='des',logros=new Set();
  const E=motor([['Vívelo','water'],['Ármalo','extension'],['Decídelo','tune'],['Guíalo','forum']],[vivir,armar,decidir,guiar]);
  /* La escena: todo se mueve con transiciones; x e y van en % de la pecera */
  function escena(t,o={}){$('#vida').innerHTML=`<div class="tit"><span>${t}</span><b id="res"></b></div><div class="pec ${o.turbia?'turbia':''}" id="pec"><i class="luz"></i><i class="alga a1"></i><i class="alga a2"></i><i class="alga a3"></i><i class="arena"></i>${o.dentro||`<div class="pj tor" id="tor">${sv(TOR,98,62)}<small>Marina</small></div><div class="pj est" id="est">${sv(EST,70,62)}<small>Estrellita</small></div><div class="pj pez" id="pez"><p class="glo" id="glo" hidden></p>${sv(PEZ,94,60)}<small>Burbujitas</small></div>${[BOT,VAS,LAT,BOT,VAS].map((b,i)=>`<div class="pj bot" id="bot${i}" style="left:${[8,22,36,50,63][i]}%;top:${-14-i%2*9}%;--g:${[24,-18,40,-30,12][i]}deg" data-r="${[0,1,2,0,1][i]}">${sv(b,40,60)}</div>`).join('')}${o.zona===0?'':'<i class="zona"><b>Aquí no cae</b></i>'}`}</div>`;try{TT_AGUA($('#pec'))}catch(e){}}
  const mueve=(id,x,y,s)=>{const e=$('#'+id);if(!e)return;e.style.transitionDuration=(quieto?0:s)+'s';e.style.left=x+'%';e.style.top=y+'%'};
  const SEG=900; /* un segundo del programa dura 0,9 s en pantalla */
  const res=(t,k)=>{const r=$('#res');if(r){r.textContent=t;r.className=k||''}};
  /* Ejecuta la secuencia y devuelve quién se puso a salvo. sec=null: nada se ejecuta */
  const calc=sec=>{let t=0,pez=99,aviso=99;(sec||[]).forEach(([k,s])=>{if(k==='des')pez=t+s;else aviso=t;t+=s});return{pez,amigos:aviso+1,salvo:pez<CAE,ams:aviso+1<CAE,dur:t}};
  async function correr(sec,vivo,o){const r=calc(sec);let cayo=false;escena('La pecera',o);await esperar(60);if(!vivo())return null;
    [0,1,2,3,4].forEach(i=>mueve('bot'+i,[8,22,36,50,63][i],r.salvo&&r.ams?[86,82,88,84,87][i]:[72,34,64,36,30][i],CAE*SEG/1000));
    const ac=[];let t=0;(sec||[]).forEach(([k,s],i)=>{const a=t;t+=s;ac.push([a,()=>{marca(i,1);if(k==='des'){if(r.salvo||!cayo)mueve('pez',87,33,s*SEG/1000)}else{const g=$('#glo');if(g){g.textContent='¡Alerta de contaminación!';g.hidden=false}ac.push([a+.35,()=>{if(cayo)return;mueve('tor',89,57,.6*SEG/1000);mueve('est',87,83,.6*SEG/1000)}]);ac.sort((x,y)=>x[0]-y[0])}}]);ac.push([t,()=>{marca(i,0);if(k==='di'){const g=$('#glo');if(g)g.hidden=true}}])});
    ac.push([CAE,()=>{cayo=true;if(!r.salvo){const z=$('#pez'),q=$('#pec').getBoundingClientRect(),b=z.getBoundingClientRect();mueve('pez',(b.left+b.width/2-q.left)/q.width*100,(b.top+b.height/2-q.top)/q.height*100,0);z.classList.add('mal')}if(!r.ams){$('#tor').classList.add('mal');$('#est').classList.add('mal')}$('#pec').classList.toggle('turbia',!(r.salvo&&r.ams));res(r.salvo&&r.ams?'¡Todos a salvo!':r.ams?'Le cayó a Burbujitas':r.salvo?'Les cayó a sus amigos':'Les cayó a todos',r.salvo&&r.ams?'si':'no')}]);
    ac.sort((x,y)=>x[0]-y[0]);let ya=0;for(let i=0;i<ac.length;i++){const [a,f]=ac[i];if(a>ya){await esperar((a-ya)*SEG);ya=a}if(!vivo())return null;f()}
    await esperar(500);return vivo()?r:null}
  const marca=(i,on)=>{const e=document.querySelectorAll('#hoja [data-i]')[i];if(e)e.classList.toggle('corre',!!on)};
  const vivo=()=>{const v=++E.vuelta;return()=>v===E.vuelta};

  // 1. Vívelo: el personaje no hace nada por su cuenta
  function vivir(){E.alTocar=E.alElegir=null;escena('La pecera',{zona:0});E.tapa('extension_off','El programa de Max<br>todavía está vacío');
    E.decir('Max, de 9 años, armó esta pecera en mBlock. Ahí viven <b>Burbujitas</b> y sus amigos Marina y Estrellita. Está por caer basura. ¿Qué crees que hará Burbujitas?',[['Se aleja','a','directions_run'],['Avisa a sus amigos','v','campaign'],['Se queda quieto','q','pause_circle']].map(([t,k,i])=>[t,()=>cae(k),'',i]))}
  async function cae(k){const v=vivo();E.decir('La basura va cayendo…');const r=await correr(null,v,{zona:0});if(!r)return;
    E.decir({q:'¡Lo viste venir! <b>No se movió.</b>',a:'Es lo que haría un pez de verdad. Este <b>no se movió</b>.',v:'Es lo que haría un buen amigo. Este <b>no dijo nada</b>.'}[k]+' Un personaje de mBlock solo hace lo que su programa le dice, y el de Max está vacío. ¿Qué le pedirías <b>primero</b>?',[['Que se aleje','des','directions_run'],['Que avise a sus amigos','di','campaign']].map(([t,p,i])=>[t,()=>pide(p),'',i]))}
  function pide(p){prim=p;E.decir((p==='des'?'Primero ponerse a salvo: buena razón.':'Primero cuidar a los demás: buena razón.')+` El reto de la sesión 1 pide las dos cosas: alejarse de los residuos y alertar a sus amigos. Prográmalas tú en ese orden: <b>${p==='des'?'que se aleje y luego avise':'que avise y luego se aleje'}</b>.`,[['Abrir mBlock',()=>E.ir(1),'p','extension']])}

  // 2. Ármalo: los dos bloques están bien, pero nada los inicia
  const sec=(a,s,d)=>a==='des'?[['des',s],['di',d]]:[['di',d],['des',s]],ARR=[['siempre',['control','para siempre']],['ban',BAN],['tecla',['evento','cuando tecla ‹espacio› pulsada']]];
  function prog1(){const dos=prim==='des'?[DES(1),DI(1)]:[DI(1),DES(1)],n=arriba==='siempre'?1:0,x=ARR.find(a=>a[0]===arriba);let h='';
    if(x)h+=`<span class="tt-bloque nuevo" data-cat="${x[1][0]}">${bl(x[1][1])}</span>`;else if(vioMal)h+='<span class="hueco">Selecciona abajo el bloque que va aquí</span>';
    return `<div class="pila">${h}${dos.map(([c,t])=>`<span class="tt-bloque ${n?'dentro':''}" data-cat="${c}" data-i>${bl(t)}</span>`).join('')}</div>`}
  function pinta1(){const op=vioMal?`<div class="mb-o" role="group" aria-label="Bloques para poner arriba">${ARR.map(([k,[c,t]])=>`<button type="button" class="tt-bloque" data-cat="${c}" data-t="${k}" aria-pressed="${arriba===k}">${bl(t)}</button>`).join('')}</div>`:'';
    E.mblock({obj:'Burbujitas',ses:S1,prog:prog1()+op,abajo:E.bandera(!vioMal||!!arriba)})}
  function armar(){arriba='';vioMal=false;E.alElegir=null;escena('La pecera');pinta1();
    E.alTocar=t=>{if(t==='run')return corre1();if(!ARR.some(a=>a[0]===t))return;vivo();escena('La pecera');arriba=t;pinta1();const f=$(`#hoja .mb-o [data-t="${t}"]`);if(f)f.focus({preventScroll:true});E.decir({siempre:'Ahora los dos bloques están dentro de «para siempre».',ban:'Ahora el programa dice cuándo empezar: al hacer clic en la bandera.',tecla:'Este bloque es amarillo: también es un evento.'}[t]+' <b>Presiona la bandera verde</b> y mira qué pasa.')};
    E.decir(`Aquí están los dos bloques del reto, en orden y unidos. Todo parece listo. <b>Presiona la bandera verde</b> y mira la pecera.`)}
  async function corre1(){const v=vivo(),bien=arriba==='ban';E.decir('Presionaste la bandera verde…');const r=await correr(bien?sec(prim,1,1):null,v);if(!r)return;
    if(!arriba){vioMal=true;pinta1();return E.decir('No pasó nada, y mBlock no mostró ningún aviso: por eso confunde tanto. Los dos bloques están bien. ¿Qué bloque pondrías <b>arriba</b>?')}
    if(arriba==='siempre')return E.decir('Sigue quieto. «para siempre» hace que los bloques <b>se repitan sin parar</b>, pero no dice <b>cuándo empezar</b>. <b>Prueba otro bloque.</b>');
    if(arriba==='tecla')return E.decir('Vas bien: este bloque sí dice cuándo empezar, pero está esperando la <b>tecla espacio</b>. Presionaste la bandera, y no la oye. <b>Prueba otro bloque.</b>');
    E.decir('¡Se movió y avisó! Ese bloque es un <b>evento</b>: dice cuándo empieza el programa. Ojo: si haces clic <b>sobre los bloques</b>, mBlock los prueba aunque falte el evento. Por eso a tus estudiantes les parece que su programa está bien.',[['Cambiar el orden y los tiempos',()=>E.ir(2),'p','water']])}

  // 3. Decídelo: el orden y la duración cambian el final. Cada bloque espera al anterior
  function decidir(){primero=prim;des=3;di=2;logros=new Set();E.alTocar=t=>{if(t==='run')corre2()};E.alElegir=(n,v)=>{vivo();if(n==='pri')primero=v;else if(n==='des')des=+v;else di=+v;escena('La pecera');pinta2();E.decir('Mira la línea roja: a los <b>2,5 segundos</b> llega la basura. ¿Quién alcanza a ponerse a salvo? <b>Presiona la bandera verde</b> para comprobarlo.')};
    escena('La pecera');pinta2();
    E.decir('Va a caer más basura. A Max le gustaría que Burbujitas nadara despacio y que el aviso se alcanzara a leer. La basura llega a los <b>2,5 segundos</b>, y sus amigos tardan 1 segundo en irse desde que oyen el aviso. <b>Presiona la bandera verde</b> o cambia algo antes.')}
  function pinta2(){const s=sec(primero,des,di),MAXT=7;let t=0;const filas=s.map(([k,d])=>{const a=t;t+=d;const [c,x]=k==='des'?['movimiento','desliza']:['apariencia','di «¡Alerta!»'];return `<div class="ln" data-i><span class="tt-bloque" data-cat="${c}">${x}</span><div class="riel"><i data-cat="${c}" style="left:${a/MAXT*100}%;width:${d/MAXT*100}%">${d} s</i></div></div>`}).join('');
    E.mblock({obj:'Burbujitas',ses:S1,cls:'fina',top:E.radios('pri','Primero',[['des','Se aleja'],['di','Avisa']],primero)+E.radios('des','Se aleja en',[[1,'1 segundo'],[3,'3 segundos']],des)+E.radios('di','Avisa durante',[[1,'1 s'],[2,'2 s'],[4,'4 s']],di),
      prog:`<div class="tl"><div class="ln eje2"><span>${bl('{bandera}')} clic</span><div class="riel">${[0,1,2,3,4,5,6,7].map(k=>`<u style="left:${k/MAXT*100}%">${k}</u>`).join('')}</div></div>${filas}<div class="cae" aria-hidden="true"><div><b>basura</b></div></div></div>`,abajo:E.bandera()})}
  async function corre2(){const v=vivo(),a=primero,s=des,d=di;E.decir('Se ejecuta un bloque a la vez, de arriba abajo…');const r=await correr(sec(a,s,d),v);if(!r)return;
    const ya=logros.size?[['Max te llama',()=>E.ir(3),'p','back_hand']]:[];
    if(r.salvo&&r.ams){logros.add(a);return E.decir((a==='des'?(d>1?'¡Todos a salvo! Burbujitas tuvo que nadar rápido, pero el aviso se alcanza a leer, como quería Max.':'¡Todos a salvo! Burbujitas se alejó en 1 segundo y avisó enseguida.'):'¡Todos a salvo! Un aviso corto y un nado rápido: todo en 2 segundos.')+(logros.size>1?' Ya encontraste los dos órdenes. <b>Funcionan los dos:</b> cuál usar lo decide Max.':` También se puede ${a==='des'?'avisar':'alejarse'} primero, con otros tiempos. <b>Cuál usar lo decide Max</b>, según la historia que quiera contar.`),[['Max te llama',()=>E.ir(3),'p','back_hand']])}
    if(a==='des')return E.decir('Burbujitas tardó <b>3 segundos</b> en alejarse. Y el aviso tuvo que esperar: <b>un bloque no empieza hasta que termina el anterior</b>. Nadie alcanzó. ¿Qué cambiarías?',ya);
    if(s===3)return E.decir(`Sus amigos se fueron a tiempo. Burbujitas no: esperó a que terminara el aviso y además nadó <b>3 segundos</b>. Llegó a los <b>${r.pez} segundos</b>. <b>Un bloque no empieza hasta que termina el anterior.</b> ¿Qué cambiarías?`,ya);
    E.decir(`Sus amigos se fueron a tiempo. Burbujitas no: «desliza» esperó a que terminara el aviso, y él llegó a su lugar a los <b>${r.pez} segundos</b>. <b>Un bloque no empieza hasta que termina el anterior.</b> ¿Qué cambiarías?`,ya)}

  // 4. Guíalo: el mismo error del momento 2, ahora de un estudiante
  const S2='Sesión 1 · Reto, paso 2',RUI=['sonido','reproduce sonido ‹delfín›'];
  function guiar(){E.alTocar=E.alElegir=null;prim=primero;const s=sec(prim,1,1);escena('La pecera');E.mblock({obj:'Burbujitas',ses:S1,prog:E.pila(s.map(([k])=>k==='des'?DES(1):DI(1))),abajo:E.bandera(0,'Max presiona la bandera')});
    E.guiar(`Max armó su propio programa y te llama:<span class="cita">«Profe, si hago clic en los bloques, Burbujitas se mueve, pero con la bandera verde no hace nada. ¡mBlock está dañado!»</span><b>¿Qué le dices?</b>`,[['¿Qué tiene que pasar para que tu programa empiece?',preg],['Pon arriba el bloque amarillo de la bandera',dar],['Préstame el ratón y te lo arreglo',hacer]],guiar)}
  async function arregla(v){E.mblock({obj:'Burbujitas',ses:S1,prog:E.pila([BAN.concat([0,'nuevo']),...sec(prim,1,1).map(([k])=>k==='des'?DES(1):DI(1))]).replace(/<span class="tt-bloque  "/g,'<span data-i class="tt-bloque"'),abajo:E.bandera(0,'Max presiona la bandera')});return correr(sec(prim,1,1),v)}
  const delfin=(p,ok,t)=>{E.mblock({obj:'Delfín',ses:S2,prog:p.length?E.pila(p):'<p class="nada">Aquí van los bloques</p>',abajo:`<span class="tecla">Tecla <kbd>espacio</kbd></span>`});escena('Al día siguiente: el delfín',{dentro:`<p class="glo quiere">Max quiere que el delfín salude al pulsar la tecla <b>espacio</b></p><div class="pj del ${ok?'salta':''}">${sv(DEL,100,62)}</div>${ok?'<b class="nota">♪ ♫</b>':''}`});res(t,ok?'si':'no')};
  async function preg(v){E.decir('Max lee sus bloques en voz alta, de arriba abajo, y busca cuál dice cuándo empezar…');await esperar(3400);if(!v())return;E.decir(`${M('Max:')} «¡Ninguno! Le falta el que empieza». Lo busca en Eventos y prueba otra vez…`);if(!await arregla(v))return;await esperar(1500);if(!v())return;
    delfin([['evento','cuando tecla ‹espacio› pulsada',0,'nuevo'],RUI],1,'¡Saluda!');E.fin('Al día siguiente, Max elige el evento de la tecla <b>sin llamarte</b>. Hiciste lo que haría Nora: no le dijiste qué bloque faltaba, le preguntaste qué inicia su programa.')}
  async function dar(v){E.decir('Max pone el bloque y presiona la bandera…');if(!await arregla(v))return;E.decir('Funciona, y Max te da las gracias. Al día siguiente programa el delfín del paso 2…');await esperar(3800);if(!v())return;
    delfin([[BAN[0],BAN[1],0,'nuevo'],RUI],0,'No saluda');E.decir('…y vuelve a poner el bloque de la bandera. Pulsa <b>espacio</b> y no suena nada. Recordó qué bloque usaste, pero no para qué servía.',[E.otra()])}
  async function hacer(v){E.decir('Pones el bloque por él y presionas la bandera…');if(!await arregla(v))return;E.decir('Funciona. Max sonríe y sigue. Al día siguiente programa el delfín del paso 2…');await esperar(3800);if(!v())return;
    delfin([],0,'Sin programa');E.decir('…y levanta la mano <b>antes de intentarlo</b>: «Profe, ¿me lo arreglas?». Vio la solución, pero la hiciste tú.',[E.otra()])}
  E.ir(0)}
/* ---------- C02 · La fábrica de Nora: de decidir a ojo a una regla en bloques ---------- */
const PZ={bombilla:'<path d="M30 4c12 0 20 9 20 19 0 8-5 12-8 18H18c-3-6-8-10-8-18C10 13 18 4 30 4z" fill="#ff6b5e" stroke="#8f1f16" stroke-width="2.5" stroke-linejoin="round"/><path d="M24 40V27l6 5 6-5v13" fill="none" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/><rect x="19" y="41" width="22" height="13" rx="4" fill="#9fb3c4" stroke="#4d6b80" stroke-width="2.5"/><path d="M19 47h22" stroke="#4d6b80" stroke-width="2"/>',
licuadora:'<rect x="19" y="3" width="22" height="6" rx="3" fill="#0a4f80"/><path d="M16 9h28l-4 27H20z" fill="#dff2d8" stroke="#3f6b2f" stroke-width="2.5" stroke-linejoin="round"/><path d="M18.500 22h23l-2 14h-19z" fill="#7fc46a"/><path d="M44 13h7v14h-9" fill="none" stroke="#3f6b2f" stroke-width="3" stroke-linejoin="round"/><path d="M19 36h22l5 20H14z" fill="#e23b5a" stroke="#7a1830" stroke-width="2.5" stroke-linejoin="round"/><circle cx="30" cy="47" r="4" fill="#fff"/>',
peine:'<path d="M20 3h9v54h-9a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4z" fill="#8a5bd6" stroke="#4a2a8a" stroke-width="2.500" stroke-linejoin="round"/><path d="M29 7h14M29 13h14M29 19h14M29 25h14M29 31h14M29 37h14M29 43h14M29 49h14M29 54h14" stroke="#4a2a8a" stroke-width="3" stroke-linecap="round"/>',
cepillo:'<path d="M27 30h7l2 26a4 4 0 0 1-11 0z" fill="#d99a4e" stroke="#7a4a14" stroke-width="2.500" stroke-linejoin="round"/><rect x="18" y="21" width="25" height="10" rx="3" fill="#9fb3c4" stroke="#4d6b80" stroke-width="2.500"/><path d="M19 21V6l4 3 4-6 4 5 4-5 4 6 3-3v15z" fill="#46b8c9" stroke="#14606c" stroke-width="2.500" stroke-linejoin="round"/>',
martillo:'<rect x="27" y="20" width="8" height="37" rx="3" fill="#d99a4e" stroke="#7a4a14" stroke-width="2.500"/><path d="M13 7h27c7 0 11 4 12 10l-10-1v5H13z" fill="#9fb3c4" stroke="#34495a" stroke-width="2.500" stroke-linejoin="round"/>',
destornillador:'<path d="M27 26h6v30l-3 3-3-3z" fill="#9fb3c4" stroke="#34495a" stroke-width="2"/><rect x="21" y="3" width="18" height="24" rx="6" fill="#fab728" stroke="#7a5200" stroke-width="2.500"/><path d="M27 8v14M33 8v14" stroke="#7a5200" stroke-width="2"/>'},
SEN='<path d="M22 44 8 62h48L42 44z" fill="#ff5a4d" opacity=".35"/><rect x="29" y="2" width="6" height="9" rx="2" fill="#4d6b80"/><rect x="9" y="10" width="46" height="34" rx="9" fill="#9fb3c4" stroke="#34495a" stroke-width="2.500"/><rect x="16" y="16" width="32" height="21" rx="6" fill="#0a4f80"/><circle cx="26" cy="25" r="3" fill="#8fe3ff"/><circle cx="38" cy="25" r="3" fill="#8fe3ff"/><path d="M27 31q5 4 10 0" fill="none" stroke="#8fe3ff" stroke-width="2" stroke-linecap="round"/>',
BRA='<rect x="20" y="0" width="40" height="12" rx="3" fill="#34495a"/><path d="M40 12v26L62 60" fill="none" stroke="#34495a" stroke-width="15" stroke-linejoin="round" stroke-linecap="round"/><path d="M40 12v26L62 60" fill="none" stroke="#9fb3c4" stroke-width="9" stroke-linejoin="round" stroke-linecap="round"/><circle cx="40" cy="38" r="7" fill="#fab728" stroke="#34495a" stroke-width="2.500"/><path d="M62 60 52 74l4 10M62 60l12 12-2 12" fill="none" stroke="#34495a" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>';
function fabrica(){
  const S7='Sesión 7 · Reto (versión corta)',S10='Sesión 10 · Una sola pregunta',BAN=['evento','cuando clic en {bandera}'];
  const L1=[['bombilla',40,90,'la bombilla'],['licuadora',40,180,'la licuadora'],['peine',60,90,'el peine'],['cepillo',20,0,'el cepillo']],
    L2=[['bombilla',40,90],['licuadora',60,90],['peine',40,180],['cepillo',20,90],['bombilla',60,90],['licuadora',40,90]];
  const buena=p=>p[1]===40&&p[2]===90,FR=640,vivo=()=>{const v=++E.vuelta;return()=>v===E.vuelta};
  let mio=[],sitio='sep',tam='= ‹40›',une='y',logros=new Set(),intentos=0,caja;
  const E=motor([['Vívelo','conveyor_belt'],['Prográmalo','extension'],['Decídelo','local_shipping'],['Guíalo','forum']],[vivir,armar,decidir,guiar]);
  const res=(t,k)=>{const r=$('#res');if(r){r.textContent=t;r.className=k||''}};
  /* Escena: arriba la banda con los productos; abajo, dos cajas. o.datos muestra tamaño y dirección */
  const X=(i,n)=>(i+.5)*100/n;
  function escena(t,L,o={}){caja={e:[],d:[]};$('#vida').innerHTML=`<div class="tit"><span>${t}</span><b id="res"></b></div><div class="fab ${o.datos?'datos':''} ${L.length>4?'seis':L.length<2?'uno':''}" id="fab"><i class="banda"></i><div class="caja e ${o.camion?'camion':''}"><b>${ico(o.camion?'local_shipping':'package_2')}${o.camion?'Camión':'Empaque'}</b></div><div class="caja d"><b>${ico('delete')}Descarte</b></div>${o.sensor===0?'':`<div class="sen" id="sen" style="left:${X(0,L.length)}%">${sv(SEN,64,64)}</div>`}${L.map((p,i)=>`<div class="pz" id="pz${i}" data-p="${p[0]}" style="left:${X(i,L.length)}%;--k:${.5+p[1]/110};--r:${p[2]-90}deg">${sv(PZ[p[0]],60,60)}<small><span><i>tamaño</i><i>tam.</i> ${p[1]} %</span><span><i>dirección</i><i>dir.</i> ${p[2]}°</span></small></div>`).join('')}</div>`;try{TT_NAVE($('#fab'))}catch(e){}}
  /* Lleva el producto i a la caja e (empaque) o d (descarte), al primer puesto libre */
  function lleva(i,k){const z=$('#pz'+i);if(!z)return;const seis=$('#fab').classList.contains('seis');['e','d'].forEach(c=>{const n=caja[c].indexOf(i);if(n>=0)caja[c][n]=null});let n=caja[k].findIndex(x=>x==null);if(n<0)n=caja[k].length;caja[k][n]=i;z.classList.add('en');z.style.left=$('#fab').classList.contains('uno')?(k==='e'?25:75)+'%':(k==='e'?1.5:51.5)+47*((n%3)+.5)/3+'%';z.style.top=seis?(n<3?66:81.5)+'%':$('#fab').classList.contains('uno')?'68%':'66%'}
  /* Programas: cada fila es [cat, texto, nivel]; camino(p) da las filas que se ejecutan y a dónde mandan */
  const EM=n=>['movimiento','ve a ‹Empaque›',n],DE=n=>['movimiento','ve a ‹Descarte›',n],NO=n=>['control','si no',n];
  const Q={t:['control','si tamaño = ‹40› entonces'],d:['control','si dirección = ‹90› entonces']},ok={t:p=>p[1]===40,d:p=>p[2]===90};
  function prog(m,a='t',b='d'){const A=Q[a],B=Q[b],oa=ok[a],ob=ok[b];
    if(m==='sep')return{f:[BAN,A,EM(1),NO(0),DE(1),B,EM(1),NO(0),DE(1)],c:p=>[[1],oa(p)?[2,'e']:[4,'d'],[5],ob(p)?[6,'e']:[8,'d']]};
    if(m==='ent')return{f:[BAN,A,[...B,1],EM(2),NO(1),DE(2),NO(0),DE(1)],c:p=>oa(p)?[[1],[2],ob(p)?[3,'e']:[5,'d']]:[[1],[7,'d']]};
    return{f:[BAN,A,EM(1),NO(0),[...B,1],EM(2),NO(1),DE(2)],c:p=>oa(p)?[[1],[2,'e']]:[[1],[4],ob(p)?[5,'e']:[7,'d']]}}
  const pila=(f,n=[])=>`<div class="pila">${f.map(([c,t,k],i)=>`<span class="tt-bloque ${k?'dentro':''} ${k>1?'dentro'+k:''} ${n.includes(i)?'nuevo':''}" data-cat="${c}" data-i>${bl(t)}</span>`).join('')}</div>`;
  const marca=i=>document.querySelectorAll('#hoja [data-i]').forEach((e,k)=>e.classList.toggle('corre',k===i));
  /* Pasa cada producto por el programa. Devuelve dónde quedó cada uno */
  async function correr(L,P,v,ms=FR){const fin=[];await esperar(250);for(let i=0;i<L.length;i++){if(!v())return null;const s=$('#sen');if(s)s.style.left=X(i,L.length)+'%';await esperar(ms*.6);for(const [r,k] of P.c(L[i])){if(!v())return null;marca(r);if(s)s.classList.toggle('escanea',!k);if(k){lleva(i,k);fin[i]=k}await esperar(ms)}}marca(-1);const se=$('#sen');if(se)se.classList.remove('escanea');await esperar(250);return v()?fin:null}
  const mal=i=>{const e=$('#pz'+i);if(e)e.classList.add('mal')};

  // 1. Vívelo: decidir a ojo, sin una regla
  function vivir(){E.alTocar=E.alElegir=null;mio=[];escena('La banda',L1);E.tapa('rule','La fábrica todavía<br>no tiene una regla');turno(0)}
  function turno(i){const s=$('#sen');if(s)s.style.left=X(i,4)+'%';
    E.decir((i?'':'El grupo de Nora convirtió el salón en una fábrica, y Max revisa lo que llega por la banda. Hoy le ayudas tú. ')+`¿Qué haces con <b>${L1[i][3]}</b>?`,[['A empaque','e','package_2'],['A descarte','d','delete']].map(([t,k,ic])=>[t,()=>{mio[i]=k;lleva(i,k);i<3?turno(i+1):compara()},'',ic]))}
  function compara(){const mi=mio.map((k,i)=>k==='e'?i:-1).filter(i=>i>=0),n=mi.length,eva=String(mi)==='0,2'?[0,1]:[0,2];
    E.decir(`${n?`Tú empacaste ${['','un producto','dos','tres','los cuatro'][n]}`:'Tú no empacaste ninguno'}. Eva revisó los mismos y empacó ${L1[eva[0]][3]} y ${L1[eva[1]][3]}. ¿Quién acertó? No se puede saber: <b>nadie había dicho qué es un producto bueno</b>.`,[['Ver la regla de Nora',regla,'p','rule']])}
  function regla(){escena('La banda',L1,{datos:1});$('#hoja').innerHTML=`<div class="tapa regla">${ico('rule')}<span>«Se empaca solo lo que tiene tamaño <b>40 %</b> y está <b>de pie</b>».<small>En mBlock, el tamaño es un porcentaje del dibujo original y la dirección se mide en grados: de pie son <b>90°</b>.</small></span></div>`;
    E.decir('Nora escribe la regla en el tablero. Ahora cada producto muestra sus dos datos, y todos deciden igual. <b>¿Cuáles se empacan?</b> Piénsalo antes de pasar la regla a mBlock.',[['Pasar la regla a mBlock',()=>E.ir(1),'p','extension']])}

  // 2. Prográmalo: una pregunta por cada condición. El lugar de la segunda lo cambia todo
  function pinta1(n){E.mblock({obj:'Cada producto',ses:S7,cls:'alta',prog:pila(prog(sitio).f,n),abajo:E.bandera()})}
  function armar(){sitio='sep';E.alElegir=null;escena('La banda',L1,{datos:1});pinta1();E.alTocar=t=>{if(t==='run')corre1()};
    E.decir('La regla tiene dos condiciones, y el programa tiene una pregunta para cada una. Parece completo. <b>Presiona la bandera verde</b> y mira en qué caja termina cada producto.')}
  const lugares=()=>[['Dentro del primer «entonces»','ent','subdirectory_arrow_right'],['Dentro del primer «si no»','sin','subdirectory_arrow_right']].map(([t,k,i])=>[t,()=>{vivo();sitio=k;escena('La banda',L1,{datos:1});pinta1(k==='ent'?[2,3,4,5]:[4,5,6,7]);E.decir((k==='ent'?'Ahora la segunda pregunta solo se hace <b>si la primera se cumple</b>.':'Ahora la segunda pregunta solo se hace <b>si la primera no se cumple</b>.')+' <b>Presiona la bandera verde</b> y compara.',lugares())},sitio===k?'sel':'',i]);
  async function corre1(){const v=vivo(),s=sitio;escena('La banda',L1,{datos:1});E.decir('El sensor revisa cada producto y el programa decide…');const r=await correr(L1,prog(s),v);if(!r)return;
    const m=r.map((k,i)=>(k==='e')!==buena(L1[i])?i:-1).filter(i=>i>=0);m.forEach(mal);res(m.length?(m.length>1?'Se colaron dos':'Se coló uno'):'¡Regla cumplida!',m.length?'no':'si');
    if(s==='sep')return E.decir('El <b>peine</b> tiene tamaño 60 % y está en empaque. Había ido al descarte, pero la segunda pregunta lo sacó: está de pie. Separadas, las dos preguntas se hacen <b>siempre</b>, y vale la última. ¿Dónde pondrías la segunda?',lugares());
    if(s==='sin')return E.decir('La <b>licuadora</b> tiene tamaño 40 % y pasó: nadie revisó si estaba de pie. El <b>peine</b> es más grande, pero la segunda pregunta lo dejó pasar. Así <b>basta con cumplir una</b> condición. Prueba el otro lugar.',lugares());
    E.decir('Solo pasa la bombilla: la segunda pregunta se hace <b>si la primera se cumple</b>, y así se exigen las dos. Es un <b>condicional anidado</b>. Con las preguntas separadas, tres de cuatro productos quedaban bien: por eso el error se nota tarde.',[['Preparar un pedido',()=>E.ir(2),'p','local_shipping']])}

  // 3. Decídelo: la misma regla en una sola pregunta. Hay dos reglas que sirven
  const okT=p=>({'= ‹40›':p[1]===40,'> ‹30›':p[1]>30,'< ‹50›':p[1]<50})[tam],pasa=p=>une==='y'?okT(p)&&p[2]===90:okT(p)||p[2]===90;
  const prog2=()=>({f:[BAN,['control',`si tamaño ${tam} ${une} dirección = ‹90› entonces`],['movimiento','ve a ‹Camión›',1],NO(0),DE(1)],c:p=>[[1],pasa(p)?[2,'e']:[4,'d']]});
  function pinta2(){E.mblock({obj:'Cada producto',ses:S10,top:E.radios('tam','Tamaño (%)',[['= ‹40›','= 40'],['> ‹30›','> 30'],['< ‹50›','< 50']],tam)+E.radios('une','Unir con',[['y','y'],['o','o']],une),prog:pila(prog2().f),abajo:E.bandera()})}
  function decidir(){tam='= ‹40›';une='y';logros=new Set();intentos=0;const pon=()=>{escena('El pedido',L2,{datos:1,camion:1});pinta2()};pon();E.alTocar=t=>{if(t==='run')corre2()};
    E.alElegir=(n,x)=>{vivo();if(n==='tam')tam=x;else une=x;pon();E.decir('Con esta regla, ¿cuáles subirían al camión? Cuéntalos y <b>presiona la bandera verde</b> para comprobarlo.')};
    E.decir('Llega un pedido: el camión sale con <b>3 productos o más</b>, y <b>ninguno tumbado</b>, porque se rompe. Las dos condiciones caben en una sola pregunta, unidas con «y» o con «o». <b>Presiona la bandera verde</b> o cambia la regla antes.')}
  async function corre2(){const v=vivo(),t=tam,u=une;escena('El pedido',L2,{datos:1,camion:1});E.decir('El sensor revisa el pedido…');const r=await correr(L2,prog2(),v,360);if(!r)return;intentos++;
    const n=r.filter(k=>k==='e').length,call=[['Max te llama',()=>E.ir(3),'p','back_hand']],ya=logros.size||intentos>2?call:[];
    if(u==='o'){mal(2);res('Un producto tumbado','no');return E.decir('Subieron los seis, y el peine va <b>tumbado</b>. Con «o» basta con cumplir <b>una</b> condición, y el peine cumple la del tamaño. ¿Qué cambiarías?',ya)}
    if(n<3){res('Faltan productos','no');return E.decir('Van de pie, pero son <b>2</b> y el camión espera 3. La regla está bien escrita; es demasiado estricta para este pedido. ¿Qué cambiarías?',ya)}
    logros.add(t);res(`¡Sale con ${n}!`,'si');E.decir((t[0]==='>'?'¡El camión sale! Tu regla acepta medianos y grandes, siempre de pie.':'¡El camión sale! Tu regla acepta medianos y pequeños, siempre de pie.')+(logros.size>1?' Ya encontraste las dos reglas que funcionan: <b>cuál usar lo decide Max</b>, según lo que pidió el cliente.':' Hay otra regla que también funciona. <b>Cuál usar lo decide Max</b>, según lo que pidió el cliente.'),call)}

  // 4. Guíalo: el mismo error del momento 2, con otro orden y otro producto
  const LI=[L1[1]],MAL=()=>prog('sep','d','t'),BIEN=()=>prog('ent','d','t'),S8='Sesión 8 · Reto (versión corta)';
  /* Las dos preguntas separadas van lado a lado: así el programa completo cabe junto a las tres respuestas */
  const suyo=(P,n,dos)=>E.mblock({obj:'Licuadora',ses:S7,cls:'alta',prog:dos?`<div class="dos">${pila(P.f.slice(0,5))}<span class="luego">y después</span>${pila(P.f.slice(5))}</div>`:pila(P.f,n)});
  function guiar(){E.alTocar=E.alElegir=null;escena('La licuadora de Max',LI,{datos:1});suyo(MAL(),[],1);lleva(0,'e');mal(0);res('Se coló','no');
    E.guiar(`Max programó la licuadora en el orden de la guía: primero la dirección y luego el tamaño. Te llama:<span class="cita">«Profe, está tumbada y va al descarte, pero enseguida se pasa a empaque. ¡No me hace caso!»</span><b>¿Qué le dices?</b>`,[['¿Cuál es la última orden que recibe tu licuadora?',preg],['Mete la segunda pregunta dentro del «entonces» de la primera',dar],['Préstame el ratón y te acomodo los bloques en su lugar',hacer]],guiar)}
  async function arregla(v){escena('La licuadora de Max',LI,{datos:1});suyo(BIEN(),[2,3,4,5]);const r=await correr(LI,BIEN(),v,900);if(r)res('Va al descarte','si');return r}
  const taller=(f,n,estado,txt)=>{E.mblock({obj:'Martillo',ses:S8,cls:'alta mini',prog:f.length?pila(f):'<p class="nada">Aquí van los bloques</p>',abajo:'<span class="tecla">El martillo: 60 % · Tamaño_Mínimo: 50</span>'});
    $('#vida').innerHTML=`<div class="tit"><span>La clase siguiente</span><b id="res"></b></div><div class="fab taller" id="fab"><i class="mesa"></i><p class="glo quiere">Max quiere contar solo las herramientas de tamaño mayor que 50 % que atrapa el brazo</p><div class="bra ${estado}">${sv(BRA,80,90)}</div><div class="hta m">${sv(PZ.martillo,60,60)}</div><div class="hta s">${sv(PZ.destornillador,60,60)}</div><p class="cnt">Aceptadas <b>${n}</b></p></div>`;try{TT_NAVE($('#fab'))}catch(e){}if(n>9&&!matchMedia('(prefers-reduced-motion:reduce)').matches){const b=$('.cnt b');let k=0;const t=setInterval(()=>{if(!b.isConnected||k>=n)return clearInterval(t);b.textContent=++k},90)}res(txt,estado==='toca'?'si':'no')};
  const TOC=['control','si ¿tocando Brazo_Robot? entonces',1],GRA=k=>['control','si tamaño > Tamaño_Mínimo entonces',k],SUM=k=>['variable','cambia Aceptadas ‹1› unidades',k];
  async function preg(v){escena('La licuadora de Max',LI,{datos:1});suyo(MAL(),[],1);E.decir('Max sigue la licuadora con el dedo por su programa, orden por orden…');if(!await correr(LI,MAL(),v,1000))return;mal(0);
    E.decir(`${M('Max:')} «¡La última la manda a empaque! La segunda pregunta solo debería hacerse si está de pie». Mueve el bloque y prueba otra vez…`);await esperar(3200);if(!v())return;if(!await arregla(v))return;await esperar(1500);if(!v())return;
    taller([BAN,['control','para siempre'],TOC,GRA(2),SUM(3),['apariencia','oculta',3]],1,'toca','¡Cuenta bien!');E.fin('En la clase siguiente, Max sigue el martillo con el dedo <b>antes</b> de presionar la bandera. Hiciste lo que haría Nora: no le dijiste dónde iba el bloque, le ayudaste a ver qué hacía su programa.')}
  async function dar(v){E.decir('Max mueve los bloques y presiona la bandera…');if(!await arregla(v))return;E.decir('Funciona, y Max te da las gracias. En la clase siguiente programa un brazo que cuenta herramientas…');await esperar(3800);if(!v())return;
    taller([BAN,['control','para siempre'],TOC,['apariencia','di ‹¡La tengo!›',2],GRA(1),SUM(2)],48,'lejos','Cuenta de más');E.decir('…y vuelve a separar las dos preguntas: el contador sube aunque el brazo no ha tocado nada. Recordó dónde iba el bloque en la licuadora, pero no por qué.',[E.otra()])}
  async function hacer(v){E.decir('Acomodas los bloques por él y presionas la bandera…');if(!await arregla(v))return;E.decir('Funciona. Max sonríe y sigue. En la clase siguiente programa un brazo que cuenta herramientas…');await esperar(3800);if(!v())return;
    taller([],0,'lejos','Sin programa');E.decir('…y levanta la mano <b>antes de intentarlo</b>: «Profe, ¿me acomodas los bloques?». Vio el programa listo, pero no supo qué fallaba.',[E.otra()])}
  E.ir(0)}
/* ---------- C03 · El parque solar: de copiar uno por uno a un ciclo dentro de otro ---------- */
function parque(){
  const S15='Sesión 15 · Reto (versión corta)',BAN=['evento','cuando clic en {bandera}'],vivo=()=>{const v=++E.vuelta;return()=>v===E.vuelta};
  let S,sitio='no',filas=4,porf=5,logros=new Set(),intentos=0,puestos=0;
  const E=motor([['Vívelo','solar_power'],['Prográmalo','extension'],['Decídelo','tune'],['Guíalo','forum']],[vivir,armar,decidir,guiar]);
  const res=(t,k)=>{const r=$('#res');if(r){r.textContent=t;r.className=k||''}};
  function escena(t,o={}){$('#vida').innerHTML=`<div class="tit"><span>${t}</span><b id="res"></b></div><div class="fab viva sol" id="sol"><p class="cnt"><span id="q">${o.edificio?'Ventanas':'Paneles'}</span> <b id="n">0</b></p>${o.nota?`<p class="glo quiere">${o.nota}</p>`:''}</div>`;S={pon(){},luz(){},distintos:()=>0};try{S=TT_SOL($('#sol'),o)}catch(e){}}
  const pon=(x,y,meta)=>{S.pon(x,y);const n=$('#n');if(n)n.textContent=+n.textContent+1;if(meta)S.luz(Math.min(1,S.distintos()/meta))};
  /* Bloques: cada fila es [cat, texto, nivel]. Las letras dicen qué hace cada una al ejecutar */
  const RE=(n,k)=>['control',`repite ‹${n}›`,k],CX=(n,k)=>['movimiento',`cambia x ‹${n}› unidades`,k],CY=(n,k)=>['movimiento',`cambia y ‹${n}› unidades`,k],FX=(n,k)=>['movimiento',`fija x a ‹${n}›`,k],VE=(x,y)=>['movimiento',`ve a x: ‹${x}›, y: ‹${y}›`],CL=k=>['control','crea un clon de ‹este objeto›',k];
  const pila=(f,n=[])=>`<div class="pila">${f.map(([c,t,k],i)=>`<span class="tt-bloque ${k?'dentro':''} ${k>1?'dentro'+k:''} ${n.includes(i)?'nuevo':''}" data-cat="${c}" data-i>${bl(t)}</span>`).join('')}</div>`;
  const marca=i=>document.querySelectorAll('#hoja [data-i]').forEach((e,k)=>e.classList.toggle('corre',k===i));
  /* p: {f:filas del programa, A, B:vueltas, ini:[x,y], af:[[fila,dx,dy,x fija]…] antes del ciclo de adentro, de:[…] dentro, cl:fila del clon, ra, rb} */
  async function correr(p,v,meta,ms=70){let [x,y]=p.ini;const paso=([i,dx,dy,fx])=>{marca(i);if(fx!=null)x=fx;x+=dx||0;y+=dy||0;x=Math.max(-225,Math.min(225,x));y=Math.max(-170,Math.min(170,y))};await esperar(350);marca(1);await esperar(250);
    for(let a=0;a<p.A;a++){marca(p.ra);await esperar(ms*2);for(const q of p.af){if(!v())return false;paso(q);await esperar(ms*2.500)}for(let b=0;b<p.B;b++){if(!v())return false;marca(p.rb);await esperar(ms*.4);for(const q of p.de){paso(q);await esperar(ms*.7)}marca(p.cl);pon(x,y,meta);await esperar(ms)}}marca(-1);await esperar(650);return v()}
  const parq=(m,A,B,dy)=>{const base=[BAN,VE(-225,30),RE(A)];
    if(m==='no')return{f:[...base,RE(B,1),CX(70,2),CL(2)],A,B,ini:[-225,0],af:[],de:[[4,70]],cl:5,ra:2,rb:3};
    if(m==='ad')return{f:[...base,RE(B,1),CY(dy,2),FX(-225,2),CX(70,2),CL(2)],A,B,ini:[-225,30],af:[],de:[[4,0,dy],[5,0,0,-225],[6,70]],cl:7,ra:2,rb:3};
    return{f:[...base,CY(dy,1),FX(-225,1),RE(B,1),CX(70,2),CL(2)],A,B,ini:[-225,30],af:[[3,0,dy],[4,0,0,-225]],de:[[6,70]],cl:7,ra:2,rb:5}};

  // 1. Vívelo: poner los paneles a mano
  function vivir(){E.alTocar=E.alElegir=null;puestos=0;escena('La casa de 4 personas');E.tapa('solar_power','El parque se arma<br>a mano, panel por panel');
    E.decir('En esta casa viven <b>4 personas</b>. El grupo de Nora calculó que necesita <b>20 paneles</b>, y Max los va a poner uno por uno. Ayúdale a empezar.',[['Poner un panel',mano,'p','add']])}
  function mano(){if(puestos>=20)return;pon(-155+70*(puestos%5),-10-40*Math.floor(puestos/5),20);puestos++;const mas=['Poner otro panel',mano,puestos<5?'p':'','add'],ver=['Ver el programa de Max',()=>E.ir(1),'p','extension'];
    if(puestos===20){res('Casa con luz','si');return E.decir('¡Los 20! La casa tiene luz, y te costó <b>20 clics</b>. Si mañana llega una familia más grande, tendrías que empezar otra vez. ¿Cómo lo haría un programa?',[ver])}
    if(puestos<5)return E.decir(`${puestos===1?'Llevas 1 panel':`Llevas ${puestos} paneles`} de 20. ${puestos<3?'La casa apenas se ilumina.':'Falta casi todo el parque.'}`,[mas]);
    E.decir(`Llevas ${puestos} de 20, clic por clic. ¿Y si mañana llega una familia más grande? Tendrías que empezar otra vez. <b>¿Cómo lo haría un programa?</b>`,[mas,ver])}

  // 2. Prográmalo: dónde van los bloques que cambian de fila
  function pinta1(n){E.mblock({obj:'Panel',ses:S15,cls:'alta',prog:pila(parq(sitio,4,5,-40).f,n),abajo:E.bandera()})}
  function armar(){sitio='no';E.alElegir=null;escena('La casa de 4 personas');pinta1();E.alTocar=t=>{if(t==='run')corre1()};
    E.decir('Un <b>clon</b> es una copia que el programa crea solo. Max pidió 4 veces una fila de 5 paneles: son 20, y la cuenta está bien. <b>Presiona la bandera verde</b> y mira cómo queda el parque.')}
  const lugares=()=>[['En el «repite» de afuera','af','looks_one'],['En el «repite» de adentro','ad','looks_two']].map(([t,k])=>[t,()=>{vivo();sitio=k;escena('La casa de 4 personas');pinta1(k==='af'?[3,4]:[4,5]);E.decir(`Los dos bloques quedaron en el «repite» de ${k==='af'?'afuera':'adentro'}. ¿Qué forma tendrá el parque? <b>Presiona la bandera verde</b>.`,lugares())},sitio===k?'sel':'','subdirectory_arrow_right']);
  async function corre1(){const v=vivo(),s=sitio;escena('La casa de 4 personas');E.decir('El programa crea los clones, uno tras otro…');if(!await correr(parq(s,4,5,-40),v,20))return;
    if(s==='no'){res('Una sola fila','no');return E.decir('Salieron los 20, pero en <b>una sola fila</b>: no caben, y los últimos quedaron uno encima de otro. Faltan dos bloques: bajar a la fila siguiente y volver al inicio. ¿Dónde irían?',lugares())}
    if(s==='ad'){res('Una sola columna','no');return E.decir('Ahora baja y vuelve al inicio <b>con cada panel</b>, no con cada fila. Por eso salió una columna, y los últimos quedaron uno encima de otro. Prueba el otro lugar.',lugares())}
    res('Casa con luz','si');E.decir('¡4 filas de 5! Lo que va en el «repite» de afuera pasa <b>una vez por fila</b>; lo de adentro, <b>una vez por panel</b>. Un ciclo dentro de otro es un <b>ciclo anidado</b>.',[['Atender a otra familia',()=>E.ir(2),'p','groups']])}

  // 3. Decídelo: dos formas de llegar a 30
  const prog2=()=>parq('af',filas,porf,-30);
  function pinta2(){E.mblock({obj:'Panel',ses:'Sesión 15 · Otra familia',cls:'alta mini',top:E.radios('fil','Filas',[[4,'4'],[5,'5'],[6,'6']],filas)+E.radios('por','En cada fila',[[4,'4 paneles'],[5,'5 paneles'],[6,'6 paneles']],porf),prog:pila(prog2().f),abajo:E.bandera()})}
  function decidir(){filas=4;porf=5;logros=new Set();intentos=0;const nueva=()=>{escena('La casa de 6 personas');pinta2()};nueva();E.alTocar=t=>{if(t==='run')corre2()};
    E.alElegir=(n,x)=>{vivo();if(n==='fil')filas=+x;else porf=+x;nueva();E.decir('¿Cuántos paneles saldrán con estos números? Haz la cuenta y <b>presiona la bandera verde</b> para comprobarla.')};
    E.decir('Llega una familia de <b>6 personas</b>: necesita <b>30 paneles</b>. Cambia cuántas filas hay y cuántos paneles lleva cada una. <b>Presiona la bandera verde</b> cuando quieras probar.')}
  async function corre2(){const v=vivo(),f=filas,c=porf,n=f*c;escena('La casa de 6 personas');E.decir('El programa arma el parque…');if(!await correr(prog2(),v,30,42))return;intentos++;const call=[['Max te llama',()=>E.ir(3),'p','back_hand']],ya=logros.size||intentos>2?call:[];
    if(n<30){res(`Faltan ${30-n}`,'no');return E.decir(`${f} filas de ${c} son <b>${n}</b> paneles. Faltan ${30-n}, y una parte de la casa sigue sin luz. ¿Qué cambiarías?`,ya)}
    if(n>30){res(`Sobran ${n-30}`,'no');return E.decir(`${f} filas de ${c} son <b>${n}</b>. La casa tiene luz, pero sobran ${n-30} paneles, y cada uno cuesta. ¿Cómo llegas a 30 justos?`,ya)}
    logros.add(f);res('¡30 justos!','si');E.decir((f===6?'¡6 filas de 5! Así está en la guía: el «repite» de afuera usa la variable <b>Habitantes</b>, y el parque cambia solo con cada familia.':'¡5 filas de 6! Son los mismos 30 paneles, con otra forma.')+(logros.size>1?' Ya encontraste las dos. <b>Cuál usar lo decide Max</b>, según el terreno.':' Hay otra forma de llegar a 30. <b>Cuál usar lo decide Max</b>, según el terreno.'),call)}

  // 4. Guíalo: el mismo error del momento 2, con otro bloque y otra forma
  const MAL=()=>({f:[BAN,VE(-225,30),RE(3),FX(-225,1),RE(5,1),CX(70,2),CY(-45,2),CL(2)],A:3,B:5,ini:[-225,30],af:[[3,0,0,-225]],de:[[5,70],[6,0,-45]],cl:7,ra:2,rb:4}),
    BIEN=()=>({f:[BAN,VE(-225,30),RE(3),FX(-225,1),CY(-45,1),RE(5,1),CX(70,2),CL(2)],A:3,B:5,ini:[-225,30],af:[[3,0,0,-225],[4,0,-45]],de:[[6,70]],cl:7,ra:2,rb:5});
  const suyo=(p,n)=>E.mblock({obj:'Panel',ses:S15,cls:'alta mini',prog:pila(p.f,n)}),CASA3='La casa de 3 personas';
  function guiar(){E.alTocar=E.alElegir=null;escena(CASA3);suyo(MAL());let x,y=30;for(let a=0;a<3;a++){x=-225;for(let b=0;b<5;b++){x+=70;y=Math.max(-170,y-45);pon(x,y,15)}}res('No son filas','no');
    E.guiar(`Max arma el parque de una casa de 3 personas: 3 filas de 5 paneles. Te llama:<span class="cita">«Profe, me salió una escalera y los demás quedaron amontonados. ¡Y la cuenta está bien!»</span><b>¿Qué le dices?</b>`,[['¿Cuántas veces baja el panel mientras arma una sola fila?',preg],['Saca el «cambia y» del «repite» de adentro y ponlo afuera',dar],['Déjame el ratón un momento y te lo dejo funcionando',hacer]],guiar)}
  async function arregla(v,n=[4]){escena(CASA3);suyo(BIEN(),n);const r=await correr(BIEN(),v,15,80);if(r)res('Casa con luz','si');return r}
  const obra=async(f,p,v,txt,k)=>{E.mblock({obj:'Ventana',ses:'Proyecto de Max',cls:'alta mini',prog:f.length?pila(f):'<p class="nada">Aquí van los bloques</p>'});escena('Su proyecto: el edificio',{edificio:1,nota:'Meta: 4 pisos de 3 ventanas'});if(p&&!await correr(p,v,0,90))return false;res(txt,k);return true},
    EDB=()=>{const f=[BAN,VE(-100,-110),RE(4),CY(45,1),FX(-100,1),RE(3,1),CX(50,2),CL(2)];return[f,{A:4,B:3,ini:[-100,-110],af:[[3,0,45],[4,0,0,-100]],de:[[6,50]],cl:7,ra:2,rb:5}]},
    EDM=()=>{const f=[BAN,VE(-100,-110),RE(4),CY(45,1),FX(-100,1),CX(50,1),RE(3,1),CL(2)];return[f,{A:4,B:3,ini:[-100,-110],af:[[3,0,45],[4,0,0,-100],[5,50]],de:[],cl:7,ra:2,rb:6}]};
  async function preg(v){escena(CASA3);suyo(MAL());E.decir('Max sigue su programa con el dedo y va contando cada vez que el panel baja…');if(!await correr(MAL(),v,15,130))return;
    E.decir(`${M('Max:')} «¡Baja cinco veces en la misma fila! Tiene que bajar una sola vez, antes de empezarla». Mueve el bloque y prueba otra vez…`);await esperar(3200);if(!v())return;if(!await arregla(v))return;await esperar(1300);if(!v())return;
    E.decir('Para su proyecto, Max quiere un edificio con las ventanas encendidas. Primero dibuja un piso en papel…');const [f,p]=EDB();if(!await obra(f,p,v,'¡12 ventanas!','si'))return;E.fin('Max dibujó <b>un solo piso</b> en papel y decidió qué iba adentro y qué iba afuera. Hiciste lo que haría Nora: no le dijiste qué bloque mover, le ayudaste a contar qué hacía su programa.')}
  async function dar(v){E.decir('Max saca el bloque y presiona la bandera…');if(!await arregla(v))return;E.decir('Funciona, y Max te da las gracias. Para su proyecto quiere un edificio con las ventanas encendidas…');await esperar(3000);if(!v())return;const [f,p]=EDM();if(!await obra(f,p,v,'Se ven 4 de 12','no'))return;
    E.decir('…y saca del «repite» de adentro <b>todo</b> lo que mueve la ventana: las tres de cada piso quedan una encima de otra. Recordó que había que sacar un bloque, pero no por qué.',[E.otra()])}
  async function hacer(v){E.decir('Mueves el bloque por él y presionas la bandera…');if(!await arregla(v))return;E.decir('Funciona. Max sonríe y sigue. Para su proyecto quiere un edificio con las ventanas encendidas…');await esperar(3000);if(!v())return;await obra([],null,v,'Sin programa','no');
    E.decir('…y levanta la mano <b>antes de intentarlo</b>: «Profe, ¿me lo deja funcionando?». Vio el parque listo, pero no supo qué fallaba.',[E.otra()])}
  E.ir(0)}
Object.entries({pecera,fabrica,parque}).forEach(([k,f])=>TT_ESPEJO[k]={get html(){return shell()},py:true,iniciar:f});
})();
/* ===== Plantillas del esqueleto generalizable =====
   Cada recurso es un HTML casi vacío con un bloque de datos:
     <main class="tt-frame tt-root" id="tt"></main>
     <script type="application/json" id="tt-datos">{ "plantilla": "tarjetas", ... }</script>
   Este script dibuja la pantalla según "plantilla". El contenido cambia por curso;
   el código es el mismo para los 53 cursos. */
(function () {
  var TT = window.TT;
  var LINEAS = {
    iconografico: { nombre: 'Coding', icono: 'touch_app', motor: 'flechas' },
    bloques: { nombre: 'Coding', icono: 'extension', motor: 'bloques' },
    script: { nombre: 'Script', icono: 'terminal', motor: 'python' },
    diseno: { nombre: 'Digital Skills', icono: 'view_in_ar', motor: 'hotspots' },
    ofimatica: { nombre: 'Digital Skills', icono: 'table_chart', motor: 'hoja' }
  };
  var MOMENTOS = {
    entender: ['Entender', 'lightbulb'], fijar: ['Fijar', 'style'],
    practicar: ['Practicar', 'code'], mediar: ['Mediar', 'forum'], kay: ['Tutor Kay', 'smart_toy'],
    empatizar: ['Empatizar', 'hearing'], definir: ['Definir', 'edit_note'], idear: ['Idear', 'lightbulb'], prototipar: ['Prototipar', 'construction'], evaluar: ['Evaluar', 'task_alt']
  };
  var FASES = [['empatizar', 'Empatizar'], ['definir', 'Definir'], ['idear', 'Idear'], ['prototipar', 'Prototipar'], ['evaluar', 'Evaluar']];
  TT.LINEAS = LINEAS; TT.MOMENTOS = MOMENTOS; TT.FASES = FASES;

  /* --- utilidades --- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  /* Texto enriquecido mínimo para el equipo de contenido: `código` y **negrita**. */
  function rt(s) { return esc(s).replace(/`([^`]+)`/g, '<code class="tt-c">$1</code>').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\*([^*\s][^*]*)\*/g, '<em>$1</em>'); }
  /* Tutor Kay usa su búho oficial (SVG de la marca), dibujado del color del texto */
  var KAY_SVG = '<svg viewBox="-0.5 -0.5 29 38.5" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke-miterlimit="10" style="display:block"><path d="M14.0985 11.8245C14.0985 11.8245 24.0793 9.84938 27.4465 0.754814C27.4477 0.75163 27.4441 0.748446 27.4413 0.750834C27.2646 0.919606 24.8093 3.22191 21.8645 3.66055C18.8075 4.11592 14.0981 5.57555 14.0981 11.8245H14.0985Z"/><path d="M7.11165 3.7943C10.1278 4.38659 14.0987 6.08625 14.0987 11.8245C14.0987 11.8245 4.11799 9.84938 0.750726 0.754814C0.749524 0.75163 0.753131 0.748446 0.755937 0.750834C0.894236 0.882985 2.43716 2.33028 4.51886 3.15862"/><path d="M4.84746 6.90625C3.23718 7.96625 2.17529 9.78174 2.17529 11.8436C2.17529 15.1128 4.84425 17.763 8.13656 17.763C11.4289 17.763 14.0978 15.1128 14.0978 11.8436"/><path d="M10.1467 11.6737C10.1467 12.7755 9.24717 13.6687 8.13755 13.6687C7.02794 13.6687 6.12842 12.7755 6.12842 11.6737C6.12842 10.5719 7.02794 9.67871 8.13755 9.67871C9.24717 9.67871 10.1467 10.5719 10.1467 11.6737Z"/><path d="M14.0991 11.8439C14.0991 15.113 16.7681 17.7632 20.0604 17.7632C23.3527 17.7632 26.0216 15.113 26.0216 11.8439C26.0216 9.80068 24.979 7.99913 23.3932 6.93555"/><path d="M22.0691 11.6737C22.0691 12.7755 21.1695 13.6687 20.0599 13.6687C18.9503 13.6687 18.0508 12.7755 18.0508 11.6737C18.0508 10.5719 18.9503 9.67871 20.0599 9.67871C21.1695 9.67871 22.0691 10.5719 22.0691 11.6737Z"/><path d="M16.7747 16.7812C17.0417 17.0463 17.0417 17.4758 16.7747 17.7405L14.5816 19.9183C14.3146 20.1834 13.8821 20.1834 13.6155 19.9183L11.4224 17.7405C11.1554 17.4754 11.1554 17.046 11.4224 16.7812"/><path d="M2.17643 11.8438C2.17643 11.8438 -1.57006 26.3549 13.6327 36.4311C13.9113 36.6158 14.2749 36.6186 14.5796 36.4804C16.8741 35.4383 28.7947 27.0519 26.0219 11.8438"/><path d="M2.17627 19.7014C2.17627 19.7014 14.0771 19.1262 14.0771 36.6864"/><path d="M16.5416 25.5352C15.0949 28.0333 14.0767 31.5986 14.0767 36.686"/><path d="M26.2089 19.7014C26.2089 19.7014 22.2917 19.5155 18.9092 22.5773"/></svg>';
  function ico(n, st) {
    if (n === 'smart_toy' || n === 'tutor_kay') return '<span class="tt-icon tt-icon--kay" data-ico="smart_toy" aria-hidden="true"' + (st ? ' style="' + st + '"' : '') + '>' + KAY_SVG + '</span>';
    return '<span class="tt-icon" aria-hidden="true"' + (st ? ' style="' + st + '"' : '') + '>' + n + '</span>';
  }
  function img(src) { return /^(https?:|\/|\.)/.test(src) ? src : TT.base + 'img/' + src; }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function press(list, el) { list.forEach(function (b) { b.setAttribute('aria-pressed', String(b === el)); }); }
  function fb(el, ok, txt) { el.hidden = false; el.className = 'tt-feedback ' + (ok ? 'ok' : 'no'); el.style.margin = '0'; el.innerHTML = rt(txt); }
  TT.rt = rt; TT.esc = esc;

  /* Python: resalta palabras clave para mostrar código (no para editar). */
  var KW = /\b(for|in|while|if|elif|else|def|return|break|continue|and|or|not|True|False|None|import|from|let|const|function|var)\b/g;
  function hl(line) {
    var out = esc(line), parts = [];
    function guarda(cls) { return function (m) { parts.push('<span class="' + cls + '">' + m + '</span>'); return String.fromCharCode(0xE000 + parts.length - 1); }; }
    out = out.replace(/(#.*)$/, guarda('c'));
    out = out.replace(/(&quot;.*?&quot;|'[^']*')/g, guarda('s'));
    out = out.replace(KW, '<span class="k">$1</span>').replace(/\b(\d+)\b/g, '<span class="n">$1</span>').replace(/\b([a-z_]+)(?=\()/g, '<span class="f">$1</span>');
    return out.replace(/[\uE000-\uE0FF]/g, function (m) { return parts[m.charCodeAt(0) - 0xE000]; });
  }
  function codigo(src, marcar) {
    return '<pre class="tt-vis">' + String(src).split('\n').map(function (l, i) {
      return '<span class="ln' + ((marcar || []).indexOf(i + 1) >= 0 ? ' on' : '') + '">' + (hl(l) || ' ') + '</span>';
    }).join('') + '</pre>';
  }
  /* Texto de un bloque de mBlock: {bandera} dibuja la bandera verde y ‹10› una casilla blanca */
  function txtBloque(s) { return esc(s).replace(/\{bandera\}/g, '<svg class="tt-bandera" viewBox="0 0 20 20" role="img" aria-label="bandera verde"><path d="M4 2v17" stroke="#2f7d32" stroke-width="2.4" stroke-linecap="round"/><path d="M5 3c4-2 6 2 11 0v9c-5 2-7-2-11 0z" fill="#4cbf56" stroke="#2f7d32" stroke-width="1.4"/></svg>').replace(/‹([^›]*)›/g, '<span class="tt-casilla">$1</span>'); }
  function leeBloque(s) { return String(s).replace(/\{bandera\}/g, 'bandera verde').replace(/[‹›]/g, ''); }
  TT.txtBloque = txtBloque;
  function bloques(lista) {
    return '<div class="tt-bloques">' + lista.map(function (b, i) {
      return '<span class="tt-bloque' + (b.dentro || b.nivel ? ' dentro' : '') + (b.nivel > 1 ? ' dentro' + b.nivel : '') + (b.marca ? ' marca' : '') + (i && /^(cuando|al recibir)/.test(b.texto) ? ' sep' : '') + '" data-cat="' + esc(b.cat) + '" style="cursor:default">' + txtBloque(b.texto) + '</span>';
    }).join('') + '</div>';
  }
  function hojaEstatica(t) {
    var cols = t.filas[0].length, h = (t.fx ? '<div class="tt-hojafx"><div class="tt-fx"><b>fx</b><span class="tt-fx__c">' + esc(t.fx.celda) + '</span><code>' + esc(t.fx.formula) + '</code></div>' : '') + '<table class="tt-hoja"><tr><th class="fila"></th>';
    for (var c = 0; c < cols; c++) h += '<th>' + String.fromCharCode(65 + c) + '</th>';
    h += '</tr>';
    t.filas.forEach(function (f, i) {
      h += '<tr><th class="fila">' + (i + 1) + '</th>' + f.map(function (v) { return '<td class="' + (typeof v === 'number' || /^=/.test(v) ? 'num' : '') + '"><span>' + esc(typeof v === 'number' ? String(v).replace(/\B(?=(\d{3})+(?!\d))/g, '.') : v) + '</span></td>'; }).join('') + '</tr>';
    });
    return h + '</table>' + (t.fx ? '</div>' : '');
  }
  /* Un "visual" sirve en infografía, ejemplo resuelto y caso de aula, en cualquier línea. */
  function visual(v) {
    if (!v) return '';
    if (Array.isArray(v)) return '<div class="tt-visuales">' + v.map(visual).join('') + '</div>';
    if (v.etiqueta) { var w = Object.assign({}, v); delete w.etiqueta; return '<div class="tt-vis"><p class="tt-vis__et">' + esc(v.etiqueta) + '</p>' + visual(w) + '</div>'; }
    if (v.cajas) return '<div class="tt-cajas">' + v.cajas.map(function (c, i) { return '<div class="tt-caja c-' + 'edipv'[i % 5] + '"><span class="tt-caja__val">' + rt(c[1]) + '</span><span class="tt-caja__nom">' + esc(c[0]) + '</span></div>'; }).join('') + '</div>' + (v.codigoCajas ? codigo(v.codigoCajas) : '');
    if (v.codigo) return codigo(v.codigo, v.marcar);
    if (v.bloques) return bloques(v.bloques);
    if (v.hoja) return hojaEstatica(v.hoja);
    if (v.imagen) return '<img class="tt-img" src="' + esc(img(v.imagen)) + '" alt="' + esc(v.alt || '') + '">';
    if (v.fichas) return '<div class="tt-fichas">' + v.fichas.map(function (f) { return '<span>' + rt(f) + '</span>'; }).join('') + '</div>';
    if (v.destacado) return '<div class="tt-destacado">' + ico(v.icono || 'lightbulb') + '<span>' + rt(v.destacado) + '</span></div>';
    if (v.flechas) return '<div class="tt-fichas">' + v.flechas.map(function (f) { return '<span style="font-size:20px">' + esc({ arriba: '↑', abajo: '↓', izquierda: '←', derecha: '→' }[f] || f) + '</span>'; }).join('') + '</div>';
    return '';
  }

  /* --- encabezado común --- */
  function head(d, nombre) {
    var m = MOMENTOS[d.momento], izq;
    if (m) izq = '<span class="tt-momento tt-momento--' + d.momento + '">' + ico(m[1]) + m[0] + ' · ' + esc(nombre) + '</span>';
    else if (d.fase) { var f = FASES.filter(function (x) { return x[0] === d.fase; })[0], paso = (d.nombre || '').split(' · ')[0]; izq = '<span class="tt-momento tt-momento--' + d.fase + '">' + ico('rocket_launch') + 'Proyecto STEM · ' + (/^Paso/.test(paso) ? paso + ' · ' : '') + f[1] + '</span>'; }
    else izq = '<span class="tt-eyebrow" style="margin:0">' + esc(nombre) + '</span>';
    var der = d.capitulo ? 'Capítulo ' + d.capitulo + ' · ' + esc(d.capituloNombre) + (d.recurso ? ' · Recurso ' + d.recurso + ' de ' + d.total : '') : esc(d.cursoNombre || '');
    return '<header class="tt-head">' + izq + '<span class="tt-where">' + der + (d.recurso ? ' <span class="tt-icon tt-done" aria-hidden="true">radio_button_unchecked</span>' : '') + '</span></header>';
  }
  function pausa() { return '<p class="tt-pausa" hidden id="tt-pausa">' + ico('check_circle', 'font-size:18px') + 'Aquí puedes hacer una pausa: tu avance quedó guardado.</p>'; }
  function terminar(conPausa) { TT.complete(); if (conPausa) { var p = $('#tt-pausa'); if (p) p.hidden = false; } }

  var P = {};

  /* ===== Páginas fijas ===== */
  P.introduccion = function (d, root) {
    var L = LINEAS[d.linea];
    root.classList.add('es-intro');
    root.innerHTML = '<div class="tt-body tt-bleed tt-capx tt-introx">' +
      '<div class="tt-capx__izq">' +
      '<div class="tt-row" style="justify-content:space-between;align-items:center"><div class="tt-franja" aria-hidden="true"><span class="e"></span><span class="d"></span><span class="i"></span><span class="p"></span><span class="v"></span></div><img src="' + TT.base + 'img/logo.webp" alt="Arukay AI Campus" style="height:40px"></div>' +
      '<p class="tt-eyebrow" style="margin:0">Teacher Training · Línea ' + esc(L.nombre) + '</p>' +
      '<h1 class="tt-introx__h1">' + esc(d.cursoNombre) + '</h1>' +
      '<p class="tt-capx__res">' + rt(d.promesa) + '</p>' +
      '<div class="tt-introx__ejes">' +
      [['school', 'Dominar el tema', 'v'], ['map', 'Conocer el curso', 'd'], ['psychology_alt', 'Guiar sin dar la respuesta', 'p']].map(function (e) {
        return '<div class="tt-introx__eje"><span class="tt-capx__chip tt-capx__chip--' + e[2] + '">' + ico(e[0]) + '</span><span>' + e[1] + '</span></div>';
      }).join('') + '</div>' +
      '<div class="tt-introx__meta">' + '<span>' + ico('schedule') + '5 horas</span><span>' + ico('workspace_premium') + 'Certificado individual</span><span>' + ico('devices') + 'Computador o tablet</span></div>' +
      '<div class="tt-nota-slot"></div></div>' +
      '<div class="tt-capx__der"><div class="tt-introx__foto"><img src="' + esc(img(d.foto || 'intro-docente-tablero.webp')) + '" alt=""></div></div></div>';
  };
  /* Introducción · Capacidades: qué podrá hacer el docente al terminar (una por eje del curso). */
  P.capacidades = function (d, root) {
    var EJES = [['school', 'Dominar el tema', 'v'], ['map', 'Conocer el curso', 'd'], ['psychology_alt', 'Guiar sin dar la respuesta', 'p']], n = d.capitulos || 5;
    var puntos = ''; for (var i = 0; i < n; i++) puntos += '<i' + (i === n - 1 ? ' class="es-stem"' : '') + '></i>';
    root.classList.add('es-capacidades');
    root.innerHTML = '<div class="tt-body tt-bleed tt-capx">' +
      '<div class="tt-capx__izq">' +
      '<div class="tt-sep" role="presentation"><span>Descripción del curso</span></div>' +
      '<p class="tt-capx__res">' + rt(d.resumen) + '</p>' +
      '<div class="tt-capx__aprende"><p class="tt-capx__h2">¿Qué aprenderás?</p><p>' + rt(d.aprenderas) + '</p></div>' +
      '<p class="tt-capx__cap">' + ico('menu_book') + '<b>' + n + ' capítulos</b>' + esc(d.detalleCapitulos || ((n - 1) + ' de conceptos + Proyecto STEM')) + '<span class="tt-capx__puntos" aria-hidden="true">' + puntos + '</span></p>' +
      (d.metodologia ? '<p class="tt-capx__cap tt-capx__met">' + ico('neurology') + '<b>Metodología</b>' + esc(d.metodologia) + '</p>' : '') +
      '<div class="tt-nota-slot"></div></div>' +
      '<div class="tt-capx__der"><div class="tt-capx__foto"><img src="' + esc(img(d.foto || 'docente-escribe.webp')) + '" alt=""></div>' +
      '<div class="tt-capx__panel"><div class="tt-franja" aria-hidden="true"><span class="e"></span><span class="d"></span><span class="i"></span><span class="p"></span><span class="v"></span></div>' +
      '<p class="tt-capx__ptit">Al terminar serás capaz de:</p><ul class="tt-capx__lista">' +
      d.capacidades.map(function (c, i) { var e = EJES[i] || EJES[0]; return '<li><span class="tt-capx__chip tt-capx__chip--' + e[2] + '">' + ico(e[0]) + '</span><span><strong>' + e[1] + '</strong>' + rt(c) + '</span></li>'; }).join('') +
      '</ul></div></div></div>';
  };
  P.videointro = function (d, root) {
    root.innerHTML = head(d, 'Video de bienvenida') + '<div class="tt-body tt-medio">' +
      '<div class="tt-photo tt-medio__pantalla">' + (d.src ? '<video controls preload="none" src="' + esc(d.src) + '"></video>' : '<img src="' + esc(img(d.foto || 'video-docente-tiza.webp')) + '" alt=""><button class="tt-play" type="button" aria-label="Reproducir video">' + ico('play_arrow', 'font-size:40px') + '</button>') + '<span class="tt-medio__dur">' + esc(d.duracion || '1 min') + '</span></div>' +
      '<div class="tt-col" style="justify-content:center"><h2 class="tt-title">' + rt(d.titulo) + '</h2><p class="tt-small">Lo que encontrarás en este curso:</p><ul class="tt-lista">' +
      d.puntos.map(function (p) { return '<li>' + ico(p.icono || 'check') + '<span>' + rt(p.texto) + '</span></li>'; }).join('') + '</ul></div></div>';
    var b = $('.tt-play', root); if (b) b.addEventListener('click', function () { terminar(); });
  };
  P.menu = function (d, root) {
    var OFF = (d.primerCapitulo || 1) - 1;
    var caps = d.capitulos, TF = { idear: 'i', prototipar: 'p' }, qs = (function () { try { return new URLSearchParams(location.search); } catch (e) { return { get: function () { return null; } }; } })();
    var nav = qs.get('nav') || d.nav || '', prueba = qs.get('prueba') !== null, enCapitulos = false;
    try { enCapitulos = window.parent !== window && !!window.parent.TT_CAPITULOS; } catch (e) {}
    var FN = [['empatizar', 'Empatizar'], ['definir', 'Definir'], ['idear', 'Idear'], ['prototipar', 'Prototipar'], ['evaluar', 'Evaluar']];
    var tira = '<ol class="tt-menu2__fases" aria-label="Etapas del curso">' + FN.map(function (f, k) { var on = f[0] === 'idear' || f[0] === 'prototipar'; return '<li class="' + (on ? 'on' : '') + '" style="--f:var(--dt-' + f[0] + ')"><b>' + (k + 1) + '</b>' + f[1] + '</li>'; }).join('') + '</ol>';
    function bandas() {
      var out = '', ini = 0, NUM = { empatizar: 1, definir: 2, idear: 3, prototipar: 4, evaluar: 5 }, NOM = { idear: 'Idear', prototipar: 'Prototipar' };
      for (var k = 1; k <= caps.length; k++) {
        if (k === caps.length || caps[k].fase !== caps[ini].fase) {
          var f = caps[ini].fase || 'idear';
          out += '<p class="tt-menu2__banda" style="--f:var(--dt-' + f + ');grid-column:' + (ini + 1) + ' / ' + (k + 1) + '"><span>Etapa ' + NUM[f] + ' · ' + (NOM[f] || f) + '</span></p>';
          ini = k;
        }
      }
      return out;
    }
    root.classList.add('es-menu'); if (d.conceptos || caps.length >= 6) root.classList.add('con-menu');
    root.innerHTML = head({ cursoNombre: d.cursoNombre }, 'Capítulos') +
      '<div class="tt-row" style="justify-content:space-between;align-items:center"><h2 class="tt-menu2__h">Elige por dónde empezar</h2>' + tira + '</div>' +
      (d.conceptos ? '<div class="tt-menu2__con" role="group" aria-label="Buscar por concepto"><span class="tt-menu2__conl">' + ico('search', 'font-size:17px') + '<span class="tt-menu2__conlt">Por concepto</span></span><button type="button" class="tt-menu2__chip tt-menu2__todos" aria-pressed="true" data-k="">' + ico('apps', 'font-size:16px') + 'Todos</button>' + d.conceptos.map(function (k) { return '<button type="button" class="tt-menu2__chip" aria-pressed="false" data-k="' + esc(k) + '">' + esc(k) + '</button>'; }).join('') + '</div>' : '') +
      '<div class="tt-body tt-menu2" style="--n:' + caps.length + '">' + bandas() + caps.map(function (c, i) {
        var stem = c.stem, prog = TT.progress({ curso: d.curso, capitulo: i + 1 + OFF }, new Array(c.recursos || 9)), pc = Math.round(prog.hechos / prog.total * 100);
        var pag = i + 2, href = c.url ? c.url : nav ? nav.replace(/\{pagina\}/g, pag).replace(/\{capitulo\}/g, i + 1 + OFF) : '';
        return '<' + (href ? 'a href="' + esc(href) + '" target="_top"' : 'article tabindex="0" role="button"') + ' data-cap="' + (i + 1 + OFF) + '" data-pag="' + pag + '" class="tt-menu2__c tt-menu2__c--' + (stem ? 's' : TF[c.fase] || 'v') + '" style="--i:' + i + '">' +
          '<div class="tt-menu2__top">' + (c.foto ? '<img src="' + esc(img(c.foto)) + '" alt="">' : '') +
          '<span class="tt-menu2__num"><small>Capítulo</small>' + (i + 1 + OFF) + '</span><span class="tt-menu2__ico">' + ico(c.icono || 'menu_book') + '</span></div>' +
          '<div class="tt-menu2__body"><h3>' + esc(c.titulo) + '</h3><p class="tt-menu2__ses">' + esc(c.sesiones) + '</p>' +
          (c.pregunta ? '<p class="tt-menu2__q">' + esc(c.pregunta) + '</p>' : '') + (d.conceptos ? '<p class="tt-menu2__ses2" hidden></p>' : '') +
          '<div class="tt-progreso" title="' + pc + ' %"><div style="width:' + pc + '%"></div></div>' +
          '<div class="tt-menu2__meta"><span>' + ico('schedule', 'font-size:16px') + ' ≈ ' + c.min + ' min</span><strong>' + (href || enCapitulos ? 'Abrir capítulo ' + ico('arrow_forward', 'font-size:15px') : 'Página ' + pag + ' ' + ico('arrow_upward', 'font-size:15px')) + '</strong></div></div></' + (href ? 'a' : 'article') + '>';
      }).join('') + '</div>' + (prueba ? '<p class="tt-menu2__prueba" id="mprueba">Modo prueba · ' + (nav ? 'enlace a la página de Arukay' : 'sin enlace: solo aviso a Arukay') + '</p>' : '');
    /* Entrada por conceptos: al elegir uno se resaltan los capítulos donde aparece y sus sesiones */
    if (d.conceptos) [].forEach.call(root.querySelectorAll('.tt-menu2__chip'), function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-k'), on = !!k && b.getAttribute('aria-pressed') !== 'true';
        /* «Todos» (o seleccionar otra vez el concepto activo) vuelve al menú completo */
        [].forEach.call(root.querySelectorAll('.tt-menu2__chip'), function (x) { x.setAttribute('aria-pressed', (on ? x === b : !x.getAttribute('data-k')) ? 'true' : 'false'); });
        root.classList.toggle('con-on', on);
        [].forEach.call(root.querySelectorAll('[data-cap]'), function (el) {
          var c = caps[+el.getAttribute('data-cap') - 1 - OFF], t = on && c.conceptos && c.conceptos[k], q = el.querySelector('.tt-menu2__q'), s2 = el.querySelector('.tt-menu2__ses2');
          el.classList.toggle('es-con', !!t); el.classList.toggle('no-con', on && !t);
          if (s2) { s2.hidden = !t; s2.innerHTML = t ? '<b>' + esc(k) + '</b>' + esc(t) : ''; }
          if (q) q.hidden = !!t;
        });
      });
    });
    /* Navegación: 1) enlace a la página de Arukay si hay plantilla de URL (?nav= o "nav" en el contenido);
       2) siempre, aviso a Arukay por postMessage para que cambie de página si desarrollo lo habilita. */
    [].forEach.call(root.querySelectorAll('[data-cap]'), function (el) {
      function ir(ev) {
        var cap = +el.getAttribute('data-cap'), pag = +el.getAttribute('data-pag');
        if (enCapitulos) { try { window.parent.TT_CAPITULOS.abrir(cap); } catch (e) {} return; }
        try { parent.postMessage({ tipo: 'tt-ir-capitulo', curso: d.curso, capitulo: cap, pagina: pag }, '*'); } catch (e) {}
        var m = $('#mprueba'); if (m) m.textContent = 'Modo prueba · seleccionaste el capítulo ' + cap + (el.tagName === 'A' ? ': abriendo la página ' + pag + ' de Arukay…' : ': aviso enviado; si no cambia, selecciona el número ' + pag + ' arriba.');
        if (el.tagName !== 'A' && ev.type === 'keydown') ev.preventDefault();
      }
      el.addEventListener('click', ir);
      el.addEventListener('keydown', function (ev) { if (el.tagName !== 'A' && (ev.key === 'Enter' || ev.key === ' ')) ir(ev); });
    });
  };
  /* ===== OVAs nuevos (portafolio Arukay, con identidad del curso) ===== */
  function mezcla(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  /* Fijar · Micro-quiz diagnóstico: sin cuenta regresiva; al final, tablero de resultados */
  P.microquiz = function (d, root) {
    var q = d.preguntas, i, ok, mal, t0, tiempos, resp;
    root.innerHTML = head(d, d.nombre || 'Micro-quiz') + '<div class="tt-body" id="mq"></div>';
    var cont = $('#mq');
    function inicio() {
      cont.className = 'tt-body tt-mq tt-mq--ini';
      cont.innerHTML = '<div class="tt-mq__ini"><span class="tt-mq__sello">' + ico('quiz') + '</span><h2 class="tt-title" style="margin:0">' + rt(d.titulo) + '</h2><p class="tt-text" style="margin:0">' + rt(d.texto) + '</p>' +
        '<div class="tt-row" style="justify-content:center;gap:10px"><span class="tt-pill">' + q.length + ' preguntas</span><span class="tt-pill">Sin límite de tiempo</span><span class="tt-pill">Retroalimentación inmediata</span></div>' +
        '<button type="button" class="tt-btn tt-btn--primary" id="mqgo">Comenzar' + ico('arrow_forward') + '</button></div>';
      $('#mqgo').addEventListener('click', function () { i = 0; ok = 0; mal = 0; tiempos = []; pinta(); });
    }
    function pinta() {
      resp = false; t0 = Date.now(); var x = q[i];
      cont.className = 'tt-body tt-mq';
      cont.innerHTML = '<div class="tt-mq__barra" aria-hidden="true">' + q.map(function (_, k) { return '<span class="' + (k < i ? 'h' : k === i ? 'a' : '') + '"></span>'; }).join('') + '</div>' +
        '<div class="tt-mq__grid"><div class="tt-col"><p class="tt-eyebrow" style="margin:0">Pregunta ' + (i + 1) + ' de ' + q.length + '</p><h2 class="tt-title" style="margin:0">' + rt(x.enunciado) + '</h2>' + visual(x.visual) + '</div>' +
        '<div class="tt-col"><div id="ops" class="tt-col" style="gap:0"></div><div id="qf" class="tt-feedback" hidden aria-live="polite"></div><div class="tt-row" style="justify-content:flex-end"><button type="button" class="tt-btn tt-btn--primary" id="nx" hidden>' + (i < q.length - 1 ? 'Siguiente' : 'Ver resultados') + ico('arrow_forward') + '</button></div></div></div>';
      x.opciones.forEach(function (o, j) {
        var b = document.createElement('button'); b.type = 'button'; b.className = 'tt-opt'; b.innerHTML = '<b>' + 'ABCD'[j] + '</b><span>' + rt(o) + '</span>';
        b.addEventListener('click', function () {
          if (resp) return; resp = true; tiempos.push((Date.now() - t0) / 1000);
          var bien = j === x.correcta; bien ? ok++ : mal++;
          b.classList.add(bien ? 'is-right' : 'is-wrong'); if (!bien) $('#ops').children[x.correcta].classList.add('is-right');
          fb($('#qf'), bien, (bien ? '**Correcto.** ' : '**No es esa.** ') + x.porque); $('#nx').hidden = false; $('#nx').focus();
        });
        $('#ops').appendChild(b);
      });
      $('#nx').addEventListener('click', function () { if (i < q.length - 1) { i++; pinta(); } else fin(); });
    }
    function fin() {
      var prom = tiempos.reduce(function (a, b) { return a + b; }, 0) / tiempos.length;
      var msg = ok === q.length ? (d.mensajes || {}).todo || 'Dominas los conceptos clave. Avanza a Practicar.' : ok >= Math.ceil(q.length / 2) ? (d.mensajes || {}).casi || 'Vas muy bien. Lee la retroalimentación de las que fallaste y avanza.' : (d.mensajes || {}).poco || 'Vuelve a la infografía para consolidar la idea e intenta de nuevo.';
      cont.className = 'tt-body tt-mq tt-mq--ini';
      cont.innerHTML = '<div class="tt-mq__ini"><h2 class="tt-title" style="margin:0;color:var(--entender-ink)">Resultados del ' + (d.nombre === 'Quiz rápido' ? 'quiz rápido' : 'micro-quiz') + '</h2><p class="tt-text" style="margin:0">' + rt(msg) + '</p>' +
        '<div class="tt-mq__stats">' + [[ok + '/' + q.length, 'Aciertos', 'check_circle', 'ok'], [mal, 'Respuestas por revisar', 'refresh', 'no'], [prom.toFixed(1).replace('.', ',') + ' s', 'Tiempo medio por respuesta', 'schedule', '']].map(function (s) { return '<div class="tt-mq__stat ' + s[3] + '">' + ico(s[2]) + '<b>' + s[0] + '</b><span>' + s[1] + '</span></div>'; }).join('') + '</div>' +
        '<p class="tt-small" style="margin:0">El tiempo es solo informativo: no hay límite para responder.</p>' +
        '<button type="button" class="tt-btn tt-btn--secondary" id="rep">' + ico('replay') + 'Intentar de nuevo</button>' + pausa() + '</div>';
      $('#rep').addEventListener('click', function () { i = 0; ok = 0; mal = 0; tiempos = []; pinta(); });
      terminar(d.cierraMomento);
    }
    inicio();
  };

  /* Entender · Mapa interactivo: puntos sobre el código; cada uno revela qué pasa y cómo guiar */
  P.mapacodigo = function (d, root) {
    var lineas = d.codigo.split('\n'), vistos = {};
    root.innerHTML = head(d, d.nombre || 'Mapa interactivo') +
      '<div class="tt-body tt-mapc"><div class="tt-mapc__izq"><h2 class="tt-title" style="margin:0">' + rt(d.titulo) + '</h2><p class="tt-text" style="margin:0">' + rt(d.texto) + '</p>' +
      '<div class="tt-mapc__pizarra"><pre>' + lineas.map(function (l, n) {
        var p = d.puntos.filter(function (x) { return x.linea === n + 1; });
        return '<span class="tt-mapc__l"><i>' + (n + 1) + '</i><code>' + esc(l) + '</code>' + p.map(function (x) { var k = d.puntos.indexOf(x); return '<button type="button" class="tt-mapc__pt" data-k="' + k + '" aria-label="Punto ' + (k + 1) + '"><span>' + (k + 1) + '</span></button>'; }).join('') + '</span>';
      }).join('') + '</pre></div></div>' +
      '<div class="tt-mapc__der" id="mdet" aria-live="polite"><p class="tt-small" style="display:flex;gap:6px;align-items:center;margin:0">' + ico('touch_app', 'font-size:18px') + 'Selecciona cada punto del código.</p><p class="tt-mapc__cuenta">0 de ' + d.puntos.length + ' puntos</p></div></div>';
    root.querySelectorAll('.tt-mapc__pt').forEach(function (b) {
      b.addEventListener('click', function () {
        var k = +b.dataset.k, p = d.puntos[k]; vistos[k] = 1;
        root.querySelectorAll('.tt-mapc__pt').forEach(function (o) { o.classList.toggle('on', o === b); });
        b.classList.add('visto');
        var n = Object.keys(vistos).length;
        $('#mdet').innerHTML = '<p class="tt-eyebrow" style="margin:0">Punto ' + (k + 1) + ' · línea ' + p.linea + '</p><h3 class="tt-reco2__t">' + rt(p.titulo) + '</h3>' +
          '<div class="tt-reco2__b"><b>Qué pasa</b><p>' + rt(p.pasa) + '</p></div><div class="tt-reco2__b tt-reco2__b--uso"><b>Pregunta para guiar</b><p>' + rt(p.guia) + '</p></div>' +
          '<p class="tt-mapc__cuenta">' + n + ' de ' + d.puntos.length + ' puntos</p>' + (n === d.puntos.length ? pausa() : '');
        if (n === d.puntos.length) terminar(d.cierraMomento);
      });
    });
  };

  /* Fijar · Cadena: arrastrar (o seleccionar) la pieza correcta a cada eslabón, con distractores */
  P.cadena = function (d, root) {
    var s = d.cadenas, i = 0, sel = null;
    root.innerHTML = head(d, d.nombre || 'Completa la cadena') + '<div class="tt-body tt-cad" id="cad"></div>';
    function pinta() {
      var c = s[i], piezas = mezcla(c.huecos.map(function (h) { return h.correcta; }).concat(c.distractores)); sel = null;
      $('#cad').innerHTML = '<div class="tt-row" style="justify-content:space-between;align-items:baseline"><h2 class="tt-title" style="margin:0">' + rt(d.titulo) + '</h2><span class="tt-eyebrow" style="margin:0">Cadena ' + (i + 1) + ' de ' + s.length + '</span></div>' +
        '<p class="tt-small" style="margin:0">' + rt(d.texto) + '</p>' +
        '<div class="tt-cad__fila">' + d.eslabones.map(function (e, k) {
          var dado = c.dados[k], h = c.huecos.filter(function (x) { return x.pos === k; })[0];
          return (k ? '<span class="tt-cad__fl" aria-hidden="true">' + ico('arrow_forward') + '</span>' : '') + '<div class="tt-cad__es"><span class="tt-cad__et">' + esc(e) + '</span>' +
            (dado != null ? '<div class="tt-cad__dado">' + rt(dado) + '</div>' : '<button type="button" class="tt-cad__hueco" data-k="' + k + '" aria-label="Espacio para ' + esc(e) + '"><span class="tt-small">Selecciona una pieza</span></button>') + '</div>';
        }).join('') + '</div>' +
        '<div class="tt-cad__banco" id="banco">' + piezas.map(function (p, n) { return '<button type="button" draggable="true" class="tt-cad__pz" data-v="' + esc(p) + '">' + ico('drag_indicator', 'font-size:16px') + '<span>' + rt(p) + '</span></button>'; }).join('') + '</div>' +
        '<div id="cf" class="tt-feedback" hidden aria-live="polite"></div>' +
        '<div class="tt-row" style="justify-content:flex-end;gap:10px"><button type="button" class="tt-btn tt-btn--ghost" id="cr">' + ico('restart_alt') + 'Reiniciar</button><button type="button" class="tt-btn tt-btn--primary" id="ce">Comprobar</button><button type="button" class="tt-btn tt-btn--primary" id="cn" hidden>' + (i < s.length - 1 ? 'Siguiente cadena' : 'Terminar') + ico('arrow_forward') + '</button></div>';
      function poner(hueco, pz) {
        var prev = hueco.querySelector('.tt-cad__pz'); if (prev) $('#banco').appendChild(prev);
        hueco.innerHTML = ''; hueco.appendChild(pz); hueco.classList.add('lleno'); pz.classList.remove('sel'); sel = null;
      }
      root.querySelectorAll('.tt-cad__pz').forEach(function (pz) {
        pz.addEventListener('dragstart', function (e) { e.dataTransfer.setData('text/plain', pz.dataset.v); sel = pz; });
        pz.addEventListener('click', function (e) {
          e.stopPropagation();
          if (pz.parentNode.classList.contains('tt-cad__hueco')) { var h = pz.parentNode; $('#banco').appendChild(pz); h.classList.remove('lleno'); h.innerHTML = '<span class="tt-small">Selecciona una pieza</span>'; return; }
          root.querySelectorAll('.tt-cad__pz').forEach(function (o) { o.classList.toggle('sel', o === pz && !pz.classList.contains('sel')); });
          sel = pz.classList.contains('sel') ? pz : null;
          var vacio = root.querySelector('.tt-cad__hueco:not(.lleno)'); if (sel && vacio && root.querySelectorAll('.tt-cad__hueco').length === 1) poner(vacio, sel);
        });
      });
      root.querySelectorAll('.tt-cad__hueco').forEach(function (h) {
        h.addEventListener('dragover', function (e) { e.preventDefault(); h.classList.add('sobre'); });
        h.addEventListener('dragleave', function () { h.classList.remove('sobre'); });
        h.addEventListener('drop', function (e) { e.preventDefault(); h.classList.remove('sobre'); if (sel) poner(h, sel); });
        h.addEventListener('click', function () { if (sel) poner(h, sel); });
      });
      $('#cr').addEventListener('click', pinta);
      $('#ce').addEventListener('click', function () {
        var bien = 0, todos = true;
        c.huecos.forEach(function (h) { var el = root.querySelector('.tt-cad__hueco[data-k="' + h.pos + '"]'), pz = el.querySelector('.tt-cad__pz'); if (!pz) { todos = false; return; } var ok = pz.dataset.v === h.correcta; el.classList.toggle('ok', ok); el.classList.toggle('no', !ok); if (ok) bien++; });
        if (!todos) { fb($('#cf'), false, 'Completa todos los espacios antes de comprobar.'); return; }
        var ok = bien === c.huecos.length; fb($('#cf'), ok, (ok ? '**Cadena alineada.** ' : '**Aún no.** Revisa las piezas en rojo. ') + (ok ? c.porque : ''));
        if (ok) { $('#ce').hidden = true; $('#cr').hidden = true; $('#cn').hidden = false; $('#cn').focus(); }
      });
      $('#cn').addEventListener('click', function () {
        if (i < s.length - 1) { i++; pinta(); }
        else { $('#cad').innerHTML = '<div class="tt-mq__ini"><span class="tt-mq__sello">' + ico('link') + '</span><h2 class="tt-title" style="margin:0">Completaste las ' + s.length + ' cadenas</h2><p class="tt-text" style="margin:0">' + rt(d.cierre) + '</p>' + pausa() + '</div>'; $('#cad').classList.add('tt-mq--ini'); terminar(d.cierraMomento); }
      });
    }
    pinta();
  };

  /* Fijar · Verdadero o falso: arrastrar (o seleccionar) cada afirmación a su categoría */
  P.clasificar = function (d, root) {
    var a = d.afirmaciones, i = 0, ok = 0, cats = d.categorias || ['Falso', 'Verdadero'];
    root.innerHTML = head(d, d.nombre || 'Verdadero o falso') + '<div class="tt-body tt-cla"><div class="tt-row" style="justify-content:space-between;align-items:baseline"><h2 class="tt-title" style="margin:0">' + rt(d.titulo) + '</h2><span class="tt-eyebrow" style="margin:0" id="ccu"></span></div>' +
      '<p class="tt-small" style="margin:0">' + rt(d.texto) + '</p><div class="tt-cla__zona"><div class="tt-cla__carta" id="carta" draggable="true"></div>' +
      '<div class="tt-cla__cats">' + cats.map(function (c, k) { return '<button type="button" class="tt-cla__cat" data-k="' + k + '"><b>' + esc(c) + '</b><span class="tt-small" id="n' + k + '"></span></button>'; }).join('') + '</div></div>' +
      '<div id="lf" class="tt-feedback" hidden aria-live="polite"></div><div class="tt-row" style="justify-content:flex-end"><button type="button" class="tt-btn tt-btn--primary" id="ln" hidden>Siguiente' + ico('arrow_forward') + '</button></div></div>';
    var cuenta = cats.map(function () { return 0; }); if (cats.length > 2) $('.tt-cla__cats').style.gridTemplateColumns = 'repeat(' + cats.length + ',1fr)';
    function pinta() {
      $('#ccu').textContent = 'Afirmación ' + (i + 1) + ' de ' + a.length; $('#lf').hidden = true; $('#ln').hidden = true;
      $('#carta').className = 'tt-cla__carta'; $('#carta').innerHTML = '<p>' + rt(a[i].texto) + '</p><span class="tt-small">' + ico('drag_indicator', 'font-size:16px') + 'Selecciona una categoría</span>';
    }
    function decide(k) {
      if (!$('#ln').hidden) return;
      var x = a[i], bien = k === x.cat; if (bien) ok++; cuenta[x.cat]++;
      $('#n' + x.cat).textContent = cuenta[x.cat] + (cuenta[x.cat] === 1 ? ' afirmación' : ' afirmaciones');
      $('#carta').className = 'tt-cla__carta ' + (bien ? 'ok' : 'no');
      fb($('#lf'), bien, (bien ? '**Correcto.** ' : '**Es ' + cats[x.cat].toLowerCase() + '.** ') + x.porque);
      $('#ln').innerHTML = (i < a.length - 1 ? 'Siguiente' : 'Ver resultado') + ico('arrow_forward'); $('#ln').hidden = false; $('#ln').focus();
    }
    root.querySelectorAll('.tt-cla__cat').forEach(function (b) {
      b.addEventListener('click', function () { decide(+b.dataset.k); });
      b.addEventListener('dragover', function (e) { e.preventDefault(); b.classList.add('sobre'); });
      b.addEventListener('dragleave', function () { b.classList.remove('sobre'); });
      b.addEventListener('drop', function (e) { e.preventDefault(); b.classList.remove('sobre'); decide(+b.dataset.k); });
    });
    $('#carta').addEventListener('dragstart', function (e) { e.dataTransfer.setData('text/plain', 'c'); });
    $('#ln').addEventListener('click', function () {
      if (i < a.length - 1) { i++; pinta(); return; }
      $('#carta').className = 'tt-cla__carta ok'; $('#carta').innerHTML = '<p style="font-size:28px">' + ok + ' de ' + a.length + '</p><span class="tt-small">' + (ok === a.length ? 'Clasificaste todas bien.' : 'Lee de nuevo la explicación de las que fallaste.') + '</span>';
      $('#lf').hidden = true; $('#ln').hidden = true; $('#ccu').textContent = 'Resultado';
      var p = document.createElement('div'); p.innerHTML = pausa(); $('.tt-cla').appendChild(p.firstChild); terminar(d.cierraMomento);
    });
    pinta();
  };

  /* Entender o Practicar · Carrusel con prompts sugeridos */
  /* Entender · Sesiones en profundidad: ilustración pequeña, navegación por sesión y el concepto desarrollado */
  P.carruselProfundo = function (d, root) {
    var s = d.diapositivas, i = 0, vistos = {};
    root.innerHTML = head(d, d.nombre || 'Sesiones') + '<div class="tt-body tt-carp"><div><h2 class="tt-title" style="margin:0">' + rt(d.titulo) + '</h2><p class="tt-small" style="margin:2px 0 0">' + rt(d.texto) + '</p></div>' +
      '<div class="tt-carp__grid"><div class="tt-carp__izq"><div class="tt-carp__ilus" id="pil" aria-hidden="true"></div><div class="tt-carp__nav" role="tablist" aria-label="Sesiones">' +
      s.map(function (x, k) { return '<button type="button" role="tab" data-k="' + k + '"><b>' + esc(x.n || ('S' + (k + 1))) + '</b><span>' + esc(x.corto || x.titulo) + '</span><i aria-hidden="true"></i></button>'; }).join('') +
      '</div></div><div class="tt-carp__pan" id="ppan" role="tabpanel" aria-live="polite"></div></div></div>';
    var bs = $$('.tt-carp__nav button', root);
    function pinta() {
      var x = s[i]; vistos[i] = 1;
      bs.forEach(function (b, k) { b.setAttribute('aria-selected', k === i); if (vistos[k]) b.classList.add('visto'); });
      $('#pil').innerHTML = x.ilus ? TT_ILUS(x.ilus) : '';
      $('#ppan').innerHTML = '<p class="tt-eyebrow" style="margin:0">Sesión ' + esc(String(x.sesion || i + 1)) + ' de ' + esc(String(d.totalSesiones || s.length)) + '</p><h3 class="tt-carp__t">' + rt(x.titulo) + '</h3><p class="tt-carp__idea">' + rt(x.idea) + '</p>' +
        '<div class="tt-carp__dos"><div><p class="tt-carp__et">' + ico('groups', 'font-size:17px') + 'Qué hacen tus estudiantes</p><ol class="tt-carp__pasos">' + x.hacen.map(function (h) { return '<li>' + rt(h) + '</li>'; }).join('') + '</ol></div>' +
        '<div><p class="tt-carp__et">' + ico('build', 'font-size:17px') + esc(d.herrTitulo || 'Herramientas') + '</p><div class="tt-carp__fichas">' + x.herramientas.map(function (h) { return '<span>' + rt(h) + '</span>'; }).join('') + '</div></div></div>' +
        '<div class="tt-carp__dos tt-carp__notas"><div class="tt-carp__err"><p class="tt-carp__et">' + ico('error', 'font-size:17px') + 'Error frecuente</p><p>' + rt(x.error) + '</p></div>' +
        '<div class="tt-carp__dato"><p class="tt-carp__et">' + ico('lightbulb', 'font-size:17px') + 'Para tu clase</p><p>' + rt(x.dato) + '</p></div></div>';
      if (Object.keys(vistos).length === s.length) terminar(d.cierraMomento);
    }
    bs.forEach(function (b, k) { b.addEventListener('click', function () { i = k; pinta(); }); });
    root.addEventListener('keydown', function (e) { if (e.target.getAttribute('role') !== 'tab') return; if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { i = (i + 1) % s.length; pinta(); bs[i].focus(); e.preventDefault(); } if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { i = (i - 1 + s.length) % s.length; pinta(); bs[i].focus(); e.preventDefault(); } });
    pinta();
  };

  P.carrusel = function (d, root) {
    if (d.profundo) return P.carruselProfundo(d, root);
    var s = d.diapositivas, i = 0, vistos = {};
    root.innerHTML = head(d, d.nombre || 'Carrusel') + '<div class="tt-body tt-car"><div><h2 class="tt-title" style="margin:0">' + rt(d.titulo) + '</h2><p class="tt-small" style="margin:2px 0 0">' + rt(d.texto) + '</p></div>' +
      '<div class="tt-car__grid"><div class="tt-car__foto"><img id="cimg" alt=""><button type="button" class="tt-car__fl tt-car__fl--i" id="cp" aria-label="Anterior">' + ico('chevron_left') + '</button><button type="button" class="tt-car__fl tt-car__fl--d" id="cn" aria-label="Siguiente">' + ico('chevron_right') + '</button>' +
      '<div class="tt-car__dots">' + s.map(function (_, k) { return '<button type="button" data-k="' + k + '" aria-label="Diapositiva ' + (k + 1) + '"></button>'; }).join('') + '</div></div>' +
      '<div class="tt-car__panel" aria-live="polite" id="cpan"></div></div></div>';
    function pinta() {
      var x = s[i]; vistos[i] = 1;
      var pvx = function () { return $('#cpant') || (function () { var e = document.createElement('div'); e.id = 'cpant'; $('.tt-car__foto').insertBefore(e, $('#cp')); return e; })(); };
      if ($('#cpant')) $('#cpant').hidden = false;
      if (x.ilus || x.visual) { $('#cimg').hidden = true; var pa = pvx(); pa.className = 'tt-car__arte dt-' + ['e', 'd', 'i', 'p', 'v'][i % 5];
        pa.innerHTML = (x.ilus ? '<div class="tt-car__ilus">' + TT_ILUS(x.ilus) + '</div>' : '') + (x.visual ? '<div class="tt-car__vis">' + visual(x.visual) + '</div>' : ''); }
      else if (x.pantalla) { $('#cimg').hidden = true; var pv = pvx(); pv.className = 'tt-car__pant';
        pv.innerHTML = '<div class="tt-car__pcab"><span>' + esc(x.pantalla.sesion) + '</span><b>' + esc(x.pantalla.titulo) + '</b></div><ul>' + x.pantalla.lineas.map(function (l) { return '<li>' + rt(l) + '</li>'; }).join('') + '</ul>' + (x.pantalla.marca ? '<span class="tt-car__marca">' + ico('ads_click', 'font-size:16px') + esc(x.pantalla.marca) + '</span>' : ''); }
      else { if ($('#cpant')) $('#cpant').hidden = true; $('#cimg').hidden = false; $('#cimg').src = img(x.foto); $('#cimg').classList.toggle('ajustar', !!x.ajustar); }
      root.querySelectorAll('.tt-car__dots button').forEach(function (b, k) { b.classList.toggle('on', k === i); });
      $('#cpan').innerHTML = '<p class="tt-eyebrow" style="margin:0">' + (i + 1) + ' de ' + s.length + '</p><h3 class="tt-reco2__t" style="font-size:20px">' + rt(x.titulo) + '</h3>' +
        '<ul class="tt-car__lista">' + x.puntos.map(function (p) { return '<li>' + rt(p) + '</li>'; }).join('') + '</ul>' +
        (x.enlace ? '<a class="tt-btn tt-btn--ghost tt-car__enlace" href="' + esc(x.enlace.url) + '" target="_blank" rel="noopener">' + ico('open_in_new') + esc(x.enlace.texto) + '<span class="tt-sr"> (se abre en otra pestaña)</span></a>' : '') +
        (x.prompt ? '<div class="tt-car__prompt"><b>' + ico('smart_toy', 'font-size:16px') + 'Solicitud sugerida para Tutor Kay</b><p id="ptx">' + rt(x.prompt) + '</p><button type="button" class="tt-btn tt-btn--ghost" id="cop">' + ico('content_copy') + 'Copiar solicitud</button></div>' : '') +
        (x.dato ? '<div class="tt-car__prompt tt-car__prompt--dato"><b>' + ico('lightbulb', 'font-size:16px') + esc(x.datoTitulo || 'Para tu clase') + '</b><p>' + rt(x.dato) + '</p></div>' : '');
      if ($('#cop')) $('#cop').addEventListener('click', function () {
        var t = x.prompt.replace(/`/g, '').replace(/\*\*/g, ''), b = $('#cop');
        function listo() { b.innerHTML = ico('check') + 'Copiado'; }
        function no() { selTexto($('#ptx')); b.innerHTML = ico('content_copy') + 'Texto seleccionado: Ctrl + C'; }
        try { navigator.clipboard.writeText(t).then(listo, no); } catch (e) { no(); }
      });
      if (Object.keys(vistos).length === s.length) terminar(d.cierraMomento);
    }
    $('#cp').addEventListener('click', function () { i = (i - 1 + s.length) % s.length; pinta(); });
    $('#cn').addEventListener('click', function () { i = (i + 1) % s.length; pinta(); });
    root.querySelectorAll('.tt-car__dots button').forEach(function (b) { b.addEventListener('click', function () { i = +b.dataset.k; pinta(); }); });
    pinta();
  };

  /* Mediar · Error típico ↔ pregunta para guiar (listas desplegables y Entregar) */
  P.emparejar = function (d, root) {
    var f = d.pares, ops = mezcla(f.map(function (p) { return p.respuesta; }).concat(d.distractores || []));
    root.innerHTML = head(d, d.nombre || 'Emparejar') + '<div class="tt-body tt-emp"><div><h2 class="tt-title" style="margin:0">' + rt(d.titulo) + '</h2><p class="tt-small" style="margin:2px 0 0">' + rt(d.texto) + '</p></div>' +
      '<div class="tt-emp__lista">' + f.map(function (p, k) {
        return '<div class="tt-emp__f" id="f' + k + '"><label for="s' + k + '"><span class="tt-emp__et">' + esc(d.etiqueta || 'Error típico') + '</span>' + rt(p.situacion) + '</label>' +
          '<select id="s' + k + '" class="tt-input"><option value="">Elige una opción</option>' + ops.map(function (o) { return '<option>' + esc(o.replace(/`/g, '')) + '</option>'; }).join('') + '</select></div>';
      }).join('') + '</div>' +
      '<div class="tt-row" style="justify-content:space-between;align-items:center;gap:12px"><div id="ef" class="tt-feedback" hidden aria-live="polite" style="flex:1"></div><button type="button" class="tt-btn tt-btn--primary" id="ee" style="margin-left:auto">' + ico('task_alt') + 'Entregar</button></div>' + pausa() + '</div>';
    $('#ee').addEventListener('click', function () {
      var bien = 0, vacios = 0;
      f.forEach(function (p, k) { var v = $('#s' + k).value, el = $('#f' + k); if (!v) { vacios++; el.className = 'tt-emp__f'; return; } var ok = v === p.respuesta.replace(/`/g, ''); el.className = 'tt-emp__f ' + (ok ? 'ok' : 'no'); if (ok) bien++; });
      if (vacios) { fb($('#ef'), false, 'Falta elegir ' + vacios + (vacios === 1 ? ' opción.' : ' opciones.')); return; }
      var ok = bien === f.length; fb($('#ef'), ok, ok ? '**¡Todas emparejadas!** ' + (d.cierre || '') : '**' + bien + ' de ' + f.length + '.** Cambia las marcadas en naranja y entrega de nuevo.');
      if (ok) terminar(d.cierraMomento);
    });
  };

  /* Mediar · Elige una ruta: mini-casos con decisión A/B por ruta */
  P.rutas = function (d, root) {
    var hechas = {};
    root.innerHTML = head(d, d.nombre || 'Elige una ruta') + '<div class="tt-body tt-rut" id="rut"></div>';
    function menu() {
      $('#rut').innerHTML = '<div class="tt-rut__izq"><h2>' + rt(d.titulo) + '</h2><p>' + rt(d.texto) + '</p><span class="tt-rut__linea"></span></div>' +
        '<div class="tt-rut__der"><p class="tt-rut__h">Elige una ruta</p><p class="tt-small" style="margin:0">' + rt(d.meta) + '</p><div class="tt-rut__bots">' +
        d.rutas.map(function (r, k) { return '<button type="button" class="tt-rut__b' + (hechas[k] ? ' hecha' : '') + '" data-k="' + k + '">' + ico(hechas[k] ? 'check_circle' : (r.icono || 'radio_button_unchecked')) + '<span>' + esc(r.nombre) + '</span></button>'; }).join('') +
        '</div><p class="tt-small" style="margin:0">' + Object.keys(hechas).length + ' de ' + d.rutas.length + ' rutas recorridas</p>' + (Object.keys(hechas).length === d.rutas.length ? pausa() : '') + '</div>';
      root.querySelectorAll('.tt-rut__b').forEach(function (b) { b.addEventListener('click', function () { caso(+b.dataset.k, 0); }); });
      if (Object.keys(hechas).length === d.rutas.length) terminar(d.cierraMomento);
    }
    function caso(k, n) {
      var r = d.rutas[k], c = r.casos[n], resp = false;
      $('#rut').innerHTML = '<div class="tt-rut__izq tt-rut__izq--caso"><button type="button" class="tt-rut__casa" id="rh" aria-label="Volver a las rutas">' + ico('home') + '</button><p class="tt-rut__et">' + esc(r.nombre) + ' · Caso ' + (n + 1) + ' de ' + r.casos.length + '</p><h2>' + rt(c.situacion) + '</h2>' + (c.codigo ? codigo(c.codigo) : '') + '</div>' +
        '<div class="tt-rut__der"><p class="tt-rut__h">¿Qué harías?</p><div class="tt-col" style="gap:0" id="rops"></div><div id="rf" class="tt-feedback" hidden aria-live="polite"></div><div class="tt-row" style="justify-content:flex-end"><button type="button" class="tt-btn tt-btn--primary" id="rn" hidden>' + (n < r.casos.length - 1 ? 'Siguiente caso' : 'Volver a las rutas') + ico('arrow_forward') + '</button></div></div>';
      c.opciones.forEach(function (o, j) {
        var b = document.createElement('button'); b.type = 'button'; b.className = 'tt-opt'; b.innerHTML = '<b>' + 'ABCD'[j] + '</b><span>' + rt(o) + '</span>';
        b.addEventListener('click', function () {
          if (resp) return; resp = true; var ok = j === c.correcta;
          b.classList.add(ok ? 'is-right' : 'is-wrong'); if (!ok) $('#rops').children[c.correcta].classList.add('is-right');
          fb($('#rf'), ok, (ok ? '**Buena decisión.** ' : '**Hay una opción mejor.** ') + c.porque); $('#rn').hidden = false; $('#rn').focus();
        });
        $('#rops').appendChild(b);
      });
      $('#rh').addEventListener('click', menu);
      $('#rn').addEventListener('click', function () { if (n < r.casos.length - 1) caso(k, n + 1); else { hechas[k] = 1; menu(); } });
    }
    menu();
  };

  /* Cierre de los capítulos: logros por capítulo (con su avance real) y lo que sigue */
  P.cierrecaps = function (d, root) {
    var hechos = 0;
    var items = d.logros.map(function (l) {
      var pr = TT.progress({ curso: d.curso, capitulo: l.capitulo }, new Array(l.recursos || 9)), ok = pr.hechos >= pr.total - (l.capitulo === d.capitulo ? 1 : 0); if (ok) hechos++;
      return '<li class="' + (ok ? 'ok' : '') + '">' + ico(ok ? 'check_circle' : 'radio_button_unchecked') + '<span>' + rt(l.texto) + '<small>Capítulo ' + l.capitulo + (ok ? '' : d.sinPaginas ? ' · pendiente' : ' · pendiente, página ' + (l.capitulo + 1)) + '</small></span></li>';
    }).join('');
    var todos = hechos === d.logros.length, faltan = d.logros.length - hechos;
    root.classList.add('es-cierrecaps');
    root.innerHTML = head(d, d.nombre || 'Cierre de los capítulos') + '<div class="tt-body tt-cierre">' +
      '<div class="tt-cierre__izq"><p class="tt-eyebrow" style="margin:0">' + esc(d.cursoNombre) + ' · ' + hechos + ' de ' + d.logros.length + ' capítulos</p>' +
      '<h2 class="tt-cierre__h">' + (todos ? rt(d.titulo) : hechos === 0 ? 'Este es tu punto de llegada' : 'Vas muy bien: te ' + (faltan === 1 ? 'falta 1 capítulo' : 'faltan ' + faltan + ' capítulos')) + '</h2>' +
      '<p class="tt-cierre__sub">' + (todos ? rt(d.texto) : hechos === 0 ? 'Al completar los capítulos, tendrás:' : 'Esto es lo que ya tienes. Retoma los capítulos pendientes desde el menú.') + '</p>' +
      '<ul class="tt-cierre__lista">' + items + '</ul>' +
      (todos ? '<p class="tt-cierre__sello">' + ico('workspace_premium') + rt(d.sello) + '</p>' : '') + '</div>' +
      '<div class="tt-cierre__der"><div class="tt-franja" aria-hidden="true"><span class="e"></span><span class="d"></span><span class="i"></span><span class="p"></span><span class="v"></span></div>' +
      '<p class="tt-cierre__ptit">' + ico('task_alt') + 'Lo que sigue · Etapa 5, Evaluar</p><ol class="tt-cierre__pasos">' +
      d.siguientes.map(function (s, k) { return '<li><b>' + (k + 1) + '</b><span><em class="tt-cierre__pt">' + esc(s.titulo) + '</em>' + rt(s.texto) + '</span></li>'; }).join('') + '</ol></div>' +
      (todos ? '<div class="tt-confeti" aria-hidden="true">' + new Array(26).join('<i></i>') + '</div>' : '') + '</div>';
    if (todos) TT.complete();
  };

  /* Cierre de cada capítulo: síntesis, conclusión clave, lo que te llevas y lo que sigue */
  P.cierrecap = function (d, root) {
    root.classList.add('es-cierrecap');
    root.innerHTML = head(d, d.nombre || 'Cierre del capítulo') +
      '<div class="tt-body tt-ccap"><div class="tt-ccap__izq">' +
      '<h2 class="tt-ccap__h">' + rt(d.titulo) + '</h2><p class="tt-ccap__sint">' + rt(d.sintesis) + '</p>' +
      '<div class="tt-ccap__clave"><b>' + ico('key', 'font-size:18px') + 'Conclusión clave</b><p>' + rt(d.conclusion) + '</p></div>' +
      '<ul class="tt-ccap__lleva">' + d.llevas.map(function (l) { return '<li>' + ico('check_circle') + '<span>' + rt(l) + '</span></li>'; }).join('') + '</ul>' +
      '<p class="tt-ccap__sigue"><b>' + ico('arrow_forward', 'font-size:18px') + 'Lo que sigue:</b> ' + rt(d.sigue) + '</p></div>' +
      '<div class="tt-ccap__foto' + ((d.ilus || d.visual) ? ' tt-ccap__foto--ilus dt-' + ['e', 'd', 'i', 'p', 'v', 'e', 'd'][(d.capitulo - 1) % 7] : '') + '">' + (d.visual ? '<div class="tt-ccap__vis">' + (d.visualTitulo ? '<p class="tt-ccap__vist">' + esc(d.visualTitulo) + '</p>' : '') + visual(d.visual) + '</div>' : d.ilus === 'tutor-kay' ? '<div class="tt-ccap__kay" aria-hidden="true">' + KAY_SVG + '</div>' : d.ilus ? TT_ILUS(d.ilus) : '<img src="' + esc(img(d.foto)) + '" alt="">') + '<span class="tt-ccap__sello">' + ico('task_alt') + 'Capítulo ' + d.capitulo + ' completado</span></div></div>';
    TT.complete();
  };

  /* Semáforo: clasificar fragmentos en tres categorías (arrastrar o seleccionar) */
  P.semaforo = function (d, root) {
    var ok = 0, mal = 0, sel = null, quedan = d.fragmentos.length;
    root.innerHTML = head(d, d.nombre || 'Semáforo') + '<div class="tt-body tt-sem">' +
      '<div class="tt-sem__izq"><div><h2 class="tt-title" style="margin:0">' + rt(d.titulo) + '</h2><p class="tt-small" style="margin:2px 0 0">' + rt(d.texto) + '</p></div>' +
      '<div class="tt-sem__cont"><span class="tt-sem__c ok">' + ico('check_circle') + '<b id="sok">0</b></span><span class="tt-sem__c no">' + ico('cancel') + '<b id="sno">0</b></span><span class="tt-small" id="squ">' + quedan + ' por clasificar</span>' +
      '<button type="button" class="tt-btn tt-btn--ghost" id="sre" style="margin-left:auto;min-height:36px">' + ico('restart_alt') + 'Reiniciar</button></div>' +
      '<div class="tt-sem__banco" id="sban">' + mezcla(d.fragmentos.map(function (f, i) { return i; })).map(function (i) { return '<button type="button" draggable="true" class="tt-sem__f" data-i="' + i + '">' + rt(d.fragmentos[i].texto) + '</button>'; }).join('') + '</div>' +
      '<div class="tt-feedback" id="sfb" hidden aria-live="polite"></div></div>' +
      '<div class="tt-sem__der">' + d.categorias.map(function (c, k) {
        return '<div class="tt-sem__cat tt-sem__cat--' + c.color + '" data-k="' + k + '" role="button" tabindex="0" aria-label="Categoría ' + esc(c.nombre) + ': ' + esc(c.ayuda) + '" title="' + esc(c.ayuda) + '"><div class="tt-sem__ch"><span class="tt-sem__luz"></span><b>' + esc(c.nombre) + '</b><small>' + esc(c.ayuda) + '</small></div><div class="tt-sem__zona" id="z' + k + '"></div></div>';
      }).join('') + '</div></div>';
    function poner(k) {
      if (!sel) return;
      var i = +sel.dataset.i, f = d.fragmentos[i], bien = f.cat === k;
      bien ? ok++ : mal++; quedan--;
      $('#sok').textContent = ok; $('#sno').textContent = mal; $('#squ').textContent = quedan ? quedan + ' por clasificar' : 'Clasificaste todos';
      var ch = document.createElement('span'); ch.className = 'tt-sem__puesto ' + (bien ? 'ok' : 'no'); ch.innerHTML = ico(bien ? 'check' : 'close', 'font-size:15px') + rt(f.texto);
      if (bien) $('#z' + k).appendChild(ch); else $('#z' + f.cat).appendChild(ch);
      fb($('#sfb'), bien, (bien ? '**Correcto.** ' : '**Va en «' + d.categorias[f.cat].nombre + '».** ') + f.porque);
      sel.remove(); sel = null;
      root.querySelectorAll('.tt-sem__cat').forEach(function (c) { c.classList.remove('activa'); });
      if (!quedan) { $('#sban').hidden = true; var p = document.createElement('div'); p.innerHTML = pausa(); $('.tt-sem__izq').appendChild(p.firstChild); terminar(d.cierraMomento); }
    }
    function enlazar() {
      root.querySelectorAll('.tt-sem__f').forEach(function (b) {
        b.addEventListener('click', function () { root.querySelectorAll('.tt-sem__f').forEach(function (o) { o.classList.toggle('sel', o === b && !b.classList.contains('sel')); o.setAttribute('aria-pressed', String(o.classList.contains('sel'))); }); sel = b.classList.contains('sel') ? b : null; root.querySelectorAll('.tt-sem__cat').forEach(function (c) { c.classList.toggle('activa', !!sel); }); });
        b.addEventListener('dragstart', function (e) { sel = b; e.dataTransfer.setData('text/plain', b.dataset.i); });
      });
    }
    root.querySelectorAll('.tt-sem__cat').forEach(function (c) {
      var k = +c.dataset.k;
      c.addEventListener('click', function () { poner(k); });
      c.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); poner(k); } });
      c.addEventListener('dragover', function (e) { e.preventDefault(); c.classList.add('sobre'); });
      c.addEventListener('dragleave', function () { c.classList.remove('sobre'); });
      c.addEventListener('drop', function (e) { e.preventDefault(); c.classList.remove('sobre'); poner(k); });
    });
    $('#sre').addEventListener('click', function () { P.semaforo(d, root); });
    enlazar();
  };

  /* Hoja de ruta: portada con "Iniciar ruta" y pasos con ilustración; cada paso toma un color del Design Thinking */
  P.hojaruta = function (d, root) {
    var COL = ['e', 'd', 'i', 'p', 'v'], i = -1, vistos = {}, n = d.pasos.length;
    root.innerHTML = head(d, d.nombre || 'Hoja de ruta') + '<div class="tt-body tt-hr" id="hr"></div>';
    function dots() { return '<div class="tt-hr__dots" role="tablist">' + d.pasos.map(function (p, k) { return '<button type="button" class="tt-hr__dot dt-' + COL[k % 5] + (k === i ? ' on' : '') + (vistos[k] ? ' visto' : '') + '" data-k="' + k + '" aria-label="Paso ' + (k + 1) + ': ' + esc(p.titulo) + '"><span>' + (k + 1) + '</span></button>'; }).join('') + '</div>'; }
    function extra(p) {
      if (p.kit) return '<table class="tt-hr__kit">' + p.kit.map(function (r) { return '<tr><td>' + esc(r[0]) + '</td><td>' + esc(r[1]) + '</td></tr>'; }).join('') + (p.totalKit ? '<tr class="t"><td>Total</td><td>' + esc(p.totalKit) + '</td></tr>' : '') + '</table>' + (p.notaKit ? '<p class="tt-small" style="margin:0">' + rt(p.notaKit) + '</p>' : '');
      if (p.prompts) return '<div class="tt-hr__prompts">' + p.prompts.map(function (q, k) { return '<div class="tt-hr__prompt"><b>' + esc(q.para) + '</b><span>' + rt(q.pide) + '</span><button type="button" class="tt-hr__cp" data-k="' + k + '" aria-label="Copiar la solicitud">' + '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>Copiar' + '</button></div>'; }).join('') + '</div>';
      if (p.codigo) return codigo(p.codigo) + (p.puntos ? '<ul class="tt-hr__pts">' + p.puntos.map(function (t) { return '<li>' + rt(t) + '</li>'; }).join('') + '</ul>' : '');
      if (p.puntos) return '<ul class="tt-hr__pts">' + p.puntos.map(function (t) { return '<li>' + rt(t) + '</li>'; }).join('') + '</ul>';
      return '';
    }
    function portada() {
      i = -1;
      $('#hr').className = 'tt-body tt-hr tt-hr--port';
      $('#hr').innerHTML = '<div class="tt-hr__arte">' + TT_ILUS(d.ilus || 'cohete') + '</div><div class="tt-hr__azul"><p class="tt-hr__eti">' + esc(d.etiqueta || 'Hoja de ruta') + '</p><h2>' + rt(d.titulo) + '</h2><p>' + rt(d.texto) + '</p>' +
        '<ol class="tt-hr__mini">' + d.pasos.map(function (p, k) { return '<li class="dt-' + COL[k % 5] + '"><span>' + (k + 1) + '</span>' + esc(p.titulo) + '</li>'; }).join('') + '</ol>' +
        '<button type="button" class="tt-hr__go" id="hgo"><span>' + esc(d.boton || 'Iniciar ruta') + '</span><i class="tt-hr__goi">' + ico('arrow_forward') + '</i></button></div>';
      $('#hgo').addEventListener('click', function () { paso(0); });
    }
    function paso(k) {
      i = k; vistos[k] = 1; var p = d.pasos[k], c = COL[k % 5];
      $('#hr').className = 'tt-body tt-hr tt-hr--paso';
      $('#hr').innerHTML = '<div class="tt-hr__txt"><div class="tt-hr__nav"><button type="button" class="tt-hr__casa" id="hcasa" aria-label="Volver al inicio de la ruta">' + ico('home') + '</button>' + dots() + '</div>' +
        '<p class="tt-hr__eti c-' + c + '">Paso ' + (k + 1) + (p.fase ? ' · ' + esc(p.fase) : '') + '</p><h2>' + rt(p.titulo) + '</h2><p class="tt-hr__p">' + rt(p.texto) + '</p>' + extra(p) +
        '<div class="tt-hr__btns">' + (k > 0 ? '<button type="button" class="tt-btn tt-btn--ghost" id="hant">' + ico('arrow_back') + 'Anterior</button>' : '') +
        '<button type="button" class="tt-btn tt-btn--primary" id="hsig">' + esc(p.boton || (k < n - 1 ? 'Siguiente paso' : 'Terminar la ruta')) + ico('arrow_forward') + '</button></div></div>' +
        '<div class="tt-hr__panel bg-' + c + '"><div class="tt-hr__carta' + (p.visual ? ' con-prog' : '') + '">' + (p.visual ? visual(p.visual) : TT_ILUS(p.ilus || 'idea')) + (p.tag ? '<span class="tt-hr__tag">' + esc(p.tag) + '</span>' : '') + '</div></div>';
      $('#hcasa').addEventListener('click', portada);
      var h2 = root.querySelector('#hr h2'); if (h2) { h2.tabIndex = -1; h2.style.outline = 'none'; h2.focus({ preventScroll: true }); }
      root.querySelectorAll('.tt-hr__dot').forEach(function (b) { b.addEventListener('click', function () { paso(+b.dataset.k); }); });
      if ($('#hant')) $('#hant').addEventListener('click', function () { paso(k - 1); });
      $('#hsig').addEventListener('click', function () { if (k < n - 1) paso(k + 1); else fin(); });
      root.querySelectorAll('.tt-hr__cp').forEach(function (b) { b.addEventListener('click', function () { var t = p.prompts[+b.dataset.k].pide.replace(/`/g, '').replace(/\*\*/g, ''); function ok() { b.innerHTML = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5 9-10"/></svg>Copiado'; b.classList.add('ok'); } function no() { var q = b.parentNode.querySelector('p:last-of-type, span'); if (q) selTexto(q); b.textContent = 'Presiona Ctrl + C'; } try { navigator.clipboard.writeText(t).then(ok, no); } catch (e) { no(); } }); });
    }
    function fin() {
      $('#hr').className = 'tt-body tt-hr tt-hr--port';
      $('#hr').innerHTML = '<div class="tt-hr__arte">' + TT_ILUS(d.ilusFin || 'trofeo') + '</div><div class="tt-hr__azul"><p class="tt-hr__eti">Ruta completa</p><h2>' + rt(d.finTitulo || '¡Recorriste la ruta!') + '</h2><p>' + rt(d.finTexto || '') + '</p>' + pausa() +
        '<button type="button" class="tt-hr__go" id="hre"><span>Ver la ruta de nuevo</span><i class="tt-hr__goi">' + ico('replay') + '</i></button></div>';
      $('#hre').addEventListener('click', function () { paso(0); });
      terminar(d.cierraMomento);
    }
    portada();
  };

  /* Entender · Acordeón con ilustración: cada sección tiene su color y su dibujo */
  P.acordeon = function (d, root) {
    var COL = ['e', 'd', 'i', 'p', 'v'], vistos = {};
    root.innerHTML = head(d, d.nombre || 'Acordeón') + '<div class="tt-body tt-aco"><div class="tt-aco__izq"><div><h2 class="tt-title" style="margin:0">' + rt(d.titulo) + '</h2><p class="tt-small" style="margin:2px 0 0">' + rt(d.texto) + '</p></div><div class="tt-aco__lista">' +
      d.secciones.map(function (x, k) { return '<div class="tt-aco__it c-' + COL[k % 5] + '"><button type="button" class="tt-aco__b" aria-expanded="false" data-k="' + k + '"><span class="tt-aco__n">' + (k + 1) + '</span><span class="tt-aco__t">' + rt(x.titulo) + '</span>' + ico('expand_more') + '</button><div class="tt-aco__c" hidden><p>' + rt(x.texto) + '</p>' + (x.puntos ? '<ul class="tt-aco__pts">' + x.puntos.map(function (q) { return '<li>' + rt(q) + '</li>'; }).join('') + '</ul>' : '') + (x.nota ? '<p class="tt-aco__nota">' + ico('school', 'font-size:16px') + rt(x.nota) + '</p>' : '') + '</div></div>'; }).join('') +
      '</div></div><div class="tt-aco__arte dt-e" id="aart"></div></div>';
    function arte(k) {
      var a = $('#aart'), sx = d.secciones[k];
      a.className = 'tt-aco__arte dt-' + COL[k % 5];
      a.innerHTML = '<div class="tt-aco__carta"><div class="tt-aco__ilu">' + TT_ILUS(sx.ilus || 'idea') + '</div>' + (sx.visual ? '<div class="tt-aco__fv">' + visual(sx.visual) + '</div>' : '') + '<span class="tt-aco__chip">' + rt(sx.corto || sx.titulo) + '</span></div>';
    }
    root.querySelectorAll('.tt-aco__b').forEach(function (b) {
      b.addEventListener('click', function () {
        var k = +b.dataset.k, abrir = b.getAttribute('aria-expanded') !== 'true';
        root.querySelectorAll('.tt-aco__b').forEach(function (o) { o.setAttribute('aria-expanded', 'false'); o.nextSibling.hidden = true; o.parentNode.classList.remove('abierto'); });
        if (abrir) { b.setAttribute('aria-expanded', 'true'); b.nextSibling.hidden = false; b.parentNode.classList.add('abierto'); vistos[k] = 1;
          arte(k); }
        if (Object.keys(vistos).length === d.secciones.length) terminar(d.cierraMomento);
      });
    });
    arte(0); root.querySelector('.tt-aco__b').click();
  };

  /* Entender · Vuelta por vuelta: traza un ciclo paso a paso y muestra cómo cambian las variables */
  P.vueltas = function (d, root) {
    var t = -1, L = d.codigo.split('\n');
    root.innerHTML = head(d, d.nombre || 'Vuelta por vuelta') + '<div class="tt-body tt-vue"><div class="tt-vue__izq"><h2 class="tt-title" style="margin:0">' + rt(d.titulo) + '</h2><p class="tt-small" style="margin:0">' + rt(d.texto) + '</p>' +
      '<div class="tt-vue__code">' + L.map(function (l, n) { return '<div class="tt-vue__l" data-n="' + (n + 1) + '"><i>' + (n + 1) + '</i><code>' + esc(l) + '</code></div>'; }).join('') + '</div>' +
      '<div class="tt-row" style="gap:10px"><button type="button" class="tt-btn tt-btn--ghost" id="vre">' + ico('restart_alt') + 'Empezar de nuevo</button><button type="button" class="tt-btn tt-btn--primary" id="vsi">' + ico('play_arrow') + 'Siguiente paso</button></div></div>' +
      '<div class="tt-vue__der"><div class="tt-vue__vars" id="vvars"></div><div class="tt-vue__exp" id="vexp" aria-live="polite"></div><div class="tt-vue__track" id="vtr"></div></div></div>';
    var COL = ['e', 'd', 'i', 'p', 'v'];
    function pinta() {
      var p = t >= 0 ? d.pasos[t] : null;
      root.querySelectorAll('.tt-vue__l').forEach(function (e) { e.classList.toggle('on', !!p && +e.dataset.n === p.linea); });
      var vars = p ? p.vars : d.inicio || {};
      $('#vvars').innerHTML = Object.keys(d.variables).map(function (k) { var v = vars[k]; return '<div class="tt-vue__var"><span>' + esc(k) + '</span><b' + (p && p.cambia === k ? ' class="cambia"' : '') + '>' + (v === undefined ? '—' : esc(String(v))) + '</b><small>' + esc(d.variables[k]) + '</small></div>'; }).join('');
      $('#vexp').innerHTML = p ? '<p class="tt-eyebrow" style="margin:0">Paso ' + (t + 1) + ' de ' + d.pasos.length + (p.vuelta ? ' · vuelta ' + p.vuelta : '') + '</p><p class="tt-vue__txt">' + rt(p.explica) + '</p>' : '<p class="tt-vue__txt">' + rt(d.antes) + '</p>';
      var vu = d.pasos.slice(0, t + 1).filter(function (x) { return x.vuelta; }).map(function (x) { return x.vuelta; }), maxv = vu.length ? Math.max.apply(null, vu) : 0;
      $('#vtr').innerHTML = '<span class="tt-small">Vueltas</span>' + new Array(d.vueltas + 1).join('.').split('').map(function (_, k) { return '<span class="tt-vue__v dt-' + COL[k % 5] + (k < maxv ? ' hecha' : '') + '">' + (k + 1) + '</span>'; }).join('');
      $('#vsi').innerHTML = t < d.pasos.length - 1 ? ico('play_arrow') + 'Siguiente paso' : ico('check') + 'Terminado';
      $('#vsi').disabled = t >= d.pasos.length - 1;
      if (t === d.pasos.length - 1) { $('#vexp').insertAdjacentHTML('beforeend', '<p class="tt-vue__fin">' + ico('lightbulb', 'font-size:18px') + rt(d.conclusion) + '</p>'); terminar(d.cierraMomento); }
    }
    $('#vsi').addEventListener('click', function () { if (t < d.pasos.length - 1) { t++; pinta(); } });
    $('#vre').addEventListener('click', function () { t = -1; pinta(); });
    pinta();
  };

  /* Entender · Árbol de conceptos (en lugar del mapa circular): raíz arriba, ramas de colores que se abren */
  P.arbol = function (d, root) {
    /* Mapa de conceptos: raíz con ilustración a la izquierda, ramas en un eje y el detalle de la rama elegida a la derecha */
    var vistos = {}, n = d.ramas.length;
    root.innerHTML = head(d, d.nombre || 'Mapa de conceptos') + '<div class="tt-body tt-arb2">' +
      '<div class="tt-arb2__raiz"><div class="tt-arb2__arte">' + (d.icono ? '<span class="tt-arb__ico">' + ico(d.icono) + '</span>' : TT_ILUS(d.ilus || 'idea')) + '</div>' +
      '<p class="tt-arb2__eti">Mapa de conceptos</p><h2 class="tt-arb2__centro">' + rt(d.centro) + '</h2><p class="tt-arb2__intro">' + rt(d.intro || '') + '</p></div>' +
      '<ol class="tt-arb2__ramas" style="--n:' + n + '">' + d.ramas.map(function (r, k) { return '<li><button type="button" class="tt-arb2__r" data-k="' + k + '" aria-pressed="false"><span class="tt-arb2__n">' + (k + 1) + '</span><b>' + rt(r.titulo) + '</b>' + ico('chevron_right') + '</button></li>'; }).join('') + '</ol>' +
      '<div class="tt-arb2__det" id="adet" aria-live="polite"><div class="tt-arb2__vacio">' + ico('touch_app') + '<p>Selecciona una rama para ver qué es y las piezas que tus estudiantes usan.</p><p class="tt-small">' + n + ' ramas</p></div></div></div>';
    root.querySelectorAll('.tt-arb2__r').forEach(function (b) {
      b.addEventListener('click', function () {
        var k = +b.dataset.k, r = d.ramas[k]; vistos[k] = 1;
        root.querySelectorAll('.tt-arb2__r').forEach(function (o) { o.setAttribute('aria-pressed', o === b ? 'true' : 'false'); });
        b.classList.add('visto');
        var c = Object.keys(vistos).length;
        $('#adet').innerHTML = '<p class="tt-arb2__eti">Rama ' + (k + 1) + ' de ' + n + '</p><h3 class="tt-arb2__t">' + rt(r.titulo) + '</h3><p class="tt-arb2__x">' + rt(r.texto) + '</p>' +
          (r.hojas && r.hojas.length ? '<p class="tt-arb2__eti" style="margin-top:4px">Piezas</p><div class="tt-arb2__hojas">' + r.hojas.map(function (h) { return '<span>' + rt(h) + '</span>'; }).join('') + '</div>' : '') +
          '<div class="tt-arb2__prog"><span style="width:' + Math.round(c / n * 100) + '%"></span></div><p class="tt-small" style="margin:0">' + (c === n ? 'Recorriste todas las ramas.' : c + ' de ' + n + ' ramas vistas') + '</p>';
        if (c === n) terminar(d.cierraMomento);
      });
    });
  };

  /* Guía docente · Recorrido guiado: réplica del menú de la guía; cada parte muestra qué trae y cómo usarla */
  P.recorrido = function (d, root) {
    root.innerHTML = head(d, d.nombre) +
      '<div class="tt-body tt-reco2"><div class="tt-reco2__izq"><h2 class="tt-title" style="margin:0">' + rt(d.titulo) + '</h2><p class="tt-text" style="margin:0">' + rt(d.texto) + '</p>' +
      '<div class="tt-reco2__guia" role="group" aria-label="Menú de la guía"><div class="tt-reco2__cab"><span>' + esc(d.sesion) + '</span><b>¿Qué harás hoy?</b></div><div class="tt-reco2__grid">' +
      d.partes.map(function (p, i) { return '<button type="button" class="tt-reco2__p" data-i="' + i + '" aria-pressed="false"><span class="tt-reco2__n">' + (i + 1) + '</span>' + ico(p.icono) + '<span>' + esc(p.titulo) + '</span></button>'; }).join('') +
      '</div></div></div><div class="tt-reco2__der" id="rdet" aria-live="polite"><p class="tt-small" style="display:flex;gap:6px;align-items:center;margin:0">' + ico('touch_app', 'font-size:18px') + 'Selecciona una parte de la guía para ver qué trae.</p></div></div>';
    var vistos = {};
    root.querySelectorAll('.tt-reco2__p').forEach(function (b) {
      b.addEventListener('click', function () {
        var i = +b.dataset.i, p = d.partes[i]; vistos[i] = 1;
        root.querySelectorAll('.tt-reco2__p').forEach(function (o) { o.setAttribute('aria-pressed', o === b ? 'true' : 'false'); });
        b.classList.add('visto');
        $('#rdet').innerHTML = '<p class="tt-eyebrow" style="margin:0">Parte ' + (i + 1) + ' de ' + d.partes.length + '</p><h3 class="tt-reco2__t">' + ico(p.icono) + esc(p.titulo) + '</h3>' +
          '<div class="tt-reco2__b"><b>Qué trae</b><p>' + rt(p.trae) + '</p></div><div class="tt-reco2__b tt-reco2__b--uso"><b>Cómo usarla en clase</b><p>' + rt(p.uso) + '</p></div>' +
          '<p class="tt-small" style="margin:0">' + Object.keys(vistos).length + ' de ' + d.partes.length + ' partes vistas</p>';
        if (Object.keys(vistos).length === d.partes.length) TT.complete();
      });
    });
  };

  /* Guía docente · Tu próxima clase: tres marcas sencillas, sin carga extra */
  P.checklist = function (d, root) {
    var K = 'tt:' + d.curso + ':proxima', g = {}; try { g = JSON.parse(localStorage.getItem(K)) || {}; } catch (e) {}
    var ses = ''; for (var n = 1; n <= (d.sesionesCurso || 15); n++) ses += '<option value="' + n + '"' + (+g.s === n ? ' selected' : '') + '>Sesión ' + n + '</option>';
    root.innerHTML = head(d, d.nombre) +
      '<div class="tt-body tt-check2"><div><h2 class="tt-title" style="margin:0 0 6px">' + rt(d.titulo) + '</h2><p class="tt-text" style="margin:0">' + rt(d.texto) + '</p></div>' +
      '<div class="tt-check2__caja"><label class="tt-check2__ses"><span>Mi próxima clase es la</span><select id="ses" class="tt-input"><option value="">Elige la sesión</option>' + ses + '</select></label>' +
      '<ul class="tt-check2__lista">' + d.pasos.map(function (p, i) { return '<li><label><input type="checkbox" data-i="' + i + '"' + ((g.c || [])[i] ? ' checked' : '') + '><span>' + rt(p) + '</span></label></li>'; }).join('') + '</ul>' +
      '<p class="tt-feedback" id="cfb" aria-live="polite" hidden></p></div></div>';
    function guardar() {
      var c = [].map.call(root.querySelectorAll('.tt-check2__lista input'), function (x) { return x.checked; }), s = $('#ses').value;
      try { localStorage.setItem(K, JSON.stringify({ s: s, c: c })); } catch (e) {}
      var listo = s && c.every(Boolean), fb = $('#cfb');
      fb.hidden = !listo; if (listo) { fb.className = 'tt-feedback ok'; fb.innerHTML = ico('check_circle') + ' ¡Listo! La sesión ' + s + ' está preparada. ' + pausa(); TT.complete(); }
    }
    root.querySelectorAll('input,select').forEach(function (x) { x.addEventListener('change', guardar); });
    if (g.s) guardar();
  };

  /* Introducción a un quiz nativo de Arukay: condiciones arriba y, debajo, qué mide o cómo leer el resultado */
  P.quizintro = function (d, root) {
    var diag = d.tipo === 'diagnostico', cap = d.tipo === 'capitulo' || diag;
    var meta = cap ? [['quiz', d.preguntas + ' preguntas'], ['timer_off', 'Sin tiempo límite'], [diag ? 'explore' : 'fact_check', diag ? 'Sin nota: te orienta' : 'De práctica, sin nota'], ['replay', 'Puedes repetirlo']]
      : d.segundoIntento ? [['quiz', d.preguntas / 2 + ' preguntas por intento'], ['replay', d.segundoIntento], ['percent', 'Apruebas con ' + d.aprobacion + ' %'], ['workspace_premium', 'Activa tu certificado']]
      : [['quiz', d.preguntas + ' preguntas'], ['timer_off', 'Sin tiempo límite'], ['percent', 'Apruebas con ' + d.aprobacion + ' %'], ['workspace_premium', 'Activa tu certificado']];
    var bloque;
    if (diag) {
      bloque = ['Cómo leer tu resultado', (d.lectura || [['0 a 2 correctas', 'Empieza por el capítulo 1 y recórrelo completo.'], ['3 o 4 correctas', 'Empieza por el capítulo 1 y detente en los temas que fallaste.'], ['5 correctas', 'Ya manejas lo básico: avanza al capítulo que más necesites.']]).map(function (x) {
        return '<li><b>' + esc(x[0]) + '</b><span>' + rt(x[1]) + '</span></li>'; })];
    } else if (cap) {
      bloque = ['Qué vas a comprobar', (d.temas || []).map(function (t) { return '<li class="tt-qi__tema">' + ico('check_circle', 'font-size:18px') + '<span>' + rt(t) + '</span></li>'; })];
    } else {
      bloque = ['Qué mide', (d.mide || [['school', 'Dominar el tema', 'Predecir qué hace un programa o una fórmula.'], ['menu_book', 'Conocer el curso', 'Usar la guía docente y Tutor Kay.'], ['forum', 'Guiar sin dar la respuesta', 'Elegir la pregunta que ayuda al estudiante.']]).map(function (x) {
        return '<li class="tt-qi__eje">' + ico(x[0]) + '<span><b>' + esc(x[1]) + '</b>' + rt(x[2]) + '</span></li>'; })];
    }
    var titulo = cap ? esc(d.titulo || (diag ? '¿Qué sabes ya de mBlock?' : 'Comprueba lo que aprendiste')) : esc(d.titulo || 'Demuestra que sabes guiar');
    root.innerHTML = head(cap ? { cursoNombre: d.cursoNombre, capitulo: d.capitulo, capituloNombre: d.capituloNombre } : { cursoNombre: d.cursoNombre }, diag ? 'Antes de empezar' : cap ? 'Quiz del capítulo' : 'Quiz final') +
      '<div class="tt-body tt-qi"><div class="tt-col tt-qi__izq">' +
      '<div class="tt-qi__marca"><img src="' + (TT.base || '../../assets/') + 'img/logo.webp" alt="Arukay AI Campus"><div class="tt-franja" aria-hidden="true"><span class="e"></span><span class="d"></span><span class="i"></span><span class="p"></span><span class="v"></span></div></div>' +
      '<h2 class="tt-cover-h1" style="font-size:38px;line-height:44px;margin:0">' + titulo + '</h2><p class="tt-text" style="margin:0">' + rt(d.texto) + '</p>' +
      '<div class="tt-qi__fila"><div class="tt-qi__ilus" aria-hidden="true">' + TT_ILUS(d.ilus || (diag ? 'thinking-mode' : cap ? 'target' : 'winners')) + '</div>' +
      '<p class="tt-qi__baja">' + ico('arrow_downward', 'font-size:20px') + '<span>El quiz está justo <b>debajo de este recuadro</b>.</span></p></div></div>' +
      '<div class="tt-card tt-qi__card"><div class="tt-card__top" style="background:var(--curso,var(--' + (diag ? 'entender' : cap ? 'fijar' : 'entender') + '))"></div><div class="tt-card__body tt-qi__body">' +
      '<ul class="tt-qi__meta">' + meta.map(function (x) { return '<li>' + ico(x[0], 'font-size:19px') + '<span>' + x[1] + '</span></li>'; }).join('') + '</ul>' +
      (bloque[1].length ? '<p class="tt-eyebrow tt-qi__et">' + bloque[0] + '</p><ul class="tt-qi__lista' + (diag ? ' tt-qi__lectura' : '') + '">' + bloque[1].join('') + '</ul>' : '') +
      '</div></div></div>';
  };
  P.fin = function (d, root) {
    if (d.sesion) {
      function enlace(url, txt, icono, prim) { return url ? '<a class="tt-btn tt-btn--' + (prim ? 'primary' : 'secondary') + '" href="' + esc(url) + '" target="_top">' + ico(icono) + txt + '</a>' : ''; }
      var bot = enlace(d.menuUrl, 'Volver al menú', 'grid_view', !d.siguienteUrl) + enlace(d.siguienteUrl, 'Ir a ' + esc(d.siguienteNombre || 'el siguiente capítulo'), 'arrow_forward', true);
      root.innerHTML = head({ cursoNombre: d.cursoNombre, capitulo: d.capitulo, capituloNombre: d.capituloNombre }, 'Fin de sesión') + '<div class="tt-body" style="display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:28px">' +
        '<div class="tt-col" style="justify-content:center"><h2 class="tt-cover-h1" style="font-size:38px;line-height:44px">' + esc(d.titulo) + '</h2><p class="tt-text">' + rt(d.texto) + '</p>' +
        '<div class="tt-row" style="gap:12px;flex-wrap:wrap">' + (bot || '<p class="tt-small" style="display:flex;gap:6px;align-items:center">' + ico('arrow_upward', 'font-size:18px') + 'Selecciona <strong>Sesiones</strong>, arriba, y elige el capítulo que sigue.</p>') + '</div></div>' +
        '<div class="tt-card"><div class="tt-card__top" style="background:var(--curso,var(--marino))"></div><div class="tt-card__body"><p class="tt-eyebrow" style="margin:0 0 8px">Lo que sigue</p><ul class="tt-lista">' +
        d.siguientes.map(function (x) { return '<li>' + ico(x.icono) + '<span>' + rt(x.texto) + '</span></li>'; }).join('') + '</ul></div></div></div>';
      if (d.capitulo) TT.complete();
      return;
    }
    root.innerHTML = head({ cursoNombre: d.cursoNombre }, 'Fin de sesión') + '<div class="tt-body" style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.1fr);gap:28px">' +
      '<div class="tt-col" style="justify-content:center"><h2 class="tt-cover-h1" style="font-size:40px;line-height:46px">Terminaste el curso</h2><p class="tt-text">' + rt(d.texto) + '</p>' +
      '<ul class="tt-lista">' + d.siguientes.map(function (s) { return '<li>' + ico(s.icono) + '<span>' + rt(s.texto) + '</span></li>'; }).join('') + '</ul></div>' +
      '<div class="tt-cert"><div class="tt-row" style="justify-content:space-between;margin-top:6px"><span class="tt-eyebrow" style="margin:0">Certificado de formación docente</span><img src="' + TT.base + 'img/logo.webp" alt="Arukay AI Campus" style="height:48px"></div>' +
      '<p class="tt-small">Se certifica que</p><p style="font:700 28px/34px var(--font-display);margin:0;border-bottom:1.5px solid var(--line);padding-bottom:8px">[Nombre del docente]</p>' +
      '<p class="tt-text">completó el Teacher Training</p><p style="font:700 26px/32px var(--font-display);margin:0">' + esc(d.cursoNombre) + '</p>' +
      '<div class="tt-row" style="margin-top:auto;justify-content:space-between"><span class="tt-linea">' + ico('schedule') + '5 horas</span><span class="tt-linea">' + ico('calendar_month') + '[Fecha]</span></div></div></div>';
  };

  /* ===== Capítulo ===== */
  /* Ruta del capítulo: grupos de recursos (índices desde 1), con tiempo. Se puede sobrescribir con d.ruta. */
  function rutaDe(d) {
    if (d.ruta) return d.ruta;
    if (d.guiaDoc) return [
      { t: 'Ubícate en la guía', i: 'auto_stories', c: 'entender', r: [1], min: 4 },
      { t: 'Úsala en situaciones de clase', i: 'travel_explore', c: 'fijar', r: [2], min: 5 },
      { t: 'Tu próxima clase', i: 'event_available', c: 'practicar', r: [3], min: 4 },
      { t: 'Ficha para imprimir', i: 'print', c: 'mediar', r: [4], min: 2 }];
    if (d.kay) return [
      { t: 'Conoce a Tutor Kay', i: 'smart_toy', c: 'kay', r: [1, 2], min: 5 },
      { t: 'Míralo en acción', i: 'play_circle', c: 'entender', r: [3], min: 4 },
      { t: 'Pídele tú', i: 'edit_note', c: 'practicar', r: [4], min: 6 },
      { t: 'Evalúa lo que te entrega', i: 'traffic', c: 'mediar', r: [5], min: 5 },
      { t: 'Tenla a mano', i: 'print', c: 'mediar', r: [6], min: 2 }];
    if (d.stem) return [
      { t: 'Observa a tus estudiantes', f: 'empatizar', r: [1], min: 10 }, { t: 'Elige el reto', f: 'definir', r: [1], min: 10 },
      { t: 'Agrega algo nuevo', f: 'idear', r: [1], min: 15 }, { t: 'Planéalo y constrúyelo', f: 'prototipar', r: [1], min: 20 },
      { t: 'Preséntalo y mejóralo', f: 'evaluar', r: [1], min: 10 }];
    return [
      { m: 'entender', r: [1, 2, 3], min: 15 }, { m: 'fijar', r: [4, 5], min: 10 },
      { m: 'practicar', r: [6, 7], min: 15 }, { m: 'mediar', r: [8, 9, 10], min: 10 },
      { t: 'Reto integrador', i: 'emoji_events', c: 'practicar', r: [11], min: 10 }];
  }
  P.portada = function (d, root) {
    var hechos = (function () { try { return (JSON.parse(localStorage.getItem('tt:' + d.curso + ':c' + d.capitulo)) || {}).done || []; } catch (e) { return []; } })();
    var nombres = d.recursos || [];
    var ruta = rutaDe(d);
    var filas = ruta.map(function (g, k) {
      var nom = g.m ? MOMENTOS[g.m][0] : g.t, icono = g.m ? MOMENTOS[g.m][1] : (g.i || 'flag');
      var chip = g.f ? '<span class="tt-ruta2__chip tt-ruta2__chip--fase" style="background:var(--dt-' + g.f + ')">' + ico('flag') + '</span>' : '<span class="tt-ruta2__chip tt-ruta2__chip--' + (g.m || g.c) + '">' + ico(icono) + '</span>';
      var n = g.r.filter(function (x) { return hechos.indexOf(x) >= 0; }).length, listo = n === g.r.length;
      var det = g.r.map(function (x) { var ok = hechos.indexOf(x) >= 0; return '<span class="tt-ruta2__rec' + (ok ? ' ok' : '') + '">' + (ok ? ico('check') : '<b>' + x + '</b>') + esc(nombres[x - 1] || ('Recurso ' + x)) + '</span>'; }).join('');
      return '<li class="tt-ruta2__fila' + (listo ? ' listo' : '') + '"><button type="button" class="tt-ruta2__btn" aria-expanded="false" aria-controls="rd' + k + '">' + chip +
        '<span class="tt-ruta2__nom">' + esc(nom) + '<small>' + g.r.length + (g.r.length === 1 ? ' recurso' : ' recursos') + ' · ' + g.min + ' min</small></span>' +
        '<span class="tt-ruta2__est">' + (listo ? ico('check_circle') : n + '/' + g.r.length) + '</span>' + '<span class="tt-icon tt-ruta2__flecha" aria-hidden="true">expand_more</span>' + '</button>' +
        '<div class="tt-ruta2__det" id="rd' + k + '" hidden>' + det + '</div></li>';
    }).join('');
    root.classList.add('es-intro');
    root.innerHTML = '<div class="tt-body tt-bleed tt-capx tt-introx' + (d.stem ? ' es-stem' : '') + '">' +
      '<div class="tt-capx__izq"><div class="tt-franja" aria-hidden="true"><span class="e"></span><span class="d"></span><span class="i"></span><span class="p"></span><span class="v"></span></div>' +
      '<p class="tt-eyebrow" style="margin:0">' + esc(d.cursoNombre) + ' · ' + 'Capítulo ' + d.capitulo + (d.sesiones ? ' · ' + esc(d.sesiones) : '') + '</p>' +
      '<h1 class="tt-introx__h1">' + esc(d.capituloNombre) + '</h1><p class="tt-capx__res">' + rt(d.promesa) + '</p>' +
      (d.activacion ? '<div class="tt-activa"><span class="tt-activa__et">' + ico('psychology_alt', 'font-size:16px') + 'Activación de saberes previos</span><p class="tt-activa__q">' + rt(d.activacion.pregunta) + '</p><p class="tt-activa__t">' + rt(d.activacion.texto) + '</p></div>' : '') +
      '<div style="display:flex;align-items:center;gap:12px;max-width:460px"><div class="tt-progreso" style="flex:1"><div id="barra" style="width:0%"></div></div><span id="cuenta" style="font:600 14px/20px var(--font-body);color:var(--ink-muted)"></span></div>' +
      '<p id="continua" class="tt-small" style="display:flex;gap:6px;align-items:center;margin:0">' + ico('arrow_downward', 'font-size:18px') + (d.enSesion ? 'Los recursos están en la pestaña Capítulos, en este orden.' : 'Baja por la página: los recursos están en este orden.</p>') +
      '<div class="tt-nota-slot"></div></div>' +
      '<div class="tt-capx__der"><div class="tt-capx__foto"><img src="' + esc(img(d.foto)) + '" alt=""></div>' +
      '<div class="tt-capx__panel tt-ruta2"><p class="tt-capx__ptit">' + (d.stem && !d.ruta ? 'Los 5 pasos del proyecto' : 'Ruta del capítulo') + '</p><ul>' + filas + '</ul></div></div></div>';
    root.querySelectorAll('.tt-ruta2__btn').forEach(function (b) {
      b.addEventListener('click', function () {
        var abrir = b.getAttribute('aria-expanded') !== 'true';
        root.querySelectorAll('.tt-ruta2__btn').forEach(function (o) { o.setAttribute('aria-expanded', 'false'); $('#' + o.getAttribute('aria-controls')).hidden = true; });
        if (abrir) { b.setAttribute('aria-expanded', 'true'); $('#' + b.getAttribute('aria-controls')).hidden = false; }
        root.classList.toggle('ruta-abierta', abrir);
      });
    });
    var p = TT.progress({ curso: d.curso, capitulo: d.capitulo }, nombres);
    $('#barra').style.width = Math.round(p.hechos / p.total * 100) + '%';
    $('#cuenta').textContent = p.hechos + ' de ' + p.total + ' recursos';
    if (p.hechos > 0 && p.siguiente) $('#continua').innerHTML = ico('play_circle', 'font-size:18px;color:var(--entender)') + '<span><strong>Continúa donde ibas:</strong> recurso ' + p.siguiente.n + ', ' + esc(p.siguiente.nombre) + '.</span>';
    else if (p.total && p.hechos >= p.total) $('#continua').innerHTML = ico('check_circle', 'font-size:18px;color:var(--success)') + '<span><strong>Completaste el capítulo.</strong> Puedes volver a cualquier recurso para profundizar cuando quieras.</span>';
    var enCapitulo = false; try { enCapitulo = window.parent !== window && !!window.parent.document.querySelector('.cc'); } catch (e) {}
    if (enCapitulo && !(p.hechos > 0)) $('#continua').innerHTML = ico('touch_app', 'font-size:18px') + 'Selecciona un recurso de la ruta o usa la flecha de la derecha.';
  };

  /* Entender · Video o podcast */
  /* Entender · Prepara tu editor: videos del curso estudiante (pestañas) + lista para el aula */
  P.editor = function (d, root) {
    var v = d.videos;
    root.innerHTML = head(d, 'Video') + '<div class="tt-body tt-ed">' +
      '<div class="tt-ed__izq"><div class="tt-ce__tabs tt-ed__tabs" role="tablist">' + v.map(function (x, i) {
        return '<button type="button" role="tab" class="tt-ce__tab" data-i="' + i + '" aria-selected="' + (i === 0) + '">' + ico(x.icono || 'play_circle') + esc(x.titulo) + '</button>';
      }).join('') + '</div><div class="tt-ed__pantalla"><video preload="none" playsinline id="ed-v"></video><button class="tt-play tt-ed__play" type="button" id="ed-p" aria-label="Reproducir video">' + ico('play_arrow', 'font-size:40px') + '</button></div>' +
      '<p class="tt-small tt-ed__nota" id="ed-n" aria-live="polite"></p></div>' +
      '<div class="tt-card tt-ed__der"><div class="tt-card__top" style="background:var(--entender)"></div><div class="tt-card__body tt-col" style="gap:10px;padding:16px 18px">' +
      '<h2 class="tt-title" style="font-size:21px;margin:0">' + rt(d.titulo) + '</h2><p class="tt-small" style="margin:0">' + rt(d.texto) + '</p>' +
      '<p class="tt-eyebrow" style="margin:4px 0 0">' + esc(d.listaTitulo || 'Para tu aula') + '</p><ul class="tt-ed__lista">' + d.lista.map(function (x, i) {
        return '<li><button type="button" class="tt-ed__chk" data-i="' + i + '" aria-pressed="false">' + ico('check_box_outline_blank') + '<span>' + rt(x) + '</span></button></li>';
      }).join('') + '</ul>' + pausa() + '</div></div></div>';
    var tabs = $$('.tt-ce__tab', root), vid = $('#ed-v', root), visto = {}, marcadas = {};
    var cual = 0;
    function ver(i) {
      cual = i;
      tabs.forEach(function (b) { b.setAttribute('aria-selected', +b.dataset.i === i); });
      vid.pause(); vid.removeAttribute('src'); vid.removeAttribute('controls'); vid.load();
      if (v[i].poster) vid.poster = img(v[i].poster);
      $('#ed-n', root).innerHTML = rt(v[i].nota || '');
    }
    function revisar() { if (Object.keys(visto).length === v.length || Object.keys(marcadas).length === d.lista.length) terminar(true); }
    var bp = $('#ed-p', root);
    bp.addEventListener('click', function () {
      if (!vid.getAttribute('src')) { vid.src = v[cual].src; vid.setAttribute('controls', ''); }
      var pr = vid.play(); if (pr && pr.catch) pr.catch(function () {});
    });
    vid.addEventListener('pause', function () { bp.hidden = false; });
    vid.addEventListener('playing', function () { bp.hidden = true; });
    tabs.forEach(function (b) {
      b.addEventListener('click', function () { ver(+b.dataset.i); bp.hidden = false; });
      b.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { var n = (+b.dataset.i + (e.key === 'ArrowRight' ? 1 : v.length - 1)) % v.length; tabs[n].focus(); tabs[n].click(); } });
    });
    vid.addEventListener('play', function () { tabs.forEach(function (b) { if (b.getAttribute('aria-selected') === 'true') { visto[b.dataset.i] = 1; b.classList.add('is-visto'); } }); revisar(); });
    $$('.tt-ed__chk', root).forEach(function (b) { b.addEventListener('click', function () {
      var on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on);
      b.querySelector('.tt-icon').textContent = on ? 'check_box' : 'check_box_outline_blank';
      if (on) marcadas[b.dataset.i] = 1; else delete marcadas[b.dataset.i]; revisar();
    }); });
    ver(0);
  };

  P.medio = function (d, root) {
    var audio = d.tipo === 'podcast', onda = '';
    if (audio) { onda = '<div class="tt-onda" aria-hidden="true">'; for (var i = 0; i < 48; i++) onda += '<span style="height:' + (18 + Math.round(Math.abs(Math.sin(i * 1.7)) * 38)) + 'px"></span>'; onda += '</div>'; }
    root.innerHTML = head(d, audio ? 'Podcast' : 'Video') + '<div class="tt-body tt-medio">' +
      '<div class="tt-photo tt-medio__pantalla">' + (d.src ? (audio ? '<audio class="tt-medio__audio" controls preload="auto" src="' + esc(d.src) + '" hidden></audio>' : '<video controls preload="none" src="' + esc(d.src) + '"></video>') : '') +
      '<img src="' + esc(img(d.foto)) + '" alt="">' + onda + '<button class="tt-play" type="button" aria-label="Reproducir">' + ico(audio ? 'headphones' : 'play_arrow', 'font-size:38px') + '</button><span class="tt-medio__dur">' + esc(d.duracion) + '</span></div>' +
      (d.transcripcion ? '<div class="tt-col" style="min-height:0"><h2 class="tt-title">' + rt(d.titulo) + '</h2>' + (d.presenta ? '<p class="tt-small" style="margin:0">' + rt(d.presenta) + '</p>' : '') + '<p class="tt-small" style="display:flex;gap:6px;align-items:center;margin:0">' + ico('description', 'font-size:18px') + 'Transcripción</p><div class="tt-transcr" tabindex="0">' +
        d.transcripcion.map(function (t) { return '<p><b>' + esc(t[0]) + ':</b> ' + rt(t[1]) + '</p>'; }).join('') + '</div>' + pausa() + '</div></div>' :
      '<div class="tt-col" style="justify-content:center"><h2 class="tt-title">' + rt(d.titulo) + '</h2><p class="tt-small">' + (audio ? 'En este episodio:' : 'En este video:') + '</p><ul class="tt-lista">' +
      d.puntos.map(function (p) { return '<li>' + ico('check') + '<span>' + rt(p) + '</span></li>'; }).join('') + '</ul>' +
      '<p class="tt-small" style="display:flex;gap:6px;align-items:center">' + ico(audio ? 'description' : 'closed_caption', 'font-size:18px') + (audio ? 'Incluye transcripción.' : 'Con subtítulos en español.') + '</p>' + pausa() + '</div></div>');
    var med = root.querySelector('.tt-medio__audio, .tt-medio__pantalla video');
    $('.tt-play', root).addEventListener('click', function () {
      if (med) { var b = this; b.hidden = true; if (audio) med.hidden = false; else { var f = root.querySelector('.tt-medio__pantalla img'); if (f) f.hidden = true; }
        var pr = med.play(); if (pr && pr.catch) pr.catch(function () {}); }
      terminar(d.cierraMomento);
    });
  };

  /* Entender · Infografía: todo en una sola vista, interactiva (3 o 4 partes conectadas) */
function selTexto(el) { var r = document.createRange(), q = window.getSelection(); r.selectNodeContents(el); q.removeAllRanges(); q.addRange(r); }
  P.infografia = function (d, root) {
    var p = d.pasos;
    root.innerHTML = head(d, 'Infografía') +
      '<div class="tt-row" style="justify-content:space-between;align-items:flex-end"><h2 class="tt-title">' + rt(d.titulo || d.capituloNombre) + '</h2><p class="tt-small" id="ig-hint">' + ico('touch_app', 'font-size:18px') + ' Selecciona cada parte para ver el detalle</p></div>' +
      '<div class="tt-body tt-ig" style="--n:' + p.length + '">' + p.map(function (x, i) {
        return '<button type="button" class="tt-ig__p" data-i="' + i + '" aria-expanded="false" style="--d:' + (i * 0.12) + 's">' +
          '<span class="tt-ig__top"><span class="tt-ig__n">' + (i + 1) + '</span><span class="tt-ig__k">' + esc(x.titulo) + '</span>' + (x.icono ? ico(x.icono, 'margin-left:auto') : '') + '</span>' +
          '<span class="tt-ig__h">' + rt(x.encabezado || x.titulo) + '</span>' +
          '<span class="tt-ig__v">' + visual(x.visual) + '</span>' +
          '<span class="tt-ig__t">' + rt(x.texto) + '</span></button>' + (i < p.length - 1 ? '<span class="tt-ig__flecha" aria-hidden="true">' + ico('arrow_forward') + '</span>' : '');
      }).join('') + '</div>' +
      '<div class="tt-ig__det" id="ig-det" aria-live="polite"><span class="tt-icon" aria-hidden="true">lightbulb</span><span id="ig-txt">' + rt(d.resumen || 'Cada parte tiene un detalle para tu clase.') + '</span></div>';
    var bs = $$('.tt-ig__p', root), vistos = {};
    bs.forEach(function (b) { b.addEventListener('click', function () {
      var on = b.getAttribute('aria-expanded') !== 'true';
      bs.forEach(function (x) { x.setAttribute('aria-expanded', 'false'); });
      root.querySelector('.tt-ig').classList.toggle('hay-sel', on);
      if (on) { b.setAttribute('aria-expanded', 'true'); var x = p[+b.dataset.i]; $('#ig-txt').innerHTML = '<strong>' + (+b.dataset.i + 1) + ' · ' + esc(x.titulo) + ':</strong> ' + rt(x.nota || x.texto); }
      vistos[b.dataset.i] = 1; if (Object.keys(vistos).length === p.length) terminar();
    }); });
  };

  /* Entender · Así están construidas las sesiones (datos del informe STEM consolidado) */
  P.cursoest = function (d, root) {
    var tabs = [{ id: 'proy', t: 'El proyecto', i: 'construction' }, { id: 'stem', t: 'Áreas STEM', i: 'science' }, { id: 'off', t: d.offTab || 'Sin pantalla', i: 'back_hand' }];
    var nombres = { S: 'Ciencia', T: 'Tecnología', E: 'Ingeniería', M: 'Matemática' };
    root.innerHTML = head(d, 'Sesiones del estudiante') +
      '<div class="tt-body tt-ce"><div class="tt-ce__izq">' +
      '<h2 class="tt-title">' + rt(d.titulo) + '</h2>' + (d.texto ? '<p class="tt-text">' + rt(d.texto) + '</p>' : '') +
      '<div class="tt-ce__mod">' + ico(d.modalidad.icono || 'stacks') + '<div><strong>' + esc(d.modalidad.nombre) + '</strong><span>' + rt(d.modalidad.texto) + '</span></div></div>' +
      '<div class="tt-ce__cada"><span>' + esc(d.cadaTitulo || 'Cada sesión trae') + '</span><div>' + d.cadaSesion.map(function (c) { return '<b>' + rt(c) + '</b>'; }).join('') + '</div></div>' +
      '</div>' +
      '<div class="tt-ce__der"><div class="tt-ce__tabs" role="tablist">' + tabs.map(function (x, i) {
        return '<button type="button" role="tab" class="tt-ce__tab" data-t="' + x.id + '" aria-selected="' + (i === 0) + '">' + ico(x.i) + x.t + '<i class="tt-ce__visto" aria-hidden="true"></i></button>';
      }).join('') + '</div><div class="tt-ce__panel" id="cep" role="tabpanel" aria-live="polite"></div>' +
      (d.fuente ? '<p class="tt-ce__fuente">' + ico('description', 'font-size:15px') + 'Fuente: ' + esc(d.fuente) + '</p>' : '') + '</div></div>';
    var panel = {
      proy: function () {
        return '<p class="tt-eyebrow" style="margin:0">Proyecto · ' + esc(d.proyecto.cierre || '') + '</p><h3 class="tt-ce__h">' + rt(d.proyecto.titulo) + '</h3><p class="tt-text" style="margin:0">' + rt(d.proyecto.texto) + '</p>' +
          '<ol class="tt-ce__ses">' + d.sesiones.map(function (x, i) { var fin = /sesión (\d+)/.exec(d.proyecto.cierre || ''); return '<li' + (fin && +fin[1] === +x.n ? ' class="es-entrega"' : '') + ' style="--d:' + (i * 0.07) + 's"><b>S' + x.n + '</b><span>' + rt(x.t) + '</span></li>'; }).join('') + '</ol>';
      },
      stem: function () {
        return (d.stemIntro ? '<p class="tt-small" style="margin:0 0 8px">' + rt(d.stemIntro) + '</p>' : '') + '<div class="tt-ce__stem">' + d.stem.map(function (x, i) {
          return '<div class="tt-ce__l ' + (x.nivel === 'no' ? 'is-no' : '') + '" style="--d:' + (i * 0.07) + 's"><span class="tt-ce__letra">' + x.l + '</span><div><strong>' + nombres[x.l] + (x.nivel === 'no' ? ' <em>' + esc(d.noTexto || 'no se declara') + '</em>' : '') + '</strong><span>' + rt(x.t) + '</span></div></div>';
        }).join('') + '</div>' + (d.stemNota ? '<p class="tt-small" style="margin:10px 0 0">' + rt(d.stemNota) + '</p>' : '');
      },
      off: function () {
        return '<p class="tt-small" style="margin:0 0 10px">' + rt(d.offlineIntro || 'Actividades que el curso propone hacer sin computador.') + '</p><div class="tt-ce__off">' + d.offline.map(function (x, i) {
          return '<div class="tt-ce__o" style="--d:' + (i * 0.07) + 's"><span class="tt-ce__chip">' + esc(x.sesion) + '</span><strong>' + rt(x.nombre) + '</strong><span>' + rt(x.texto) + '</span></div>';
        }).join('') + '</div>';
      }
    };
    var bs = $$('.tt-ce__tab', root), vistos = {};
    function ver(id) {
      bs.forEach(function (b) { var on = b.dataset.t === id; b.setAttribute('aria-selected', on); if (on) b.classList.add('is-visto'); });
      $('#cep').innerHTML = panel[id](); vistos[id] = 1;
      if (Object.keys(vistos).length === tabs.length) terminar();
    }
    bs.forEach(function (b) { b.addEventListener('click', function () { ver(b.dataset.t); }); });
    ver('proy');
  };

  /* Entender · Mapa mental radial (6 a 8 ramas, cada una con hojas) */
  P.mapa = function (d, root) {
    var r = d.ramas, n = r.length;
    root.innerHTML = head(d, 'Mapa mental') + '<div class="tt-body" style="display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:20px">' +
      '<div class="tt-mm" id="mm"><svg class="tt-mm__svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" id="mms"></svg>' +
      '<div class="tt-mm__c">' + rt(d.centro) + '</div></div>' +
      '<div class="tt-card" style="display:flex;flex-direction:column"><div class="tt-card__top" style="background:var(--entender)"></div><div class="tt-card__body tt-col" id="det" aria-live="polite" style="gap:10px;padding:18px 20px">' +
      '<p class="tt-eyebrow" style="margin:0">' + n + ' ramas</p><h2 class="tt-title">' + rt(d.centro) + '</h2><p class="tt-text">' + rt(d.intro || 'Selecciona cada rama para ver qué contiene y cómo se conecta con las demás.') + '</p><p class="tt-small" id="mmc">0 de ' + n + ' ramas exploradas</p></div></div></div>';
    var mm = $('#mm'), svg = $('#mms'), paths = '', nodes = '';
    r.forEach(function (x, i) {
      var ang = -Math.PI / 2 + i * 2 * Math.PI / n, cx = 50 + Math.cos(ang) * 37, cy = 50 + Math.sin(ang) * 36;
      var mx = 50 + Math.cos(ang) * 18 + Math.sin(ang) * 6, my = 50 + Math.sin(ang) * 18 - Math.cos(ang) * 6;
      paths += '<path d="M50 50 Q' + mx.toFixed(1) + ' ' + my.toFixed(1) + ' ' + cx.toFixed(1) + ' ' + cy.toFixed(1) + '" data-p="' + i + '" style="--d:' + (0.1 + i * 0.08) + 's" vector-effect="non-scaling-stroke"/>';
      nodes += '<button type="button" class="tt-mm__r" data-r="' + i + '" aria-pressed="false" style="left:' + cx.toFixed(1) + '%;top:' + cy.toFixed(1) + '%;--d:' + (0.35 + i * 0.08) + 's;--f:' + (i % 3) + 's">' +
        '<span class="tt-mm__b">' + rt(x.titulo) + (x.hojas ? '<small>' + x.hojas.length + '</small>' : '') + '</span></button>';
    });
    svg.innerHTML = paths; mm.insertAdjacentHTML('beforeend', nodes);
    var bs = $$('.tt-mm__r', root), vistos = {};
    bs.forEach(function (b) { b.addEventListener('click', function () {
      var i = +b.dataset.r, x = r[i]; press(bs, b); mm.classList.add('hay-sel');
      $$('path', svg).forEach(function (p) { p.classList.toggle('on', +p.dataset.p === i); });
      vistos[i] = 1;
      $('#det').innerHTML = '<p class="tt-eyebrow" style="margin:0">Rama ' + (i + 1) + ' de ' + n + '</p><h2 class="tt-title">' + rt(x.titulo) + '</h2><p class="tt-text">' + rt(x.texto) + '</p>' +
        (x.hojas ? '<div class="tt-mm__hojas">' + x.hojas.map(function (h, k) { return '<span style="--d:' + (k * 0.07) + 's">' + rt(h) + '</span>'; }).join('') + '</div>' : '') + visual(x.visual) +
        '<p class="tt-small" style="margin-top:auto">' + Object.keys(vistos).length + ' de ' + n + ' ramas exploradas</p>';
      if (Object.keys(vistos).length === n) terminar(true);
    }); });
  };

  /* Fijar · Tarjetas de memoria (5) */
  P.tarjetas = function (d, root) {
    var t = d.tarjetas, i = 0, giradas = {};
    root.innerHTML = head(d, 'Tarjetas de memoria') + '<div class="tt-body tt-tarj">' +
      '<div class="tt-col"><h2 class="tt-title">Primero responde en tu cabeza. Después gira la tarjeta.</h2><p class="tt-text tt-muted">Recordar una respuesta la fija más que releerla. Sin nota: úsalas las veces que quieras.</p><div class="tt-dots" id="dots"></div>' + pausa() + '</div>' +
      '<div class="tt-col tt-tarj__der"><button type="button" class="tt-flash tt-tarj__fl" id="fl" aria-live="polite"><div class="tt-flash__inner"><div class="tt-flash__face tt-flash__front"><p class="tt-flash__q" id="fq"></p><span class="tt-flash__hint">' + ico('touch_app', 'font-size:16px') + 'Selecciona para girar</span></div><div class="tt-flash__face tt-flash__back"><div class="tt-tarj__resp"><p class="tt-text" id="fa"></p><span class="tt-tarj__ico" id="fi" hidden></span></div><div class="tt-tarj__vis" id="fv" hidden></div><span class="tt-flash__hint" id="fn"></span></div></div></button>' +
      '<div class="tt-row" style="gap:10px"><button type="button" class="tt-btn tt-btn--secondary" id="ant">' + ico('arrow_back') + 'Anterior</button><span class="tt-small" id="cnt" style="min-width:90px;text-align:center"></span><button type="button" class="tt-btn tt-btn--primary" id="sig">Siguiente' + ico('arrow_forward') + '</button></div></div></div>';
    function pinta() {
      var fl = $('#fl'); fl.classList.remove('is-flipped');
      $('#fq').innerHTML = rt(t[i].frente); $('#fa').innerHTML = rt(t[i].reverso); $('#fi').hidden = !t[i].icono; $('#fi').innerHTML = t[i].icono ? ico(t[i].icono) : ''; $('#fv').hidden = !t[i].visual; $('#fv').innerHTML = t[i].visual ? visual(t[i].visual) : ''; $('#fn').textContent = 'Tarjeta ' + (i + 1) + ' de ' + t.length;
      $('#cnt').textContent = (i + 1) + ' de ' + t.length; $('#ant').disabled = i === 0; $('#sig').disabled = i === t.length - 1;
      $('#dots').innerHTML = t.map(function (x, j) { return '<i class="' + (j === i ? 'on' : giradas[j] ? 'ok' : '') + '"></i>'; }).join('');
    }
    $('#fl').addEventListener('click', function () { this.classList.toggle('is-flipped'); giradas[i] = 1; if (Object.keys(giradas).length === t.length) terminar(d.cierraMomento); $('#dots').children[i].className = 'on'; });
    $('#ant').addEventListener('click', function () { i--; pinta(); }); $('#sig').addEventListener('click', function () { i++; pinta(); }); pinta();
  };

  /* Fijar · Quiz rápido (3 preguntas, sin tiempo) */
  P.quiz = function (d, root) {
    var q = d.preguntas, i = 0, aciertos = 0, resp = false;
    root.innerHTML = head(d, 'Quiz rápido') + '<div class="tt-body" style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.15fr);gap:28px"><div class="tt-col" id="izq"></div><div class="tt-col" id="der"></div></div>';
    function pinta() {
      resp = false; var x = q[i];
      $('#izq').innerHTML = '<p class="tt-eyebrow" style="margin:0">Pregunta ' + (i + 1) + ' de ' + q.length + ' · sin tiempo</p><h2 class="tt-title">' + rt(x.enunciado) + '</h2>' + visual(x.visual);
      $('#der').innerHTML = '<div id="ops" class="tt-col" style="gap:0"></div><div id="qf" class="tt-feedback" hidden aria-live="polite"></div><div class="tt-row" style="justify-content:flex-end"><button type="button" class="tt-btn tt-btn--primary" id="nx" hidden>' + (i < q.length - 1 ? 'Siguiente pregunta' : 'Ver resultado') + ico('arrow_forward') + '</button></div>';
      x.opciones.forEach(function (o, j) {
        var b = document.createElement('button'); b.type = 'button'; b.className = 'tt-opt'; b.innerHTML = '<b>' + 'ABCD'[j] + '</b><span>' + rt(o) + '</span>';
        b.addEventListener('click', function () {
          if (resp) return; resp = true; var ok = j === x.correcta; if (ok) aciertos++;
          b.classList.add(ok ? 'is-right' : 'is-wrong'); if (!ok) $('#ops').children[x.correcta].classList.add('is-right');
          fb($('#qf'), ok, (ok ? '**Correcto.** ' : '**No es esa.** ') + x.porque); $('#nx').hidden = false;
        });
        $('#ops').appendChild(b);
      });
      $('#nx').addEventListener('click', function () { if (i < q.length - 1) { i++; pinta(); } else fin(); });
    }
    function fin() {
      $('#izq').innerHTML = '<p class="tt-eyebrow" style="margin:0">Resultado</p><h2 class="tt-cover-h1" style="font-size:44px;line-height:50px">' + aciertos + ' de ' + q.length + '</h2><p class="tt-text">' + (aciertos === q.length ? 'Lo tienes claro. Sigue con Practicar.' : 'Vuelve a las tarjetas o a la infografía para consolidar la idea, y luego inténtalo de nuevo.') + '</p>' + pausa();
      $('#der').innerHTML = '<div class="tt-row" style="height:100%;align-items:center;justify-content:center"><button type="button" class="tt-btn tt-btn--secondary" id="rep">' + ico('replay') + 'Repetir el quiz</button></div>';
      $('#rep').addEventListener('click', function () { i = 0; aciertos = 0; pinta(); }); terminar(d.cierraMomento);
    }
    pinta();
  };

  /* Practicar · Ejemplo resuelto paso a paso (cualquier línea: código, bloques, hoja, imagen) */
  P.ejemplo = function (d, root) {
    var s = d.pasos, i = 0;
    root.innerHTML = head(d, 'Ejemplo resuelto') + '<div class="tt-body" style="display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:24px">' +
      '<div class="tt-col"><p class="tt-text"><strong>El problema:</strong> ' + rt(d.problema) + '</p><div id="vis" style="flex:1;min-height:0"></div></div>' +
      '<div class="tt-card" style="display:flex;flex-direction:column"><div class="tt-card__top" style="background:var(--practicar)"></div><div class="tt-card__body tt-col" style="flex:1"><p class="tt-eyebrow" id="np" style="margin:0;color:var(--practicar-ink)"></p><h2 class="tt-title" id="tp"></h2><p class="tt-text" id="xp" aria-live="polite"></p>' +
      '<div class="tt-nav" style="margin-top:auto"><button type="button" class="tt-btn tt-btn--secondary" id="ant">' + ico('arrow_back') + 'Anterior</button><div class="tt-dots" id="dots"></div><button type="button" class="tt-btn tt-btn--primary" id="sig">Siguiente paso' + ico('arrow_forward') + '</button></div></div></div></div>';
    function pinta() {
      var p = s[i]; $('#vis').innerHTML = visual(p.visual || (Array.isArray(d.visual) ? d.visual : d.visual && Object.assign({}, d.visual, { marcar: p.marcar })));
      $('#np').textContent = 'Paso ' + (i + 1) + ' de ' + s.length; $('#tp').innerHTML = rt(p.titulo); $('#xp').innerHTML = rt(p.texto);
      $('#ant').disabled = i === 0; $('#sig').disabled = i === s.length - 1;
      $('#dots').innerHTML = s.map(function (x, j) { return '<i class="' + (j <= i ? 'on' : '') + '"></i>'; }).join('');
      if (i === s.length - 1) terminar();
    }
    $('#ant').addEventListener('click', function () { i--; pinta(); }); $('#sig').addEventListener('click', function () { i++; pinta(); }); pinta();
  };

  /* Practicar · Reto del curso del estudiante. El motor depende de la línea. */
  P.reto = function (d, root) {
    var motor = d.motor || LINEAS[d.linea].motor;
    root.innerHTML = head(d, d.sesion ? 'Reto de la sesión ' + d.sesion : (d.nombre || 'Reto')) + '<div class="tt-body" style="display:grid;grid-template-columns:minmax(0,.85fr) minmax(0,1.4fr);gap:24px">' +
      '<div class="tt-col"><h2 class="tt-title">' + rt(d.titulo) + '</h2><p class="tt-text">' + rt(d.enunciado) + '</p>' +
      '<div id="pista" class="tt-caso__student" hidden style="padding:12px 14px"><span class="tt-icon" aria-hidden="true" style="color:var(--entender)">tips_and_updates</span><p class="tt-small" style="color:var(--ink)">' + rt(d.pista) + '</p></div>' +
      '<div id="rf" class="tt-feedback" hidden aria-live="polite"></div>' + pausa() +
      '<div class="tt-row" style="margin-top:auto"><button type="button" class="tt-btn tt-btn--ghost" id="vp">' + ico('tips_and_updates') + 'Ver una pista</button>' + (d.guia ? '<a class="tt-btn tt-btn--ghost" href="' + esc(d.guia) + '" target="_blank" rel="noopener">' + ico('menu_book') + esc(d.guiaTexto || 'Abrir guía docente') + '</a>' : '') + '</div></div>' +
      '<div id="motor" style="min-height:0;display:flex;flex-direction:column;gap:10px"></div></div>';
    $('#vp').addEventListener('click', function () { $('#pista').hidden = false; });
    function exito(ok, txt) { fb($('#rf'), ok, txt); if (ok) terminar(d.cierraMomento); }
    MOTORES[motor](d, $('#motor'), exito);
  };

  var MOTORES = {};
  /* Script · Python real (Pyodide). Para JavaScript o HTML se agrega un motor hermano. */
  MOTORES.python = function (d, el, exito) {
    el.innerHTML = '<div class="tt-code" style="display:flex;flex-direction:column;flex:1;min-height:0"><div class="tt-code__head"><span class="tt-code__file">' + ico('description', 'font-size:18px') + esc(d.nombreArchivo || 'reto.py') + '</span><button type="button" class="tt-btn tt-btn--run" id="run">' + ico('play_arrow') + 'Ejecutar</button></div>' +
      '<textarea spellcheck="false" aria-label="Código del reto" style="flex:1;min-height:0;resize:none">' + esc(d.codigo) + '</textarea><div class="tt-console" style="min-height:78px"><div class="tt-console__label">Consola</div><div id="out" aria-live="polite">Selecciona Ejecutar para ver el resultado.</div></div></div>';
    $('#run', el).addEventListener('click', function () {
      var out = $('#out', el); out.textContent = 'Ejecutando… (la primera vez tarda unos segundos)';
      TT.runPython($('textarea', el).value).then(function (r) {
        out.className = r.ok ? '' : 'err'; out.textContent = r.ok ? (r.text || '(sin salida)') : TT.explainError(r.text);
        if (!r.ok) return exito(false, TT.explainError(r.text));
        var ok = String(r.text).indexOf(d.esperado) >= 0; exito(ok, ok ? d.bien : d.mal);
      }, function () { out.textContent = 'No se pudo cargar Python. Revisa la conexión.'; });
    });
  };
  /* Bloques + Robótica · Ordenar bloques: selecciona los bloques en el orden correcto. */
  MOTORES.bloques = function (d, el, exito) {
    var pool = d.bloques.map(function (b, i) { return { b: b, i: i }; }).sort(function (a, b) { return ((a.i * 7) % 5) - ((b.i * 7) % 5) || a.i - b.i; }), prog = [];
    el.innerHTML = '<div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:14px;flex:1;min-height:0"><div class="tt-col"><p class="tt-eyebrow" style="margin:0">Bloques disponibles</p><div class="tt-bloques" id="pool"></div></div>' +
      '<div class="tt-col"><p class="tt-eyebrow" style="margin:0">Tu programa</p><div class="tt-zona"><div class="tt-bloques" id="prog"><p class="tt-small" id="vacio">Selecciona los bloques en el orden en que deben ejecutarse.</p></div></div></div></div>' +
      '<div class="tt-row" style="justify-content:flex-end"><button type="button" class="tt-btn tt-btn--secondary" id="lim">' + ico('restart_alt') + 'Empezar de nuevo</button><button type="button" class="tt-btn tt-btn--run" id="chk">' + ico('play_arrow') + 'Probar programa</button></div>';
    var listo = false, mb = document.documentElement.getAttribute('data-bloques') === 'mblock'; /* en mBlock la sangría aparece al acertar: antes daría la respuesta */
    function blk(x, enProg) { if (mb && !listo) enProg = false; var b = document.createElement('button'); b.type = 'button'; b.className = 'tt-bloque' + (enProg && (x.b.dentro || x.b.nivel) ? ' dentro' : '') + (enProg && x.b.nivel > 1 ? ' dentro' + x.b.nivel : ''); b.dataset.cat = x.b.cat; b.innerHTML = txtBloque(x.b.texto); return b; }
    function pinta() {
      if (mb) { var nt = $('#nivel', el); if (!nt) { nt = document.createElement('p'); nt.id = 'nivel'; nt.className = 'tt-small'; nt.style.margin = '0'; $('#prog', el).parentNode.parentNode.appendChild(nt); } nt.textContent = 'La sangría aparece al resolverlo.'; nt.hidden = listo; }
      var po = $('#pool', el), pr = $('#prog', el); po.innerHTML = ''; pr.innerHTML = prog.length ? '' : '<p class="tt-small">Selecciona los bloques en el orden en que deben ejecutarse.</p>';
      pool.forEach(function (x) { if (prog.indexOf(x) < 0) { var b = blk(x); b.addEventListener('click', function () { listo = false; prog.push(x); pinta(); }); po.appendChild(b); } });
      prog.forEach(function (x, k) { var b = blk(x, true); b.setAttribute('aria-label', leeBloque(x.b.texto) + ', quitar'); b.addEventListener('click', function () { listo = false; prog.splice(k, 1); pinta(); }); pr.appendChild(b); });
    }
    $('#lim', el).addEventListener('click', function () { prog = []; listo = false; pinta(); });
    $('#chk', el).addEventListener('click', function () {
      if (prog.length < d.bloques.length) return exito(false, 'Aún faltan bloques. ¿Qué tiene que pasar después?');
      /* d.ordenes: otros órdenes que también funcionan (índices de d.bloques) */
      var mal = -1; [d.bloques.map(function (b, k) { return k; })].concat(d.ordenes || []).forEach(function (o) { var m = -1; prog.forEach(function (x, k) { if (m < 0 && x.i !== o[k]) m = k; }); if (mal === -2 || m < 0) mal = -2; else mal = Math.max(mal, m); }); if (mal === -2) mal = -1; if (mal < 0 && mb) { listo = true; pinta(); }
      exito(mal < 0, mal < 0 ? d.bien : 'El bloque ' + (mal + 1) + ' no va ahí. ' + (d.mal || 'Recorre el programa en voz alta, bloque por bloque.'));
    });
    pinta();
  };
  /* Iconográfico · Flechas: arma la secuencia para que el personaje llegue a la meta. */
  MOTORES.flechas = function (d, el, exito) {
    var n = d.tam, seq = [], F = { arriba: [0, -1, '↑'], abajo: [0, 1, '↓'], izquierda: [-1, 0, '←'], derecha: [1, 0, '→'] };
    function es(p, l) { return l.some(function (q) { return q[0] === p[0] && q[1] === p[1]; }); }
    var cel = ''; for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) { var c = [x, y]; cel += '<div class="tt-celda' + (es(c, d.muros) ? ' muro' : '') + (es(c, [d.meta]) ? ' meta' : '') + (es(c, [d.inicio]) ? ' inicio' : '') + '">' + (es(c, [d.meta]) ? 'META' : '') + '</div>'; }
    el.innerHTML = '<div style="display:grid;grid-template-columns:auto minmax(0,1fr);gap:16px;flex:1;min-height:0"><div style="position:relative;height:300px;aspect-ratio:1"><div class="tt-cuadricula" style="grid-template-columns:repeat(' + n + ',1fr)">' + cel + '</div><div id="pj" class="tt-ficha-pj" aria-hidden="true" style="position:absolute;left:0;top:0;width:' + (70 / n) + '%;height:' + (70 / n) + '%;margin:' + (15 / n) + '%">' + esc(d.personaje || 'S') + '</div></div>' +
      '<div class="tt-col"><p class="tt-eyebrow" style="margin:0">Secuencia</p><div class="tt-secuencia" id="seq" aria-live="polite"></div><div class="tt-row">' +
      Object.keys(F).map(function (k) { return '<button type="button" class="tt-flecha" data-f="' + k + '" aria-label="' + k + '">' + F[k][2] + '</button>'; }).join('') + '</div>' +
      '<div class="tt-row"><button type="button" class="tt-btn tt-btn--secondary" id="lim">' + ico('backspace') + 'Borrar</button><button type="button" class="tt-btn tt-btn--run" id="go">' + ico('play_arrow') + 'Ejecutar</button></div></div></div>';
    var pj = $('#pj', el), paso = 100 / n * 1;
    function mover(p) { pj.style.transform = 'translate(' + (p[0] * 100 / 0.7) + '%,' + (p[1] * 100 / 0.7) + '%)'; }
    function pintaSeq() { $('#seq', el).innerHTML = seq.map(function (k) { return '<span>' + F[k][2] + '</span>'; }).join(''); }
    $$('[data-f]', el).forEach(function (b) { b.addEventListener('click', function () { if (seq.length < 12) { seq.push(b.dataset.f); pintaSeq(); } }); });
    $('#lim', el).addEventListener('click', function () { seq.pop(); pintaSeq(); });
    $('#go', el).addEventListener('click', function () {
      var p = d.inicio.slice(), k = 0; mover(p);
      var t = setInterval(function () {
        if (k >= seq.length) { clearInterval(t); var ok = p[0] === d.meta[0] && p[1] === d.meta[1]; return exito(ok, ok ? d.bien : 'El personaje no llegó a la meta. Compara lo que esperabas con lo que hizo, paso por paso.'); }
        var f = F[seq[k++]], q = [p[0] + f[0], p[1] + f[1]];
        if (q[0] < 0 || q[1] < 0 || q[0] >= n || q[1] >= n || es(q, d.muros)) { clearInterval(t); return exito(false, 'En el paso ' + k + ' el personaje choca. ' + (d.mal || '')); }
        p = q; mover(p);
      }, 380);
    });
    mover(d.inicio);
  };
  /* Diseño · Hotspots sobre una captura: selecciona dónde se hace la acción. */
  MOTORES.hotspots = function (d, el, exito) {
    var mock = d.imagen ? '<img src="' + esc(img(d.imagen)) + '" alt="' + esc(d.alt || 'Captura de la herramienta') + '">' :
      (d.maqueta || []).map(function (z) { return '<div class="tt-zona-mock" style="left:' + z[0] + '%;top:' + z[1] + '%;width:' + z[2] + '%;height:' + z[3] + '%">' + esc(z[4] || '') + '</div>'; }).join('');
    el.innerHTML = '<p class="tt-eyebrow" style="margin:0">' + rt(d.pregunta) + '</p><div class="tt-captura" style="flex:1">' + mock +
      d.zonas.map(function (z, i) { return '<button type="button" class="tt-hot" data-z="' + i + '" aria-label="' + esc(z.nombre) + '" style="left:' + z.x + '%;top:' + z.y + '%;width:' + z.w + '%;height:' + z.h + '%"></button>'; }).join('') + '</div>';
    $$('[data-z]', el).forEach(function (b) { b.addEventListener('click', function () { var z = d.zonas[+b.dataset.z]; $$('.tt-hot', el).forEach(function (x) { x.classList.remove('is-right', 'is-wrong'); }); b.classList.add(z.correcta ? 'is-right' : 'is-wrong'); exito(!!z.correcta, z.fb); }); });
  };
  /* Ofimática · Hoja de cálculo: escribe la fórmula o el valor en la celda marcada. */
  MOTORES.hoja = function (d, el, exito) {
    var f = d.filas, cols = f[0].length, h = '<div style="overflow:hidden;border-radius:10px;border:1px solid var(--line)"><table class="tt-hoja"><tr><th class="fila"></th>';
    for (var c = 0; c < cols; c++) h += '<th>' + String.fromCharCode(65 + c) + '</th>'; h += '</tr>';
    f.forEach(function (r, i) { h += '<tr><th class="fila">' + (i + 1) + '</th>' + r.map(function (v, j) { var id = String.fromCharCode(65 + j) + (i + 1); return id === d.celda ? '<td><input id="cel" aria-label="Celda ' + id + '" placeholder="Escribe aquí"></td>' : '<td class="' + (typeof v === 'number' ? 'num' : '') + '"><span>' + esc(typeof v === 'number' ? v.toLocaleString('es-CO') : v) + '</span></td>'; }).join('') + '</tr>'; });
    el.innerHTML = h + '</table></div><div class="tt-row" style="justify-content:space-between"><span class="tt-small">Celda <strong>' + esc(d.celda) + '</strong> · ' + (d.ayudaCelda ? rt(d.ayudaCelda) : 'puedes usar <code class="tt-c">=SUMA(B2:B4)</code>, <code class="tt-c">+ - * /</code>') + '</span><button type="button" class="tt-btn tt-btn--run" id="chk">' + ico('calculate') + 'Calcular</button></div>';
    function celda(ref) { var m = ref.match(/^([A-Z])(\d+)$/), fila = f[+m[2] - 1] || [], v = fila[m[1].charCodeAt(0) - 65]; return v == null || v === '' ? null : v; }
    function calc(t) { return TT.formula(t, celda); }
    $('#chk', el).addEventListener('click', function () {
      var txt = $('#cel', el).value.trim(), v;
      if (!/^=/.test(txt)) return exito(false, 'En Excel una fórmula empieza con **=**, por ejemplo `=SUMA(A1:A3)`. Sin ese signo, la hoja la toma como texto.');
      try { v = calc(txt); } catch (e) { return exito(false, e.ayuda || 'No entiendo esa fórmula. Revisa los paréntesis y separa los argumentos con punto y coma (;).'); }
      var ok = typeof d.esperado === 'string' ? String(v).trim().toLowerCase() === d.esperado.toLowerCase() : (typeof v === 'number' && Math.abs(v - d.esperado) < 0.01);
      var mostrado = typeof v === 'number' ? v.toLocaleString('es-CO') : (v === true ? 'VERDADERO' : v === false ? 'FALSO' : String(v));
      exito(ok, (ok ? '' : 'Tu celda da **' + mostrado + '**. ') + (ok ? d.bien : d.mal));
    });
  };

  /* Practicar · Simulador financiero con deslizadores: interés compuesto o crédito */
  P.simulador = function (d, root) {
    var v = {}, resp = false;
    d.controles.forEach(function (c) { v[c.id] = c.valor; });
    function pesos(n) { return '$' + Math.round(n).toLocaleString('es-CO'); }
    function fmtC(c, x) { return c.formato === 'pct' ? String(x).replace('.', ',') + ' %' : c.formato === 'n' ? x + ' ' + (c.unidad || '') : pesos(x); }
    root.innerHTML = head(d, d.nombre || 'Simulador') + '<div class="tt-body tt-sim">' +
      '<div class="tt-col tt-sim__izq"><h2 class="tt-title" style="margin:0">' + rt(d.titulo) + '</h2><p class="tt-small" style="margin:0">' + rt(d.texto) + '</p>' +
      d.controles.map(function (c) { return '<label class="tt-sim__ctl"><span class="tt-sim__lab">' + esc(c.label) + '<b id="o-' + c.id + '"></b></span><input type="range" id="c-' + c.id + '" min="' + c.min + '" max="' + c.max + '" step="' + c.paso + '" value="' + c.valor + '"></label>'; }).join('') +
      (d.formula ? '<p class="tt-small tt-sim__f">' + ico('function', 'font-size:16px') + '<span>' + rt(d.formula) + '</span></p>' : '') +
      (d.pregunta ? '<div class="tt-sim__q"><p class="tt-sim__qt">' + ico('quiz', 'font-size:17px') + rt(d.pregunta.texto) + '</p><div class="tt-sim__ops">' + d.pregunta.opciones.map(function (o, i) { return '<button type="button" class="tt-sim__op" data-i="' + i + '">' + rt(o) + '</button>'; }).join('') + '</div></div>' : '') +
      '<div id="sfb" class="tt-feedback" hidden aria-live="polite"></div>' + pausa() + '</div>' +
      '<div class="tt-col tt-sim__der"><div class="tt-sim__stats" id="sst"></div><div class="tt-sim__graf" id="sgr" aria-hidden="true"></div><p class="tt-small tt-sim__ley" id="sley"></p></div></div>';
    function calcula() {
      var barras = [], stats = [], ley = '';
      if (d.modelo === 'credito') {
        var m = v.monto, r = v.tasa / 100, n = v.plazo, cuota = r === 0 ? m / n : m * r / (1 - Math.pow(1 + r, -n)), saldo = m, total = cuota * n;
        for (var k = 1; k <= n; k++) { var int = saldo * r, cap = cuota - int; saldo = Math.max(0, saldo - cap); barras.push([{ v: cap, c: 'b' }, { v: int, c: 'a' }]); }
        stats = [['Cuota mensual', pesos(cuota)], ['Total pagado', pesos(total)], ['Intereses', pesos(total - m)]];
        ley = '<i class="a"></i>Intereses <i class="b"></i>Abono a la deuda · una barra por cuota';
      } else {
        var c0 = v.capital, t = v.tasa / 100, a = v.anios;
        for (var y = 1; y <= a; y++) barras.push([{ v: c0 * (1 + t * y), c: 'b', lado: 1 }, { v: c0 * Math.pow(1 + t, y), c: 'a', lado: 1 }]);
        var comp = c0 * Math.pow(1 + t, a), simp = c0 * (1 + t * a);
        stats = [['Con interés compuesto', pesos(comp)], ['Con interés simple', pesos(simp)], ['Diferencia', pesos(comp - simp)]];
        ley = '<i class="a"></i>Interés compuesto <i class="b"></i>Interés simple · una pareja de barras por año';
      }
      $('#sst').innerHTML = stats.map(function (x, i) { return '<div class="tt-sim__st' + (i === 0 ? ' pri' : '') + '"><span>' + esc(x[0]) + '</span><b>' + x[1] + '</b></div>'; }).join('');
      var max = 0; barras.forEach(function (b) { var tot = b[0].lado ? Math.max(b[0].v, b[1].v) : b[0].v + b[1].v; max = Math.max(max, tot); });
      $('#sgr').innerHTML = barras.map(function (b) {
        if (b[0].lado) return '<div class="tt-sim__par"><i class="b" style="height:' + (b[0].v / max * 100) + '%"></i><i class="a" style="height:' + (b[1].v / max * 100) + '%"></i></div>';
        return '<div class="tt-sim__pila"><i class="a" style="height:' + (b[1].v / max * 100) + '%"></i><i class="b" style="height:' + (b[0].v / max * 100) + '%"></i></div>';
      }).join('');
      $('#sley').innerHTML = ley;
    }
    d.controles.forEach(function (c) {
      var inp = $('#c-' + c.id), out = $('#o-' + c.id);
      var pinta = function () { v[c.id] = Number(inp.value); out.textContent = fmtC(c, v[c.id]); calcula(); };
      inp.addEventListener('input', pinta); out.textContent = fmtC(c, c.valor);
    });
    $$('.tt-sim__op', root).forEach(function (b) {
      b.addEventListener('click', function () {
        if (resp) return; resp = true; var i = +b.dataset.i, ok = i === d.pregunta.correcta;
        b.classList.add(ok ? 'is-right' : 'is-wrong'); if (!ok) $$('.tt-sim__op', root)[d.pregunta.correcta].classList.add('is-right');
        $('.tt-sim__ops').hidden = true; fb($('#sfb'), ok, (ok ? '**Así es.** ' : '**La respuesta es: ' + d.pregunta.opciones[d.pregunta.correcta] + '.** ') + d.pregunta.porque); terminar(d.cierraMomento);
      });
    });
    calcula();
  };

  /* Practicar · Tabla dinámica: el docente arma filas, columnas y valores y ve el resumen al instante */
  P.dinamica = function (d, root) {
    var D = d.datos, H = D.encabezados, campos = H.slice(), z = { filas: null, columnas: null, valores: null }, calculo = 'suma', sel = null;
    var NOMZ = { filas: ['Filas', 'table_rows'], columnas: ['Columnas', 'view_column'], valores: ['Valores', 'functions'] };
    root.innerHTML = head(d, d.nombre || 'Tabla dinámica') + '<div class="tt-body tt-din">' +
      '<div class="tt-col tt-din__izq"><h2 class="tt-title" style="margin:0">' + rt(d.titulo) + '</h2><p class="tt-small" style="margin:0">' + rt(d.texto) + '</p>' +
      '<div class="tt-din__tarea">' + ico('flag', 'font-size:18px') + '<span>' + rt(d.tarea) + '</span></div>' +
      '<p class="tt-eyebrow" style="margin:2px 0 0">Campos · ' + D.filas.length + ' registros</p><div class="tt-din__campos" id="dcampos"></div>' +
      '<div class="tt-din__zonas">' + Object.keys(NOMZ).map(function (k) { return '<button type="button" class="tt-din__zona" data-z="' + k + '"><span class="tt-din__zn">' + ico(NOMZ[k][1], 'font-size:16px') + NOMZ[k][0] + '</span><span class="tt-din__zv" id="z-' + k + '"></span></button>'; }).join('') + '</div>' +
      '<div class="tt-row" style="gap:8px;align-items:center"><span class="tt-small">Resumir valores como</span><button type="button" class="tt-din__calc" data-c="suma" aria-pressed="true">Suma</button><button type="button" class="tt-din__calc" data-c="cuenta" aria-pressed="false">Cuenta</button></div></div>' +
      '<div class="tt-col tt-din__der"><div class="tt-din__res" id="dres" aria-live="polite"></div><div id="dfb" class="tt-feedback" hidden aria-live="polite"></div>' + pausa() +
      '<div class="tt-row" style="justify-content:flex-end;gap:10px"><button type="button" class="tt-btn tt-btn--ghost" id="dreset">' + ico('restart_alt') + 'Vaciar</button><button type="button" class="tt-btn tt-btn--primary" id="dcheck">Comprobar</button></div></div></div>';
    function chips() {
      var usados = Object.keys(z).map(function (k) { return z[k]; });
      $('#dcampos').innerHTML = campos.map(function (c) { var u = usados.indexOf(c) >= 0; return '<button type="button" class="tt-din__chip' + (u ? ' usado' : '') + (sel === c ? ' sel' : '') + '" draggable="true" data-c="' + esc(c) + '"' + (u ? ' disabled' : '') + '>' + ico('drag_indicator', 'font-size:15px') + esc(c) + '</button>'; }).join('');
      $$('.tt-din__chip', root).forEach(function (b) {
        b.addEventListener('click', function () { sel = sel === b.dataset.c ? null : b.dataset.c; chips(); });
        b.addEventListener('dragstart', function (e) { sel = b.dataset.c; e.dataTransfer.setData('text/plain', sel); });
      });
      Object.keys(z).forEach(function (k) { $('#z-' + k).innerHTML = z[k] ? '<b>' + esc(z[k]) + '</b>' + ico('close', 'font-size:15px') : '<i>' + (sel ? 'Selecciona para poner aquí' : 'Vacío') + '</i>'; });
    }
    function fmt(v) { return calculo === 'cuenta' ? String(v) : '$' + Math.round(v).toLocaleString('es-CO'); }
    function tabla() {
      var cont = $('#dres');
      if (!z.filas || !z.valores) { cont.innerHTML = '<div class="tt-din__vacio">' + TT_ILUS(d.ilus || 'charts') + '<p class="tt-small">Pon un campo en <b>Filas</b> y otro en <b>Valores</b> para ver el resumen.</p></div>'; return; }
      var iF = H.indexOf(z.filas), iC = z.columnas ? H.indexOf(z.columnas) : -1, iV = H.indexOf(z.valores), filas = [], cols = [], m = {};
      D.filas.forEach(function (r) {
        var a = r[iF], b = iC >= 0 ? r[iC] : 'Total';
        if (filas.indexOf(a) < 0) filas.push(a); if (cols.indexOf(b) < 0) cols.push(b);
        var k = a + '|' + b, v = calculo === 'cuenta' ? 1 : (typeof r[iV] === 'number' ? r[iV] : 0);
        m[k] = (m[k] || 0) + v;
      });
      var nombreV = (calculo === 'cuenta' ? 'Cuenta de ' : 'Suma de ') + z.valores;
      var h = '<table class="tt-hoja tt-din__tabla"><tr><th class="izq">' + esc(nombreV) + '</th>' + cols.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + (iC >= 0 ? '<th>Total</th>' : '') + '</tr>';
      var tc = cols.map(function () { return 0; }), tg = 0;
      filas.forEach(function (a) {
        var tf = 0;
        h += '<tr><th class="izq">' + esc(a) + '</th>' + cols.map(function (b, j) { var v = m[a + '|' + b] || 0; tf += v; tc[j] += v; return '<td class="num"><span>' + (v ? fmt(v) : '') + '</span></td>'; }).join('') + (iC >= 0 ? '<td class="num tot"><span>' + fmt(tf) + '</span></td>' : '') + '</tr>';
        tg += tf;
      });
      h += '<tr class="tot"><th class="izq">Total general</th>' + tc.map(function (v) { return '<td class="num"><span>' + fmt(v) + '</span></td>'; }).join('') + (iC >= 0 ? '<td class="num"><span>' + fmt(tg) + '</span></td>' : '') + '</tr></table>';
      cont.innerHTML = h;
    }
    function pinta() { chips(); tabla(); $('#dfb').hidden = true; }
    $$('.tt-din__zona', root).forEach(function (b) {
      var poner = function () { var k = b.dataset.z; if (sel) { z[k] = sel; sel = null; } else if (z[k]) z[k] = null; pinta(); };
      b.addEventListener('click', poner);
      b.addEventListener('dragover', function (e) { e.preventDefault(); b.classList.add('sobre'); });
      b.addEventListener('dragleave', function () { b.classList.remove('sobre'); });
      b.addEventListener('drop', function (e) { e.preventDefault(); b.classList.remove('sobre'); poner(); });
    });
    $$('.tt-din__calc', root).forEach(function (b) { b.addEventListener('click', function () { calculo = b.dataset.c; press($$('.tt-din__calc', root), b); tabla(); }); });
    $('#dreset').addEventListener('click', function () { z = { filas: null, columnas: null, valores: null }; sel = null; pinta(); });
    $('#dcheck').addEventListener('click', function () {
      var M = d.meta, ok = z.filas === M.filas && (M.columnas || null) === z.columnas && (z.valores === M.valores || (M.calculo === 'cuenta' && !!z.valores)) && calculo === M.calculo;
      var pista = !z.filas || !z.valores ? 'Te falta llenar Filas o Valores.' : z.filas !== M.filas ? 'Mira la tarea: ¿qué quieres ver una debajo de otra? Eso va en **Filas**.' : (M.columnas || null) !== z.columnas ? 'Revisa **Columnas**: ' + (M.columnas ? '¿qué quieres comparar lado a lado?' : 'esta tarea no la necesita.') : (z.valores !== M.valores && M.calculo !== 'cuenta') ? 'Revisa qué campo va en **Valores**.' : 'Revisa si la tarea pide **sumar** dinero o **contar** cuántas veces.';
      fb($('#dfb'), ok, ok ? d.bien : '**Aún no.** ' + pista);
      if (ok) terminar(d.cierraMomento);
    });
    pinta();
  };

  /* Mediar · Caso de aula */
  P.caso = function (d, root) {
    var e = d.estudiante || { nombre: 'Sofía', edad: 11 };
    root.innerHTML = head(d, 'Caso de aula') + '<div class="tt-body" style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.2fr);gap:24px">' +
      '<div class="tt-col"><div class="tt-caso__student" style="padding:18px"><div class="tt-caso__avatar" aria-hidden="true">' + esc(e.nombre[0]) + '</div><div><p style="font:600 15px/22px var(--font-body)">' + esc(e.nombre) + ', ' + e.edad + ' años</p><p class="tt-text" style="margin-top:4px">“' + rt(d.dice) + '”</p></div></div>' + visual(d.visual) + '</div>' +
      '<div class="tt-col" style="gap:8px"><h2 style="font:600 21px/28px var(--font-display)">' + rt(d.pregunta || '¿Qué le preguntas?') + '</h2><div id="ops" class="tt-col" style="gap:0"></div><div id="cf" class="tt-feedback" hidden aria-live="polite"></div>' + pausa() + '</div></div>';
    d.opciones.forEach(function (o, j) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'tt-opt'; b.innerHTML = '<b>' + 'ABC'[j] + '</b><span>' + rt(o.texto) + '</span>';
      b.addEventListener('click', function () { $$('.tt-opt', root).forEach(function (x) { x.classList.remove('is-right', 'is-wrong'); }); b.classList.add(o.correcta ? 'is-right' : 'is-wrong'); fb($('#cf'), o.correcta, (o.correcta ? '**Bien guiado.** ' : '**Piénsalo otra vez.** ') + o.fb); if (o.correcta) terminar(); });
      $('#ops').appendChild(b);
    });
  };

  /* Mediar · Prepara tu clase con Tutor Kay (el asistente real de Arukay; aquí se ven ejemplos y se copian los pedidos) */
  P.kay = function (d, root) {
    var p = d.pedidos, L = LINEAS[d.linea] || LINEAS.script;
    root.innerHTML = head(d, d.nombre || 'Ejemplos') + '<div class="tt-body" style="display:grid;grid-template-columns:minmax(0,.9fr) minmax(0,1.3fr);gap:24px">' +
      '<div class="tt-col"><h2 class="tt-title">' + rt(d.titulo || 'Prepara tu clase con Tutor Kay') + '</h2>' +
      '<p class="tt-text">Tutor Kay está en Arukay y está entrenado con los cursos de la línea ' + esc(L.nombre) + '. A él sí le puedes escribir: pégale el código de un estudiante, pídele un ejercicio o resuelve una duda.</p>' +
      '<div class="tt-col" style="gap:8px" role="tablist">' + p.map(function (x, i) { return '<button type="button" class="tt-kayop" data-k="' + i + '" aria-pressed="' + (i === 0) + '">' + ico(x.icono || ['bug_report', 'exercise', 'help'][i]) + '<span><b>' + esc(x.para) + '</b><small>' + esc(x.cuando || '') + '</small></span></button>'; }).join('') + '</div>' +
      pausa() + '</div>' +
      '<div class="tt-kaychat"><div class="tt-kaychat__h"><span class="tt-kay__ico">' + ico('smart_toy') + '</span><div><b>Tutor Kay</b><small>Línea ' + esc(L.nombre) + ' · ' + esc(d.cursoNombre) + '</small></div><span class="tt-kaychat__ej">Ejemplo</span></div>' +
      '<div class="tt-kaychat__b" id="kb" aria-live="polite"></div>' +
      '<div class="tt-kaychat__f"><button type="button" class="tt-btn tt-btn--primary" id="kc">' + ico('content_copy') + 'Copiar esta solicitud</button><span class="tt-small" id="kok"></span></div></div></div>';
    var bs = $$('.tt-kayop', root), vistos = {};
    function pinta(i) {
      var x = p[i]; press(bs, bs[i]); vistos[i] = 1;
      $('#kb').innerHTML = '<div class="tt-kmsg tt-kmsg--yo"><p>' + rt(x.pide) + '</p>' + (x.codigo ? codigo(x.codigo) : '') + '</div>' +
        '<div class="tt-kmsg tt-kmsg--kay"><p>' + rt(x.responde) + '</p></div>';
      $('#kok').textContent = '';
      if (Object.keys(vistos).length === p.length) terminar(d.cierraMomento);
    }
    bs.forEach(function (b) { b.addEventListener('click', function () { pinta(+b.dataset.k); }); });
    $('#kc').addEventListener('click', function () {
      var x = p[+root.querySelector('.tt-kayop[aria-pressed="true"]').dataset.k], t = x.pide.replace(/`/g, '') + (x.codigo ? '\n\n' + x.codigo : '');
      var ok = function () { $('#kok').textContent = 'Copiado. Pégalo en Tutor Kay.'; };
      try { navigator.clipboard.writeText(t).then(ok, function () { $('#kok').textContent = 'Selecciona el texto y cópialo con Ctrl + C.'; }); } catch (e) { $('#kok').textContent = 'Selecciona el texto y cópialo con Ctrl + C.'; }
    });
    pinta(0);
  };

  /* Tutor Kay · Arma tu pedido: elige sesión y necesidad, y copia un pedido bien escrito */
  P.pedido = function (d, root) {
    var T = d.tipos;
    root.innerHTML = head(d, d.nombre || 'Redacta tu solicitud') + '<div class="tt-body" style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.1fr);gap:24px">' +
      '<div class="tt-col" style="gap:10px"><h2 class="tt-title">' + rt(d.titulo) + '</h2>' +
      '<label class="tt-small" for="ses" style="color:var(--ink);font-weight:600">1. ¿Para qué sesión?</label><select id="ses" class="tt-input" style="padding:9px 12px">' + d.sesiones.map(function (x, i) { return '<option value="' + i + '">Sesión ' + (i + 1) + ' · ' + esc(x) + '</option>'; }).join('') + '</select>' +
      '<span class="tt-small" style="color:var(--ink);font-weight:600">2. ¿Qué necesitas?</span><div class="tt-row" role="group" aria-label="Qué necesitas">' + T.map(function (x, i) { return '<button type="button" class="tt-pill" data-t="' + i + '" aria-pressed="' + (i === 0) + '">' + esc(x.label) + '</button>'; }).join('') + '</div>' +
      '<label class="tt-small" for="det" style="color:var(--ink);font-weight:600" id="detl"></label><textarea id="det" class="tt-input" rows="3" style="font-size:14px;line-height:20px"></textarea></div>' +
      '<div class="tt-kaychat"><div class="tt-kaychat__h"><span class="tt-kay__ico">' + ico('smart_toy') + '</span><div><b>Tu solicitud para Tutor Kay</b><small>Cópiala y pégala en Tutor Kay, dentro de Arukay</small></div></div>' +
      '<div class="tt-kaychat__b"><div class="tt-kmsg tt-kmsg--yo" style="max-width:100%;white-space:pre-wrap" id="prev" aria-live="polite"></div><p class="tt-small" id="tip"></p></div>' +
      '<div class="tt-kaychat__f"><button type="button" class="tt-btn tt-btn--primary" id="cp">' + ico('content_copy') + 'Copiar solicitud</button><span class="tt-small" id="ok"></span></div></div></div>';
    var t = 0, bs = $$('[data-t]', root);
    function texto() { var x = T[t], s = +$('#ses').value; return x.plantilla.replace('{s}', s + 1).replace('{tema}', d.sesiones[s]).replace('{detalle}', $('#det').value.trim() || x.ejemplo); }
    function pinta() { $('#detl').textContent = '3. ' + T[t].pide; $('#det').placeholder = T[t].ejemplo; $('#prev').textContent = texto(); $('#tip').innerHTML = ico('tips_and_updates', 'font-size:16px') + ' ' + rt(T[t].tip); $('#ok').textContent = ''; }
    bs.forEach(function (b) { b.addEventListener('click', function () { t = +b.dataset.t; $('#det').value = ''; press(bs, b); pinta(); }); });
    $('#ses').addEventListener('change', pinta); $('#det').addEventListener('input', function () { $('#prev').textContent = texto(); });
    $('#cp').addEventListener('click', function () { var v = texto(), ok = function () { $('#ok').textContent = 'Copiado. Pégalo en Tutor Kay.'; terminar(true); };
      try { navigator.clipboard.writeText(v).then(ok, function () { $('#ok').textContent = 'Selecciona el texto de la solicitud y cópialo con Ctrl + C.'; terminar(true); }); } catch (e) { $('#ok').textContent = 'Selecciona el texto de la solicitud y cópialo con Ctrl + C.'; terminar(true); } });
    pinta();
  };

  /* Mediar · Comunidad (una pregunta por capítulo) */
  var CARAS = ['docente-tablero-sonrie', 'docente-bienvenida', 'docente-laptop', 'docente-escribe-cuaderno', 'docente-pensativa', 'docente-audifonos-piensa', 'docente-escribe'];
  P.comunidad = function (d, root) {
    var k = 'tt:' + d.curso + ':c' + d.capitulo + ':comunidad';
    root.innerHTML = head(d, 'Comunidad') + '<div class="tt-body" style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:24px">' +
      '<div class="tt-col"><h2 class="tt-title">' + rt(d.pregunta) + '</h2><label class="tt-small" for="tx">Tu respuesta (otros docentes del curso la verán)</label><textarea id="tx" class="tt-input" rows="5" maxlength="500" placeholder="' + esc(d.ayuda || 'Cuéntalo como se lo contarías a un colega.') + '"></textarea><div class="tt-row"><button type="button" class="tt-btn tt-btn--primary" id="pub">' + ico('send') + 'Compartir</button></div>' + pausa() + '</div>' +
      '<div class="tt-card tt-col tt-com" style="padding:18px;gap:10px;overflow:hidden"><div class="tt-com__caras" aria-hidden="true">' + CARAS.slice(d.capitulo % 2, (d.capitulo % 2) + 6).map(function (c, i) { return '<img src="' + esc(img('caras/' + c + '.webp')) + '" alt="" style="z-index:' + (10 - i) + '" class="c-' + 'edipv'[i % 5] + '">'; }).join('') + '</div><p class="tt-com__sub">Docentes que enseñan este curso comparten aquí cómo lo explican en su aula.</p><p class="tt-eyebrow" style="margin:6px 0 0">Lo que dicen otros docentes</p><div id="lst" class="tt-col" style="gap:10px;overflow:auto;min-height:0"></div></div></div>';
    function lista() { var l = []; try { l = JSON.parse(localStorage.getItem(k)) || []; } catch (e) {}
      $('#lst').innerHTML = l.length ? l.slice(-3).reverse().map(function (x) { return '<div class="tt-caso__student" style="padding:12px 14px"><div class="tt-caso__avatar" style="width:36px;height:36px;font-size:14px" aria-hidden="true">Tú</div><p class="tt-small" style="color:var(--ink);overflow-wrap:anywhere;min-width:0">' + esc(x) + '</p></div>'; }).join('') : '<p class="tt-small">' + ico('forum', 'font-size:18px') + ' Todavía no hay respuestas. Comparte la primera respuesta.</p>'; return l; }
    $('#pub').addEventListener('click', function () { var t = $('#tx').value.trim(); if (!t) return; var l = lista(); l.push(t); try { localStorage.setItem(k, JSON.stringify(l)); } catch (e) {} $('#tx').value = ''; lista(); terminar(true); });
    lista();
  };

  /* Mediar · Ficha "Para tu clase" (descargable con Imprimir → PDF) */
  P.ficha = function (d, root) {
    root.innerHTML = head(d, d.nombre || 'Para tu clase') + '<div class="tt-body" style="display:grid;grid-template-columns:minmax(0,1.6fr) minmax(0,1fr);gap:24px">' +
      '<div class="tt-col"><div class="tt-errores' + (d.neutra ? ' tt-errores--neutra' : '') + '"><p class="tt-eyebrow" style="margin:0">' + esc((d.cols || [])[0] || 'Si tu estudiante…') + '</p><span></span><p class="tt-eyebrow" style="margin:0">' + esc((d.cols || [])[1] || '…pregúntale') + '</p>' +
      d.errores.map(function (x) { return '<div class="er"><span>' + rt(x.error) + '</span></div><div class="fl">' + ico('arrow_forward') + '</div><div class="pr"><span>' + rt(x.pregunta) + '</span></div>'; }).join('') + '</div></div>' +
      '<div class="tt-card" style="display:flex;flex-direction:column"><div class="tt-card__top" style="background:var(--marino)"></div><div class="tt-card__body tt-col" style="flex:1"><h2 class="tt-title">' + esc(d.tituloFicha || 'Llévala a tu clase') + '</h2><p class="tt-text">' + rt(d.texto) + '</p><ul class="tt-lista">' +
      (d.incluye || []).map(function (x) { return '<li>' + ico('check') + '<span>' + rt(x) + '</span></li>'; }).join('') + '</ul>' +
      (d.pdf ? '<a class="tt-btn tt-btn--primary tt-noprint" id="dl" href="' + esc(d.pdf) + '" download target="_blank" rel="noopener" style="margin-top:auto;align-self:flex-start;text-decoration:none">' + ico('download') + 'Descargar ficha (PDF)</a>' :
      '<button type="button" class="tt-btn tt-btn--primary tt-noprint" id="dl" style="margin-top:auto;align-self:flex-start">' + ico('download') + 'Descargar ficha (PDF)</button>') + '</div></div></div>';
    /* La ficha se abre como página propia, lista para imprimir o guardar en PDF (window.print dentro de varios iframes no siempre funciona) */
    if (d.pdf) { $('#dl').addEventListener('click', function () { terminar(); }); return; }
    $('#dl').addEventListener('click', function () {
      terminar();
      var cols = d.cols || ['Si tu estudiante…', '…pregúntale'], tit = d.tituloFicha || 'Para tu clase', color = getComputedStyle(document.documentElement).getPropertyValue('--curso').trim() || '#0f1e3d';
      var md = function (x) { return rt(x).replace(/<code class="tt-c">/g, '<code>'); };
      var html = '<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>' + esc(tit) + ' · ' + esc(d.cursoNombre || '') + '</title>' +
        '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Google+Sans:wght@400;700&display=swap">' +
        '<style>@page{size:letter;margin:18mm}body{font-family:"Google Sans",Arial,sans-serif;color:#16213a;margin:0;padding:24px;max-width:800px;margin-inline:auto}' +
        '.franja{display:flex;height:6px;width:180px;margin-bottom:14px}.franja i{flex:1}h1{font-size:26px;margin:0 0 4px;color:' + color + '}' +
        'p.sub{margin:0 0 18px;color:#556079;font-size:14px}table{width:100%;border-collapse:collapse;font-size:14.5px}th{text-align:left;background:' + color + ';color:#fff;padding:10px 12px;font-size:13px;letter-spacing:.04em;text-transform:uppercase}' +
        'td{padding:12px;border-bottom:1px solid #dce3ee;vertical-align:middle;line-height:1.45}td:first-child{width:45%;' + (d.neutra ? 'color:#16213a;background:#fff' : 'color:#7a1f16;background:#fdf0ee') + '}td:last-child{background:#f5f7fb;font-weight:700}' +
        'code{font-family:monospace;background:#eef2f8;padding:1px 4px;border-radius:4px}.pie{margin-top:22px;font-size:12px;color:#556079;display:flex;justify-content:space-between}' +
        '.bar{margin:0 0 16px;padding:10px 14px;border-radius:10px;background:#eef6ea;font-size:13px}@media print{.bar{display:none}body{padding:0}}</style></head><body>' +
        '<p class="bar">Para guardarla en PDF, elige <b>Guardar como PDF</b> en el destino de la impresión.</p>' +
        '<div class="franja"><i style="background:#eb473d"></i><i style="background:#f4b982"></i><i style="background:#f3d85f"></i><i style="background:#92b77d"></i><i style="background:#94d4f1"></i></div>' +
        '<h1>' + esc(tit) + '</h1><p class="sub">' + esc(d.cursoNombre || '') + (d.capitulo ? ' · Capítulo ' + d.capitulo + (d.capituloNombre ? ': ' + esc(d.capituloNombre) : '') : '') + (d.texto ? ' · ' + md(d.texto) : '') + '</p>' +
        '<table><tr><th>' + esc(cols[0]) + '</th><th>' + esc(cols[1]) + '</th></tr>' + (d.errores || []).map(function (e) { return '<tr><td>' + md(e.error) + '</td><td>' + md(e.pregunta) + '</td></tr>'; }).join('') + '</table>' +
        '<div class="pie"><span>Teacher Training · Arukay AI Campus</span><span>Guía sin dar la respuesta</span></div>' +
        '<script>window.onload=function(){setTimeout(function(){window.print()},400)}<\/script></body></html>';
      var url = URL.createObjectURL(new Blob([html], { type: 'text/html' })), w = null;
      try { w = window.open(url, '_blank'); } catch (e) {}
      if (!w) { var a = document.createElement('a'); a.href = url; a.download = tit.replace(/[^\wáéíóúñÁÉÍÓÚÑ ]+/g, '') + '.html'; document.body.appendChild(a); a.click(); a.remove(); }
    });
  };

  /* ===== Fases del Design Thinking (Introducción, Proyecto STEM y Evaluar) ===== */
  P.fase = function (d, root) {
    var k = 'tt:' + (d.fraseClave || d.curso) + ':frase';
    var fases = '<div class="tt-fases" aria-label="Etapas del Design Thinking">' + FASES.map(function (f) { return '<span class="tt-fase' + (f[0] === d.fase ? ' on' : '') + '"' + (f[0] === d.fase ? ' aria-current="step"' : '') + '><i style="background:var(--dt-' + f[0] + ')"></i>' + f[1] + '</span>'; }).join('') + '</div>';
    var act = '';
    if (d.actividad === 'frase') act = '<label class="tt-small" for="fr">Completa la frase</label><textarea id="fr" class="tt-input" rows="3" placeholder="¿Cómo podría yo… para que mis estudiantes…?"></textarea><div class="tt-row"><button type="button" class="tt-btn tt-btn--primary" id="gd">' + ico('bookmark') + 'Guardar mi frase</button><span class="tt-small" id="ok" hidden>' + ico('check_circle', 'color:var(--success);font-size:18px') + ' Guardada. La retomas en Evaluar.</span></div>';
    if (d.actividad === 'kit') act = '<table class="tt-kit">' + d.kit.map(function (x) { return '<tr><td>' + esc(x[0]) + '</td><td>' + esc(x[1]) + '</td></tr>'; }).join('') + '<tr class="total"><td>Total aproximado por equipo</td><td>' + esc(d.totalKit) + '</td></tr></table><p class="tt-small">' + rt(d.notaKit || '') + '</p>';
    if (d.actividad === 'kay') act = d.pedidos.map(function (p) { return '<div class="tt-kay"><span class="tt-kay__ico">' + ico('smart_toy') + '</span><div><p style="font:600 14px/20px var(--font-body);margin:0">' + esc(p.para) + '</p><p class="tt-small" style="color:var(--ink)">“' + rt(p.pide) + '”</p></div></div>'; }).join('');
    if (d.actividad === 'volver') act = '<div class="tt-caso__student" style="padding:14px"><span class="tt-icon" aria-hidden="true">format_quote</span><p class="tt-text" id="mf"></p></div><label class="tt-small" for="rf">¿Qué cambiarías ahora de tu frase?</label><textarea id="rf" class="tt-input" rows="3"></textarea>';
    if (d.actividad === 'lista') act = '<ul class="tt-lista">' + d.lista.map(function (x) { return '<li>' + ico(x.icono || 'check') + '<span>' + rt(x.texto) + '</span></li>'; }).join('') + '</ul>';
    if ((d.actividad === 'frase' || d.actividad === 'volver') && !d.capitulo) {
      /* Introducción / Evaluar: misma geometría que Capacidades, con el recorrido del curso a la derecha */
      var RECO = [['empatizar', 'Empatizar', d.recoEmpatizar || 'Bienvenida, video y caso de Sofía'], ['definir', 'Definir', 'Tu reto en una frase'], ['idear', 'Idear', 'Capítulos y retos integradores'], ['prototipar', 'Prototipar', 'Tutor Kay y Proyecto STEM'], ['evaluar', 'Evaluar', 'Vuelves a tu frase y te certificas']];
      var aqui = d.actividad === 'frase' ? 'definir' : 'evaluar';
      root.classList.add('es-capacidades', 'es-frase');
      root.innerHTML = '<div class="tt-body tt-bleed tt-capx">' +
        '<div class="tt-capx__izq"><div class="tt-sep" role="presentation"><span>' + (d.actividad === 'frase' ? 'Tu reto del curso' : 'Antes de la evaluación') + '</span></div>' +
        '<h2 class="tt-frase__h">' + rt(d.titulo) + '</h2><p class="tt-capx__res">' + rt(d.texto) + '</p>' +
        '<div class="tt-frase__act">' + act + '</div><div class="tt-nota-slot"></div></div>' +
        (d.actividad === 'frase' ? '<div class="tt-capx__der tt-meto"><div class="tt-franja" aria-hidden="true"><span class="e"></span><span class="d"></span><span class="i"></span><span class="p"></span><span class="v"></span></div><p class="tt-meto__eti">Metodología del curso</p><p class="tt-meto__tit">Aprendizaje basado en proyectos <span>+</span> Design Thinking</p><p class="tt-meto__enf">Enfoque STEM</p><p class="tt-meto__txt">Tu frase es el reto real que orienta todo el curso. Lo resuelves en cinco etapas, las mismas que luego guiarás con tus estudiantes.</p><ol class="tt-meto__ruta">' + RECO.map(function (f, k) {
          return '<li class="dt-' + ({ empatizar: 'e', definir: 'd', idear: 'i', prototipar: 'p', evaluar: 'v' })[f[0]] + (f[0] === aqui ? ' on' : '') + '"' + (f[0] === aqui ? ' aria-current="step"' : '') + '><span class="tt-meto__n">' + (k + 1) + '</span><b>' + f[1] + '</b><small>' + f[2] + '</small>' + (f[0] === aqui ? '<em>Estás aquí</em>' : '') + '</li>'; }).join('') + '</ol></div></div>' :
        '<div class="tt-capx__der"><div class="tt-capx__foto"><img src="' + esc(img(d.foto || (d.actividad === 'frase' ? 'docente-pensativa.webp' : 'mesa-cuaderno.webp'))) + '" alt=""></div>' +
        '<div class="tt-capx__panel"><div class="tt-franja" aria-hidden="true"><span class="e"></span><span class="d"></span><span class="i"></span><span class="p"></span><span class="v"></span></div>' +
        '<p class="tt-capx__ptit">Tu recorrido en el curso</p><ol class="tt-reco">' + RECO.map(function (f, k) {
          return '<li class="' + (f[0] === aqui ? 'on' : '') + '"' + (f[0] === aqui ? ' aria-current="step"' : '') + '><span class="tt-reco__n" style="background:var(--dt-' + f[0] + ')">' + (k + 1) + '</span><span><b>' + f[1] + '</b>' + f[2] + '</span>' + (f[0] === aqui ? '<em>Estás aquí</em>' : '') + '</li>';
        }).join('') + '</ol></div></div></div>');
    } else
    root.innerHTML = head(d, d.nombre || '') + fases +
      '<div class="tt-body" style="display:grid;grid-template-columns:' + (d.foto ? 'minmax(0,1fr) minmax(0,1.15fr) minmax(0,.8fr)' : 'minmax(0,1fr) minmax(0,1.2fr)') + ';gap:24px">' +
      '<div class="tt-col"><h2 class="tt-title">' + rt(d.titulo) + '</h2><p class="tt-text">' + rt(d.texto) + '</p></div><div class="tt-col">' + act + '</div>' + (d.foto ? '<img class="tt-img" src="' + esc(img(d.foto)) + '" alt="">' : '') + '</div>';
    var g = $('#gd'); if (g) { try { $('#fr').value = localStorage.getItem(k) || ''; } catch (e) {} g.addEventListener('click', function () { try { localStorage.setItem(k, $('#fr').value); } catch (e) {} $('#ok').hidden = false; terminar(); }); }
    var mf = $('#mf'); if (mf) { var fr = ''; try { fr = localStorage.getItem(k) || ''; } catch (e) {} mf.textContent = fr || 'Aún no escribiste tu frase en la etapa Definir.'; $('#rf').addEventListener('change', function () { terminar(); }); }
    if (d.actividad === 'kit' || d.actividad === 'kay' || d.actividad === 'lista') terminar();
  };

  /* Proyecto STEM · Diseña tu proyecto: el docente arma el suyo y lo guarda (localStorage) */
  P.diseno = function (d, root) {
    var k = 'tt:' + d.curso + ':proyecto', g = {};
    try { g = JSON.parse(localStorage.getItem(k)) || {}; } catch (e) {}
    g.c = g.c || {};
    var frase = ''; try { frase = localStorage.getItem('tt:' + (d.fraseClave || d.curso) + ':frase') || ''; } catch (e) {}
    function grupo(id, etiqueta, ops, sel) {
      return '<div class="tt-dis__fila"><span class="tt-dis__et">' + esc(etiqueta) + '</span><div class="tt-dis__ops" role="group" aria-label="' + esc(etiqueta) + '">' +
        ops.map(function (o, j) { return '<button type="button" class="tt-pill tt-dis__op" data-g="' + id + '" data-v="' + j + '" aria-pressed="' + (sel === j) + '">' + rt(o) + '</button>'; }).join('') + '</div></div>';
    }
    root.innerHTML = head(d, d.nombre || 'Diseña tu proyecto') + '<div class="tt-body tt-dis">' +
      '<div class="tt-col tt-dis__izq"><h2 class="tt-title" style="margin:0">' + rt(d.titulo) + '</h2>' +
      '<div class="tt-dis__dos"><div class="tt-col" style="gap:4px"><label class="tt-dis__et" for="pb">1. ' + esc(d.preguntaProblema || '¿Qué problema real del colegio van a resolver?') + '</label>' +
      '<input id="pb" class="tt-input tt-dis__in" maxlength="140" placeholder="' + esc(d.ejemploProblema || '') + '"></div>' +
      (d.preguntaDato ? '<div class="tt-col" style="gap:4px"><label class="tt-dis__et" for="dt">' + esc(d.preguntaDato) + '</label><input id="dt" class="tt-input tt-dis__in" maxlength="100" placeholder="' + esc(d.ejemploDato || '') + '"></div>' : '') + '</div>' +
      '<p class="tt-dis__et" style="margin:2px 0 0">2. ' + esc(d.preguntaConceptos || 'Elige un concepto de cada capítulo') + '</p>' +
      d.capitulosOps.map(function (c, j) { return grupo('c' + j, c.cap, c.ops, g.c['c' + j]); }).join('') +
      grupo('v', '3. Versión', d.versiones, g.v) + (d.sesiones ? grupo('s', '4. Sesiones', d.sesiones, g.s) : '') + '</div>' +
      '<div class="tt-card tt-dis__res"><div class="tt-card__top" style="background:var(--dt-prototipar)"></div><div class="tt-card__body tt-col" style="flex:1;gap:8px">' +
      '<p class="tt-eyebrow" style="margin:0">Tu proyecto</p><div id="res" class="tt-dis__txt" aria-live="polite"></div>' +
      (frase ? '<p class="tt-small tt-dis__frase">' + ico('bookmark', 'font-size:16px') + '<span>Tu frase del curso: «' + esc(frase) + '»</span></p>' : '') +
      '<div class="tt-row" style="margin-top:auto;gap:8px"><button type="button" class="tt-btn tt-btn--primary" id="gd">' + ico('bookmark') + 'Guardar</button><button type="button" class="tt-btn tt-btn--secondary" id="cp">' + ico('content_copy') + 'Copiar</button></div>' +
      '<p class="tt-small" id="ok" hidden aria-live="polite"></p></div></div></div>';
    var pb = $('#pb'); pb.value = g.p || '';
    function texto(plano) {
      var b = function (x) { return plano ? x : '<b>' + esc(x) + '</b>'; }, falta = function (x) { return plano ? '…' : '<span class="tt-dis__falta">' + x + '</span>'; };
      var cs = d.capitulosOps.map(function (c, j) { var v = g.c['c' + j]; return v == null ? null : c.ops[v].replace(/`/g, ''); }).filter(function (x) { return x; });
      var lineas = [
        (plano ? 'Problema: ' : '') + (g.p ? b(g.p) : falta('Escribe el problema')),
        (plano ? (d.usanPlano || 'Python que usan') + ': ' : 'Usan ') + (cs.length ? cs.map(b).join(', ') : falta('elige los conceptos')),
        (d.etiquetaVersion || 'Versión física') + ': ' + (g.v != null ? b(d.versiones[g.v].replace(/\*\*/g, '')) : falta('elige una'))];
      if (d.preguntaDato) lineas.splice(1, 0, (plano ? 'Dato: ' : 'Dato: ') + (g.d ? b(g.d) : falta(d.faltaDato || '¿qué van a contar?')));
      if (d.sesiones) lineas.push('Duración: ' + (g.s != null ? b(d.sesiones[g.s]) : falta('elige cuántas sesiones')));
      return plano ? lineas.join('\n') : lineas.map(function (x) { return '<p class="tt-text" style="margin:0">' + x + '</p>'; }).join('');
    }
    function listo() { return g.p && g.v != null && (!d.preguntaDato || g.d) && (!d.sesiones || g.s != null) && d.capitulosOps.every(function (c, j) { return g.c['c' + j] != null; }); }
    function pinta() { $('#res').innerHTML = texto(false); }
    pb.addEventListener('input', function () { g.p = pb.value.trim(); pinta(); });
    var dt = $('#dt'); if (dt) { dt.value = g.d || ''; dt.addEventListener('input', function () { g.d = dt.value.trim(); pinta(); }); }
    root.querySelectorAll('.tt-dis__op').forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.dataset.g, v = +b.dataset.v;
        root.querySelectorAll('.tt-dis__op[data-g="' + id + '"]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        if (id === 'v') g.v = v; else if (id === 's') g.s = v; else g.c[id] = v; pinta();
      });
    });
    function aviso(t) { var o = $('#ok'); o.hidden = false; o.innerHTML = t; }
    $('#gd').addEventListener('click', function () {
      try { localStorage.setItem(k, JSON.stringify(g)); } catch (e) {}
      if (listo()) { aviso(ico('check_circle', 'color:var(--success);font-size:18px;vertical-align:-4px') + ' ' + esc(d.guardado || 'Guardado. Llévalo a la ficha del proyecto.')); terminar(); }
      else aviso('Guardé lo que llevas. Completa todos los puntos para terminar.');
    });
    $('#cp').addEventListener('click', function () {
      var t = texto(true); try { navigator.clipboard.writeText(t).then(function () { aviso('Copiado. Pégalo en la ficha o en tu planeación.'); }, function () { aviso('No pude copiar: selecciona el texto y cópialo.'); }); } catch (e) { aviso('No pude copiar: selecciona el texto y cópialo.'); }
    });
    pinta(); if (listo()) terminar();
  };

  /* Proyecto STEM · Rúbrica: criterios con tres niveles y una pregunta para guiar */
  P.rubrica = function (d, root) {
    var vistos = [], NIV = d.niveles || ['Inicial', 'En camino', 'Logrado'];
    root.innerHTML = head(d, d.nombre || 'Cómo evaluar') + '<div class="tt-body tt-rub">' +
      '<div class="tt-col tt-rub__izq"><h2 class="tt-title" style="margin:0">' + rt(d.titulo) + '</h2><p class="tt-text" style="margin:0">' + rt(d.texto) + '</p>' +
      '<div class="tt-rub__lista" role="tablist" aria-label="Criterios">' + d.criterios.map(function (c, j) {
        return '<button type="button" class="tt-rub__cri" role="tab" id="rc' + j + '" aria-controls="rp" aria-selected="false" data-i="' + j + '">' + ico(c.icono || 'check_circle') + '<span class="tt-rub__nom">' + esc(c.nombre) + '</span><i class="tt-icon tt-rub__ok" aria-hidden="true">check_circle</i></button>';
      }).join('') + '</div></div>' +
      '<div class="tt-rub__panel" id="rp" role="tabpanel" aria-live="polite"></div></div>';
    function pinta(j) {
      var c = d.criterios[j];
      root.querySelectorAll('.tt-rub__cri').forEach(function (b, x) { b.setAttribute('aria-selected', String(x === j)); if (vistos.indexOf(x) >= 0) b.classList.add('visto'); });
      $('#rp').setAttribute('aria-labelledby', 'rc' + j);
      $('#rp').innerHTML = '<p class="tt-eyebrow" style="margin:0">Criterio ' + (j + 1) + ' de ' + d.criterios.length + ' · ' + esc(c.nombre) + '</p>' +
        '<div class="tt-rub__niveles">' + c.niveles.map(function (t, x) { return '<div class="tt-rub__niv n' + x + '"><b>' + esc(NIV[x]) + '</b><span>' + rt(t) + '</span></div>'; }).join('') + '</div>' +
        '<div class="tt-rub__preg">' + ico('forum') + '<div><b>' + esc(d.etiquetaPregunta || 'Si el equipo está en Inicial o En camino, pregúntale') + '</b><span>' + rt(c.pregunta) + '</span></div></div>';
      if (vistos.indexOf(j) < 0) vistos.push(j);
      root.querySelector('#rc' + j).classList.add('visto');
      if (vistos.length === d.criterios.length) terminar();
    }
    root.querySelectorAll('.tt-rub__cri').forEach(function (b, x, l) { b.addEventListener('click', function () { pinta(+b.dataset.i); }); b.addEventListener('keydown', function (e) { var q = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (!q) return; e.preventDefault(); var o = l[(x + q + l.length) % l.length]; o.focus(); pinta(+o.dataset.i); }); });
    pinta(0);
  };

  /* Entender · Espejo: la vida real a un lado y la herramienta al otro. La actividad vive en src/espejo/ (d.actividad) */
  P.espejo = function (d, root) {
    var a = window.TT_ESPEJO[d.actividad];
    root.classList.add('es-espejo');
    root.innerHTML = head(d, d.nombre) + '<div class="tt-esp tt-esp--' + d.actividad + (a.py ? ' tt-espy' : '') + '"><div id="lab">' + a.html + '</div></div>';
    if (d.titulo) $('.cab h1', root).innerHTML = rt(d.titulo);
    a.iniciar();
  };

  /* ===== Montaje ===== */
  TT.montar = function () {
    var datos = $('#tt-datos'); if (!datos) return;
    var d = JSON.parse(datos.textContent), root = $('#tt');
    if (!P[d.plantilla]) { root.innerHTML = '<p class="tt-text">Plantilla desconocida: ' + esc(d.plantilla) + '</p>'; return; }
    var mom = d.momento || d.fase || (d.stem ? 'prototipar' : (d.kay ? 'kay' : (d.plantilla === 'portada' ? 'idear' : 'general'))), html = document.documentElement;
    html.dataset.momento = mom; root.dataset.momento = mom;
    root.dataset.num = { entender: '1', fijar: '2', practicar: '3', mediar: '4', stem: '6', kay: '5' }[mom] || '';
    if (d.plantilla === 'portada' || d.plantilla === 'introduccion') root.classList.add('es-portada');
    P[d.plantilla](d, root);
    if (html.dataset.tema === 'guia' && d.plantilla !== 'espejo') guia(d, root); /* en el espejo Aru ya guía la actividad */
    TT.init({ curso: d.curso, capitulo: d.capitulo, recurso: d.recurso });
  };

  /* ===== Tema Guía: Clara, docente mentora (adulta, colega; no es mascota ni Tutor Kay) ===== */
  var CLARA = '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="32" fill="var(--m-t,#eef2f8)"/>' +
    '<path d="M10 64c2-12 11-17 22-17s20 5 22 17z" fill="#0f1e3d"/><path d="M25 47l7 8 7-8" fill="#f5f7fb"/>' +
    '<rect x="27.5" y="38" width="9" height="10" rx="4" fill="#b97a58"/>' +
    '<path d="M15 30c-1-13 7-21 17-21s19 7 17 21c-1 6-3 10-5 12 1-6 0-11-2-14-6 2-14 1-19-3-3 4-4 10-3 17-3-3-5-7-5-12z" fill="#3a2a22"/>' +
    '<ellipse cx="32" cy="30" rx="11" ry="13" fill="#c98d6b"/>' +
    '<path d="M21 24c4-6 17-8 23 0-3-9-20-10-23 0z" fill="#3a2a22"/>' +
    '<g fill="none" stroke="#0f1e3d" stroke-width="1.6"><circle cx="27" cy="30" r="3.6"/><circle cx="37" cy="30" r="3.6"/><path d="M30.6 30h2.8"/></g>' +
    '<circle cx="27" cy="30.3" r="1.1" fill="#16213a"/><circle cx="37" cy="30.3" r="1.1" fill="#16213a"/>' +
    '<path d="M28 36.5c2.4 2 5.6 2 8 0" fill="none" stroke="#7a3d2a" stroke-width="1.6" stroke-linecap="round"/>' +
    '<circle cx="21" cy="33" r="1.6" fill="#f3d85f"/></svg>';
  var DICE = {
    introduccion: 'Soy Clara, docente mentora. No soy un chat: te dejo una nota útil en cada pantalla. Para preguntar, usa **Tutor Kay**.',
    capacidades: 'Al final de cada capítulo vas a poder hacer esto con tus estudiantes.',
    videointro: 'Antes de comenzar, te invito a ver el video de bienvenida al curso y cómo aprovecharlo al máximo en tu práctica docente.',
    menu: 'Empieza por el capítulo que más te inquiete. No hay un orden obligatorio.',
    quizintro: 'Sin límite de tiempo: aquí verificas si ya sabes guiar a tus estudiantes.',
    fin: '¡Lo lograste! Tu certificado ya está listo.',
    portada: 'En este capítulo aprendes el tema y cómo guiarlo. Yo te voy diciendo qué mirar.',
    medio: 'Mira con una pregunta en mente: ¿dónde se equivocaría un estudiante?',
    infografia: 'Recorre los pasos en orden. El último es el error que más vas a ver en clase.',
    mapa: 'Selecciona cada rama: así se conectan las piezas que tus estudiantes usan juntas.',
    tarjetas: 'Intenta responder antes de girar. Equivocarte aquí no cuenta.',
    quiz: 'Sin prisa y sin nota: tres preguntas para ver qué quedó claro.',
    ejemplo: 'Avanza paso a paso y fíjate en la línea marcada.',
    reto: 'Es el mismo reto de tus estudiantes. Si te bloqueas, pide una pista.',
    caso: 'Aquí no buscamos la respuesta para Sofía, sino la mejor pregunta.',
    comunidad: 'Lo que compartas le sirve a otro docente mañana.',
    ficha: 'Llévate esto a clase: te ahorra explicaciones.',
    fase: 'Vive el proceso que después vas a guiar en tu aula.',
    kay: 'A Tutor Kay sí puedes escribirle: copia una solicitud y pruébala en Arukay.',
    pedido: 'Una buena solicitud dice la sesión, lo que necesitas y el nivel. Este armador te ayuda a redactarla.'
  };
  function guia(d, root) {
    var dice = d.clara || DICE[d.plantilla] || '', head = root.querySelector('.tt-head');
    var etiqueta = head && head.firstElementChild ? head.firstElementChild.textContent.replace(/^(lightbulb|style|code|forum|rocket_launch|smart_toy|hearing|edit_note|construction|task_alt|emoji_events)/, '') : '';
    var ico0 = head && head.querySelector('.tt-momento .tt-icon') ? (head.querySelector('.tt-momento .tt-icon').getAttribute('data-ico') || head.querySelector('.tt-momento .tt-icon').textContent) : 'school';
    var html = '<span class="tt-guia__ava">' + CLARA + '</span><div class="tt-guia__globo"><span class="tt-guia__quien">' +
      ico('sticky_note_2') + 'Nota de Clara' + (etiqueta ? '<span class="tt-guia__mom">' + ico(ico0) + esc(etiqueta) + '</span>' : '') + '</span><p class="tt-guia__dice">' + rt(dice) + '</p></div>';
    var el = document.createElement('div'); el.innerHTML = html; el.setAttribute('role', 'note'); el.setAttribute('aria-label', 'Nota de Clara, docente mentora');
    if (head && head.firstElementChild && head.firstElementChild.className.indexOf('tt-momento') >= 0 || head && head.firstElementChild && head.firstElementChild.className.indexOf('tt-eyebrow') >= 0) {
      el.className = 'tt-guia'; head.replaceChild(el, head.firstElementChild);
    } else if (root.querySelector('.tt-nota-slot')) { el.className = 'tt-guia tt-guia--slot'; root.querySelector('.tt-nota-slot').appendChild(el); } else { el.className = 'tt-guia tt-guia--suelta tt-guia--en-' + d.plantilla; root.appendChild(el); }
    var v = document.documentElement.dataset.clara;
    if (v) variante(v, d, root, el, dice);
  }

  /* ===== Clara sin círculo: figura con poses (tres variantes en prueba) ===== */
  var POSE = { medio: 'senala', infografia: 'senala', mapa: 'senala', ejemplo: 'senala', reto: 'senala', videointro: 'senala', menu: 'senala',
    tarjetas: 'piensa', quiz: 'piensa', caso: 'piensa', quizintro: 'piensa', fase: 'piensa',
    ficha: 'cuaderno', comunidad: 'cuaderno', kay: 'cuaderno', pedido: 'cuaderno', capacidades: 'cuaderno',
    fin: 'celebra', introduccion: 'saluda', portada: 'saluda' };
  function figura(pose) {
    var M = '#0f1e3d', P = '#c98d6b', H = '#3a2a22';
    function brazo(id, d, mano, extra) { return '<g data-brazo="' + id + '"><path d="' + d + '" fill="none" stroke="' + M + '" stroke-width="11" stroke-linecap="round"/><circle cx="' + mano[0] + '" cy="' + mano[1] + '" r="5.5" fill="' + P + '"/>' + (extra || '') + '</g>'; }
    return '<svg class="tt-clara" data-pose="' + pose + '" viewBox="0 0 120 140" aria-hidden="true">' +
      '<path d="M30 30c-3-18 10-27 22-27s26 8 24 27c-1 9-3 17-7 22l-34 1c-4-6-5-14-5-23z" fill="' + H + '"/>' +
      '<rect x="44" y="54" width="12" height="12" rx="5" fill="#b97a58"/>' +
      '<path d="M20 140c0-40 12-76 30-76s30 36 30 76z" fill="' + M + '"/><path d="M42 66l8 16 8-16z" fill="#f5f7fb"/>' +
      '<circle cx="50" cy="58" r="2.4" fill="#f3d85f"/>' +
      '<ellipse cx="50" cy="38" rx="15" ry="18" fill="' + P + '"/>' +
      '<path d="M34 32c2-14 30-16 33 2-6-8-24-9-33-2z" fill="' + H + '"/>' +
      '<g class="tt-clara__ojos"><circle cx="44" cy="38" r="1.7" fill="#16213a"/><circle cx="56" cy="38" r="1.7" fill="#16213a"/></g>' +
      '<g fill="none" stroke="' + M + '" stroke-width="1.6"><circle cx="44" cy="38" r="5"/><circle cx="56" cy="38" r="5"/><path d="M49 38h2"/></g>' +
      '<path class="tt-clara__boca" d="M45 47c3 2.6 7 2.6 10 0" fill="none" stroke="#7a3d2a" stroke-width="1.8" stroke-linecap="round"/>' +
      brazo('base', 'M30 76 Q20 102 24 124', [24, 126]) +
      brazo('der', 'M70 76 Q80 102 76 124', [76, 126]) +
      brazo('senala', 'M70 76 Q92 74 106 62', [108, 60], '<path d="M111 58l7-4" stroke="' + P + '" stroke-width="3.5" stroke-linecap="round"/>') +
      brazo('piensa', 'M70 78 Q86 98 62 60', [60, 58]) +
      brazo('celebra', 'M70 74 Q90 56 86 30', [86, 27]) +
      brazo('saluda', 'M70 74 Q94 64 92 40', [92, 37]) +
      '<g data-brazo="cuaderno"><rect x="34" y="88" width="36" height="28" rx="3" fill="#f3d85f" transform="rotate(-8 52 102)"/><path d="M40 96h22M40 103h18" stroke="#6b5400" stroke-width="2" transform="rotate(-8 52 102)"/>' +
      '<path d="M30 76 Q26 100 38 106" fill="none" stroke="' + M + '" stroke-width="11" stroke-linecap="round"/><path d="M70 76 Q76 100 64 104" fill="none" stroke="' + M + '" stroke-width="11" stroke-linecap="round"/><circle cx="39" cy="106" r="5.5" fill="' + P + '"/><circle cx="63" cy="103" r="5.5" fill="' + P + '"/></g>' +
      '</svg>';
  }
  function variante(v, d, root, el, dice) {
    var pose = POSE[d.plantilla] || 'senala';
    if (v.indexOf('mascota') === 0) return mascota(v, d, root, el, dice);
    root.classList.add('clara--' + v);
    if (v === 'flota') {
      el.remove();
      var head = root.querySelector('.tt-head'), mom = head && head.firstElementChild;
      var f = document.createElement('div'); f.className = 'tt-clara-flota'; f.setAttribute('role', 'note'); f.setAttribute('aria-label', 'Nota de Clara, docente mentora');
      f.innerHTML = '<div class="tt-clara-flota__toast"><span class="tt-guia__quien">' + ico('sticky_note_2') + 'Nota de Clara</span><p class="tt-guia__dice">' + rt(dice) + '</p></div><div class="tt-clara-flota__fig">' + figura(pose) + '</div>';
      if (head && !mom) head.insertAdjacentHTML('afterbegin', '<span></span>');
      root.appendChild(f);
      var t = setTimeout(function () { f.classList.add('min'); }, 7000);
      f.querySelector('.tt-clara-flota__fig').addEventListener('mouseenter', function () { clearTimeout(t); f.classList.remove('min'); });
      f.addEventListener('mouseleave', function () { t = setTimeout(function () { f.classList.add('min'); }, 2500); });
      escuchaFin(f, function () { var tt = f.querySelector('.tt-guia__dice'); tt.textContent = '¡Listo! Tu avance quedó guardado.'; f.classList.remove('min'); clearTimeout(t); t = setTimeout(function () { f.classList.add('min'); }, 4000); });
      return;
    }
    var ava = el.querySelector('.tt-guia__ava');
    if (ava) { ava.className = 'tt-clara-fig tt-clara-fig--' + v; ava.innerHTML = figura(pose); }
    escuchaFin(el, function () {});
  }
  /* Compañero de la línea (pixel art): en el encabezado o flotante tipo Codex */
  function mascota(v, d, root, el, dice) {
    var MS = window.TT_MASCOTAS || {}, m = MS[d.linea] || MS.script, L = LINEAS[d.linea] || LINEAS.script;
    if (!m) return;
    if (d.plantilla === 'introduccion') dice = 'Soy **' + m.nombre + '**, tu mentor en este curso. No soy un chat: te dejo una nota útil en cada pantalla. Si tienes preguntas, usa **Tutor Kay**.';
    var quien = ico('sticky_note_2') + 'Nota de ' + esc(m.nombre);
    root.classList.add('clara--' + v);
    var estado = { tarjetas: 'piensa', quiz: 'piensa', caso: 'piensa', quizintro: 'piensa', fase: 'piensa', medio: 'senala', infografia: 'senala', mapa: 'senala', ejemplo: 'senala', reto: 'senala', menu: 'senala', introduccion: 'saluda', portada: 'saluda', videointro: 'saluda', fin: 'celebra' }[d.plantilla] || '';
    if (v === 'mascota-cabeza') {
      if (!dice || !String(dice).trim()) dice = 'Aquí estoy si me necesitas. Tu avance se guarda solo.';
      var mm2 = document.documentElement.dataset.momento, momEl2 = el.querySelector('.tt-guia__mom');
      var hc = document.createElement('div'); hc.className = 'tt-aruf tt-aruf--cab'; hc.setAttribute('tabindex', '0'); hc.setAttribute('role', 'note'); hc.setAttribute('aria-label', 'Nota de ' + m.nombre + ': ' + String(dice).replace(/[*`]/g, ''));
      hc.innerHTML = '<div class="tt-pet" data-estado="' + estado + '">' + m.svg + '</div><span class="tt-aruf__aviso" aria-hidden="true"></span>' +
        '<div class="tt-aruf__globo tt-guia__globo" aria-hidden="true"><span class="tt-guia__quien">' + quien + '</span><p class="tt-guia__dice">' + rt(dice) + '</p></div>';
      var enCab = el.parentNode && el.parentNode.classList && el.parentNode.classList.contains('tt-head');
      if (enCab) {
        var w = document.createElement('div'); w.className = 'tt-aruf-cab'; w.appendChild(hc);
        if (MOMENTOS[mm2] && momEl2) { var ch = document.createElement('span'); ch.className = 'tt-momento tt-momento--' + mm2; ch.innerHTML = momEl2.innerHTML; w.appendChild(ch); }
        el.parentNode.replaceChild(w, el);
      } else { hc.classList.add('tt-aruf--suelto'); el.parentNode.replaceChild(hc, el); }
      function abre(ms) { hc.classList.add('abierto'); setTimeout(function () { hc.classList.remove('abierto'); }, ms); }
      hc.addEventListener('mouseenter', function () { hc.classList.add('visto'); });
      hc.addEventListener('focus', function () { hc.classList.add('visto'); });
      if (d.plantilla === 'introduccion') setTimeout(function () { abre(5000); }, 600);
      /* Aru baja a la esquina inferior izquierda cuando ahí no tapa nada: el encabezado se vuelve delgado y gana espacio */
      if (enCab) {
        var rootEl = hc.closest('.tt-frame') || document.body;
        var choca = function () {
          var a = hc.getBoundingClientRect(), top = a.top - 10, hit = false; /* 10 px: el vaivén de Aru */
          rootEl.querySelectorAll('*').forEach(function (e) {
            if (hit || e.closest('.tt-aruf') || e.closest('.tt-head') || e.closest('[hidden]')) return;
            if (e.children.length && !/^(BUTTON|IMG|svg|CODE|PRE|INPUT|SELECT|TEXTAREA|LABEL)$/i.test(e.tagName) && !Array.prototype.some.call(e.childNodes, function (n) { return n.nodeType === 3 && n.textContent.trim(); })) return;
            var r = e.getBoundingClientRect();
            if (!r.width || !r.height) return;
            if (r.left < a.right - 4 && r.right > a.left + 4 && r.top < a.bottom && r.bottom > top) hit = true;
          });
          return hit;
        };
        var ubicar = function () {
          rootEl.classList.remove('aru-mini'); rootEl.classList.add('aru-abajo');
          if (choca()) rootEl.classList.remove('aru-abajo');
          if (window.TT_ENCAJAR) window.TT_ENCAJAR();
        };
        window.TT_UBICAR_ARU = ubicar;
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { setTimeout(ubicar, 50); });
        setTimeout(ubicar, 60); setTimeout(ubicar, 700);
        window.addEventListener('resize', function () { clearTimeout(ubicar.t); ubicar.t = setTimeout(ubicar, 150); });
        root.addEventListener('click', function () { if (rootEl.classList.contains('aru-abajo')) setTimeout(function () { rootEl.classList.remove('aru-mini'); if (choca()) { rootEl.classList.add('aru-mini'); if (choca()) { rootEl.classList.remove('aru-abajo', 'aru-mini'); if (window.TT_ENCAJAR) window.TT_ENCAJAR(); } } }, 350); });
      }
      finPet(hc, function () { hc.querySelector('.tt-guia__dice').textContent = '¡Listo! Tu avance quedó guardado.'; abre(3500); });
      return;
    }
    if (v === 'mascota-hover') {
      var mm = document.documentElement.dataset.momento, momEl = el.querySelector('.tt-guia__mom');
      if (el.parentNode && el.parentNode.classList && el.parentNode.classList.contains('tt-head') && MOMENTOS[mm] && momEl) {
        var chip = document.createElement('span'); chip.className = 'tt-momento tt-momento--' + mm; chip.innerHTML = momEl.innerHTML; el.parentNode.replaceChild(chip, el);
      } else el.remove();
      var hv = document.createElement('div'); hv.className = 'tt-aruf'; hv.setAttribute('tabindex', '0'); hv.setAttribute('role', 'note'); hv.setAttribute('aria-label', 'Nota de ' + m.nombre + ': ' + String(dice).replace(/[*`]/g, ''));
      hv.innerHTML = '<div class="tt-aruf__globo tt-guia__globo" aria-hidden="true"><span class="tt-guia__quien">' + quien + '</span><p class="tt-guia__dice">' + rt(dice) + '</p></div>' +
        '<div class="tt-pet" data-estado="' + estado + '">' + m.svg + '</div><span class="tt-aruf__aviso" aria-hidden="true"></span>';
      root.appendChild(hv);
      hv.addEventListener('mouseenter', function () { hv.classList.add('visto'); });
      hv.addEventListener('focus', function () { hv.classList.add('visto'); });
      finPet(hv, function () { hv.querySelector('.tt-guia__dice').textContent = '¡Listo! Tu avance quedó guardado.'; hv.classList.add('abierto'); setTimeout(function () { hv.classList.remove('abierto'); }, 3500); });
      return;
    }
    if (v === 'mascota-flota') {
      el.remove();
      var f = document.createElement('div'); f.className = 'tt-pet-flota'; f.setAttribute('role', 'note'); f.setAttribute('aria-label', 'Nota de ' + m.nombre);
      f.innerHTML = '<div class="tt-clara-flota__toast"><span class="tt-guia__quien">' + quien + '</span><p class="tt-guia__dice">' + rt(dice) + '</p></div><div class="tt-pet" data-estado="' + estado + '">' + m.svg + '<i class="tt-pet__sombra"></i></div>';
      root.appendChild(f);
      var t = setTimeout(function () { f.classList.add('min'); }, 7000);
      f.querySelector('.tt-pet').addEventListener('mouseenter', function () { clearTimeout(t); f.classList.remove('min'); });
      f.addEventListener('mouseleave', function () { t = setTimeout(function () { f.classList.add('min'); }, 2500); });
      finPet(f, function () { f.querySelector('.tt-guia__dice').textContent = '¡Listo! Tu avance quedó guardado.'; f.classList.remove('min'); clearTimeout(t); t = setTimeout(function () { f.classList.add('min'); }, 4000); });
      return;
    }
    var ava = el.querySelector('.tt-guia__ava'), q = el.querySelector('.tt-guia__quien'), p = el.querySelector('.tt-guia__dice');
    if (q) q.innerHTML = quien + (q.querySelector('.tt-guia__mom') ? q.querySelector('.tt-guia__mom').outerHTML : '');
    if (p) p.innerHTML = rt(dice);
    if (ava) { ava.className = 'tt-pet tt-pet--head'; ava.dataset.estado = estado; ava.innerHTML = m.svg + '<i class="tt-pet__sombra"></i>'; }
    finPet(el, function () {});
  }
  function finPet(cont, extra) {
    var orig = TT.complete, hecho = false;
    TT.complete = function () { var r = orig.apply(this, arguments); if (!hecho) { hecho = true; var pet = cont.querySelector('.tt-pet'); if (pet) { pet.dataset.prev = pet.dataset.estado; pet.dataset.estado = 'celebra'; var antes = pet.dataset.prev || ''; setTimeout(function () { pet.dataset.estado = antes; }, 2600); } extra(); } return r; };
  }
  function escuchaFin(cont, extra) {
    var orig = TT.complete, hecho = false;
    TT.complete = function () { var r = orig.apply(this, arguments); if (!hecho) { hecho = true; var svg = cont.querySelector('.tt-clara'); if (svg) { var antes = svg.dataset.pose; svg.dataset.pose = 'celebra'; setTimeout(function () { svg.dataset.pose = antes; }, 2600); } extra(); } return r; };
  }
  TT.plantillas = Object.keys(P); TT.motores = Object.keys(MOTORES);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', TT.montar); else TT.montar();
})();

/* Encajar: si un recurso no cabe en los 540 px del marco (por ejemplo, dentro del reproductor en una tablet),
   se reduce un poco todo el recurso en vez de cortarlo. No toca los recursos que ya caben. */
(function () {
  var MIN = 0.7, t = null, marcando = false;
  function encajar() {
    if (marcando) return; marcando = true;
    var h = document.documentElement, f = document.querySelector('.tt-frame');
    h.style.zoom = ''; h.classList.remove('tt-encajado'); if (f) { f.style.minHeight = ''; f.style.height = ''; }
    if (f && f.classList.contains('es-espejo')) { marcando = false; return; } /* el espejo ya ajusta su propio alto */
    /* alto visible: los navegadores nuevos ya entregan scrollHeight con el zoom aplicado; los antiguos no */
    function visible(z) {
      var alto0 = Math.max(h.scrollHeight, f ? f.scrollHeight : 0);
      if (z === 1) return alto0;
      var p = document.createElement('div'); p.style.cssText = 'position:absolute;top:0;left:0;width:1px;height:100px;visibility:hidden';
      document.body.appendChild(p); var r = p.getBoundingClientRect().height; p.remove();
      return Math.abs(r - 100 * z) < 2 ? Math.max(h.scrollHeight, f ? f.scrollHeight * z : 0) : alto0 * z;
    }
    var z = 1;
    for (var k = 0; k < 4; k++) {
      var alto = visible(z);
      if (alto <= 541) break;
      if (z === MIN) break;
      z = Math.max(MIN, z * 540 / alto);
      h.style.zoom = z; if (f) f.style.minHeight = Math.floor(540 / z) + 'px';
    }
    if (z < 1 && visible(z) > 541 && f) {
      /* aun reducido no cabe: se vuelve al marco de alto fijo, donde las zonas largas (transcripción, paneles) se desplazan por dentro */
      h.classList.add('tt-encajado'); f.style.minHeight = ''; f.style.height = Math.floor(540 / z) + 'px';
    }
    marcando = false;
  }
  function pronto() { clearTimeout(t); t = setTimeout(encajar, 120); }
  window.TT_ENCAJAR = encajar;
  window.addEventListener('load', pronto);
  window.addEventListener('resize', pronto);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(pronto);
  document.addEventListener('DOMContentLoaded', function () {
    pronto();
    try { new MutationObserver(function () { if (!marcando) pronto(); }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'open'] }); } catch (e) {}
  });
})();
