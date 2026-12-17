// RadQuiz — qué caso viene después en el Scroll infinito. Sin pantalla ni red: se prueba en Node.
//
// La página (app/scroll.js) le da el catálogo de los casos que entran (los temas ya cargados, con los filtros
// puestos) y lo respondido en este aparato (app/avance.js); esto elige el siguiente. Reglas, por orden:
//  1. Un caso fallado en esta sesión vuelve 6 a 10 casos después, una vez (recuperar poco después de equivocarse).
//  2. De cada 4 casos, uno es de repaso cuando hay alguno vencido: un caso respondido antes cuyo plazo pasó. El plazo
//     crece con los aciertos seguidos (k): fallado, 1 día; después 3, 7, 21 y 60 días. Es repaso espaciado con
//     preguntas (Tung y Matalon, JACR 2023, doi:10.1016/j.jacr.2023.04.026; Morin y cols., Pediatr Radiol 2019,
//     doi:10.1007/s00247-019-04415-3).
//  3. Si no, uno nuevo. Sin nuevos ni vencidos, el repaso se adelanta (el respondido hace más tiempo): por eso no se
//     acaba nunca.
//  4. Intercalar: nunca dos seguidos del mismo tema y no tres del mismo segmento, si hay de dónde elegir (en
//     radiografías de tórax, intercalar los patrones dio 57 % de aciertos frente a 43 % agrupados: Rozenshtein y
//     cols., JACR 2016, doi:10.1016/j.jacr.2016.03.031).
//  5. Que un caso no adelante otro: no sale un caso que comparte figura con uno de los últimos 40, ni uno con la
//     misma respuesta que uno respondido en los últimos 15 (la misma regla del tablero, app/tablero.js).
//  6. Dificultad: se empieza en el nivel 2 y, cada 5 respuestas, sube si se acertaron 4 o 5 y baja si 2 o menos. Los
//     casos del nivel buscado pesan más, sin excluir los demás. El residente no ve el nivel.
//  7. Contraste: al fallar con alternativas, si la opción elegida es la respuesta de otro caso, ese caso sale 3 a 5
//     tarjetas después (antes que el fallado vuelva), para comparar justo lo que se confundió. Intercalar enseña porque
//     contrasta categorías parecidas (Birnbaum y cols., Mem Cognit 2013, doi:10.3758/s13421-012-0272-7), y comparar
//     casos ayudó a aprender a leer radiografías de tórax (Kok y cols., Acad Radiol 2015, doi:10.1016/j.acra.2015.04.012).
//  8. Áreas flojas: entre los casos nuevos (y los repasos), pesan más los de las áreas (segmento/área) donde se acierta
//     menos, con lo respondido en este aparato; las áreas sin nada respondido reciben un empujón, para cubrir el temario.
// El único fin es aprender (decisión del autor, 2026-12-16): nada pesa por gustar, por el corazón ni por el tiempo en
// pantalla.
// Las reglas 4 y 5 ceden (primero el segmento, después el tema, al final las figuras) antes que dejar la pantalla
// vacía: con un filtro de un solo tema no hay con qué intercalar.

export const DIA = 864e5;
export const INTERVALOS = [1, 3, 7, 21, 60];   // días hasta el repaso, según los aciertos seguidos (0 = fallado)
export const CADA_CORTE = 15;                  // un corte (resumen y pausa) cada 15 casos
const NUEVOS_POR_REPASO = 3;
const VUELVE = [6, 10];                        // el fallado vuelve entre 6 y 10 casos después
const VENTANA_NIVEL = 5;
const LEJOS_FIGURA = 40;
const LEJOS_RESPUESTA = 15;
const PESO_NIVEL = [1, 0.45, 0.18, 0.08];      // por distancia al nivel buscado
const MAX_SALTOS = 2;                          // un caso saltado dos veces no vuelve en la sesión
const VUELVE_SALTADO = 12;                     // ni antes de 12 casos
const GUARDAR_HISTORIAL = 300;
const CONTRASTE = [3, 5];                      // el caso de la opción elegida sale entre 3 y 5 casos después
const VENCE_CONTRASTE = 8;                     // si las reglas no lo dejan salir en 8 casos, ya no es contraste
// Respuestas que no son una entidad: no traen contraste.
const GENERICA = /^(todas|ninguna|ambas|ninguno)\b|\b(las|los) anteriores\b|^(a|b|c|d|e) y (a|b|c|d|e)$/;
// Respuestas que solo se entienden dentro de su tema (el grado, el tipo o el estadio de una clasificación): contraste
// solo con un caso del mismo tema.
const DEL_TEMA = /^(grado|tipo|estadio|clase|nivel|categoria|patron|fase|zona|bi rads|li rads|ti rads|pi rads|o rads)\b|^.{0,3}$/;
// Áreas flojas: lo respondido en un área se suaviza con 5 respuestas imaginarias al 70 %, así que una o dos respuestas
// mueven poco. El peso va de 0,4 (un área dominada) a 2,5 (una floja), por la parte de fallos frente a ese 30 %.
const PREVIO_N = 5;
const PREVIO_BIEN = 3.5;
const PESO_AREA = [0.4, 2.5];
const EXPLORAR = 0.5;                          // empujón a un área sin respuestas: × 1,5, que baja con cada una

