# POS Tienda

## Seguridad

Consulta [el informe de seguridad](SECURITY-REVIEW.md) para el estado de los
23 controles revisados, correcciones, limitaciones y comandos de pruebas.
Los tokens se validan contra el estado y rol actuales del usuario; los
reembolsos consideran el descuento global y no pueden superar el total
cobrado; no se permite cancelar ventas con devoluciones registradas.
Estas correcciones no requieren migracion SQL. Despliega backend y frontend
juntos para mostrar el importe reembolsable actualizado.

## Desarrollo local sin MySQL ni Docker

El perfil `dev-h2` permite probar el backend con Java 17 y H2 en memoria, sin
instalar un servidor de base de datos. Maven necesita descargar dependencias
mediante el registro autorizado en el equipo. No es un perfil de produccion ni
una certificacion de compatibilidad con MySQL.

Desde la raiz del proyecto, en **CMD**:

```bat
cd pos.tienda
set /p "POS_LOCAL_ADMIN_PASSWORD=Elige una clave local de al menos 12 caracteres: "
mvnw.cmd -Pdev-h2 spring-boot:run -Dspring-boot.run.profiles=dev-h2
```

La entrada de `set /p` es visible en la terminal. No uses una clave corporativa
ni una de produccion. La variable solo afecta a esa terminal y sus procesos;
no guardes contrasenas en el repositorio. Si la clave falta o tiene menos de
12 caracteres, el backend no arranca.

En otra terminal, desde la raiz:

```bat
cd frontend
set "VITE_API_URL=http://127.0.0.1:8080/api"
npm run dev -- --host 127.0.0.1
```

Abre `http://127.0.0.1:5173` e inicia sesion con **`admin.local`** y la clave
que elegiste. El backend escucha solo en `127.0.0.1:8080`; el frontend utiliza
`http://localhost:8080/api` por defecto. Si tienes `VITE_API_URL` configurada,
ajustala a `http://127.0.0.1:8080/api` y reinicia Vite. El perfil permite CORS
desde localhost y 127.0.0.1 en el puerto 5173.

Se crea solo el administrador; puedes dar de alta productos y demas datos
desde la aplicacion. **Al detener el backend se pierde toda la base local**;
al reiniciarlo se crea de nuevo y hay que iniciar sesion otra vez. Para probar
offline entre reinicios, usa un perfil de navegador de pruebas sin operaciones
pendientes: el diario del navegador no se elimina al reiniciar H2.

Se requieren tanto `-Pdev-h2` (dependencia Maven de H2) como
`-Dspring-boot.run.profiles=dev-h2` (configuracion Spring). Sin activarlos, no
se cambia la configuracion normal de MySQL ni se crea este administrador.
No ejecutes las migraciones manuales de MySQL contra H2.

## Calidad y analisis Sonar

Analiza codigo propio; no edites dependencias para corregir observaciones de
Sonar. `.vscode\settings.json` excluye `node_modules`, `dist` y `target` del
analisis independiente de SonarQube for IDE. Si se usa modo conectado,
configura esas mismas exclusiones en el proyecto SonarQube/SonarCloud, que
puede controlar el alcance desde el servidor. Los avisos en copias de
`flatted.php` o `flatted.py` dentro de dependencias deben resolverse por alcance,
no modificando los paquetes instalados.

Desde la raiz, con las herramientas autorizadas del equipo:

```bat
npm --prefix frontend run lint
npm --prefix frontend run build
mvn -f pos.tienda\pom.xml test
```

Para validar persistencia, rollback, concurrencia y orden de la cola offline,
usa `/tests/offline.html` con Vite en un perfil de navegador nuevo y aislado,
sin sesion ni datos del negocio. La sincronizacion conserva el envio secuencial:
espera confirmacion y escritura local antes de enviar la siguiente operacion,
incluido el cierre. No debe convertirse en `Promise.all` para eliminar avisos
de `await` dentro de bucles.

La preferencia de movimiento reducido desactiva animaciones y transiciones
sin ocultar los indicadores de carga. El ancho del ticket sigue siendo de
80 mm; el tamano de pagina se selecciona en el controlador de la impresora,
ya que CSS no permite `size: 80mm auto`.

