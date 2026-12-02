import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useCatalog } from '../context/CatalogContext'
import { rutaCategoria } from '../utils/categorias'

export default function Footer() {
  const { categorias } = useCatalog()
  const { esAdmin } = useAuth()

  return (
      <footer className="mt-footer">
        <div className="container">
          <div className="mt-footer-grid">
            <div>
              <div className="mt-footer-logo"><span className="mt-logo-master">MASTER</span>{' '}<span className="mt-logo-tech">TECH</span></div>
              <p className="mt-footer-texto">
                Tu tienda tecnológica de confianza en Perú. Consolas, laptops, celulares, juegos y periféricos al mejor precio.
              </p>
              <div className="mt-footer-sociales">
                <a href="#" className="mt-footer-social" aria-label="Facebook"><i className="bi bi-facebook" /></a>
                <a href="#" className="mt-footer-social" aria-label="Instagram"><i className="bi bi-instagram" /></a>
                <a href="#" className="mt-footer-social" aria-label="TikTok"><i className="bi bi-tiktok" /></a>
              </div>
            </div>

            <div>
              <h6 className="mt-footer-titulo">Tienda</h6>
              <ul className="mt-footer-lista">
                {categorias.map(c => (
                    <li key={c.id}><Link to={rutaCategoria(c)} className="mt-footer-link">{c.nombre}</Link></li>
                ))}
              </ul>
            </div>

            <div>
              <h6 className="mt-footer-titulo">Empresa</h6>
              <ul className="mt-footer-lista">
                <li><Link to="/nosotros" className="mt-footer-link">Nosotros</Link></li>
                <li><Link to="/mision" className="mt-footer-link">Misión y Visión</Link></li>
                <li><Link to="/perfil" className="mt-footer-link">Mi perfil</Link></li>
                <li><Link to="/terminos" className="mt-footer-link">Términos y Condiciones</Link></li>
                {esAdmin && <li><Link to="/admin/productos" className="mt-footer-link">Gestión de productos</Link></li>}
              </ul>
            </div>

            <div>
              <h6 className="mt-footer-titulo">Contacto</h6>
              <ul className="mt-footer-lista mt-footer-contacto">
                <li><i className="bi bi-geo-alt-fill" />Lima, Perú</li>
                <li><i className="bi bi-envelope-fill" />soporte@mastertech.pe</li>
                <li><i className="bi bi-telephone-fill" />+51 999 888 777</li>
                <li><i className="bi bi-clock-fill" />Lun - Sáb: 9:00 - 20:00</li>
              </ul>
            </div>
          </div>

          <div className="mt-footer-base">
            © {new Date().getFullYear()} Master Tech Perú S.A.C. Todos los derechos reservados.
          </div>
        </div>
      </footer>
  )
}