export const normalTexto = (texto) => String(texto ?? "").toLowerCase().normalize("NFD")
  .replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9ñ]+/g, " ").trim();

// Una entrada del catálogo, de un caso de un tema cargado.
// areas: las parejas «segmento/área» (o «segmento») del caso, la principal primero (parejasDe, app/cuestionario.js).
export function entradaDe(ruta, paquete, caso, { segmento, nivel, areas } = {}) {
  const imagenes = caso.imagenes || [];
  return {
    clave: `${ruta}:${caso.id}`,
    ruta,
    id: caso.id,
    segmento: segmento || paquete.segmento,
    areas: areas?.length ? areas : [segmento || paquete.segmento],
    nivel: nivel || 2,
    conImagen: imagenes.some((r) => r.mostrar_en === "pregunta"),
    figuras: imagenes.map((r) => `${paquete.id}/${r.ref}`),
    respuesta: normalTexto((caso.opciones || [])[caso.correcta]),
    verificado: Boolean(caso.revisor),
  };
}

// Cuándo le toca el repaso a un caso respondido: { estado: "bien"|"mal"|null, t, k } → milisegundos, o null.
export function vence(info) {
  if (!info?.estado) return null;
  const k = info.estado === "mal" ? 0 : Math.max(1, info.k || 1);
  return (info.t || 0) + INTERVALOS[Math.min(k, INTERVALOS.length - 1)] * DIA;
}

// ------------------------------------------------------------------ la sesión
// historial: lo que se mostró, en orden: { c: clave, r: null|"bien"|"mal"|"saltado", tipo }. Las posiciones son
// absolutas (base + índice): al guardar se conservan los últimos 300 y base sube.
// contraste: clave → { en: posición desde la que sale, de: clave del caso fallado }; contrastado: los que ya salieron
// como contraste (una vez por sesión). Las sesiones guardadas antes no los tienen: se crean al usarlos.
export function nuevaSesion(ahora = Date.now()) {
  return {
    base: 0, historial: [], volver: {}, volvio: {}, saltos: {}, contraste: {}, contrastado: {}, objetivo: 2, ventana: [],
    desdeRepaso: 0, inicio: ahora, t: ahora,
  };
}

export const posicionSiguiente = (s) => s.base + s.historial.length;
export const entradaEn = (s, pos) => s.historial[pos - s.base] || null;

export function agregar(sesion, clave, tipo) {
  const pos = posicionSiguiente(sesion);
  const h = { c: clave, r: null, tipo };
  const pendiente = sesion.contraste?.[clave];
  if (pendiente) {
    if (tipo === "contraste") {
      h.de = pendiente.de;
      (sesion.contrastado ||= {})[clave] = true;
    }
    delete sesion.contraste[clave];
  }
  sesion.historial.push(h);
  if (tipo === "vuelve") {
    delete sesion.volver[clave];
    sesion.volvio[clave] = true;
  }
  if (tipo === "repaso") sesion.desdeRepaso = 0;
  else if (tipo === "nuevo") sesion.desdeRepaso += 1;
  sesion.t = Date.now();
  return pos;
}

