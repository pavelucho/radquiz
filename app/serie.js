// RadQuiz — series que se recorren corte a corte (TC, RM…) y cines que se reproducen (ecografía, angiografía…).
//
// Una serie es una figura más del catálogo con «serie» en su ficha (schema/paquete.schema.json). La figura fija
// (archivo/drive) es el corte clave: es lo que todas las páginas ya muestran, así que donde no hay visor —una
// miniatura de favoritos, una página que no se tocó, un error de red— el caso se ve igual, quieto. Los cortes van en
// bloques: un JPEG con hasta 16 cortes en cuadrícula. Una serie de 80 cortes son 5 descargas desde el Drive de
// quien publica y no 80 (Drive ya cortó una vez por «consultas automáticas»), y se puede recorrer en cuanto llega
// el bloque del corte clave. Radiopaedia, con servidor propio, sirve un archivo por corte: es el caso de un bloque
// de un solo corte, y el formato lo admite.
//
// No cambia el diseño de ninguna página: cuando una de ellas pinta la figura fija, este módulo la encuentra (un
// MutationObserver busca los <img> cuyo src es el de una serie registrada al cargar el tema, en cargarPaquete),
// le pone al lado una barra de cortes y cambia el src del mismo <img> al recorrer, como el visor de Radiopaedia.
// Para eso corta cada bloque en un canvas y guarda cada corte como un JPEG en memoria (blob:): las figuras de Drive
// se pueden leer (lh3.googleusercontent.com responde con CORS; probado el 2026-12-16).
//
// Cómo se maneja:
//   · la barra a la derecha de la figura (como la de un PACS): se arrastra o se toca; con el teclado, ↑ ↓ Re Pág
//     Av Pág Inicio Fin. Es el único gesto táctil sobre la figura en su lugar: arrastrar la figura entera
//     chocaría con el gesto del Scroll infinito y con mover la página.
//   · la rueda sobre la figura (en la computadora), un corte por paso; Ctrl + rueda queda para el navegador.
//   · a pantalla completa (app/ampliar.js), arrastrar arriba o abajo y la rueda recorren, y ↑ ↓ también.
//   · un cine trae ▶: se reproduce en bucle hasta pausarlo. Nunca empieza solo.
// Nada se descarga hasta que se interactúa (en la computadora basta pasar el ratón por encima): en la sala, que
// cuarenta celulares bajen la serie a la vez saturaría el wifi.
import { urlDrive, urlApiDrive } from "./drive.js";

const registro = new Map();      // src de la figura fija → serie
const visores = new WeakMap();   // <img> → su visor
const datos = new Map();         // id de la serie → { urls, listos, pendientes }, los más recientes al final
const MAX_SERIES = 4;            // series cortadas en memoria a la vez (cada corte, unos 40 KB en JPEG)
const CALIDAD = 0.92;
let activa = false;

// Al cargar un tema (cargarPaquete): cada figura con serie queda anotada por el src que le dará la página.
export function registrarSeries(paquete, imagen, carpeta) {
  for (const [ref, ficha] of Object.entries(paquete?.imagenes || {})) {
    const serie = ficha?.serie;
    if (!serie || !(serie.cortes > 1)) continue;
    const src = imagen(ref);
    if (!src) continue;
    const drive = Array.isArray(serie.bloques_drive) && serie.bloques_drive.length ? serie.bloques_drive : null;
    registro.set(src, {
      ...serie,
      id: src,
      clave: Math.min(serie.cortes, Math.max(1, serie.clave || 1)),
      urls: drive ? drive.map((id) => urlDrive(id)) : (serie.bloques || []).map((a) => `${carpeta}/img/${encodeURIComponent(a)}`),
      respaldo: drive ? drive.map((id) => urlApiDrive(id)) : [],
    });
  }
}

// El último giro de rueda que salió de una serie hacia la página (ver «rueda» en montar()).
const giro = { visor: null, hora: 0 };

export const serieDe = (img) => visores.get(img) || null;