Vuelve a ejecutar el analisis de Sonar en el IDE despues de los cambios; ni un
build ni ESLint certifican por si solos que todas sus reglas esten resueltas.
El hotspot de CSRF requiere revision humana del modelo de autenticacion,
no activar/desactivar la proteccion solo para quitar el aviso.

## Caja, compras y devoluciones

La vista **Ventas** muestra debajo de la caja las ultimas 10 ventas confirmadas
por el servidor, ordenadas por fecha e ID descendentes. Incluye folio, fecha,
cliente, vendedor, detalle desplegable de articulos, pago, total y estado.
Se actualiza al cobrar, sincronizar o pulsar **Actualizar**. Las operaciones
offline pendientes no aparecen hasta recibir confirmacion del servidor.
Administradores y encargados pueden pulsar **Devolver** en ventas completadas:
se abre Devoluciones con el folio precargado para buscar la venta y revisar sus
devoluciones previas antes de autorizar otra.

Los módulos operativos agregados están disponibles para usuarios autenticados:

- **Caja** (`/caja`): cada empleado abre su propio turno con un fondo, registra aportaciones, retiros y gastos, y lo cierra con efectivo contado. Las salidas no pueden superar el efectivo disponible. Las ventas en efectivo, salidas manuales y reembolsos en efectivo se concilian en el esperado; administradores y encargados pueden consultar las diferencias de todos los turnos.
- **Compras** (`/compras`): administrador/encargado crea órdenes a proveedores y registra recepciones parciales. Se actualiza el stock solo por mercancía buena; cantidades dañadas, observaciones y costo real quedan guardados por recepción. El costo de compra actual del producto refleja el costo unitario de la última recepción.
- **Devoluciones** (`/devoluciones`): administrador/encargado puede devolver parcialmente artículos de una venta completada. El backend calcula el importe, controla cantidades previamente devueltas y repone stock solo si el artículo se marca para reingreso. Reembolsos en efectivo se registran como salida del turno actual; los de tarjeta/transferencia deben ejecutarse también en la terminal o banco.

Todos los importes y usuarios se validan en backend; caja y transacciones de inventario se ejecutan en transacciones con bloqueos de filas. Las rutas de compras/devoluciones están restringidas a administrador y encargado.

### Actualización de base de datos

Antes de desplegar esta versión:

1. Realiza y verifica un respaldo de MySQL.
2. Ejecuta una sola vez, contra la base de datos existente, el script [V20261027_01__caja_compras_devoluciones.sql](./pos.tienda/src/main/resources/db/manual/V20261027_01__caja_compras_devoluciones.sql).
3. Despliega backend y frontend juntos y prueba apertura/cierre, recepción parcial y devolución en una base de pruebas.

El proyecto todavía no incorpora un ejecutor automático de migraciones; no despliegues código que use estas entidades sin aplicar primero el SQL.

## Continuidad sin internet: caja preparada

La continuidad es **opt-in por turno y navegador**. La caja preparada guarda primero las
operaciones en IndexedDB, reserva stock/efectivo local y después intenta sincronizar.
La misma ruta se usa con y sin conexión: una respuesta perdida no genera una clave
nueva ni una segunda venta. El servidor serializa operaciones del empleado y guarda
la confirmación en la misma transacción que los cambios de caja/inventario.

### Preparación y uso

1. Respaldar la base y aplicar, después del script anterior,
   [V20261027_02__operacion_offline.sql](./pos.tienda/src/main/resources/db/manual/V20261027_02__operacion_offline.sql).
2. Desplegar el frontend compilado (`npm run build`) mediante HTTPS o localhost.
   `VITE_API_URL` permite configurar la URL del backend al compilar. El servidor del
   frontend debe resolver rutas como `/ventas` al documento principal. Configurar
   CORS en backend para el origen real; el valor actual está limitado al entorno local.
3. Iniciar sesión online, abrir caja y pulsar **Preparar turno online**. Esperar que
   aparezcan el folio del diario y su vigencia. En producción se espera también la
   instalación del service worker; la aplicación debe haberse cargado online al menos
   una vez. No usar navegación privada ni borrar datos del sitio.
4. Continuar en el mismo navegador y equipo. El diario permite ventas **en efectivo,
   a público en general y a precios base congelados**, aportaciones, gastos y retiros.
   No aplica promociones ni descuentos del flujo online normal. La autorización para
   nuevas capturas dura 24 horas desde la preparación.
