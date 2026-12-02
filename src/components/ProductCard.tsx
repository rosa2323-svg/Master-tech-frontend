import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { Producto } from '../api/types'
import { useAlert } from '../context/AlertContext'
import { useCart } from '../context/CartContext'
import { formatoSoles, imagenProducto, IMG_DEFECTO, marcaDe, STOCK_BAJO } from '../utils/format'

export default function ProductCard({ producto, className = 'col-6 col-sm-4 col-md-3' }: { producto: Producto; className?: string }) {
  const { agregar } = useCart()
  const { mostrarAlerta } = useAlert()
  const [agregado, setAgregado] = useState(false)

  const agotado = producto.stock <= 0
  const ultimas = producto.stock > 0 && producto.stock <= STOCK_BAJO
  const detalle = `/producto/${producto.id}`

  const onAgregar = () => {
    const r = agregar(producto)
    if (!r.ok) { mostrarAlerta(r.mensaje ?? 'No se pudo agregar el producto.'); return }
    setAgregado(true)
    setTimeout(() => setAgregado(false), 900)
  }

  return (
      <div className={className}>
        <div className="mt-producto">
          <div className="mt-producto-top">
            {agotado ? <span className="mt-stock mt-stock-agotado">Agotado</span>
                : ultimas ? <span className="mt-stock mt-stock-bajo">Últimas {producto.stock}</span>
                    : <span className="mt-stock mt-stock-ok">En stock</span>}
            <span className="mt-producto-marca">{marcaDe(producto)}</span>
          </div>
          <Link to={detalle} className="mt-producto-img">
            <img src={imagenProducto(producto.imagenUrl)} alt={producto.nombre}
                 onError={e => { e.currentTarget.onerror = null; e.currentTarget.src = IMG_DEFECTO }} />
          </Link>
          <Link to={detalle} className="text-decoration-none text-reset">
            <p className="mt-producto-nombre">{producto.nombre}</p>
          </Link>
          <p className="mt-producto-precio">{formatoSoles(producto.precio)}</p>
          <button type="button" className="mt-btn-agregar" disabled={agotado || agregado} onClick={onAgregar}>
            {agregado
                ? <><i className="bi bi-check-lg me-1" />Agregado</>
                : <><i className="bi bi-cart-plus me-1" />{agotado ? 'Agotado' : 'Agregar al carrito'}</>}
          </button>
        </div>
      </div>
  )
}