// Una sola vez por página; la llama activarAmpliacion(), que ya está en todas las que muestran figuras.
export function activarSeries() {
  if (activa) return;
  activa = true;
  const revisar = (raiz) => {
    if (!registro.size) return;
    const imgs = raiz.tagName === "IMG" ? [raiz] : raiz.querySelectorAll ? raiz.querySelectorAll("img") : [];
    for (const img of imgs) {
      const visor = visores.get(img);
      const src = img.getAttribute("src");
      if (visor) {
        // La página reusó el <img> para otra figura: el visor se va.
        if (src !== visor.serie.id && !visor.propias.has(src)) desmontar(visor);
        else continue;
      }
      if (img.closest(".ampliar")) continue;
      const serie = registro.get(src);
      if (serie) montar(img, serie);
    }
  };
  revisar(document.body);
  new MutationObserver((cambios) => {
    for (const c of cambios) {
      if (c.type === "attributes") revisar(c.target);
      else for (const n of c.addedNodes) if (n.nodeType === 1) revisar(n);
    }
  }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["src"] });
}

// ------------------------------------------------------------------ cortes en memoria
function datosDe(serie) {
  let d = datos.get(serie.id);
  if (d) {
    datos.delete(serie.id);   // al final: es la más reciente
  } else {
    d = { urls: [], listos: [], pendientes: new Map() };
  }
  datos.set(serie.id, d);
  while (datos.size > MAX_SERIES) {
    const [id, viejo] = datos.entries().next().value;
    datos.delete(id);
    // Una figura que ya muestra uno de estos cortes lo sigue mostrando: revocar no la borra de la pantalla.
    viejo.revocados = true;
    for (const u of viejo.urls) if (u) URL.revokeObjectURL(u);
  }
  return d;
}

const bloqueDe = (serie, corte) => Math.floor((corte - 1) / serie.por_bloque);
const cortesDelBloque = (serie, b) => Math.max(0, Math.min(serie.por_bloque, serie.cortes - b * serie.por_bloque));

async function traer(url) {
  const r = await fetch(url, { mode: "cors", credentials: "omit" });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.blob();
}

function aBlob(lienzo) {
  return new Promise((ok, mal) => lienzo.toBlob((b) => (b ? ok(b) : mal(new Error("No se pudo cortar el bloque"))), "image/jpeg", CALIDAD));
}

// Baja un bloque, lo corta y deja cada corte como blob: en d.urls. Varias llamadas al mismo bloque esperan la misma.
function cargarBloque(serie, d, b) {
  if (d.listos[b]) return Promise.resolve();
  if (d.pendientes.has(b)) return d.pendientes.get(b);
  const promesa = (async () => {
    let blob;
    try {
      blob = await traer(serie.urls[b]);
    } catch (e) {
      if (!serie.respaldo[b]) throw e;
      blob = await traer(serie.respaldo[b]);   // el mismo respaldo que activarRespaldoDrive(): la API con la clave
    }
    const mapa = await createImageBitmap(blob);
    const [ancho, alto] = serie.lado;
    const lienzo = document.createElement("canvas");
    lienzo.width = ancho;
    lienzo.height = alto;
    const ctx = lienzo.getContext("2d");
    const n = cortesDelBloque(serie, b);
    for (let k = 0; k < n; k++) {
      ctx.drawImage(mapa, (k % serie.columnas) * ancho, Math.floor(k / serie.columnas) * alto, ancho, alto, 0, 0, ancho, alto);
      d.urls[b * serie.por_bloque + k] = URL.createObjectURL(await aBlob(lienzo));
    }
    mapa.close?.();
    d.listos[b] = true;
  })();
  d.pendientes.set(b, promesa);
  promesa.finally(() => d.pendientes.delete(b)).catch(() => {});
  return promesa;
}


