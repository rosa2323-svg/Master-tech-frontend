import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Carousel, Modal } from 'react-bootstrap'
import type { Producto } from '../api/types'
import ProductCard from '../components/ProductCard'
import { useAuth } from '../context/AuthContext'
import { useCatalog } from '../context/CatalogContext'
import { categoriaPorPalabra, rutaCategoria } from '../utils/categorias'
import { formatoSoles, imagenProducto, IMG_DEFECTO } from '../utils/format'

const SUPABASE = 'https://fgxhqbwqjypgxwwafgam.supabase.co/storage/v1/object/public'
const BANNERS = ['Baner1.jpeg', 'Baner2.jpeg', 'Baner3.jpg'].map(n => `${SUPABASE}/Baners/${n}`)

// Promociones: de cada categoría se toma un producto real del catálogo. El precio "antes" es
// simulado (precio real + el recargo de abajo, redondeado) porque el backend aún no maneja descuentos.
const PROMOS = [
  { clave: 'laptop', icono: 'bi-laptop', palabras: ['laptop', 'computadora'], recargo: 0.12 },
  { clave: 'telefono', icono: 'bi-phone', palabras: ['telefono', 'celular'], recargo: 0.10 },
  { clave: 'consola', icono: 'bi-controller', palabras: ['consola'], recargo: 0.15 },
]

const BENEFICIOS = [
  { icono: 'bi-truck', titulo: 'Envío a domicilio', texto: 'Tarifa según tu distancia en Lima' },
  { icono: 'bi-shop', titulo: 'Recojo en tienda', texto: 'Retira tu pedido en nuestros almacenes' },
  { icono: 'bi-shield-lock', titulo: 'Pago 100% seguro', texto: 'Con tarjeta, procesado por Stripe' },
]

const MOTIVOS = [
  { icono: 'bi-playstation', titulo: 'Equipos 100% originales', texto: 'Dispositivos y consolas nuevas de fábrica, completamente sellados y con serial oficial de distribuidores verificados.' },
  { icono: 'bi-xbox', titulo: 'Envíos en Lima Metropolitana', texto: 'Entrega rápida y segura a todo Lima metropolitana con empaque protector de alta calidad y seguimiento en vivo.' },
  { icono: 'bi-nintendo-switch', titulo: 'Despacho y retiro inmediato', texto: 'Stock real en almacén central listo para entrega express el mismo día o recojo programado en tienda.' },
]

// Logos desde Simple Icons (cdn.simpleicons.org/<nombre>). `ancho` es el ancho del logo en px:
// los que son solo palabra (ASUS, Sony, Lenovo, Samsung) van más anchos que los redondos (Apple, HP).
// `color` fuerza el color de marca (hex sin #) cuando el original es blanco, como Sony.
// Logitech no existe en esa librería, por eso se queda como texto.
const MARCAS = [
  { nombre: 'ASUS ROG', logo: 'asus', ancho: 100 },
  { nombre: 'SONY', logo: 'sony', ancho: 100, color: '000000' },
  { nombre: 'APPLE', logo: 'apple', ancho: 32 },
  { nombre: 'LENOVO', logo: 'lenovo', ancho: 84 },
  { nombre: 'HP', logo: 'hp', ancho: 32 },
  { nombre: 'SAMSUNG', logo: 'samsung', ancho: 110 },
  { nombre: 'LOGITECH G' },
]

// Icono y subtítulo de cada categoría (se busca por palabra dentro del nombre que viene de la BD)
const META_CATEGORIA = [
  { clave: 'consola', icono: 'bi-controller', sub: 'PS5 · Xbox Series · Switch' },
  { clave: 'laptop', icono: 'bi-laptop', sub: 'Gaming · Ultrabooks · Pro' },
  { clave: 'celular', icono: 'bi-phone', sub: 'Apple · Samsung · Xiaomi' },
  { clave: 'juego', icono: 'bi-joystick', sub: 'Físicos · Digitales · Códigos' },
  { clave: 'periferico', icono: 'bi-headset', sub: 'Mecánicos · Wireless · Audio' },
]

const normalizar = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const metaCategoria = (nombre: string) => {
  const n = normalizar(nombre)
  return META_CATEGORIA.find(m => n.includes(m.clave))
}

const AVANCE_MS = 3500   // cada cuánto avanza solo el carrusel
const PAUSA_MS = 10000   // pausa tras tocar una flecha
const MAX_DESTACADOS = 10

