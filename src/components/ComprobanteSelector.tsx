import type { RucInfo } from '../api/types'
import { useEffect, useRef, useState } from 'react'


export interface SeleccionComprobante {
    tipoComprobante: 'BOLETA' | 'FACTURA'
    rucCliente?: string
    razonSocial?: string
    direccionFiscal?: string
    /** BOLETA siempre es válida; FACTURA solo cuando SUNAT confirmó el RUC. */
    valido: boolean
}

interface Props {
    consultarRuc: (ruc: string) => Promise<RucInfo>
    onCambio: (seleccion: SeleccionComprobante) => void
}

const PESOS = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2]

/** Mismo control que el backend: 11 dígitos, empieza con 10 o 20 y el dígito verificador cuadra. */
function rucConFormato(ruc: string): boolean {
    if (!/^(10|20)\d{9}$/.test(ruc)) return false
    const suma = PESOS.reduce((acc, p, i) => acc + Number(ruc[i]) * p, 0)
    let d = 11 - (suma % 11)
    if (d === 10) d = 0
    if (d === 11) d = 1
    return d === Number(ruc[10])
}

export default function ComprobanteSelector({ consultarRuc, onCambio }: Props) {
    const [tipo, setTipo] = useState<'BOLETA' | 'FACTURA'>('BOLETA')
    const [ruc, setRuc] = useState('')
    const [info, setInfo] = useState<RucInfo | null>(null)
    const [buscando, setBuscando] = useState(false)
    const [error, setError] = useState('')

    // Guardamos la función en un ref para que el efecto no se repita si el padre la recrea.
    const consultarRef = useRef(consultarRuc)
    consultarRef.current = consultarRuc

    // Al completar los 11 dígitos se consulta SUNAT automáticamente.
    useEffect(() => {
        setInfo(null)
        setError('')
        setBuscando(false)
        if (tipo !== 'FACTURA' || ruc.length !== 11) return
        if (!rucConFormato(ruc)) {
            setError('El RUC no es válido. Revisa los 11 dígitos.')
            return
        }
        let vigente = true
        setBuscando(true)
        consultarRef.current(ruc)
            .then(r => { if (vigente) setInfo(r) })
            .catch(e => { if (vigente) setError(e instanceof Error ? e.message : 'No se pudo consultar el RUC.') })
            .finally(() => { if (vigente) setBuscando(false) })
        return () => { vigente = false }
    }, [tipo, ruc])

    // Avisa al padre qué se eligió y si ya se puede pagar.
    useEffect(() => {
        if (tipo === 'BOLETA') {
            onCambio({ tipoComprobante: 'BOLETA', valido: true })
        } else {
            onCambio({
                tipoComprobante: 'FACTURA',
                rucCliente: ruc,
                razonSocial: info?.razonSocial,
                direccionFiscal: info?.direccion,
                valido: info !== null,
            })
        }
    }, [tipo, ruc, info, onCambio])

    return (
        <div className="mb-3">
            <div className="fw-semibold mb-2"><i className="bi bi-receipt me-1" />Comprobante</div>
            <div className="btn-group w-100 mb-2" role="group" aria-label="Tipo de comprobante">
                {(['BOLETA', 'FACTURA'] as const).map(t => (
                    <button key={t} type="button"
                            className={`btn btn-sm ${tipo === t ? 'btn-dark' : 'btn-outline-dark'}`}
                            onClick={() => setTipo(t)}>
                        {t === 'BOLETA' ? 'Boleta' : 'Factura'}
                    </button>
                ))}
            </div>

            {tipo === 'FACTURA' && (
                <div>
                    <label className="form-label small mb-1" htmlFor="ruc-cliente">RUC</label>
                    <input id="ruc-cliente" className="form-control form-control-sm mb-2"
                           inputMode="numeric" maxLength={11} placeholder="11 dígitos"
                           value={ruc} onChange={e => setRuc(e.target.value.replace(/\D/g, ''))} />

                    {buscando && <p className="small text-muted mb-2"><i className="bi bi-hourglass-split me-1" />Consultando SUNAT…</p>}
                    {error && <p className="small text-danger mb-2"><i className="bi bi-exclamation-circle me-1" />{error}</p>}

                    {info && (
                        <>
                            <label className="form-label small mb-1" htmlFor="ruc-razon">Razón social</label>
                            <input id="ruc-razon" className="form-control form-control-sm mb-2" value={info.razonSocial} readOnly />
                            <label className="form-label small mb-1" htmlFor="ruc-dir">Dirección fiscal</label>
                            <input id="ruc-dir" className="form-control form-control-sm mb-1" value={info.direccion} readOnly />
                            <p className="small text-success mb-0"><i className="bi bi-check-circle-fill me-1" />RUC verificado en SUNAT</p>
                        </>
                    )}
                </div>
            )}
        </div>
    )
}