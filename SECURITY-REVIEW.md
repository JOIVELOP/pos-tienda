# Informe de seguridad

Fecha: 2026-11-30.

## Alcance y resultado

Revision estatica del backend Spring Boot y del frontend React/Vite, con
correcciones de los tres hallazgos confirmados por la revision y pruebas de
regresion agregadas. **Las correcciones estan implementadas, no certificadas por
ejecucion.** La politica del equipo impide a esta herramienta ejecutar
PowerShell; los intentos de Maven y del build frontend no llegaron a arrancar.
No se intento eludir esa politica.

No fue posible consultar el estado/diff ni el historial Git, ejecutar un
analizador de secretos o dependencias, inspeccionar MySQL ni verificar un
despliegue real. Este documento no certifica que los 23 controles esten
completos ni que el sistema este listo para produccion. Las observaciones de
infraestructura son requisitos pendientes, no vulnerabilidades demostradas de
un entorno que no se ha podido inspeccionar.

## Hallazgos corregidos en codigo

Las rutas de esta tabla son relativas a
`pos.tienda\src\main\java\com\pos\pos\tienda`. Las lineas corresponden a los
puntos de control tras las correcciones y pueden variar con cambios futuros.

| # | Severidad | Archivo | Lineas | Hallazgo y correccion | Confianza |
|---|-----------|---------|--------|-----------------------|-----------|
| 1 | HIGH | `security\JwtFilter.java` | 43-51 | El rol del JWT permitia conservar privilegios tras una degradacion o desactivacion. Ahora cada peticion con JWT valido consulta la cuenta: rechaza usuarios inexistentes/inactivos y utiliza el rol vigente en servidor. | 9/10 |
| 2 | MEDIUM | `service\impl\DevolucionServiceImpl.java` | 64-67, 105-131 | El reembolso no descontaba el descuento global. Ahora se distribuye el total efectivamente cobrado entre las lineas y se limita el reembolso acumulado al total de la venta. | 10/10 |
| 3 | MEDIUM | `service\impl\VentaServiceImpl.java` | 239-242 | Cancelar una venta ya devuelta podia duplicar la reposicion de stock. Ahora se impide cancelar cualquier venta con devoluciones, bajo el mismo bloqueo de venta utilizado por las devoluciones. | 9/10 |

Ejemplo del segundo hallazgo: una venta de 100 con descuento autorizado de 99
no puede reembolsar 100: el importe distribuido es 1. La distribucion usa limites
acumulados redondeados a centavos, por ID de detalle, para que la suma coincida
con el total cobrado. Cada devolucion parcial consume solo el saldo restante.
El mismo calculo se usa para ventas existentes y para el importe reembolsable
mostrado en Devoluciones; no se reescriben ventas historicas.

Si hay datos historicos con reembolsos excesivos, el control evita nuevos
reembolsos por encima del total; **no revierte movimientos anteriores**. Esos
casos requieren conciliacion. No se debe corregir caja o inventario mediante
ediciones SQL improvisadas.

Cambios de endurecimiento adicionales:

- CORS conserva origenes explicitos y limita cabeceras a `Authorization`,
  `Content-Type` y `Accept`. No permite credenciales de cookies: el cliente usa
  Bearer en la cabecera, no sesiones mediante cookies.
- `.gitignore` excluye archivos `.env` y metadatos locales `.idea` en la raiz.
  Esto previene nuevas incorporaciones accidentales, **no elimina archivos
  previamente versionados ni borra secretos del historial**.

## Estado de los 23 controles solicitados

