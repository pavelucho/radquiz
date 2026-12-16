// RadQuiz — ayudante de imágenes del servidor MCP (solo macOS: usa Vision y CoreGraphics, sin dependencias).
//
//   imagen ocr <figura.jpg>                        texto que hay en la figura, con su caja en píxeles
//   imagen tapar <entrada.jpg> <salida.jpg> x0,y0,x1,y1 [...]   pinta de blanco esos rectángulos
//   imagen preparar <entrada> <salida.jpg>         lado mayor ≤ 1600 px y ≤ 250 KB, como el estudio
//   imagen serie <carpeta|video> <salida/> <id> '<opciones JSON>'
//                                                  arma una serie (app/serie.js): bloques de cortes en cuadrícula,
//                                                  la figura fija (el corte clave), una hoja de contactos y el texto
//                                                  que Vision lee en cada corte (para no publicar datos de pacientes)
//
// Todo sale en JSON por la salida estándar. «tapar» y «preparar» guardan JPEG por debajo de 245 000 bytes
// (el validador pide ≤ 250 KB): bajan la calidad de 0,92 en 0,04 hasta 0,6 y, si no alcanza, reducen el tamaño.
import AppKit
import AVFoundation
import Foundation
import ImageIO
import UniformTypeIdentifiers
import Vision

let LIMITE = 245_000
let LADO_MAX = 1600

func salir(_ mensaje: String) -> Never {
  FileHandle.standardError.write((mensaje + "\n").data(using: .utf8)!)
  exit(1)
}

func json(_ valor: Any) {
  let datos = try! JSONSerialization.data(withJSONObject: valor, options: [.sortedKeys])
  print(String(data: datos, encoding: .utf8)!)
}

func cargar(_ ruta: String) -> CGImage {
  guard let fuente = CGImageSourceCreateWithURL(URL(fileURLWithPath: ruta) as CFURL, nil),
        let imagen = CGImageSourceCreateImageAtIndex(fuente, 0, nil) else { salir("No pude abrir \(ruta)") }
  return imagen
}

func lienzo(_ ancho: Int, _ alto: Int) -> CGContext {
  guard let ctx = CGContext(data: nil, width: ancho, height: alto, bitsPerComponent: 8, bytesPerRow: 0,
                            space: CGColorSpaceCreateDeviceRGB(),
                            bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else { salir("Sin memoria para el lienzo") }
  ctx.interpolationQuality = .high
  return ctx
}

func jpeg(_ imagen: CGImage, _ calidad: Double) -> Data {
  let datos = NSMutableData()
  guard let destino = CGImageDestinationCreateWithData(datos, UTType.jpeg.identifier as CFString, 1, nil) else {
    salir("No pude crear el JPEG")
  }
  CGImageDestinationAddImage(destino, imagen, [kCGImageDestinationLossyCompressionQuality: calidad] as CFDictionary)
  CGImageDestinationFinalize(destino)
  return datos as Data
}

// Re-dibuja a escala y guarda por debajo del límite. Devuelve lo que hizo.
func guardar(_ original: CGImage, _ ruta: String, escalaInicial: Double) -> [String: Any] {
  var escala = escalaInicial
  while true {
    let ancho = max(1, Int((Double(original.width) * escala).rounded()))
    let alto = max(1, Int((Double(original.height) * escala).rounded()))
    let ctx = lienzo(ancho, alto)
    ctx.draw(original, in: CGRect(x: 0, y: 0, width: ancho, height: alto))
    let imagen = ctx.makeImage()!
    var calidad = 0.92
    while calidad >= 0.6 - 1e-9 {
      let datos = jpeg(imagen, calidad)
      if datos.count <= LIMITE {
        try! datos.write(to: URL(fileURLWithPath: ruta))
        return ["bytes": datos.count, "calidad": (calidad * 100).rounded() / 100, "ancho": ancho, "alto": alto]
      }
      calidad -= 0.04
    }
    escala *= 0.85
  }
}

let args = CommandLine.arguments
guard args.count >= 3 else { salir("Uso: imagen ocr|tapar|preparar …") }

switch args[1] {
case "ocr":
  let imagen = cargar(args[2])
  let pedido = VNRecognizeTextRequest()
  pedido.recognitionLevel = .accurate
  pedido.usesLanguageCorrection = false
  try? VNImageRequestHandler(cgImage: imagen).perform([pedido])
  let W = Double(imagen.width), H = Double(imagen.height)
  var lineas: [[String: Any]] = []
  for obs in pedido.results ?? [] {
    guard let c = obs.topCandidates(1).first, c.confidence > 0.3 else { continue }
    let b = obs.boundingBox  // normalizada, origen abajo a la izquierda
    lineas.append([
      "texto": c.string,
      "confianza": (Double(c.confidence) * 100).rounded() / 100,
      "caja": [Int((b.minX * W).rounded()), Int(((1 - b.maxY) * H).rounded()),
               Int((b.maxX * W).rounded()), Int(((1 - b.minY) * H).rounded())],
    ])
  }
  json(["ancho": imagen.width, "alto": imagen.height, "lineas": lineas])

case "tapar":
  guard args.count >= 5 else { salir("Uso: imagen tapar <entrada> <salida> x0,y0,x1,y1 …") }
  let imagen = cargar(args[2])
  let W = imagen.width, H = imagen.height
  let ctx = lienzo(W, H)
  ctx.draw(imagen, in: CGRect(x: 0, y: 0, width: W, height: H))
  ctx.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1))
  for texto in args[4...] {
    let n = texto.split(separator: ",").compactMap { Int($0) }
    guard n.count == 4, n[2] > n[0], n[3] > n[1] else { salir("Rectángulo inválido: \(texto)") }
    let x0 = max(0, n[0]), y0 = max(0, n[1]), x1 = min(W, n[2]), y1 = min(H, n[3])
    ctx.fill(CGRect(x: x0, y: H - y1, width: x1 - x0, height: y1 - y0))  // CoreGraphics cuenta y desde abajo
  }
  json(guardar(ctx.makeImage()!, args[3], escalaInicial: 1))

