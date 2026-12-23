/* Memoria de cálculo imprimible: áreas y totales, resumen del proyecto, transformadores y generador agrupado. */
(function () {
  'use strict';
  const h = C.h, fmt = C.fmt;

  const tabla = (cab, filas) => h('div', { class: 'tablewrap' }, h('table', { class: 'grid res' },
    h('thead', null, h('tr', null, cab.map(x => h('th', { class: 'calc' }, x)))), h('tbody', null, filas)));
  const fila = (textos, numeros, cls) => h('tr', { class: cls || null }, textos.map(t => h('td', null, t)), numeros.map(n => h('td', { class: 'r' }, n)));
  const tam = tr => tr && tr.n ? (tr.n > 1 ? tr.n + ' × ' : '') + fmt(tr.size, 1) + ' kVA' : '—';
  const prot = x => !x ? '—' : (x.brk === null ? 'excede tabla' : x.brk + ' A · ' + x.polos + 'P');
  const nombreTipo = (P, id) => (P.ocupaciones.find(o => o.id === id) || P.ocupaciones[0]).n;

  function render() {
    const root = document.getElementById('view');
    root.textContent = '';
    const S = Store.state, P = S.params;
    const R = NEC.resumenProyecto(S.sectores, P), T = R.tot;

    root.appendChild(h('div', { class: 'toolbar no-print' }, h('button', { class: 'btn primary', onclick: () => window.print() }, 'Imprimir / PDF')));
    root.appendChild(h('h2', null, 'Memoria de cálculo de cargas eléctricas'));
    root.appendChild(h('p', null, [
      ['Proyecto', S.proyecto.nombre], ['Ubicación', S.proyecto.ubicacion], ['Fecha', S.proyecto.fecha], ['Elaboró', S.proyecto.responsable],
      ['Norma', P.etiqueta], ['Sistema principal', NEC.nombreSistema(P.vUnit, P.fases)]
    ].filter(x => x[1]).map(x => h('span', { class: 'dato' }, h('b', null, x[0] + ': '), x[1]))));

    espacios(root, S, P);
    proyecto(root, R, T, P);
    transformadores(root, R, P);
    generador(root, S, P);
  }

  /* ---------- 1. Áreas × VA/m² = carga instalada, con su protección ---------- */
  function espacios(root, S, P) {
    root.appendChild(h('h3', { class: 'sp' }, '1. Áreas y cargas por espacio'));
    const filas = [];
    let areaT = 0, ciT = 0;
    S.sectores.forEach(sec => {
      if (sec.modo === 'resumen') {
        const sv = NEC.resumenServicios(sec, P);
        ciT += sv.ci;
        filas.push(fila([sec.nombre + ' (capturado como resumen)', '', ''], ['', '', fmt(sv.ci, 2), '', '', ''], 'tot'));
        return;
      }
      const lista = (sec.servicios || []).filter(r => r.incl !== false).map(r => ({ r, c: NEC.calcServicio(r, P) })).filter(x => x.c.ci > 0);
      if (!lista.length) return;
      let area = 0, ci = 0;
      filas.push(h('tr', { class: 'grupo' }, h('td', { colspan: 9 }, sec.nombre)));
      lista.forEach(({ r, c }) => {
        area += c.area; ci += c.ci / 1000;
        filas.push(fila([r.nombre || '—', nombreTipo(P, r.tipo), c.v + ' V · ' + c.f + 'F'],
          [fmt(c.area, 2), c.ae ? fmt(c.ci / c.ae, 1) : '', fmt(c.ci / 1000, 2), fmt(c.iInst, 1), fmt(c.iProt, 1),
            c.brk === null ? 'excede tabla' : c.brk + ' A · ' + (c.f === 3 ? '3P' : '2P') + (c.corto ? ' (la carga pide ' + (c.brkCalc === null ? 'más' : c.brkCalc + ' A') + ')' : '')]));
      });
      areaT += area; ciT += ci;
      filas.push(fila(['Total ' + sec.nombre, '', ''], [fmt(area, 2), '', fmt(ci, 2), '', '', ''], 'tot'));
    });
    filas.push(fila(['TOTAL DEL PROYECTO', '', ''], [fmt(areaT, 2), '', fmt(ciT, 2), '', '', ''], 'tot'));
    root.appendChild(tabla(['Espacio', 'Tipo de espacio', 'Tensión', 'Área [m²]', 'VA/m²', 'C. instalada [kVA]', 'I inst. [A]', 'I prot. [A]', 'Interruptor'], filas));
  }

  /* ---------- 2. Relación de cargas del proyecto ---------- */
  function proyecto(root, R, T, P) {
    root.appendChild(h('h3', { class: 'sp' }, '2. Relación de cargas del proyecto'));
    const f = (n, ci, fd, cd, cls) => fila([n], [fmt(ci, 2), fd, fmt(cd, 2)], cls);
    root.appendChild(tabla(['Tipo de carga', 'C.I. [kVA]', 'F.D.', 'C.D. [kVA]'], [
      f('Alumbrado y contactos', T.ciLC, C.pct(T.fdLC), T.cdLC),
      f('A/A (HVAC)', T.ciAC, C.pct(T.fdAC), T.cdAC),
      f('TOTAL', T.ci, C.pct(T.fd), T.cd, 'tot'),
      f('DEMANDA FINAL (uso ' + fmt(P.fUsoProy, 2) + ' × diversidad ' + fmt(P.fCoinc, 2) + ')', T.ci, C.pct(T.ci ? T.cdCoinc / T.ci : 0), T.cdCoinc, 'tot')]));
  }

  /* ---------- 3. Transformadores ---------- */
  function transformadores(root, R, P) {
    root.appendChild(h('h3', { class: 'sp' }, '3. Transformadores'));
    const f = (n, rel, cd, tr, pri, sec) => fila([n, rel], [fmt(cd, 2), tam(tr), pri, sec]);
    const filas = [R.hay480
      ? f('Principal', (P.kvPrim ? fmt(P.kvPrim, 1) + ' kV' : 'Media tensión') + ' – 480Y/277 V', R.tot.cdCoinc, R.trafo, 'En media tensión', prot(R.principal))
      : f('Principal', NEC.nombreSistema(P.vUnit, P.fases), R.tot.cdCoinc, R.trafo, 'En media tensión', '—')];
    R.secos.forEach(t => filas.push(f('Seco · ' + t.grupo, '480 V – ' + t.sis.n, t.cdF, t.tr, prot(t.pri), prot(t.sec2))));
    root.appendChild(tabla(['Transformador', 'Relación', 'Demanda [kVA]', 'Tamaño', 'Protección primaria', 'Protección secundaria'], filas));
  }

  /* ---------- 4. Generador agrupado por uso, sumando todos los niveles ---------- */
  function generador(root, S, P) {
    const cfg = S.generador, G = NEC.generador(NEC.cargasGenerador(S.sectores, P), cfg, P);
    const grupos = new Map();
    const sumar = (nombre, n, area, ci, cd) => {
      const g = grupos.get(nombre) || { n: 0, area: 0, ci: 0, cd: 0 };
      g.n += n; g.area += area; g.ci += ci; g.cd += cd;
      grupos.set(nombre, g);
    };
    // Cada tipo de carga elegido en un nivel reparte su demanda entre los usos que la componen
    S.sectores.forEach(sec => {
      const elegidas = new Map(G.lines.filter(l => l.id.indexOf(sec.id + '|') === 0).map(l => [l.id.slice(sec.id.length + 1), l]));
      if (!elegidas.size) return;
      const repartir = (prefijo, nombre, rows, elevadores) => {
        const sv = NEC.resumenServicios(Object.assign({}, sec, { servicios: rows, elevadores }), P);
        let ci = 0, cd = 0;
        (sv.cats || []).forEach(c => {
          const l = elegidas.get(prefijo + c.k);
          if (!l || !(c.ci > 0) || !(l.ci > 0)) return;
          const parte = c.ci / l.ci;
          ci += c.ci; cd += l.cd * parte;
        });
        if (ci > 0) sumar(nombre, rows.length, rows.reduce((a, r) => a + (Number(r.area) || 0), 0), ci, cd);
      };
      const rows = sec.modo === 'resumen' ? [] : (sec.servicios || []).filter(r => r.incl !== false);
      const comunes = rows.filter(r => NEC.AREAS_COMUNES.includes(r.tipo)), locales = rows.filter(r => !NEC.AREAS_COMUNES.includes(r.tipo));
      new Set(comunes.map(r => r.tipo)).forEach(t => repartir('sv-', nombreTipo(P, t), comunes.filter(r => r.tipo === t), []));
      repartir('sv-', 'Elevadores', [], sec.elevadores);
      new Set(locales.map(r => r.tipo)).forEach(t => repartir('loc-', 'Locales · ' + nombreTipo(P, t), locales.filter(r => r.tipo === t), []));
    });
    G.lines.filter(l => l.ref === 'manual').forEach(l => sumar(l.nombre, 0, 0, l.ci, l.cd));
    // Lo que no se pudo repartir por uso (niveles capturados como resumen)
    const suma = [...grupos.values()].reduce((a, g) => a + g.cd, 0);
    if (G.cd - suma > 0.005) sumar('Otras cargas (niveles en resumen)', 0, 0, G.cd - suma, G.cd - suma);

    root.appendChild(h('h3', { class: 'sp' }, '4. Resumen del generador'));
    const filas = [...grupos].map(([n, g]) => fila([n], [g.n || '', g.area ? fmt(g.area, 2) : '', fmt(g.ci, 2), fmt(g.cd, 2)]));
    const S2 = k => [...grupos.values()].reduce((a, g) => a + g[k], 0);
    filas.push(fila(['TOTAL A RESPALDAR'], [S2('n') || '', fmt(S2('area'), 2), fmt(G.ci, 2), fmt(G.cd, 2)], 'tot'));
    if (G.margen) filas.push(fila(['Con reserva de ' + fmt(G.margen, 0) + ' %'], ['', '', '', fmt(G.cdReq, 2)], 'tot'));
    root.appendChild(tabla(['Áreas comunes y usos', 'Cantidad', 'Área [m²]', 'C.I. [kVA]', 'C.D. [kVA]'], filas));
    const g = G.gen;
    root.appendChild(h('p', null,
      h('span', { class: 'dato' }, h('b', null, 'Mínimo requerido (FP ' + fmt(G.fp, 2) + '): '), fmt(G.kvaMin, 1) + ' kVA'),
      h('span', { class: 'dato' }, h('b', null, 'Generador: '), g.n ? (g.n > 1 ? g.n + ' × ' : '') + fmt(g.size, 0) + ' kVA' : '—'),
      h('span', { class: 'dato' }, h('b', null, 'Carga del generador: '), g.total ? C.pct(G.uso) : '—')));
  }

  C.init('memoria.html', render);
})();