// ------------------------------------------------------------------ el visor junto a la figura
function montar(img, serie) {
  const N = serie.cortes;
  const cine = serie.tipo === "cine";
  const nombre = cine ? "cuadro" : "corte";
  const barra = document.createElement("div");
  barra.className = "serie-barra";
  barra.tabIndex = 0;
  barra.setAttribute("role", "slider");
  barra.setAttribute("aria-label", cine ? "Cuadros del cine" : "Cortes de la serie");
  barra.setAttribute("aria-valuemin", "1");
  barra.setAttribute("aria-valuemax", String(N));
  barra.title = cine ? "Cine: ▶ lo reproduce; arrastra para ir cuadro a cuadro" : "Serie: arrastra aquí, usa la rueda o ↑ ↓";
  barra.innerHTML = `<span class="serie-riel"><span class="serie-cursor"></span></span>`;
  const etiqueta = document.createElement("span");
  etiqueta.className = "serie-num";
  etiqueta.setAttribute("aria-hidden", "true");
  const play = cine ? document.createElement("button") : null;
  if (play) {
    play.type = "button";
    play.className = "serie-play";
    play.setAttribute("aria-label", "Reproducir el cine");
    play.textContent = "▶";
  }
  const visor = {
    img, serie, barra, etiqueta, play, corte: serie.clave, propias: new Set(), espejo: null,
    reproduciendo: 0, error: false,
    ir: (n) => ir(visor, n),
    paso: (k) => ir(visor, visor.corte + k),
    preparar: () => preparar(visor),
    alternar: () => alternar(visor),
  };
  visores.set(img, visor);
  const padre = img.parentElement;
  if (getComputedStyle(padre).position === "static") padre.style.position = "relative";
  img.after(barra, etiqueta, ...(play ? [play] : []));
  img.classList.add("con-serie");
  pintarBarra(visor);

  // Barra: arrastrar o tocar en un punto lleva a ese corte.
  let arrastre = null;
  const aPunto = (y) => {
    const r = barra.querySelector(".serie-riel").getBoundingClientRect();
    const t = Math.min(1, Math.max(0, (y - r.top) / Math.max(1, r.height)));
    ir(visor, 1 + Math.round(t * (N - 1)));
  };
  barra.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    try { barra.setPointerCapture(e.pointerId); } catch { /* el puntero ya se fue */ }
    arrastre = e.pointerId;
    barra.classList.add("activa");
    detener(visor);
    preparar(visor);
    aPunto(e.clientY);
  });
  barra.addEventListener("pointermove", (e) => { if (arrastre === e.pointerId) aPunto(e.clientY); });
  const soltar = (e) => {
    if (arrastre !== e.pointerId) return;
    arrastre = null;
    barra.classList.remove("activa");
  };
  barra.addEventListener("pointerup", soltar);
  barra.addEventListener("pointercancel", soltar);
  barra.addEventListener("click", (e) => e.stopPropagation());
  barra.addEventListener("keydown", (e) => {
    const salto = Math.max(1, Math.round(N / 10));
    const destino = {
      ArrowUp: visor.corte - 1, ArrowLeft: visor.corte - 1, ArrowDown: visor.corte + 1, ArrowRight: visor.corte + 1,
      PageUp: visor.corte - salto, PageDown: visor.corte + salto, Home: 1, End: N,
    }[e.key];
    if (destino === undefined && !(cine && (e.key === " " || e.key === "Enter"))) return;
    e.preventDefault();
    e.stopPropagation();   // que ↑ ↓ no pasen de caso en el Scroll infinito
    if (destino === undefined) return alternar(visor);
    detener(visor);
    preparar(visor);
    ir(visor, destino);
  });
  barra.addEventListener("focus", () => preparar(visor));
  play?.addEventListener("click", (e) => { e.stopPropagation(); alternar(visor); });

  // Rueda: un corte por paso del ratón; en un trackpad, uno cada tanto desplazamiento.
  let acumulado = 0;
  const rueda = (e) => {
    if (e.ctrlKey || e.metaKey) return;
    const delta = e.deltaY * (e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? 800 : 1);
    // En el primer o el último corte, la rueda sigue a la página (en el scroll infinito, al caso siguiente), como un
    // desplazamiento anidado. Solo tras una pausa: la inercia de un trackpad que llegó al final no salta de caso.
    const ahora = performance.now();
    // El mismo giro que ya movió la página sigue moviéndola: no recorre la serie del caso que acaba de llegar.
    if (giro.visor && giro.visor !== visor && ahora - giro.hora < 600) { giro.hora = ahora; return; }
    const enElBorde = (delta > 0 && visor.corte >= serie.cortes) || (delta < 0 && visor.corte <= 1);
    if (enElBorde && ahora - (visor.cambio || 0) > 450) {
      acumulado = 0;
      Object.assign(giro, { visor, hora: ahora });
      return;
    }
    e.preventDefault();
    if (enElBorde) return;
    detener(visor);
    preparar(visor);
    // Un paso de rueda trae unos 100 px; si llegan varios juntos (aceleración del ratón), son varios cortes.
    // Con la rueda el cine no da la vuelta: se queda en el primer o el último cuadro, como una serie.
    const hasta = (n) => ir(visor, Math.min(serie.cortes, Math.max(1, n)));
    if (Math.abs(delta) >= 50) return hasta(visor.corte + Math.sign(delta) * Math.max(1, Math.round(Math.abs(delta) / 100)));
    acumulado += delta;
    if (Math.abs(acumulado) >= 24) {
      hasta(visor.corte + Math.sign(acumulado));
      acumulado = 0;
    }
  };
  img.addEventListener("wheel", rueda, { passive: false });
  barra.addEventListener("wheel", rueda, { passive: false });
  // Con ratón, pasar por encima ya prepara la serie: al girar la rueda está lista.
  if (matchMedia("(hover: hover)").matches) img.addEventListener("pointerenter", () => preparar(visor), { once: true });

  visor.observador = new ResizeObserver(() => ubicar(visor));
  visor.observador.observe(img);
  img.addEventListener("load", () => ubicar(visor));
  ubicar(visor);
}

