/* ===== El búho de Arukay: compañero del curso, uno por línea =====
   Personaje vectorial con piezas separadas para animarlas (cuerpo, alas, ojos, pupilas, accesorio).
   Máquina de estados como la de Gentle Dot: el contenedor .tt-pet lleva data-estado =
   "" (reposo) | senala | piensa | saluda | celebra. Lo único que cambia por línea es el accesorio. */
(function () {
  var AZ = '#3d84d9', AZ2 = '#2a63b8', AZ3 = '#1f4f99', CARA = '#eef5fe', NAR = '#f7a35c', NAR2 = '#e07f2e', TINTA = '#0f1e3d';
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
    script: '<g class="b-acc b-acc--flota"><path d="M24 74c-11 0-9 15-9 22 0 8-6 10-10 10 4 0 10 2 10 10 0 7-2 22 9 22" fill="none" stroke="#7cc8f0" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path d="M176 74c11 0 9 15 9 22 0 8 6 10 10 10-4 0-10 2-10 10 0 7 2 22-9 22" fill="none" stroke="#7cc8f0" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></g>',
    /* Bloques + Robótica: dos bloques que encajan */
    bloques: '<g class="b-acc b-acc--mano"><rect x="146" y="152" width="34" height="22" rx="5" fill="#8cc084"/><rect x="152" y="130" width="34" height="22" rx="5" fill="' + NAR + '"/><circle cx="169" cy="129" r="5" fill="' + NAR + '"/>' +
      '<rect x="146" y="152" width="34" height="22" rx="5" fill="none" stroke="#5b9450" stroke-width="2.5"/><rect x="152" y="130" width="34" height="22" rx="5" fill="none" stroke="' + NAR2 + '" stroke-width="2.5"/><path d="M158 136h10" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".7"/></g>',
    /* Iconográfico: un crayón */
    iconografico: '<g class="b-acc b-acc--mano" transform="rotate(-28 168 150)"><rect x="158" y="128" width="18" height="50" rx="4" fill="#f5ce3e"/><path d="M158 128l9-20 9 20z" fill="#e8b52a"/><path d="M164 114l3-6 3 6z" fill="#ee3b3b"/>' +
      '<rect x="158" y="160" width="18" height="10" fill="' + AZ2 + '"/><rect x="161" y="132" width="4" height="22" rx="2" fill="#fff" opacity=".55"/></g>',
    /* Diseño: un lápiz y un cubo 3D */
    diseno: '<g class="b-acc b-acc--flota"><path d="M168 38l16 9v18l-16 9-16-9V47z" fill="#b89af0"/><path d="M168 56l16-9v18l-16 9z" fill="#8a63d2"/><path d="M152 47l16 9v18l-16-9z" fill="#9f7ee3"/><path d="M152 47l16-9 16 9-16 9z" fill="#d4c2f8"/></g>' +
      '<g class="b-acc b-acc--mano" transform="rotate(-35 168 150)"><rect x="162" y="124" width="14" height="48" rx="3" fill="#ee3b3b"/><path d="M162 172l7 14 7-14z" fill="#f3d2a2"/><path d="M167 182l2 4 2-4z" fill="' + TINTA + '"/><rect x="162" y="124" width="14" height="8" rx="2" fill="#f7a35c"/></g>',
    /* Ofimática: una moneda y una mini gráfica */
    ofimatica: '<g class="b-acc b-acc--mano"><circle cx="168" cy="150" r="17" fill="#f5ce3e"/><circle cx="168" cy="150" r="12" fill="none" stroke="#e8b52a" stroke-width="3"/><path d="M172 143c-2-2-8-2-8 2s8 2 8 6-6 4-9 2M168 139v22" fill="none" stroke="#a87a10" stroke-width="2.5" stroke-linecap="round"/></g>' +
      '<g class="b-acc b-acc--flota"><rect x="160" y="52" width="7" height="16" rx="2" fill="#8cc084"/><rect x="170" y="42" width="7" height="26" rx="2" fill="#1aa3db"/><rect x="180" y="32" width="7" height="36" rx="2" fill="' + NAR + '"/></g>'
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
      '<g class="b-extra b-extra--celebra"><path d="M30 30l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill="#f5ce3e"/><path d="M170 20l2.5 6 6 2.5-6 2.5-2.5 6-2.5-6-6-2.5 6-2.5z" fill="#7cc8f0"/><path d="M180 90l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#ee3b3b"/></g>' +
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
      '<path d="M86 154l7 6 7-6 7 6 7-6M80 170l7 6 7-6 7 6 7-6 7 6 7-6" fill="none" stroke="#7cc8f0" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" opacity=".55"/>' +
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
      '<g class="b-extra b-extra--celebra"><path d="M172 22l2.5 6 6 2.5-6 2.5-2.5 6-2.5-6-6-2.5 6-2.5z" fill="#7cc8f0"/><path d="M30 34l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#f5ce3e"/></g>' +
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
