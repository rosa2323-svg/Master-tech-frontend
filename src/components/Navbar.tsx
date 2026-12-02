import { useEffect, useMemo, useState, type MouseEvent } from 'react'
import { Link, NavLink, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Dropdown, Nav, Navbar as BsNavbar } from 'react-bootstrap'
import { useAuth } from '../context/AuthContext'
import { useCart } from '../context/CartContext'
import { useCatalog } from '../context/CatalogContext'
import { rutaCategoria } from '../utils/categorias'
import { normalizar } from '../utils/format'

export default function Navbar() {
  const { categorias, productos } = useCatalog()
  const { cuenta } = useCart()
  const { sesion, esAdmin, abrirLogin, logout } = useAuth()
  const esDespachador = sesion?.rol === 'DESPACHADOR'
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()

  const [expandido, setExpandido] = useState(false)
  const [texto, setTexto] = useState(location.pathname === '/buscar' ? params.get('query') ?? '' : '')
  const [verSugerencias, setVerSugerencias] = useState(false)

  useEffect(() => { setExpandido(false) }, [location.pathname])

  const sugerencias = useMemo(() => {
    const t = normalizar(texto)
    if (t.length < 2) return []
    const nombres = productos
        .filter(p => normalizar(p.nombre).includes(t) || normalizar(p.marca ?? '').includes(t) || normalizar(p.codigo ?? '').includes(t))
        .map(p => ({ tipo: 'producto' as const, id: p.id, etiqueta: p.nombre }))
        .slice(0, 5)
    const cats = categorias
        .filter(c => normalizar(c.nombre).includes(t))
        .map(c => ({ tipo: 'categoria' as const, id: c.id, etiqueta: c.nombre, ruta: rutaCategoria(c) }))
        .slice(0, 2)
    return [...nombres, ...cats]
  }, [texto, productos, categorias])

  const buscar = (t: string) => {
    const q = t.trim()
    if (!q) return
    setVerSugerencias(false)
    navigate(`/buscar?query=${encodeURIComponent(q)}`)
  }

  // Si ya estamos en el inicio baja directo; si no, el Link lleva a /#promociones y el Home hace el scroll.
  const irAPromociones = (e: MouseEvent) => {
    if (location.pathname === '/') {
      e.preventDefault()
      document.getElementById('promociones')?.scrollIntoView({ behavior: 'smooth' })
    }
    setExpandido(false)
  }

  return (
      <BsNavbar expand="xl" variant="dark" sticky="top" className="mt-nav"
                expanded={expandido} onToggle={setExpandido}>
        <div className="container">
          <BsNavbar.Brand as={Link} to="/" className="mt-nav-brand">
            <span className="mt-logo-master">MASTER</span>{' '}<span className="mt-logo-tech">TECH</span>
          </BsNavbar.Brand>
          <BsNavbar.Toggle aria-controls="navbarNav" />

          <BsNavbar.Collapse id="navbarNav">
            <Nav className="mt-nav-links">
              {categorias.map(c => (
                  <Nav.Link key={c.id} as={NavLink} to={rutaCategoria(c)}>
                    {c.nombre}
                  </Nav.Link>
              ))}
              <Link to="/#promociones" className="mt-nav-promo" onClick={irAPromociones}>Promociones</Link>
            </Nav>

            <div className="mt-nav-buscar">
              <input
                  type="search" placeholder="Buscar productos..." autoComplete="off"
                  aria-label="Buscar productos" value={texto}
                  onChange={e => { setTexto(e.target.value); setVerSugerencias(true) }}
                  onFocus={() => setVerSugerencias(true)}
                  onBlur={() => setTimeout(() => setVerSugerencias(false), 150)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); buscar(texto) }
                  }}
              />
              <button type="button" className="mt-nav-buscar-btn" aria-label="Buscar" onClick={() => buscar(texto)}>
                <i className="bi bi-search" />
              </button>
              {verSugerencias && sugerencias.length > 0 && (
                  <div className="list-group position-absolute w-100 mt-1 shadow-lg rounded-3"
                       style={{ zIndex: 1050 }}>
                    {sugerencias.map(s => (
                        <button key={`${s.tipo}-${s.id}`} type="button"
                                className="list-group-item list-group-item-action small"
                                onMouseDown={e => e.preventDefault()}
                                onClick={() => {
                                  setVerSugerencias(false)
                                  navigate(s.tipo === 'producto' ? `/producto/${s.id}` : s.ruta)
                                }}>
                          <i className={`bi ${s.tipo === 'producto' ? 'bi-box-seam' : 'bi-tag'} me-2 text-muted`} />
                          {s.etiqueta}
                        </button>
                    ))}
                  </div>
              )}
            </div>

            <div className="mt-nav-acciones">
              {sesion ? (
                  <Dropdown align="end">
                    <Dropdown.Toggle variant="link" className="mt-nav-user" aria-label="Mi cuenta">
                      <i className="bi bi-person-circle" />
                      <span>{sesion.nombre.split(' ')[0]}</span>
                    </Dropdown.Toggle>
                    <Dropdown.Menu className="mt-nav-menu">
                      <Dropdown.Item as={Link} to="/perfil"><i className="bi bi-person me-2" />Mi perfil</Dropdown.Item>
                      {esAdmin && (
                          <Dropdown.Item as={Link} to="/admin/productos"><i className="bi bi-speedometer2 me-2" />Panel admin</Dropdown.Item>
                      )}
                      {esDespachador && (
                          <Dropdown.Item as={Link} to="/despacho/pedidos"><i className="bi bi-truck me-2" />Despacho de pedidos</Dropdown.Item>
                      )}
                      <Dropdown.Divider />
                      <Dropdown.Item onClick={() => { logout(); navigate('/') }}>
                        <i className="bi bi-box-arrow-right me-2" />Cerrar sesión
                      </Dropdown.Item>
                    </Dropdown.Menu>
                  </Dropdown>
              ) : (
                  <a href="#login" className="mt-nav-icono" aria-label="Iniciar sesión"
                     onClick={e => { e.preventDefault(); abrirLogin() }}>
                    <i className="bi bi-person-circle" />
                  </a>
              )}

              <Link to="/carrito" className="mt-nav-icono" aria-label="Carrito">
                <i className="bi bi-cart3" />
                <span className="mt-nav-badge">{cuenta}</span>
              </Link>
            </div>
          </BsNavbar.Collapse>
        </div>
      </BsNavbar>
  )
}