function desmontar(visor) {
  detener(visor);
  visor.observador?.disconnect();
  visor.barra.remove();
  visor.etiqueta.remove();
  visor.play?.remove();
  visor.img.classList.remove("con-serie");
  visores.delete(visor.img);
}

// La barra va pegada al borde derecho de lo que se ve de la figura (con object-fit: contain, la figura no llena
// su caja), como la barra de un PACS; el número, arriba a la derecha; ▶, abajo a la izquierda.
function ubicar(visor) {
  const { img, barra, etiqueta, play, serie } = visor;
  const w = img.offsetWidth, h = img.offsetHeight;
  if (!w || !h) return;
  let cx = 0, cy = 0, cw = w, ch = h;
  const ajuste = getComputedStyle(img).objectFit;
  if (ajuste === "contain" || ajuste === "scale-down") {
    const razon = serie.lado[0] / serie.lado[1];
    if (w / h > razon) { cw = h * razon; cx = (w - cw) / 2; } else { ch = w / razon; cy = (h - ch) / 2; }
  }
  // En una miniatura (la revisión del tablero) los controles no caben: queda la figura fija.
  const chica = ch < 120;
  for (const control of [barra, etiqueta, play]) if (control) control.hidden = chica;
  if (chica) return;
  const x = img.offsetLeft + cx, y = img.offsetTop + cy;
  // Junto al borde derecho de la imagen, por fuera si en la caja queda lugar (no tapa nada) y si no, por dentro.
  const izquierda = Math.min(x + cw, img.offsetLeft + w - barra.offsetWidth);
  Object.assign(barra.style, { left: `${izquierda}px`, top: `${y}px`, height: `${ch}px` });
  const caja = img.offsetParent?.clientWidth || 0;
  Object.assign(etiqueta.style, { right: `${caja - Math.min(izquierda, x + cw) + 4}px`, top: `${y + 6}px` });
  if (play) Object.assign(play.style, { left: `${x + 8}px`, top: `${y + ch - play.offsetHeight - 8}px` });
}

function pintarBarra(visor) {
  const { barra, etiqueta, serie, corte } = visor;
  const N = serie.cortes;
  barra.setAttribute("aria-valuenow", String(corte));
  barra.setAttribute("aria-valuetext", `${serie.tipo === "cine" ? "Cuadro" : "Corte"} ${corte} de ${N}`);
  barra.style.setProperty("--pos", String((corte - 1) / (N - 1)));
  etiqueta.textContent = visor.error ? "Sin serie" : `${corte}/${N}`;
  etiqueta.classList.toggle("cargando", !visor.error && !visor.d?.urls[corte - 1] && corte !== serie.clave);
}