// Deshace el último agregado, una tarjeta planeada que todavía no se vio: al cambiar los filtros se vuelve a planear.
export function quitarUltimo(sesion) {
  const h = sesion.historial.pop();
  if (!h) return null;
  if (h.tipo === "vuelve") {
    sesion.volver[h.c] = posicionSiguiente(sesion);
    delete sesion.volvio[h.c];
  }
  if (h.tipo === "contraste") {
    (sesion.contraste ||= {})[h.c] = { en: posicionSiguiente(sesion), de: h.de };
    if (sesion.contrastado) delete sesion.contrastado[h.c];
  }
  if (h.tipo === "nuevo") sesion.desdeRepaso = Math.max(0, sesion.desdeRepaso - 1);
  return h;
}

// Fallar eligiendo la respuesta de otro caso: ese caso queda para salir 3 a 5 tarjetas después de la del fallo (pos),
// para comparar. Devuelve la entrada elegida o null. Solo con alternativas: sin ellas no se sabe qué se confundió.
export function programarContraste(sesion, catalogo, clave, pos, elegida, { azar = Math.random } = {}) {
  const origen = catalogo.get(clave);
  const respuesta = normalTexto(elegida);
  if (!origen || !respuesta || respuesta === origen.respuesta || GENERICA.test(respuesta)) return null;
  const ultimaVez = new Map();
  sesion.historial.forEach((h, i) => ultimaVez.set(h.c, sesion.base + i));
  const soloDelTema = DEL_TEMA.test(respuesta);
  const candidatos = [];
  for (const e of catalogo.values()) {
    if (e.respuesta !== respuesta || e.clave === clave) continue;
    if (soloDelTema && e.ruta !== origen.ruta) continue;
    if (e.figuras.some((f) => origen.figuras.includes(f))) continue;   // la misma figura: no sería otro caso
    if (sesion.volver[e.clave] !== undefined || sesion.contraste?.[e.clave] || sesion.contrastado?.[e.clave]) continue;
    // Visto hace poco, o ya planeado detrás del fallado: no hace falta traerlo.
    if (ultimaVez.has(e.clave) && ultimaVez.get(e.clave) >= pos - LEJOS_RESPUESTA) continue;
    candidatos.push(e);
  }
  if (!candidatos.length) return null;
  // El del mismo tema primero: habla el mismo idioma (la misma técnica, la misma clasificación). Entre ellos, por nivel.
  const mismo = candidatos.filter((e) => e.ruta === origen.ruta);
  const lista = mismo.length ? mismo : candidatos;
  const elegido = elegirPonderado(lista, (e) => PESO_NIVEL[Math.min(3, Math.abs((e.nivel || 2) - sesion.objetivo))], azar);
  (sesion.contraste ||= {})[elegido.clave] = {
    en: pos + CONTRASTE[0] + Math.floor(azar() * (CONTRASTE[1] - CONTRASTE[0] + 1)),
    de: clave,
  };
  return elegido;
}

// ------------------------------------------------------------------ áreas flojas
// Lo respondido en este aparato, por área: Map «segmento/área» → { bien, n }, con n = casos respondidos y bien = los
// que nunca se fallaron. No basta la última respuesta: un caso fallado vuelve hasta acertarlo, y acertarlo de memoria
// no dice que el área se domine (lo que importa es cómo irá el próximo caso nuevo). Con «k» (aciertos seguidos) y «n»
// (veces respondido) de app/avance.js, k < n es que se falló alguna vez; sin ellos, vale la última respuesta.
export function rendimientoPorArea(catalogo, info) {
  const porArea = new Map();
  for (const e of catalogo.values()) {
    const i = info(e) || {};
    if (!i.estado) continue;
    const bien = Number.isInteger(i.k) && Number.isInteger(i.n) ? i.k >= i.n : i.estado === "bien";
    for (const a of e.areas || [e.segmento]) {
      if (!porArea.has(a)) porArea.set(a, { bien: 0, n: 0 });
      const r = porArea.get(a);
      r.n += 1;
      if (bien) r.bien += 1;
    }
  }
  return porArea;
}

// La parte de aciertos de un área, suavizada: con pocas respuestas se queda cerca del 70 %.
export const aciertoEstimado = (r) => ((r?.bien || 0) + PREVIO_BIEN) / ((r?.n || 0) + PREVIO_N);

export function pesoDeArea(porArea, area) {
  const r = porArea.get(area);
  const flojo = (1 - aciertoEstimado(r)) / (1 - PREVIO_BIEN / PREVIO_N);
  const peso = Math.min(PESO_AREA[1], Math.max(PESO_AREA[0], flojo));
  return peso * (1 + EXPLORAR / (1 + (r?.n || 0)));
}