| # | Control | Evidencia y estado real |
|---|---------|------------------------|
| 1 | Autenticacion solida | JWT firmado y con expiracion; cuenta activa y rol actual comprobados por peticion tras la correccion. No hay MFA, revocacion por cierre de sesion ni invalidacion de todos los tokens por cambio de contrasena. El frontend guarda el token en localStorage: un XSS podria robarlo. Sigue pendiente endurecer el ciclo de vida de sesiones y la politica de contrasenas. |
| 2 | Claves API fuera del codigo | `JwtUtil` recibe secreto/expiracion de propiedades; el perfil H2 genera una clave efimera. No se certifica ausencia de secretos en todos los archivos o historial. Cualquier `VITE_*` se incluye en el cliente y debe considerarse publico, nunca un almacen de secretos. |
| 3 | Base de datos protegida | H2 de desarrollo es en memoria, backend ligado a loopback y consola H2 desactivada. No se verificaron permisos, red, TLS, backups ni usuario de MySQL productivo. Usar usuario de aplicacion sin privilegios de administrador y red privada, no acceso publico. |
| 4 | Contrasenas con hash | `SecurityConfig`, `UsuarioServiceImpl`, `AuthServiceImpl` y `LocalH2Config` usan BCrypt para crear/comprobar claves. No se inspecciono la base real para descartar hashes o claves antiguas. `UsuarioDTO` aun acepta claves de seis caracteres: el hash no sustituye una politica de contrasenas adecuada. |
| 5 | Validacion en servidor | Controladores con `@Valid`, restricciones DTO y comprobaciones de negocio. Ventas verifican cantidades, stock, usuario y descuento autorizado. No equivale a demostrar que cada entrada posible este cubierta; quedan pruebas de limites y fuzzing para un entorno ejecutable. |
| 6 | XSS | React renderiza texto escapado; no se localizaron `dangerouslySetInnerHTML` ni `innerHTML` en el codigo fuente del frontend examinado. No hay CSP explicita del servidor que sirve la SPA. No se hizo prueba de navegador; la proteccion de React no elimina todos los vectores XSS. |
| 7 | Actividad rara | Hay logs de intentos de login y operaciones, y se agregaron avisos de rechazo de tokens/cancelaciones/reembolsos. No se verificaron SIEM, alertas, retencion, control de acceso a logs ni un registro de auditoria inmutable. No registrar JWT, passwords, secretos ni cuerpos completos de autenticacion. |
| 8 | Rutas administrativas | `SecurityConfig` protege usuarios con ADMINISTRADOR y compras/devoluciones/reportes con los roles correspondientes. `RoleRoute` es solo UX; no sustituye al backend. El rol vigente ahora se obtiene de la base. Pruebas HTTP de degradacion y cuenta inactiva agregadas, sin ejecutar. |
| 9 | Consultas parametrizadas | Repositorios Spring Data/JPA y JPQL con parametros como `:id`, `:username`. No se localizaron consultas nativas dinamicas en la busqueda de fuentes. No se ha ejecutado un test de inyeccion contra el despliegue. |
| 10 | Variables de entorno | Se agregaron exclusiones Git para `.env`; `VITE_API_URL` es publico por diseno. La configuracion local/real y la pertenencia de archivos al indice Git no pudieron auditarse. Mantener secretos del backend en un gestor autorizado; no usar valores de prueba en produccion. |
| 11 | Limites de peticiones | No se encontro rate limiting en la aplicacion. No se inspecciono el proxy. **Pendiente prioritario:** limitar login y operaciones costosas por IP/cuenta con almacenamiento compartido si hay varias instancias y respuesta 429. Requiere acordar umbrales y proxy de confianza; no se impusieron limites arbitrarios ni bloqueos de cuentas que faciliten denegacion de servicio. |
| 12 | CORS restringido | Origenes explicitos configurables, cabeceras reducidas y cookies deshabilitadas. H2 permite solo localhost/127.0.0.1:5173. En produccion configurar unicamente el origen HTTPS real; CORS no autentica clientes no navegador ni reemplaza autorizacion. |
| 13 | Cabeceras de seguridad | Spring Security mantiene sus cabeceras por defecto, sin desactivarlas; se agregaron aserciones de nosniff y DENY. HSTS solo corresponde a peticiones HTTPS. Pendiente comprobar proxy y cabeceras de la SPA, incluida CSP; una cabecera de la API no protege automaticamente el documento servido por otro origen. |
| 14 | Cookies de sesion seguras | El flujo actual es STATELESS con Bearer y localStorage, no cookies de sesion. No se introdujeron cookies para aparentar cumplimiento. Si se migra a cookies, definir HttpOnly, Secure, SameSite, Path, caducidad y proteccion CSRF junto con el nuevo flujo. |
| 15 | CSRF | Desactivado en Spring; el cliente envia JWT por Authorization de forma explicita y no por cookies automaticas. No se activo CSRF de formularios indiscriminadamente porque romperia la API. Revaluar obligatoriamente si se habilitan cookies, Basic u otra credencial automatica. Esto no protege contra XSS. |
| 16 | Recuperacion con caducidad | No se encontro un flujo de recuperacion de contrasenas. No hay enlaces que se puedan afirmar protegidos. Para incorporarlo: token aleatorio de un uso almacenado como hash, expiracion, respuestas no enumerables, rate limiting y revocacion de sesiones. Pendiente definir canal autorizado de entrega. |
| 17 | Precios y pagos servidor | Ventas recalculan precios/promociones/totales y restringen descuentos manuales por rol. Se corrigieron reembolsos y doble reposicion. Registrar TARJETA/TRANSFERENCIA **no comprueba un pago bancario**: no se observo integracion de pasarela; requiere conciliacion o confirmacion autenticada del proveedor, segun el flujo real del negocio. |
| 18 | Depuracion en produccion | El perfil H2 es opt-in y no debe usarse en produccion. Maven incluye DevTools; Spring Boot normalmente lo excluye del archivo ejecutable, pero no se verifico un artefacto. No se inspeccionaron argumentos JVM, logging ni configuracion productiva. No desplegar Vite dev, H2, consola/debug/JDWP o `ddl-auto=create-drop` en produccion. |
| 19 | Dependencias vulnerables | No se pudieron ejecutar auditorias ni verificar advisories/versiones resueltas; Vite 4 merece revision por antiguedad, sin atribuir aqui una CVE no verificada. No se actualizaron versiones a ciegas ni se ejecuto `audit fix --force`. Auditar npm y Maven con herramientas corporativas autorizadas y probar las actualizaciones. |
| 20 | Paquetes sin uso | No se completo un analisis de uso ni se retiraron paquetes sin prueba. jsPDF y AutoTable se usan en Reportes y no son inutiles. DevTools/Lombok/dependencias de pruebas no se deben eliminar solo por no tener imports de runtime. |
| 21 | Archivos expuestos | Se encontro `frontend\public\reporte_tienda.pdf`: Vite copia public al build y puede servir ese PDF sin autenticacion. No se inspecciono su contenido, no se afirma que contenga datos reales y no se borro un archivo del usuario. Debe clasificarse antes del despliegue y retirarse de public si no es deliberadamente publico. No se audito el docroot real: nunca servir la raiz Git, `.env`, `.npmrc`, `.idea`, backups ni SQL de negocio. |
| 22 | Secretos en historial Git | **No verificable** por el bloqueo de ejecucion. `.gitignore` no sanea el historial. Ejecutar un escaner aprobado con salida redactada sobre todo el historial y artefactos, sin enviar codigo ni credenciales a servicios externos no autorizados. |
| 23 | Revocar/rotar comprometidas | No se identifico una credencial productiva concreta cuya exposicion se haya confirmado y no se tiene acceso al proveedor. **No se revoco ni roto ninguna clave externa.** Ante un hallazgo real, revocar en el emisor, emitir/reconfigurar la sustituta, invalidar sesiones afectadas y revisar accesos; limpiar Git sin revocar no basta. |

