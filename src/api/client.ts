import type {
  AgrupacionTendencia, PuntoTendencia, ConcentracionIngresos, IngresoPromedio, IngresoDiario, ProductosVendidos, BotHistorial, BotRespuesta, Categoria, CheckoutEmbebido, ConfigEnvio, Cotizacion, DestinoEnvio, EntregaCheckout, EnvioEvento, Feriado, HuecoTarifa, Lugar, Perfil, Producto, ProductoInput, PuntoReparto, PuntoRepartoInput, RegistroData, Rol, Sesion, SolicitudReembolso, Sugerencia, TarifaEnvio, TarifaEnvioInput, Usuario, Venta, RucInfo, ComprobanteCheckout,
} from './types'

// Cada variable admite UNA o VARIAS URLs separadas por coma, en orden de preferencia:
//   VITE_API_URL=http://localhost:8089,https://temporal-l5hx.onrender.com
// Se usa la primera que responda; si falla (sin conexión o 502/503/504) se prueba la siguiente.
const listaUrls = (valor: string | undefined, defecto: string) =>
  (valor || defecto).split(',').map(u => u.trim().replace(/\/$/, '')).filter(Boolean)

export const API_URLS = listaUrls(import.meta.env.VITE_API_URL, 'http://localhost:8089')

/** Servicio del asistente con IA (Python/FastAPI). Valida el MISMO JWT que emite Spring. */
export const BOT_URLS = listaUrls(import.meta.env.VITE_BOT_URL, 'http://localhost:8090')

const ESPERA_CANDIDATA_MS = 6_000

/**
 * Devuelve un `fetch` que prueba las URLs en orden y recuerda la última que funcionó.
 * Solo las lecturas (GET) saltan a la siguiente URL si no hubo respuesta (error de red) o el servidor está
 * caído/dormido (502/503/504): un 401, 404 o 500 son respuestas reales y NO se reintentan en otro servidor.
 * Las peticiones que modifican datos (POST/PUT/PATCH/DELETE) van SOLO al servidor activo y nunca se reenvían a otro:
 * un pago, un cambio de estado o un reembolso podrían duplicarse o caer en un servidor con datos distintos.
 * Estas se esperan hasta `esperaFinalMs` (0 = sin límite). `respaldoEnEscrituras` solo lo usa el asistente (el POST del chat
 * es una consulta que no modifica datos).
 */
function fetchConRespaldo(urls: string[], esperaFinalMs = 0, respaldoEnEscrituras = false) {
  let activa = 0
  return async (ruta: string, init: RequestInit): Promise<Response> => {
    const esGet = (init.method ?? 'GET').toUpperCase() === 'GET'
    const orden = esGet || respaldoEnEscrituras ? urls.map((_, n) => (activa + n) % urls.length) : [activa]
    let ultimoError: unknown = new Error('sin URLs configuradas')
    for (let n = 0; n < orden.length; n++) {
      const i = orden[n]
      const ultima = n === orden.length - 1
      const ms = !ultima ? ESPERA_CANDIDATA_MS : esperaFinalMs
      const control = new AbortController()
      const reloj = ms > 0 ? setTimeout(() => control.abort(), ms) : null
      try {
        const resp = await fetch(`${urls[i]}${ruta}`, { ...init, signal: control.signal })
        if (!ultima && [502, 503, 504].includes(resp.status)) { ultimoError = new Error(`HTTP ${resp.status}`); continue }
        activa = i
        return resp
      } catch (e) {
        ultimoError = e
      } finally {
        if (reloj) clearTimeout(reloj)
      }
    }
    throw ultimoError
  }
}

const fetchApi = fetchConRespaldo(API_URLS)

const CLAVE_TOKEN = 'mastertech_token'

export const tokenStore = {
  get: () => { try { return localStorage.getItem(CLAVE_TOKEN) } catch { return null } },
  set: (t: string) => { try { localStorage.setItem(CLAVE_TOKEN, t) } catch { /* sin almacenamiento */ } },
  clear: () => { try { localStorage.removeItem(CLAVE_TOKEN) } catch { /* sin almacenamiento */ } },
}

export class ApiError extends Error {
  status: number
  /** Errores de validación del backend: campo -> mensaje (solo en 400 de formularios). */
  fieldErrors?: Record<string, string>
  /** Código corto de un error 500: sirve para ubicarlo en los logs del servidor. */
  referencia?: string
  constructor(status: number, message: string, extra: { fieldErrors?: Record<string, string>; referencia?: string } = {}) {
    super(message)
    this.status = status
    this.fieldErrors = extra.fieldErrors
    this.referencia = extra.referencia
  }
  /** true si nunca hubo respuesta del servidor (sin internet, servidor caído, tiempo agotado). */
  get esDeRed() { return this.status === 0 }
}

