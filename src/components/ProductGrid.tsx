import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Offcanvas } from 'react-bootstrap'
import type { Producto } from '../api/types'
import { marcaDe, STOCK_BAJO } from '../utils/format'
import ProductCard from './ProductCard'

const PASO = 10

type Estado = 'stock' | 'ultimas' | 'agotado'
type Orden = 'defecto' | 'menor' | 'mayor' | 'nombre'

const ESTADOS: { clave: Estado; texto: string }[] = [
  { clave: 'stock', texto: 'En stock' },
  { clave: 'ultimas', texto: 'Últimas unidades' },
  { clave: 'agotado', texto: 'Agotado' },
]

// Mismas reglas que usa la tarjeta del producto para mostrar su etiqueta.
const estadoDe = (p: Producto): Estado =>
    p.stock <= 0 ? 'agotado' : p.stock <= STOCK_BAJO ? 'ultimas' : 'stock'

const soles = (n: number) => `S/ ${n.toLocaleString('es-PE')}`

function Seccion({ titulo, abierta, onToggle, children }: {
  titulo: string
  abierta: boolean
  onToggle: () => void
  children: ReactNode
}) {
  return (
      <div className="mt-filtro">
        <button type="button" className={`mt-filtro-cab${abierta ? '' : ' cerrado'}`} onClick={onToggle} aria-expanded={abierta}>
          {titulo}<i className="bi bi-chevron-up" />
        </button>
        {abierta && <div className="mt-filtro-cuerpo">{children}</div>}
      </div>
  )
}