## Pruebas agregadas y modificadas

**Estado: NO EJECUTADAS.** Las siguientes son coberturas escritas, no resultados
aprobados:

| Archivo | Proteccion cubierta |
|---------|---------------------|
| `JwtFilterTest.java` | Token antiguo de administrador usa el rol actual; cuenta desactivada/eliminada rechazada; tokens caducados y firmados con otra clave no autentican. |
| `SecurityConfigTest.java` | HTTP 403 para administrador degradado; HTTP 401 para cuenta desactivada; CORS permitido/rechazado; ausencia de permiso de cookies; cabeceras por defecto. Conserva pruebas de autorizacion de empleados/encargados. |
| `ImportesReembolsoTest.java` | Distribucion determinista del descuento entre articulos, suma exacta de centavos y comportamiento sin descuento global. |
| `DevolucionServiceImplTest.java` | Reembolso limitado al cobro tras descuento, ultimo parcial con centavos restantes y rechazo antes de modificar caja/inventario cuando se supera el total acumulado. |
| `VentaServiceImplTest.java` | Cancelacion rechazada si existen devoluciones, sin tocar stock. Conserva controles previos de precios, descuentos, cantidades y cancelacion idempotente. |
| `LocalH2IntegrationTest.java` | Venta de 100 con descuento de 99 reembolsa 1; devolver y luego cancelar no duplica stock; cancelar y luego devolver tampoco. Conserva login BCrypt/JWT, CORS y limite de ventas recientes. |

Desde CMD, en la raiz del proyecto y con un Maven autorizado disponible:

```bat
mvn -f pos.tienda\pom.xml -Pdev-h2 -Dtest=JwtFilterTest,SecurityConfigTest,ImportesReembolsoTest,VentaServiceImplTest,DevolucionServiceImplTest,LocalH2IntegrationTest,OfflineIntegrationTest test
npm --prefix frontend run build
```

La integracion usa H2, no la base del negocio. Verificar los resultados de ambos
comandos; no considerar un arranque parcial o la existencia de las pruebas como
evidencia de que pasaron. Estos comandos no ejecutan auditorias de dependencias
ni escaneos de historial.

## Pendientes antes de produccion

Priorizar rate limiting, politica de contrasenas y ciclo de vida/revocacion de
sesiones; clasificar el PDF publico; ejecutar pruebas y auditorias con las
herramientas autorizadas; verificar HTTPS, cabeceras de SPA/proxy, MySQL y
gestor de secretos. Definir recuperacion de cuentas, monitorizacion y
verificacion de pagos conforme al despliegue real.

Reiniciar/desplegar backend y frontend juntos: Devoluciones consume el nuevo
campo `importeReembolsable`. No se requieren cambios de esquema para estas
tres correcciones.