// Un caso de varias áreas pesa como la más floja.
const pesoDeEntrada = (porArea, e) => Math.max(...(e.areas || [e.segmento]).map((a) => pesoDeArea(porArea, a)));

// Las áreas en que más se falla, para decirlo en la pausa: con al menos «minimo» casos respondidos (con 3, una sola
// falla de más ya nombraba un área) y menos del 60 % estimado sin fallar.
export function areasFlojas(porArea, { minimo = 5, cuantas = 2 } = {}) {
  return [...porArea.entries()]
    .filter(([, r]) => r.n >= minimo && aciertoEstimado(r) < 0.6)
    .sort((a, b) => aciertoEstimado(a[1]) - aciertoEstimado(b[1]))
    .slice(0, cuantas)
    .map(([area, r]) => ({ area, bien: r.bien, n: r.n }));
}

// El resultado de la tarjeta en «pos»: "bien", "mal" o "saltado" (pasó sin responder).
export function anotarResultado(sesion, pos, r, azar = Math.random) {
  const h = entradaEn(sesion, pos);
  if (!h || h.r === r) return;
  const antes = h.r;
  if (antes === "bien" || antes === "mal") return;   // una respuesta no se cambia
  if (antes === "saltado") sesion.saltos[h.c] = Math.max(0, (sesion.saltos[h.c] || 1) - 1);
  h.r = r;
  sesion.t = Date.now();
  if (r === "saltado") {
    sesion.saltos[h.c] = (sesion.saltos[h.c] || 0) + 1;
    return;
  }
  if (r === "mal" && !sesion.volvio[h.c] && h.tipo !== "vuelve") {
    sesion.volver[h.c] = pos + VUELVE[0] + Math.floor(azar() * (VUELVE[1] - VUELVE[0] + 1));
  }
  sesion.ventana.push(r === "bien");
  if (sesion.ventana.length >= VENTANA_NIVEL) {
    const bien = sesion.ventana.filter(Boolean).length;
    if (bien >= 4) sesion.objetivo = Math.min(4, sesion.objetivo + 1);
    else if (bien <= 2) sesion.objetivo = Math.max(1, sesion.objetivo - 1);
    sesion.ventana = [];
  }
}

// Lo que se guarda: la sesión con los últimos 300 del historial.
export function paraGuardar(sesion) {
  const sobran = Math.max(0, sesion.historial.length - GUARDAR_HISTORIAL);
  if (!sobran) return sesion;
  return { ...sesion, base: sesion.base + sobran, historial: sesion.historial.slice(sobran) };
}

export function sesionValida(s) {
  return Boolean(s && typeof s === "object" && Array.isArray(s.historial) && Number.isInteger(s.base)
    && s.volver && s.saltos && s.volvio && Array.isArray(s.ventana) && [1, 2, 3, 4].includes(s.objetivo));
}

// Cuántos respondió, acertó, falló y saltó entre dos posiciones (para el corte y el contador).
export function tramo(sesion, desde = sesion.base, hasta = posicionSiguiente(sesion)) {
  const r = { vistos: 0, respondidos: 0, bien: 0, mal: 0, saltados: 0, falladas: [] };
  for (let pos = Math.max(desde, sesion.base); pos < hasta; pos++) {
    const h = entradaEn(sesion, pos);
    if (!h) continue;
    r.vistos += 1;
    if (h.r === "bien" || h.r === "mal") r.respondidos += 1;
    if (h.r === "bien") r.bien += 1;
    if (h.r === "mal") { r.mal += 1; r.falladas.push(h.c); }
    if (h.r === "saltado") r.saltados += 1;
  }
  return r;
}

// ------------------------------------------------------------------ el siguiente
function elegirPonderado(lista, peso, azar) {
  const pesos = lista.map(peso);
  const total = pesos.reduce((a, b) => a + b, 0);
  if (!(total > 0)) return lista[0];
  let x = azar() * total;
  for (let i = 0; i < lista.length; i++) {
    x -= pesos[i];
    if (x < 0) return lista[i];
  }
  return lista[lista.length - 1];
}