export default function ProductGrid({ productos, termino, filtros = true }: {
  productos: Producto[]
  termino?: string
  /** false = solo la grilla, sin el panel de filtros ni el orden. */
  filtros?: boolean
}) {
  const [marcasSel, setMarcasSel] = useState<string[]>([])
  const [rango, setRango] = useState<[number, number] | null>(null)
  const [estadosSel, setEstadosSel] = useState<Estado[]>([])
  const [orden, setOrden] = useState<Orden>('defecto')
  const [abiertas, setAbiertas] = useState({ marca: true, precio: true, stock: true })
  const [drawer, setDrawer] = useState(false)

  // Precio máximo del conjunto (redondeado a la centena), marcas y estados con su cantidad.
  const tope = useMemo(
      () => Math.max(100, Math.ceil(Math.max(0, ...productos.map(p => p.precio)) / 100) * 100),
      [productos],
  )
  const marcas = useMemo(() => {
    const cuenta = new Map<string, number>()
    productos.forEach(p => cuenta.set(marcaDe(p), (cuenta.get(marcaDe(p)) ?? 0) + 1))
    return [...cuenta.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  }, [productos])
  const cuentaEstados = useMemo(() => {
    const c: Record<Estado, number> = { stock: 0, ultimas: 0, agotado: 0 }
    productos.forEach(p => { c[estadoDe(p)] += 1 })
    return c
  }, [productos])

  // Al cambiar de categoría o de búsqueda, los filtros y el orden vuelven a empezar.
  const firma = productos.map(p => p.id).join(',')
  useEffect(() => {
    setMarcasSel([])
    setRango(null)
    setEstadosSel([])
    setOrden('defecto')
  }, [firma])

  const [min, max] = rango ?? [0, tope]
  const precioActivo = min > 0 || max < tope
  const activos = marcasSel.length + (precioActivo ? 1 : 0) + estadosSel.length

  const visibles = useMemo(() => {
    const lista = productos.filter(p =>
        (marcasSel.length === 0 || marcasSel.includes(marcaDe(p))) &&
        p.precio >= min && p.precio <= max &&
        (estadosSel.length === 0 || estadosSel.includes(estadoDe(p))),
    )
    if (orden === 'menor') return [...lista].sort((a, b) => a.precio - b.precio)
    if (orden === 'mayor') return [...lista].sort((a, b) => b.precio - a.precio)
    if (orden === 'nombre') return [...lista].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
    return lista
  }, [productos, marcasSel, min, max, estadosSel, orden])

  const limpiar = () => { setMarcasSel([]); setRango(null); setEstadosSel([]) }
  const alternar = (clave: 'marca' | 'precio' | 'stock') => setAbiertas(a => ({ ...a, [clave]: !a[clave] }))
  const alternarMarca = (m: string) =>
      setMarcasSel(s => (s.includes(m) ? s.filter(x => x !== m) : [...s, m]))
  const alternarEstado = (e: Estado) =>
      setEstadosSel(s => (s.includes(e) ? s.filter(x => x !== e) : [...s, e]))

  if (productos.length === 0) {
    return (
        <div className="row g-4">
          <div className="col-12 text-center py-5">
            <i className="bi bi-search fs-1 text-muted" />
            <h5 className="mt-3 text-muted">
              No encontramos productos{termino ? <> para <strong>"{termino}"</strong></> : null}
            </h5>
            <p className="text-muted small">Intenta con otro término o explora nuestras categorías.</p>
          </div>
        </div>
    )
  }

  if (!filtros) {
    return (
        <div className="row g-4">
          {productos.map(p => <ProductCard key={p.id} producto={p} />)}
        </div>
    )
  }

  const pmin = (min / tope) * 100
  const pmax = (max / tope) * 100

  // El mismo contenido se usa en la barra lateral (escritorio) y en el cajón (celular).
  const panel = (conTitulo: boolean) => (
      <>
        {conTitulo && <h2 className="mt-filtros-titulo">Filtros</h2>}

        <Seccion titulo="Marca" abierta={abiertas.marca} onToggle={() => alternar('marca')}>
          {marcas.map(([nombre, cantidad]) => (
              <label className="mt-check" key={nombre}>
                <input type="checkbox" checked={marcasSel.includes(nombre)} onChange={() => alternarMarca(nombre)} />
                {nombre}<small>{cantidad}</small>
              </label>
          ))}
        </Seccion>

        <Seccion titulo="Precio" abierta={abiertas.precio} onToggle={() => alternar('precio')}>
          <div className="mt-rango">
            <div className="mt-rango-pista"
                 style={{ background: `linear-gradient(to right, #e2e8f0 ${pmin}%, var(--mt-rojo) ${pmin}%, var(--mt-rojo) ${pmax}%, #e2e8f0 ${pmax}%)` }} />
            <input type="range" min={0} max={tope} step={PASO} value={min} aria-label="Precio mínimo"
                   onChange={e => setRango([Math.min(Number(e.target.value), max - PASO), max])} />
            <input type="range" min={0} max={tope} step={PASO} value={max} aria-label="Precio máximo"
                   onChange={e => setRango([min, Math.max(Number(e.target.value), min + PASO)])} />
          </div>
          <div className="mt-rango-etiquetas"><span>{soles(min)}</span><span>{soles(max)}</span></div>
        </Seccion>

        <Seccion titulo="Disponibilidad" abierta={abiertas.stock} onToggle={() => alternar('stock')}>
          {ESTADOS.map(e => (
              <label className={`mt-check${cuentaEstados[e.clave] === 0 ? ' vacio' : ''}`} key={e.clave}>
                <input type="checkbox" checked={estadosSel.includes(e.clave)} onChange={() => alternarEstado(e.clave)} />
                {e.texto}<small>{cuentaEstados[e.clave]}</small>
              </label>
          ))}
        </Seccion>
      </>
  )

  return (
      <div className="mt-catalogo">
        <aside className="mt-filtros">{panel(true)}</aside>

        <div>
          <div className="mt-catalogo-barra">
          <span className="mt-catalogo-total">
            {visibles.length} {visibles.length === 1 ? 'producto' : 'productos'}
          </span>
            <div className="mt-catalogo-acciones">
              {activos > 0 && <button type="button" className="mt-limpiar" onClick={limpiar}>Limpiar filtros</button>}
              <label className="mt-orden">
                <span>Ordenar por</span>
                <select value={orden} onChange={e => setOrden(e.target.value as Orden)}>
                  <option value="defecto">Recomendados</option>
                  <option value="menor">Precio: menor a mayor</option>
                  <option value="mayor">Precio: mayor a menor</option>
                  <option value="nombre">Nombre (A-Z)</option>
                </select>
              </label>
              <button type="button" className="mt-btn-filtros" onClick={() => setDrawer(true)}>
                <i className="bi bi-sliders" />Filtros
                {activos > 0 && <span className="mt-btn-filtros-num">{activos}</span>}
              </button>
            </div>
          </div>

          {visibles.length === 0 ? (
              <div className="text-center py-5">
                <h5 className="text-muted">No hay productos con esos filtros</h5>
                <button type="button" className="mt-limpiar" onClick={limpiar}>Limpiar filtros</button>
              </div>
          ) : (
              <div className="row g-4">
                {visibles.map(p => (
                    <ProductCard key={p.id} producto={p} className="col-6 col-md-4 col-lg-6 col-xl-4 col-xxl-3" />
                ))}
              </div>
          )}
        </div>

        <Offcanvas show={drawer} onHide={() => setDrawer(false)} placement="start">
          <Offcanvas.Header closeButton>
            <Offcanvas.Title className="mt-filtros-titulo-cajon">Filtros</Offcanvas.Title>
          </Offcanvas.Header>
          <Offcanvas.Body>
            {panel(false)}
            <button type="button" className="btn btn-dark w-100 mt-3" onClick={() => setDrawer(false)}>
              Ver {visibles.length} {visibles.length === 1 ? 'producto' : 'productos'}
            </button>
          </Offcanvas.Body>
        </Offcanvas>
      </div>
  )
}