/** Mensaje para el usuario según el código HTTP, cuando el servidor no envió uno propio (p. ej. un 502 de Render). */
function mensajePorEstado(status: number): string {
  if (status === 400) return 'Los datos enviados no son válidos.'
  if (status === 401) return 'Tu sesión expiró. Inicia sesión de nuevo.'
  if (status === 403) return 'No tienes permisos para esta acción.'
  if (status === 404) return 'No se encontró lo que buscas.'
  if (status === 408) return 'La petición tardó demasiado. Inténtalo de nuevo.'
  if (status === 413) return 'El archivo es demasiado grande.'
  if (status === 429) return 'Demasiadas solicitudes seguidas. Espera un momento e inténtalo de nuevo.'
  if (status >= 500) return 'El servidor tuvo un problema. Inténtalo de nuevo en unos minutos.'
  return `Error ${status}`
}

function mensajeSinConexion(): string {
  return typeof navigator !== 'undefined' && navigator.onLine === false
    ? 'Sin conexión a internet. Revisa tu red e inténtalo de nuevo.'
    : 'No se pudo conectar con el servidor. Inténtalo de nuevo en unos minutos.'
}

/**
 * Texto seguro para mostrar al usuario a partir de cualquier error capturado.
 * Solo se muestra el mensaje de un ApiError (viene del backend, ya redactado para el usuario);
 * un Error cualquiera (TypeError, fallo de código…) queda en consola y se muestra `porDefecto`.
 */
export function mensajeError(e: unknown, porDefecto: string): string {
  if (e instanceof ApiError) return e.message
  console.error(e)
  return porDefecto
}

// El AuthContext registra aquí qué hacer cuando el backend responde 401 con un token guardado.
let onNoAutorizado: (() => void) | null = null
export function registrarOnNoAutorizado(fn: (() => void) | null) { onNoAutorizado = fn }

interface Opciones {
  method?: string
  body?: unknown
  form?: FormData
}

async function peticion<T>(ruta: string, { method = 'GET', body, form }: Opciones = {}): Promise<T> {
  const headers: Record<string, string> = {}
  const token = tokenStore.get()
  if (token) headers.Authorization = `Bearer ${token}`
  if (body !== undefined) headers['Content-Type'] = 'application/json'

  let resp: Response
  try {
    resp = await fetchApi(ruta, {
      method,
      headers,
      body: form ?? (body !== undefined ? JSON.stringify(body) : undefined),
    })
  } catch {
    throw new ApiError(0, mensajeSinConexion())
  }

  if (resp.status === 204) return undefined as T

  const texto = await resp.text()
  let datos: unknown = null
  let jsonInvalido = false
  if (texto) { try { datos = JSON.parse(texto) } catch { jsonInvalido = true } }

  if (!resp.ok) {
    const d = (datos ?? {}) as { message?: string; error?: string; fieldErrors?: Record<string, string>; referencia?: string }
    let mensaje = d.message || d.error || mensajePorEstado(resp.status)
    // «Recurso no encontrado» en una ruta del API = ese servidor no tiene la función (versión anterior desplegada).
    if (resp.status === 404 && mensaje === 'Recurso no encontrado') {
      let servidor = ''
      try { servidor = ` (${new URL(resp.url).origin})` } catch { /* sin URL */ }
      mensaje = `El servidor${servidor} no tiene esta función: probablemente tiene una versión anterior del backend.`
    }
    if (resp.status === 401 && token && ruta !== '/api/auth/login') onNoAutorizado?.()
    if (d.referencia) mensaje += ` (Ref: ${d.referencia})`
    throw new ApiError(resp.status, mensaje, { fieldErrors: d.fieldErrors, referencia: d.referencia })
  }
  // 200 con un cuerpo que no es JSON (p. ej. una página HTML de un proxy o de otro servidor): no es una respuesta válida.
  if (jsonInvalido) throw new ApiError(resp.status, 'El servidor devolvió una respuesta inesperada. Inténtalo de nuevo.')
  return datos as T
}