5. Al recuperar conexión se reintenta al abrir la aplicación, al detectar reconexión,
   cada 30 segundos y mediante **Sincronizar pendientes**. No basta con que el navegador
   diga que tiene red: cada operación necesita confirmación de la API. Una sesión JWT
   vencida requiere iniciar sesión de nuevo con el mismo empleado.
6. El cierre se guarda provisionalmente y bloquea nuevos movimientos. Se sincroniza
   después de todas las operaciones anteriores. Los folios definitivos y el resultado
   del cierre se consultan después de recibir confirmación.

El panel conserva los identificadores, comprobantes y folios del turno después de
recargar. Permite exportar el diario a JSON para respaldo/conciliación; **ese archivo
no es una función de restauración automática**. Al preparar el siguiente turno se
archiva el diario anterior en IndexedDB. Cerrar sesión no borra el diario y no se
permite cambiar a otro empleado con un turno local activo o pendientes.

### Límites y conflictos

- Una preparación pertenece a un dispositivo/navegador por turno; no se puede abrir
  el mismo turno en otro equipo. Varias cajas desconectadas no comparten stock en
  tiempo real. Las pestañas del mismo origen comparten las reservas mediante una
  transacción IndexedDB, pero no equivalen a equipos independientes coordinados.
- No borrar un pendiente, editar sus importes/ID ni volver a cobrar cuando falta
  confirmación. Si el servidor detecta stock insuficiente, usuario desactivado,
  fecha no autorizada o contenido distinto bajo la misma clave, detiene la cola y
  muestra el motivo. El registro queda local, **no se descarta ni se contabiliza como
  sincronizado**. Exportar el diario y solicitar conciliación; esta versión no incluye
  un asistente para forzar ventas con stock negativo ni para importar respaldos.
- Los informes del servidor solo conocen lo ya sincronizado. Las ventas usan su fecha
  de captura; el registro de sincronización conserva también la fecha de recepción.
  Los pendientes locales aparecen en el panel, no en los informes centralizados.
- Un catálogo preparado no recibe nuevas existencias/precios durante ese turno.
  Compras/recepciones y administración siguen siendo operaciones online. El turno
  preparado no admite cobros bancarios, ajustes genéricos ni devoluciones desde su
  caja hasta cerrar y sincronizar. Las ventas de turnos preparados no se cancelan:
  usar devolución autorizada desde un turno online posterior.
- Login y apertura offline no están incluidos. Si nunca se preparó el equipo, no
  hay operación offline. Vite dev no proporciona la carga de la aplicación sin red;
  probar esa parte con el build de producción y el service worker.
- Se solicita almacenamiento persistente al navegador y commits IndexedDB estrictos,
  pero esto no sustituye respaldos. Borrado del perfil, avería de disco, falta de
  espacio o políticas de limpieza pueden impedir o destruir el almacenamiento local.
  Un regulador no mantiene encendida la computadora: usar un UPS/no-break.

### Validación

- Backend: `mvn -f pos.tienda\pom.xml -Dtest=OfflineIntegrationTest,SecurityConfigTest test`.
  La integración usa **H2 en memoria, no la base del negocio**. Cubre reintentos
  concurrentes, claves con contenido distinto, rollback, secuencia, precios congelados,
  dispositivo, stock insuficiente, efectivo y cierre.
- Diario local: con Vite ejecutándose, abrir `/tests/offline.html` en **un perfil de
  navegador nuevo y aislado**, sin datos ni sesión del negocio. La página utiliza
  IndexedDB real y una API simulada para probar persistencia, reservas concurrentes,
  confirmación perdida, cierre y aislamiento de usuario. Rechaza perfiles ya ocupados.
- Carga del build: `npm run build` y `node tests/serve-build.cjs` desde frontend.
  El servidor auxiliar solo escucha en `127.0.0.1:4175`, termina a los tres minutos y
  puede detenerse mediante `/__test_stop`. Preparar el service worker, detener ese
  servidor y recargar para comprobar la carga desde caché.
- **Antes del piloto:** aplicar ambas migraciones en MySQL de pruebas y repetir el
  circuito real con N ventas, movimientos, cortes de API, reinicio de navegador,
  reconexión y cierre. Verificar importes, existencias y confirmaciones exactamente
  una vez. H2 y API simulada no certifican la migración ni el comportamiento de MySQL.