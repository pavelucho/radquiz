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

export const normalTexto = (texto) => String(texto ?? "").toLowerCase().normalize("NFD")
  .replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9ñ]+/g, " ").trim();

// Una entrada del catálogo, de un caso de un tema cargado.
export function entradaDe(ruta, paquete, caso, { segmento, nivel } = {}) {
  const imagenes = caso.imagenes || [];
  return {
    clave: `${ruta}:${caso.id}`,
    ruta,
    id: caso.id,
    segmento: segmento || paquete.segmento,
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
export function nuevaSesion(ahora = Date.now()) {
  return { base: 0, historial: [], volver: {}, volvio: {}, saltos: {}, objetivo: 2, ventana: [], desdeRepaso: 0, inicio: ahora, t: ahora };
}

export const posicionSiguiente = (s) => s.base + s.historial.length;
export const entradaEn = (s, pos) => s.historial[pos - s.base] || null;

export function agregar(sesion, clave, tipo) {
  const pos = posicionSiguiente(sesion);
  sesion.historial.push({ c: clave, r: null, tipo });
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
  if (h.tipo === "nuevo") sesion.desdeRepaso = Math.max(0, sesion.desdeRepaso - 1);
  return h;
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

  const vuelven = [], nuevos = [], repasos = [], adelantados = [], reciclables = [];
  const reciclar = Math.min(20, Math.floor(catalogo.size / 2));
  for (const e of catalogo.values()) {
    const objetivoVuelta = sesion.volver[e.clave];
    if (objetivoVuelta !== undefined) {
      if (pos >= objetivoVuelta) vuelven.push({ e, orden: objetivoVuelta });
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

  const pesoNivel = ({ e }) => PESO_NIVEL[Math.min(3, Math.abs((e.nivel || 2) - sesion.objetivo))];
  let elegida;
  if (tipo === "vuelve") {
    elegida = lista.reduce((a, b) => (b.orden < a.orden ? b : a));
  } else if (tipo === "nuevo") {
    // Primero el tema (más casos, más peso, pero con raíz cuadrada: un tema de 500 no tapa a los de 30), después el
    // caso, por su nivel.
    const porRuta = new Map();
    for (const x of lista) {
      if (!porRuta.has(x.e.ruta)) porRuta.set(x.e.ruta, []);
      porRuta.get(x.e.ruta).push(x);
    }
    const ruta = elegirPonderado([...porRuta.keys()], (r) => Math.sqrt(porRuta.get(r).length), azar);
    elegida = elegirPonderado(porRuta.get(ruta), pesoNivel, azar);
  } else {
    // Repaso: los más vencidos (o los respondidos hace más tiempo) primero, entre ellos por nivel.
    const primeros = [...lista].sort((a, b) => a.orden - b.orden).slice(0, 8);
    elegida = elegirPonderado(primeros, pesoNivel, azar);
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