async function peticionPdf(ruta: string): Promise<Blob> {
  const headers: Record<string, string> = {}
  const token = tokenStore.get()
  if (token) headers.Authorization = `Bearer ${token}`

  let resp: Response
  try {
    resp = await fetchApi(ruta, { method: 'GET', headers })
  } catch {
    throw new ApiError(0, mensajeSinConexion())
  }

  if (!resp.ok) {
    let d: { message?: string; error?: string; referencia?: string } = {}
    try { d = JSON.parse(await resp.text()) } catch { /* el error no vino como JSON */ }
    let mensaje = d.message || d.error || mensajePorEstado(resp.status)
    if (resp.status === 401 && token) onNoAutorizado?.()
    if (d.referencia) mensaje += ` (Ref: ${d.referencia})`
    throw new ApiError(resp.status, mensaje, { referencia: d.referencia })
  }
  if (!(resp.headers.get('Content-Type') ?? '').includes('application/pdf')) {
    throw new ApiError(resp.status, 'El servidor devolvió una respuesta inesperada. Inténtalo de nuevo.')
  }
  return resp.blob()
}

const get = <T,>(r: string) => peticion<T>(r)
const send = <T,>(method: string, r: string, body?: unknown) => peticion<T>(r, { method, body })

export const api = {
  // Autenticación
  login: (email: string, password: string) => send<Sesion>('POST', '/api/auth/login', { email, password }),
  registro: (d: RegistroData) => send<{ mensaje: string }>('POST', '/api/auth/registro', d),
  me: () => get<Omit<Sesion, 'token'>>('/api/auth/me'),

  // Catálogo (público)
  /** Con `todos` y token de ADMIN incluye los productos inhabilitados (panel de administración). */
  productos: (todos = false) => get<Producto[]>(`/api/v1/productos${todos ? '?todos=true' : ''}`),
  producto: (id: number | string) => get<Producto>(`/api/v1/productos/${id}`),
  categorias: () => get<Categoria[]>('/api/v1/categorias'),

  // Admin: productos
  crearProducto: (d: ProductoInput) => send<Producto>('POST', '/api/v1/productos', d),
  actualizarProducto: (id: number, d: ProductoInput) => send<Producto>('PUT', `/api/v1/productos/${id}`, d),
  cambiarActivoProducto: (id: number, activo: boolean) =>
    send<Producto>('PATCH', `/api/v1/productos/${id}/activo`, { activo }),
  subirImagenProducto: (id: number, archivo: File) => {
    const form = new FormData()
    form.append('imagen', archivo)
    return peticion<Producto>(`/api/v1/productos/${id}/imagen`, { method: 'POST', form })
  },

  // Admin: categorías
  crearCategoria: (d: { nombre: string; descripcion?: string }) => send<Categoria>('POST', '/api/v1/categorias', d),
  actualizarCategoria: (id: number, d: { nombre: string; descripcion?: string }) =>
    send<Categoria>('PUT', `/api/v1/categorias/${id}`, d),
  eliminarCategoria: (id: number) => send<void>('DELETE', `/api/v1/categorias/${id}`),
  subirImagenCategoria: (id: number, archivo: File) => {
    const form = new FormData()
    form.append('imagen', archivo)
    return peticion<Categoria>(`/api/v1/categorias/${id}/imagen`, { method: 'POST', form })
  },
  quitarImagenCategoria: (id: number) => send<Categoria>('DELETE', `/api/v1/categorias/${id}/imagen`),

  // Admin: usuarios y ventas
  usuarios: () => get<Usuario[]>('/api/v1/usuarios'),
  cambiarRol: (id: number, rol: Rol) => send<Usuario>('PATCH', `/api/v1/usuarios/${id}`, { rol }),
  eliminarUsuario: (id: number) => send<void>('DELETE', `/api/v1/usuarios/${id}`),
  ventas: () => get<Venta[]>('/api/v1/ventas'),
  productosVendidos: (desde?: string, hasta?: string) => {
    const q = new URLSearchParams()
    if (desde) q.set('desde', desde)
    if (hasta) q.set('hasta', hasta)
    return get<ProductosVendidos>(`/api/v1/dashboard/productos-vendidos?${q}`)
  },
  ingresoDiario: () => get<IngresoDiario>('/api/v1/dashboard/ingreso-diario'),
  tendencias: (agrupar: AgrupacionTendencia, desde?: string, hasta?: string) => {
    const q = new URLSearchParams({ agrupar })
    if (desde) q.set('desde', desde)
    if (hasta) q.set('hasta', hasta)
    return get<PuntoTendencia[]>(`/api/v1/dashboard/tendencias?${q}`)
  },

  ingresoPromedio: (desde?: string, hasta?: string) => {
    const q = new URLSearchParams()
    if (desde) q.set('desde', desde)
    if (hasta) q.set('hasta', hasta)
    return get<IngresoPromedio>(`/api/v1/dashboard/ingreso-promedio?${q}`)
  },
  concentracionIngresos: (desde?: string, hasta?: string) => {
    const q = new URLSearchParams()
    if (desde) q.set('desde', desde)
    if (hasta) q.set('hasta', hasta)
    return get<ConcentracionIngresos>(`/api/v1/dashboard/concentracion-ingresos?${q}`)
  },

  // Despacho (DESPACHADOR y ADMIN)
  pedidosDespacho: () => get<Venta[]>('/api/v1/despacho/pedidos'),
  cambiarEstadoPedido: (id: number, estado: string, nota?: string) =>
      send<Venta>('PATCH', `/api/v1/despacho/pedidos/${id}/estado`, { estado, nota: nota?.trim() || undefined }),
  eventosPedido: (id: number) => get<EnvioEvento[]>(`/api/v1/despacho/pedidos/${id}/eventos`),

  reporteDashboardPdf: (agrupar: AgrupacionTendencia, metrica: string, desde?: string, hasta?: string) => {
    const q = new URLSearchParams({ agrupar, metrica })
    if (desde) q.set('desde', desde)
    if (hasta) q.set('hasta', hasta)
    return peticionPdf(`/api/v1/dashboard/reporte-pdf?${q}`)
  },

  // Reembolsos (solo ADMIN)
  reembolsos: (estado?: string) => get<SolicitudReembolso[]>(`/api/v1/reembolsos${estado ? `?estado=${estado}` : ''}`),
  aprobarReembolso: (id: number, nota?: string) =>
    send<SolicitudReembolso>('POST', `/api/v1/reembolsos/${id}/aprobar`, { nota: nota?.trim() || undefined }),
  rechazarReembolso: (id: number, nota: string) =>
    send<SolicitudReembolso>('POST', `/api/v1/reembolsos/${id}/rechazar`, { nota: nota.trim() }),

  // Envíos: configuración (solo ADMIN)
  puntosReparto: () => get<PuntoReparto[]>('/api/v1/envios/puntos-reparto'),
  crearPuntoReparto: (d: PuntoRepartoInput) => send<PuntoReparto>('POST', '/api/v1/envios/puntos-reparto', d),
  actualizarPuntoReparto: (id: number, d: PuntoRepartoInput) =>
    send<PuntoReparto>('PUT', `/api/v1/envios/puntos-reparto/${id}`, d),
  activarPuntoReparto: (id: number, activo: boolean) =>
    send<PuntoReparto>('PATCH', `/api/v1/envios/puntos-reparto/${id}/activo`, { activo }),
  tarifasEnvio: () => get<TarifaEnvio[]>('/api/v1/envios/tarifas'),
  huecosTarifas: () => get<HuecoTarifa[]>('/api/v1/envios/tarifas/huecos'),
  crearTarifaEnvio: (d: TarifaEnvioInput) => send<TarifaEnvio>('POST', '/api/v1/envios/tarifas', d),
  actualizarTarifaEnvio: (id: number, d: TarifaEnvioInput) =>
    send<TarifaEnvio>('PUT', `/api/v1/envios/tarifas/${id}`, d),
  activarTarifaEnvio: (id: number, activo: boolean) =>
    send<TarifaEnvio>('PATCH', `/api/v1/envios/tarifas/${id}/activo`, { activo }),
  configEnvio: () => get<ConfigEnvio>('/api/v1/envios/configuracion'),
  guardarConfigEnvio: (d: ConfigEnvio) => send<ConfigEnvio>('PUT', '/api/v1/envios/configuracion', d),
  feriados: () => get<Feriado[]>('/api/v1/envios/feriados'),
  crearFeriado: (d: Feriado) => send<Feriado>('POST', '/api/v1/envios/feriados', d),
  eliminarFeriado: (fecha: string) => send<void>('DELETE', `/api/v1/envios/feriados/${fecha}`),

  // Cliente autenticado
  miPerfil: () => get<Perfil>('/api/v1/me'),
  actualizarPerfil: (d: { nombre: string; direccion: string; numeroTelefono: string }) =>
    send<Perfil>('PUT', '/api/v1/me', d),
  cambiarPassword: (d: { passwordActual: string; passwordNuevo: string; passwordConfirm: string }) =>
    send<{ mensaje: string }>('PUT', '/api/v1/me/password', d),
  misPedidos: () => get<Venta[]>('/api/v1/me/pedidos'),
  solicitarReembolso: (ventaId: number, motivo: string) =>
    send<SolicitudReembolso>('POST', `/api/v1/me/pedidos/${ventaId}/reembolso`, { motivo }),
  misReembolsos: () => get<SolicitudReembolso[]>('/api/v1/me/reembolsos'),
  seguimientoPedido: (id: number) => get<EnvioEvento[]>(`/api/v1/me/pedidos/${id}/seguimiento`),
  boletaPdf: (ventaId: number) => peticionPdf(`/api/v1/me/pedidos/${ventaId}/boleta-pdf`),
  facturaPdf: (ventaId: number) => peticionPdf(`/api/v1/me/pedidos/${ventaId}/factura-pdf`),
  // Pago
  direccionesDisponible: () => get<{ disponible: boolean }>('/api/v1/pedidos/direcciones/disponible'),
  direccionInversa: (latitud: number, longitud: number) =>
    get<Lugar>(`/api/v1/pedidos/direcciones/inversa?latitud=${latitud}&longitud=${longitud}`),
  sugerirDirecciones: (texto: string, token: string) =>
    get<Sugerencia[]>(`/api/v1/pedidos/direcciones/sugerencias?texto=${encodeURIComponent(texto)}&token=${encodeURIComponent(token)}`),
  detalleDireccion: (placeId: string, token: string) =>
    get<Lugar>(`/api/v1/pedidos/direcciones/detalle?placeId=${encodeURIComponent(placeId)}&token=${encodeURIComponent(token)}`),
  puntosRecojo: () => get<PuntoReparto[]>('/api/v1/pedidos/puntos-recojo'),
  cotizarEnvio: (items: { productoId: number; cantidad: number }[], destino: DestinoEnvio) =>
    send<Cotizacion>('POST', '/api/v1/pedidos/cotizar', { items, ...destino }),
  checkout: (
      items: { productoId: number; cantidad: number }[],
      entrega: EntregaCheckout,
      comprobante: ComprobanteCheckout = { tipoComprobante: 'BOLETA' },
  ) => send<CheckoutEmbebido>('POST', '/api/v1/pedidos/checkout', { items, ...entrega, ...comprobante }),
  confirmarPago: (sessionId: string) => send<Venta>('POST', '/api/v1/pedidos/confirmar', { sessionId }),
  // Comprobante: consulta de RUC en SUNAT (cliente con sesión)
  consultarRuc: (ruc: string) => get<RucInfo>(`/api/v1/ruc/${encodeURIComponent(ruc)}`),
}