// Baja la serie entera: el bloque del corte en pantalla primero y después los demás, del más cercano al más lejano.
// Cada bloque que llega puede traer el corte en pantalla.
function preparar(visor) {
  if (visor.d?.revocados) visor.preparada = null;   // otra serie la sacó de la memoria: se vuelve a bajar
  if (visor.preparada) return visor.preparada;
  const { serie } = visor;
  const d = (visor.d = datosDe(serie));
  const total = Math.ceil(serie.cortes / serie.por_bloque);
  const b0 = bloqueDe(serie, visor.corte);
  // Un cine se reproduce hacia adelante y da la vuelta: sus bloques, en ese orden.
  const orden = serie.tipo === "cine"
    ? [...Array(total).keys()].map((k) => (b0 + k) % total)
    : [...Array(total).keys()].sort((a, b) => Math.abs(a - b0) - Math.abs(b - b0));
  visor.preparada = (async () => {
    for (const b of orden) {
      await cargarBloque(serie, d, b);
      mostrar(visor);
    }
  })().catch(() => {
    // Sin la serie, la figura fija sigue ahí; tocar otra vez lo vuelve a intentar.
    visor.error = true;
    visor.preparada = null;
    pintarBarra(visor);
  });
  return visor.preparada;
}

function ir(visor, n) {
  const { serie } = visor;
  const N = serie.cortes;
  const destino = serie.tipo === "cine" ? ((n - 1 + N) % N) + 1 : Math.min(N, Math.max(1, n));
  if (destino === visor.corte && !visor.error) return;
  visor.error = false;
  visor.corte = destino;
  visor.cambio = performance.now();
  preparar(visor);
  // Un salto lejos (la barra, Fin) no espera su turno: su bloque se pide ya.
  const b = bloqueDe(serie, destino);
  if (!visor.d.listos[b]) cargarBloque(serie, visor.d, b).then(() => mostrar(visor), () => {});
  pintarBarra(visor);
  mostrar(visor);
  visor.alCambiar?.(visor);
}

function mostrar(visor) {
  const url = visor.d?.urls[visor.corte - 1];
  if (!url) return;
  visor.propias.add(url);
  for (const img of [visor.img, visor.espejo]) {
    if (!img || img.getAttribute("src") === url) continue;
    if (img === visor.espejo) img.dataset.corte = "1";   // ampliar.js: un corte nuevo no reajusta el acercamiento
    img.src = url;
  }
  visor.etiqueta.classList.remove("cargando");
}

// ------------------------------------------------------------------ cine
function alternar(visor) {
  if (visor.reproduciendo) return detener(visor);
  const fps = Math.min(60, Math.max(1, visor.serie.fps || 15));
  visor.play?.setAttribute("aria-label", "Pausar el cine");
  if (visor.play) visor.play.textContent = "❚❚";
  visor.reproduciendo = -1;
  // No espera la serie entera (cortar cada bloque lleva su tiempo, más en un celular): arranca con el bloque del
  // cuadro en pantalla y los demás siguen llegando mientras se reproduce.
  preparar(visor);
  const { serie } = visor;
  cargarBloque(serie, visor.d, bloqueDe(serie, visor.corte)).then(() => {
    if (visor.reproduciendo !== -1) return;
    let antes = performance.now();
    const paso = (ahora) => {
      if (!visor.img.isConnected || document.hidden) return detener(visor);
      if (ahora - antes >= 1000 / fps) {
        const siguiente = (visor.corte % serie.cortes) + 1;
        // Si el cuadro siguiente todavía no llegó, el cine espera en el actual en vez de saltarlo.
        if (visor.d.urls[siguiente - 1]) {
          antes = ahora;
          ir(visor, siguiente);
        }
      }
      visor.reproduciendo = requestAnimationFrame(paso);
    };
    visor.reproduciendo = requestAnimationFrame(paso);
  }, () => detener(visor));
}

function detener(visor) {
  if (visor.reproduciendo > 0) cancelAnimationFrame(visor.reproduciendo);
  visor.reproduciendo = 0;
  if (visor.play) {
    visor.play.textContent = "▶";
    visor.play.setAttribute("aria-label", "Reproducir el cine");
  }
}
