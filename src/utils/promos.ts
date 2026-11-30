import type { Producto } from '../api/types'
import { categoriaPorPalabra } from './categorias'

export const DESCUENTO = 15

// Una promoción por cada una de estas categorías.
const PROMOS = [
    { clave: 'laptop', icono: 'bi-laptop', palabras: ['laptop', 'computadora'] },
    { clave: 'telefono', icono: 'bi-phone', palabras: ['telefono', 'celular'] },
    { clave: 'consola', icono: 'bi-controller', palabras: ['consola'] },
]

// En promoción: el producto más caro disponible (con stock y foto) de cada categoría.
export function obtenerPromos(categorias: Parameters<typeof categoriaPorPalabra>[0], productos: Producto[]) {
    return PROMOS.flatMap(cfg => {
        const categoria = categoriaPorPalabra(categorias, ...cfg.palabras)
        if (!categoria) return []
        const producto = productos
            .filter(p => p.categoriaId === categoria.id && p.activo !== false && p.stock > 0 && p.imagenUrl)
            .sort((a, b) => b.precio - a.precio)[0]
        if (!producto) return []
        const antes = Math.round((producto.precio / (1 - DESCUENTO / 100)) * 2) / 2 // termina en .00 o .50
        return [{ ...cfg, categoria, producto, antes }]
    })
}