// ---------------------------------------------------------------------------------------------
// Asistente con IA. Aparte de `peticion` a propósito: un 401 del bot NO cierra la sesión (puede ser un
// secreto JWT mal configurado en el bot y no un token vencido); el chat muestra un aviso y ya.
// Mayor que el presupuesto del servidor (BOT_CHAT_BUDGET_S, 50 s): el servidor responde con un aviso antes de que el navegador corte.
const ESPERA_BOT_MS = 65_000
const fetchBot = fetchConRespaldo(BOT_URLS, ESPERA_BOT_MS, true)

async function peticionBot<T>(ruta: string, { method = 'GET', body }: { method?: string; body?: unknown } = {}): Promise<T> {
  const headers: Record<string, string> = {}
  const token = tokenStore.get()
  if (token) headers.Authorization = `Bearer ${token}`
  if (body !== undefined) headers['Content-Type'] = 'application/json'

  let resp: Response
  try {
    resp = await fetchBot(ruta, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined })
  } catch {
    throw new ApiError(0, navigator.onLine === false ? mensajeSinConexion() : 'No se pudo conectar con el asistente.')
  }

  if (resp.status === 204) return undefined as T
  const texto = await resp.text()
  let datos: unknown = null
  if (texto) { try { datos = JSON.parse(texto) } catch { datos = null } }

  if (!resp.ok) {
    // FastAPI: { detail: "..." } (errores propios) o { detail: [ ... ] } (validación 422)
    const detalle = (datos as { detail?: unknown } | null)?.detail
    throw new ApiError(resp.status, typeof detalle === 'string' ? detalle : mensajePorEstado(resp.status))
  }
  return datos as T
}

export const bot = {
  /** Última conversación del cliente (para repintar el chat al volver). */
  historial: () => peticionBot<BotHistorial>('/history'),
  /** `nueva: true` abre una conversación nueva; si no, el servidor retoma la última. */
  chat: (message: string, conversationId: string | null, nueva: boolean) =>
    peticionBot<BotRespuesta>('/chat', { method: 'POST', body: { message, conversation_id: conversationId, new: nueva } }),
  /** Borra el historial y las preferencias que el asistente guardó del cliente. */
  olvidarme: () => peticionBot<void>('/me/data', { method: 'DELETE' }),
}