// catalogo: Map clave → entrada (entradaDe). info(entrada) → { estado, t, k } de app/avance.js.
// Devuelve { entrada, tipo } o null si no hay ningún caso.
export function siguiente(catalogo, sesion, info, { ahora = Date.now(), azar = Math.random } = {}) {
  if (!catalogo.size) return null;
  const pos = posicionSiguiente(sesion);
  const ultimaVez = new Map();
  sesion.historial.forEach((h, i) => ultimaVez.set(h.c, sesion.base + i));

  // Lo que no puede salir cerca: figuras de los últimos 40 y respuestas de los respondidos en los últimos 15.
  const figuras = new Map();     // figura → claves que la mostraron
  const respuestas = new Map();  // respuesta → claves
  for (let p = Math.max(sesion.base, pos - LEJOS_FIGURA); p < pos; p++) {
    const h = entradaEn(sesion, p);
    const e = h && catalogo.get(h.c);
    if (!e) continue;
    for (const f of e.figuras) {
      if (!figuras.has(f)) figuras.set(f, new Set());
      figuras.get(f).add(e.clave);
    }
    if (p >= pos - LEJOS_RESPUESTA && (h.r === "bien" || h.r === "mal") && e.respuesta) {
      if (!respuestas.has(e.respuesta)) respuestas.set(e.respuesta, new Set());
      respuestas.get(e.respuesta).add(e.clave);
    }
  }
  const ajeno = (conjunto, clave) => conjunto && [...conjunto].some((c) => c !== clave);
  const adelanta = (e) => e.figuras.some((f) => ajeno(figuras.get(f), e.clave)) || ajeno(respuestas.get(e.respuesta), e.clave);

  const anterior = pos > sesion.base ? catalogo.get(entradaEn(sesion, pos - 1)?.c) : null;
  const previo = pos - 1 > sesion.base ? catalogo.get(entradaEn(sesion, pos - 2)?.c) : null;
  const segmentoRepetido = anterior && previo && anterior.segmento === previo.segmento ? anterior.segmento : null;

  const vuelven = [], contrastes = [], nuevos = [], repasos = [], adelantados = [], reciclables = [];
  const reciclar = Math.min(20, Math.floor(catalogo.size / 2));
  for (const e of catalogo.values()) {
    const objetivoVuelta = sesion.volver[e.clave];
    if (objetivoVuelta !== undefined) {
      if (pos >= objetivoVuelta) vuelven.push({ e, orden: objetivoVuelta });
      continue;
    }
    // Un contraste pendiente queda reservado hasta su turno; si las reglas no lo dejaron salir a tiempo, vuelve a ser
    // un caso como los demás.
    const contraste = sesion.contraste?.[e.clave];
    if (contraste && pos <= contraste.en + VENCE_CONTRASTE) {
      if (pos >= contraste.en) contrastes.push({ e, orden: contraste.en });
      continue;
    }
    const visto = ultimaVez.get(e.clave);
    if (visto !== undefined) {
      const h = entradaEn(sesion, visto);
      const saltado = h.r === "saltado" && (sesion.saltos[e.clave] || 0) < MAX_SALTOS && pos - visto >= VUELVE_SALTADO;
      if (!saltado) {
        if (pos - visto >= reciclar) reciclables.push({ e, orden: visto });
        continue;
      }
    }
    const i = info(e) || {};
    if (!i.estado) {
      nuevos.push({ e, orden: 0 });
    } else {
      const v = vence(i);
      if (v <= ahora) repasos.push({ e, orden: v });
      else adelantados.push({ e, orden: i.t || 0 });
    }
  }

  // Los grupos, por prioridad. El repaso va antes de los nuevos cuando le toca, y después como reserva.
  // principales: los que tocan ahora; de reserva, los que salen solo si los principales no pueden.
  const principales = [];
  const reserva = [];
  if (vuelven.length) principales.push([vuelven, "vuelve"]);
  if (contrastes.length) principales.push([contrastes, "contraste"]);
  const tocaRepaso = repasos.length && (sesion.desdeRepaso >= NUEVOS_POR_REPASO || !nuevos.length);
  if (tocaRepaso) principales.push([repasos, "repaso"]);
  if (nuevos.length) principales.push([nuevos, "nuevo"]);
  if (repasos.length && !tocaRepaso) reserva.push([repasos, "repaso"]);
  if (adelantados.length) reserva.push([adelantados, "adelantado"]);
  if (reciclables.length) reserva.push([reciclables, "otra vuelta"]);
  if (!principales.length && !reserva.length) return null;

  // Las reglas, de la más fuerte a la más débil. Se busca primero en todos los grupos principales un caso que cumpla
  // todo: un fallado que «vuelve» espera un caso más antes que salir pegado a otro de su tema o de su segmento. Después
  // cede el segmento; luego se mira la reserva; y solo al final ceden el tema y las figuras.
  const noAdelanta = ({ e }) => !adelanta(e);
  const otroTema = ({ e }) => !anterior || e.ruta !== anterior.ruta;
  const otroSegmento = ({ e }) => !segmentoRepetido || e.segmento !== segmentoRepetido;
  const todos = [...principales, ...reserva];
  const pasos = [
    [principales, [noAdelanta, otroTema, otroSegmento]],
    [principales, [noAdelanta, otroTema]],
    [reserva, [noAdelanta, otroTema, otroSegmento]],
    [reserva, [noAdelanta, otroTema]],
    [todos, [noAdelanta]],
    [todos, []],
  ];
  let lista = null, tipo = null;
  buscar: for (const [grupos, reglas] of pasos) {
    for (const [grupo, nombre] of grupos) {
      const filtrada = grupo.filter((x) => reglas.every((regla) => regla(x)));
      if (filtrada.length) { lista = filtrada; tipo = nombre; break buscar; }
    }
  }

  // El peso de cada caso: su nivel frente al buscado y lo floja que está su área (regla 8).
  const porArea = tipo === "vuelve" || tipo === "contraste" ? null : rendimientoPorArea(catalogo, info);
  const pesoArea = new Map();
  const deArea = (e) => {
    if (!pesoArea.has(e.clave)) pesoArea.set(e.clave, pesoDeEntrada(porArea, e));
    return pesoArea.get(e.clave);
  };
  const peso = ({ e }) => PESO_NIVEL[Math.min(3, Math.abs((e.nivel || 2) - sesion.objetivo))] * deArea(e);
  let elegida;
  if (tipo === "vuelve" || tipo === "contraste") {
    elegida = lista.reduce((a, b) => (b.orden < a.orden ? b : a));
  } else if (tipo === "nuevo") {
    // Primero el tema (más casos, más peso, pero con raíz cuadrada: un tema de 500 no tapa a los de 30; y más si sus
    // casos son de áreas flojas), después el caso, por su nivel y su área.
    const porRuta = new Map();
    for (const x of lista) {
      if (!porRuta.has(x.e.ruta)) porRuta.set(x.e.ruta, []);
      porRuta.get(x.e.ruta).push(x);
    }
    const media = (xs) => xs.reduce((s, x) => s + deArea(x.e), 0) / xs.length;
    const ruta = elegirPonderado([...porRuta.keys()], (r) => Math.sqrt(porRuta.get(r).length) * media(porRuta.get(r)), azar);
    elegida = elegirPonderado(porRuta.get(ruta), peso, azar);
  } else {
    // Repaso: los más vencidos (o los respondidos hace más tiempo) primero, entre ellos por nivel y área.
    const primeros = [...lista].sort((a, b) => a.orden - b.orden).slice(0, 8);
    elegida = elegirPonderado(primeros, peso, azar);
  }
  return { entrada: elegida.e, tipo };
}

// Los temas cargados que todavía tienen casos nuevos sin mostrar en la sesión: con menos de 3, la página carga otro.
export function temasConNuevos(catalogo, sesion, info) {
  const vistos = new Set(sesion.historial.map((h) => h.c));
  const rutas = new Set();
  for (const e of catalogo.values()) {
    if (!rutas.has(e.ruta) && !vistos.has(e.clave) && !(info(e) || {}).estado) rutas.add(e.ruta);
  }
  return rutas;
}

// Qué tema cargar después, entre los que faltan: por cuántos casos podrían salir (lo estimado; tope de 100 para que
// un tema enorme de preguntas de texto no se lleve las primeras cargas), con raíz cuadrada, al azar.
export function elegirTema(pendientes, estimar, azar = Math.random) {
  const candidatos = pendientes.filter((r) => estimar(r) > 0);
  if (!candidatos.length) return pendientes[0] || null;
  return elegirPonderado(candidatos, (r) => Math.sqrt(Math.min(100, estimar(r))), azar);
}