// Logo de una marca; si no tiene logo o no carga, muestra el nombre en texto.
function Marca({ nombre, logo, ancho, color }: { nombre: string; logo?: string; ancho?: number; color?: string }) {
  const [falla, setFalla] = useState(false)
  if (!logo || falla) return <span className="mt-marca">{nombre}</span>
  return (
      <img className="mt-marca-logo" src={`https://cdn.simpleicons.org/${logo}${color ? `/${color}` : ''}`} alt={nombre} title={nombre}
           style={{ width: ancho }} loading="lazy" onError={() => setFalla(true)} />
  )
}

function Encabezado({ eyebrow, titulo, descripcion }: { eyebrow: string; titulo: string; descripcion?: string }) {
  return (
      <div className="mt-encabezado">
        <div>
          <span className="mt-eyebrow">{eyebrow}</span>
          <h2 className="mt-titulo">{titulo}</h2>
          {descripcion && <p className="mt-descripcion">{descripcion}</p>}
        </div>
      </div>
  )
}

function CarruselProductos({ productos }: { productos: Producto[] }) {
  const pista = useRef<HTMLDivElement>(null)
  const pausadoHasta = useRef(0)

  const mover = (dir: 1 | -1) => {
    const el = pista.current
    if (!el || el.children.length === 0) return
    const a = el.children[0] as HTMLElement
    const b = el.children[1] as HTMLElement | undefined
    const paso = b ? b.offsetLeft - a.offsetLeft : a.offsetWidth
    const alFinal = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4
    if (dir === 1 && alFinal) el.scrollTo({ left: 0, behavior: 'smooth' })
    else if (dir === -1 && el.scrollLeft <= 4) el.scrollTo({ left: el.scrollWidth, behavior: 'smooth' })
    else el.scrollBy({ left: dir * paso, behavior: 'smooth' })
  }

  // Al tocar una flecha el avance automático se detiene 10 s y luego sigue solo.
  const flecha = (dir: 1 | -1) => {
    pausadoHasta.current = Date.now() + PAUSA_MS
    mover(dir)
  }

  useEffect(() => {
    if (productos.length === 0 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = setInterval(() => {
      if (Date.now() >= pausadoHasta.current) mover(1)
    }, AVANCE_MS)
    return () => clearInterval(t)
  }, [productos.length])

  return (
      <>
        <div className="mt-encabezado">
          <div>
            <span className="mt-eyebrow">Nuestro catálogo</span>
            <h2 className="mt-titulo">Productos destacados</h2>
            <p className="mt-descripcion">Entrega express en Lima Metropolitana</p>
          </div>
        </div>
        <div className="mt-carrusel">
          <button type="button" className="mt-flecha-carrusel mt-flecha-izq" aria-label="Anterior" onClick={() => flecha(-1)}>
            <i className="bi bi-arrow-left" />
          </button>
          <div className="mt-carrusel-pista" ref={pista}>
            {productos.map(p => <ProductCard key={p.id} producto={p} className="mt-slide" />)}
          </div>
          <button type="button" className="mt-flecha-carrusel mt-flecha-der" aria-label="Siguiente" onClick={() => flecha(1)}>
            <i className="bi bi-arrow-right" />
          </button>
        </div>
      </>
  )
}

export default function Home() {
  const { productos, categorias, cargando, error } = useCatalog()
  const { loginAbierto } = useAuth()
  const { hash } = useLocation()
  const [promoPendiente, setPromoPendiente] = useState(false)
  const [promoVisible, setPromoVisible] = useState(false)

  useEffect(() => { document.title = 'MASTER TECH | Tienda Tecnológica' }, [])

  useEffect(() => {
    if (hash === '#promociones') document.getElementById('promociones')?.scrollIntoView({ behavior: 'smooth' })
  }, [hash])

  // Promoción emergente: aparece a los 3 s y espera si hay otro modal abierto.
  useEffect(() => {
    const t = setTimeout(() => setPromoPendiente(true), 3000)
    return () => clearTimeout(t)
  }, [])
  useEffect(() => {
    if (promoPendiente && !loginAbierto) { setPromoVisible(true); setPromoPendiente(false) }
  }, [promoPendiente, loginAbierto])

  // Productos del carrusel: con stock, repartidos entre categorías para que haya variedad.
  const destacados = useMemo(() => {
    const porCategoria = new Map<number, Producto[]>()
    productos.filter(p => p.activo !== false && p.stock > 0).forEach(p => {
      porCategoria.set(p.categoriaId, [...(porCategoria.get(p.categoriaId) ?? []), p])
    })
    const listas = [...porCategoria.values()]
    const resultado: Producto[] = []
    for (let i = 0; resultado.length < MAX_DESTACADOS && listas.some(l => i < l.length); i++) {
      listas.forEach(l => { if (i < l.length && resultado.length < MAX_DESTACADOS) resultado.push(l[i]) })
    }
    return resultado
  }, [productos])

  // Promociones: el producto más caro disponible (con stock y foto) de cada categoría.
  const promos = useMemo(() => PROMOS.flatMap(cfg => {
    const categoria = categoriaPorPalabra(categorias, ...cfg.palabras)
    if (!categoria) return []
    const producto = productos
        .filter(p => p.categoriaId === categoria.id && p.activo !== false && p.stock > 0 && p.imagenUrl)
        .sort((a, b) => b.precio - a.precio)[0]
    if (!producto) return []
    const antes = Math.ceil((producto.precio * (1 + cfg.recargo)) / 10) * 10
    return [{ ...cfg, categoria, producto, antes }]
  }), [categorias, productos])

  return (
      <div className="mt-home">
        {/* Banner */}
        <Carousel className="mt-banner" interval={5000}>
          {BANNERS.map((src, i) => (
              <Carousel.Item key={src}>
                <img src={src} className="d-block w-100" alt={`Banner ${i + 1}`} />
              </Carousel.Item>
          ))}
        </Carousel>

        {/* Beneficios */}
        <section className="mt-beneficios">
          <div className="container">
            <div className="mt-beneficios-grid">
              {BENEFICIOS.map(b => (
                  <div className="mt-beneficio" key={b.titulo}>
                    <div className="mt-beneficio-icono"><i className={`bi ${b.icono}`} /></div>
                    <div>
                      <p className="mt-beneficio-titulo">{b.titulo}</p>
                      <p className="mt-beneficio-texto">{b.texto}</p>
                    </div>
                  </div>
              ))}
            </div>
          </div>
        </section>

        {/* Categorías */}
        <section className="mt-seccion mt-seccion-gris">
          <div className="container">
            <Encabezado
                eyebrow="Catálogo Master Tech"
                titulo="Nuestras categorías"
                descripcion="Hardware de alto desempeño, periféricos de precisión y las mejores consolas de última generación garantizadas."
            />
            <div className="mt-categorias-grid">
              {categorias.map(c => {
                const imagen = c.imagenUrl || productos.find(p => p.categoriaId === c.id && p.imagenUrl)?.imagenUrl
                const meta = metaCategoria(c.nombre)
                return (
                    <Link to={rutaCategoria(c)} className="mt-cat-card" key={c.id}>
                      <div className="mt-cat-img">
                        <span className="mt-cat-icono"><i className={`bi ${meta?.icono ?? 'bi-grid'}`} /></span>
                        <img src={imagen ? imagenProducto(imagen) : IMG_DEFECTO} alt={c.nombre}
                             onError={e => { e.currentTarget.onerror = null; e.currentTarget.src = IMG_DEFECTO }} />
                      </div>
                      <div>
                        <p className="mt-cat-nombre">{c.nombre}</p>
                        {meta && <p className="mt-cat-sub">{meta.sub}</p>}
                      </div>
                    </Link>
                )
              })}
            </div>
          </div>
        </section>

        {/* Los más vendidos */}
        <section className="mt-seccion">
          <div className="container">
            {cargando ? (
                <p className="text-center text-muted">Cargando productos…</p>
            ) : error ? (
                <div className="alert alert-danger text-center">{error}</div>
            ) : (
                <CarruselProductos productos={destacados} />
            )}
          </div>
        </section>

        {/* Por qué elegir */}
        <section className="mt-seccion mt-seccion-gris mt-porque">
          <div className="container">
            <div className="mt-porque-grid">
              <div className="mt-garantia">
                <img src={`${SUPABASE}/Baners/mario_yoshi.png`} alt="Mario y Yoshi" className="mt-garantia-img" />
              </div>

              <div>
                <span className="mt-eyebrow">Compra 100% segura</span>
                <h2 className="mt-titulo">Por qué elegir Master Tech</h2>
                <p className="mt-descripcion">Entrega express en Lima Metropolitana</p>
                <div className="mt-motivos-lista">
                  {MOTIVOS.map((m, i) => (
                      <article className="mt-motivo" key={m.titulo}>
                        <div className="mt-motivo-icono"><i className={`bi ${m.icono}`} /></div>
                        <div>
                          <h3 className="mt-motivo-titulo">{m.titulo}</h3>
                          <p className="mt-motivo-texto">{m.texto}</p>
                        </div>
                        <span className="mt-motivo-num">{String(i + 1).padStart(2, '0')}</span>
                      </article>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Promociones: productos reales del catálogo; el precio "antes" es simulado */}
        {promos.length > 0 && (
            <section className="mt-promos" id="promociones">
              <div className="container">
                <div className="mt-promos-cabecera">
                  <span className="mt-eyebrow mt-eyebrow-centrado">Ahorro máximo</span>
                  <h2 className="mt-promos-titulo">Nuestras promociones disponibles</h2>
                  <p className="mt-promos-sub">Productos seleccionados con descuentos especiales en tecnología de vanguardia.</p>
                </div>

                <div className="mt-packs-grid">
                  {promos.map(p => (
                      <article className="mt-pack" key={p.clave}>
                        <div className="mt-pack-cabecera">
                          <i className={`bi ${p.icono}`} />{p.categoria.nombre}
                        </div>
                        <div className="mt-pack-cuerpo">
                          <Link to={`/producto/${p.producto.id}`} className="mt-pack-img">
                            <img src={imagenProducto(p.producto.imagenUrl)} alt={p.producto.nombre}
                                 onError={e => { e.currentTarget.onerror = null; e.currentTarget.src = IMG_DEFECTO }} />
                          </Link>
                          <div className="mt-pack-titulo-fila">
                            <h3 className="mt-pack-titulo">{p.producto.nombre}</h3>
                            <span className="mt-etiqueta">Ahorra {formatoSoles(p.antes - p.producto.precio)}</span>
                          </div>
                          {p.producto.descripcion && <p className="mt-pack-desc">{p.producto.descripcion}</p>}
                          <div className="mt-pack-precio">
                            <span className="mt-pack-precio-label">Precio de oferta:</span>
                            <span className="mt-pack-precio-valor">
                        <span className="mt-pack-precio-antes">{formatoSoles(p.antes)}</span>
                              {formatoSoles(p.producto.precio)}
                      </span>
                          </div>
                          <Link to={`/producto/${p.producto.id}`} className="mt-btn-pack">
                            <i className="bi bi-bag me-2" />Comprar ahora
                          </Link>
                        </div>
                      </article>
                  ))}
                </div>
              </div>
            </section>
        )}

        {/* Marcas */}
        <section className="mt-marcas">
          <div className="container">
            <p className="mt-marcas-label">Distribuidores autorizados de las mejores marcas mundiales</p>
            <div className="mt-marcas-lista">
              {MARCAS.map(m => <Marca key={m.nombre} {...m} />)}
            </div>
          </div>
        </section>

        <Modal show={promoVisible} onHide={() => setPromoVisible(false)} centered contentClassName="border-0 shadow-lg rounded-4">
          <div className="d-flex justify-content-end p-3">
            <button type="button" className="btn-close" aria-label="Cerrar" onClick={() => setPromoVisible(false)} />
          </div>
          <div className="modal-body text-center p-4 pt-0">
            <p className="text-secondary small text-uppercase fw-semibold mb-3" style={{ letterSpacing: '1px' }}>
              ¡Nuevo Lanzamiento en Master Tech!
            </p>
            <div className="d-flex justify-content-center mb-4">
              <img src="https://fgxhqbwqjypgxwwafgam.supabase.co/storage/v1/object/public/Productos/prod_0e882f18-463d-4316-ae96-7bde3156523c.jpg" className="img-fluid rounded-3 shadow-sm" style={{ maxHeight: '400px' }} alt="Promo" />
            </div>
            <p className="fs-5 px-3 mb-4" style={{ fontWeight: 400, lineHeight: 1.4 }}>
              iPhone 17 Pro max ya está disponible. <br /><strong>¡No te quedes sin el tuyo!</strong>
            </p>
            <Link to="/buscar?query=iphone" onClick={() => setPromoVisible(false)}
                  className="btn btn-danger rounded-pill px-5 py-2 fw-bold shadow-sm">Llévame allí</Link>
          </div>
        </Modal>
      </div>
  )
}