case "preparar":
  guard args.count >= 4 else { salir("Uso: imagen preparar <entrada> <salida>") }
  let imagen = cargar(args[2])
  let escala = min(1, Double(LADO_MAX) / Double(max(imagen.width, imagen.height)))
  json(guardar(imagen, args[3], escalaInicial: escala))

case "serie":
  guard args.count >= 6 else { salir("Uso: imagen serie <carpeta|video> <salida/> <id> '<opciones JSON>'") }
  armarSerie(entrada: args[2], salida: args[3], id: args[4], opcionesJSON: args[5])

default:
  salir("Orden desconocida: \(args[1])")
}

// ------------------------------------------------------------------ series
// Opciones: lado (512: lado mayor de cada corte), por_bloque (16), columnas (4), desde, hasta, paso (1), clave (el
// del medio), fps (cine: cuadros por segundo; de un video, el suyo hasta 30), limite_bloque (bytes, 1 200 000).
// Cada corte se ajusta, centrado y sobre negro, a un tamaño común múltiplo de 16 px: así los bloques del JPEG no
// mezclan un corte con el vecino en los bordes. Si todos los cortes son grises, los bloques van en gris (pesan menos).
func armarSerie(entrada: String, salida: String, id: String, opcionesJSON: String) {
  let opciones = ((try? JSONSerialization.jsonObject(with: opcionesJSON.data(using: .utf8)!)) as? [String: Any]) ?? [:]
  func entero(_ k: String, _ d: Int) -> Int { (opciones[k] as? NSNumber)?.intValue ?? d }
  let lado = max(64, min(1024, entero("lado", 512)))
  let porBloque = max(1, min(36, entero("por_bloque", 16)))
  let columnas = max(1, min(porBloque, entero("columnas", 4)))
  let paso = max(1, entero("paso", 1))
  let limiteBloque = entero("limite_bloque", 1_200_000)

  // 1. Los cuadros: las imágenes de una carpeta, en orden natural («2» antes que «10»), o los de un video.
  var cuadros: [() -> CGImage] = []
  var fps = (opciones["fps"] as? NSNumber)?.doubleValue ?? 0
  var esCarpeta: ObjCBool = false
  guard FileManager.default.fileExists(atPath: entrada, isDirectory: &esCarpeta) else { salir("No existe \(entrada)") }
  if esCarpeta.boolValue {
    let tipos: Set<String> = ["jpg", "jpeg", "png", "tif", "tiff", "bmp", "gif", "heic", "webp"]
    let archivos = ((try? FileManager.default.contentsOfDirectory(atPath: entrada)) ?? [])
      .filter { !$0.hasPrefix(".") && tipos.contains(($0 as NSString).pathExtension.lowercased()) }
      .sorted { $0.localizedStandardCompare($1) == .orderedAscending }
    guard !archivos.isEmpty else { salir("La carpeta no tiene imágenes (JPG, PNG, TIFF…)") }
    for a in archivos {
      let ruta = (entrada as NSString).appendingPathComponent(a)
      cuadros.append { cargar(ruta) }
    }
  } else {
    let video = AVURLAsset(url: URL(fileURLWithPath: entrada))
    let duracion = CMTimeGetSeconds(video.duration)
    guard duracion > 0, let pista = video.tracks(withMediaType: .video).first else { salir("No pude leer el video \(entrada)") }
    if fps <= 0 { fps = pista.nominalFrameRate > 0 ? min(30, Double(pista.nominalFrameRate)) : 15 }
    let generador = AVAssetImageGenerator(asset: video)
    generador.appliesPreferredTrackTransform = true
    generador.requestedTimeToleranceBefore = .zero
    generador.requestedTimeToleranceAfter = .zero
    for i in 0..<max(1, Int(duracion * fps)) {
      let t = CMTime(seconds: Double(i) / fps, preferredTimescale: 600)
      cuadros.append {
        guard let cuadro = try? generador.copyCGImage(at: t, actualTime: nil) else { salir("No pude sacar el cuadro \(i + 1) del video") }
        return cuadro
      }
    }
  }
  let total = cuadros.count
  let desde = max(1, min(total, entero("desde", 1)))
  let hasta = max(desde, min(total, entero("hasta", total)))
  let elegidos = Array(stride(from: desde - 1, to: hasta, by: paso))
  let N = elegidos.count
  guard N >= 2 else { salir("Una serie necesita al menos 2 cortes (hay \(N))") }
  guard N <= 400 else { salir("Son \(N) cortes y el máximo es 400: usa «paso» o acota «desde» y «hasta»") }
  let clave = max(1, min(N, entero("clave", (N + 1) / 2)))

  // 2. Tamaño común, del primer corte.
  let primera = cuadros[elegidos[0]]()
  let escala = min(1.0, Double(lado) / Double(max(primera.width, primera.height)))
  func a16(_ v: Double) -> Int { max(16, Int((v / 16).rounded()) * 16) }
  let W = a16(Double(primera.width) * escala), H = a16(Double(primera.height) * escala)

  func esGris(_ im: CGImage) -> Bool {
    let ctx = CGContext(data: nil, width: 64, height: 64, bitsPerComponent: 8, bytesPerRow: 256,
                        space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
    ctx.draw(im, in: CGRect(x: 0, y: 0, width: 64, height: 64))
    let p = ctx.data!.assumingMemoryBound(to: UInt8.self)
    for i in 0..<(64 * 64) {
      let r = Int(p[i * 4]), g = Int(p[i * 4 + 1]), b = Int(p[i * 4 + 2])
      if max(abs(r - g), abs(g - b), abs(r - b)) > 8 { return false }
    }
    return true
  }
  let gris = Set([elegidos[0], elegidos[N / 2], elegidos[N - 1]]).allSatisfy { esGris(cuadros[$0]()) }

  func lienzoSerie(_ ancho: Int, _ alto: Int) -> CGContext {
    let ctx = gris
      ? CGContext(data: nil, width: ancho, height: alto, bitsPerComponent: 8, bytesPerRow: 0,
                  space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue)!
      : lienzo(ancho, alto)
    ctx.interpolationQuality = .high
    ctx.setFillColor(CGColor(gray: 0, alpha: 1))
    ctx.fill(CGRect(x: 0, y: 0, width: ancho, height: alto))
    return ctx
  }
  // Ajusta el corte a la celda (x, y desde arriba) de ancho w y alto h, centrado. CoreGraphics cuenta y desde abajo.
  func dibujar(_ im: CGImage, _ ctx: CGContext, x: Int, y: Int, w: Int, h: Int, altoTotal: Int) {
    let s = min(Double(w) / Double(im.width), Double(h) / Double(im.height))
    let dw = Double(im.width) * s, dh = Double(im.height) * s
    let arriba = Double(y) + (Double(h) - dh) / 2
    ctx.draw(im, in: CGRect(x: Double(x) + (Double(w) - dw) / 2, y: Double(altoTotal) - arriba - dh, width: dw, height: dh))
  }

  // 3. Bloques. Se baja la calidad (0,86 → 0,6) hasta que cada uno quepa en el límite.
  try? FileManager.default.createDirectory(atPath: salida, withIntermediateDirectories: true)
  var bloques: [[String: Any]] = []
  let nb = (N + porBloque - 1) / porBloque
  for b in 0..<nb {
    let n = min(porBloque, N - b * porBloque)
    let anchoB = min(n, columnas) * W, altoB = ((n + columnas - 1) / columnas) * H
    let ctx = lienzoSerie(anchoB, altoB)
    for k in 0..<n {
      autoreleasepool {
        dibujar(cuadros[elegidos[b * porBloque + k]](), ctx, x: (k % columnas) * W, y: (k / columnas) * H, w: W, h: H, altoTotal: altoB)
      }
    }
    let imagen = ctx.makeImage()!
    var calidad = 0.86
    var datos = jpeg(imagen, calidad)
    while datos.count > limiteBloque && calidad > 0.6 + 1e-9 {
      calidad -= 0.04
      datos = jpeg(imagen, calidad)
    }
    guard datos.count <= limiteBloque else {
      salir("El bloque \(b + 1) pesa \(datos.count / 1024) KB aun con calidad 0,6: usa un «lado» menor o menos cortes por bloque")
    }
    let archivo = "\(id)-b\(b + 1).jpg"
    try! datos.write(to: URL(fileURLWithPath: (salida as NSString).appendingPathComponent(archivo)))
    bloques.append(["archivo": archivo, "bytes": datos.count, "ancho": anchoB, "alto": altoB, "calidad": (calidad * 100).rounded() / 100])
  }

  // 4. La figura fija: el corte clave tal como vino (lado mayor ≤ 1600 px, ≤ 250 KB), como «preparar».
  let original = cuadros[elegidos[clave - 1]]()
  let figura = guardar(original, (salida as NSString).appendingPathComponent("\(id).jpg"),
                       escalaInicial: min(1, Double(LADO_MAX) / Double(max(original.width, original.height))))

  // 5. Hoja de contactos: todos los cortes chicos, en orden, para revisar de un vistazo el rango y que no haya datos
  //    del paciente; y el texto que Vision lee en cada corte (nombres, fechas, números de historia quemados).
  let mini = 72, colsH = min(N, 12)
  let mw = W >= H ? mini : max(16, mini * W / H), mh = H >= W ? mini : max(16, mini * H / W)
  let hojaAncho = colsH * mw, hojaAlto = ((N + colsH - 1) / colsH) * mh
  let hoja = lienzoSerie(hojaAncho, hojaAlto)
  var texto: [[String: Any]] = []
  for (i, indice) in elegidos.enumerated() {
    autoreleasepool {
      let im = cuadros[indice]()
      dibujar(im, hoja, x: (i % colsH) * mw, y: (i / colsH) * mh, w: mw, h: mh, altoTotal: hojaAlto)
      let pedido = VNRecognizeTextRequest()
      pedido.recognitionLevel = .fast
      pedido.usesLanguageCorrection = false
      try? VNImageRequestHandler(cgImage: im).perform([pedido])
      let lineas = (pedido.results ?? []).compactMap { $0.topCandidates(1).first }.filter { $0.confidence > 0.4 }.map { $0.string }
        // Una forma redonda sale como «•» o «*»: cuenta solo lo que tiene al menos dos letras o cifras.
        .filter { $0.unicodeScalars.filter { CharacterSet.alphanumerics.contains($0) }.count >= 2 }
      if !lineas.isEmpty { texto.append(["corte": i + 1, "lineas": lineas]) }
    }
  }
  var calidadHoja = 0.8
  var datosHoja = jpeg(hoja.makeImage()!, calidadHoja)
  while datosHoja.count > 400_000 && calidadHoja > 0.4 { calidadHoja -= 0.1; datosHoja = jpeg(hoja.makeImage()!, calidadHoja) }
  try! datosHoja.write(to: URL(fileURLWithPath: (salida as NSString).appendingPathComponent("contactos.jpg")))

  var resultado: [String: Any] = [
    "cortes": N, "por_bloque": porBloque, "columnas": columnas, "lado": [W, H], "clave": clave, "gris": gris,
    "origen": ["cuadros": total, "desde": desde, "hasta": hasta, "paso": paso],
    "bloques": bloques, "figura": figura, "contactos": ["columnas": colsH, "bytes": datosHoja.count], "texto": texto,
  ]
  if fps > 0 { resultado["fps"] = (fps * 100).rounded() / 100 }
  json(resultado)
}
