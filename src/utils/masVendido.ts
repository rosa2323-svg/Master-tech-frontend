export interface TotalProducto {
    unidades: number
    ingreso: number
}

/**
 * Producto más vendido: el de más unidades. Si empatan en unidades, gana el que generó más dinero;
 * si también empatan en dinero, el de nombre primero en orden alfabético (así el resultado no depende
 * del orden en que llegaron las ventas). Es la misma regla que usa el backend en el top de productos.
 * Devuelve [nombre, unidades] o undefined si no hay ventas.
 */
export function productoMasVendido(porProducto: Map<string, TotalProducto>): [string, number] | undefined {
    const mejor = [...porProducto.entries()].sort(
        (a, b) => b[1].unidades - a[1].unidades || b[1].ingreso - a[1].ingreso || a[0].localeCompare(b[0]),
    )[0]
    return mejor ? [mejor[0], mejor[1].unidades] : undefined
}