![Entorno-alert · Mapa de incidentes y alertas](docs/entorno-alert.png)

# Entorno-alert

Mapa local de incidencias y servicios de emergencia en España. Proyecto independiente inspirado en [Alerta-Spain](https://github.com/javierb507/Alerta-Spain). Reutiliza el cálculo de distancia de su módulo de geografía y mantiene la búsqueda por radio.

**En una emergencia llama al [112](https://europa.eu/youreurope/citizens/travel/security-and-emergencies/emergency/faq/index_es.htm).** Los resultados dependen de la publicación de terceros, pueden llegar tarde y no garantizan la ausencia de riesgos. No hay acceso a despachos del 112 ni a todos los incidentes locales.

[Versión 1.0.0](https://github.com/javierb507/Entorno-alert/tree/v1.0.0) · [Próximas funciones y Wayback](TODO.md) · [Seguridad](SECURITY.md)

## Capturas

Vistas de ejemplo del 14 de diciembre de 2026. Las cifras corresponden al momento de la captura.

![Mapa de España con alertas meteorológicas, de tráfico, incendios y seísmos](docs/capturas/espana.jpg)

| Transporte público | Radio de 10 km | Servicios cercanos |
| --- | --- | --- |
| [![Estado del transporte](docs/capturas/transporte.jpg)](docs/capturas/transporte.jpg) | [![Mapa móvil de Alcalá de Henares](docs/capturas/radio.jpg)](docs/capturas/radio.jpg) | [![Servicios ordenados por distancia](docs/capturas/servicios.jpg)](docs/capturas/servicios.jpg) |

## Ejecución

Con Node.js 22.12 o posterior, ejecuta desde esta carpeta

```sh
npm ci
npm run dev
```

Abre [http://127.0.0.1:5173/](http://127.0.0.1:5173/). Para probar la compilación local ejecuta `npm run build` y luego `npm start` (puerto 4173). Ambos modos incluyen el servidor de consultas en `/api`. Publicar solo `dist` en GitHub Pages dejaría fuera ese servidor.

## Probar GitHub Pages en local

La variante estática funciona en la ruta de proyecto `/Entorno-alert/`. Con las dependencias instaladas y Python 3 disponible, ejecuta

```sh
npm run build:pages
npm run preview:pages
```

Abre [la vista previa](http://127.0.0.1:5190/Entorno-alert/). En otra terminal, con Chromium de Playwright instalado, ejecuta `npm run test:pages`. La prueba usa un servidor de archivos sin middleware de Vite.

- La compilación genera `dist-pages/Entorno-alert/`. Esa carpeta es la raíz del sitio. El directorio de servicios se carga una vez por sesión de página. Los avisos se leen de `data/snapshot.json`.
- El navegador comprueba cada tres minutos si hay una copia nueva. El botón de actualizar vuelve a leer la copia publicada. Para renovarla localmente ejecuta `node scripts/pages.mjs` en otra terminal. Si todas las fuentes fallan, la generación devuelve un error.
- Cada fuente conserva su hora de consulta. Al superar los diez minutos se ocultan sus avisos. El directorio permanece disponible. La generación no crea un historial para Wayback.
- Antes de publicar, comprueba los permisos de redistribución, la atribución y la minimización de datos por fuente. Revisa las variables `VITE_` de la compilación. Todo el contenido del directorio publicado será descargable.

[GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) sirve archivos estáticos. Para una demostración se puede publicar una copia bajo demanda. Para mantener los avisos actualizados conviene alojar la recopilación en un servicio independiente que publique el JSON por HTTPS y permita su lectura desde el origen del mapa. Esta variante lee los JSON del mismo sitio. La integración con un servicio externo queda pendiente.

Los [trabajos programados de GitHub Actions](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule) tienen un intervalo mínimo de cinco minutos y pueden retrasarse. Antes de automatizar la publicación conviene medir el tiempo de consulta, despliegue y caché, además de revisar los [límites de Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits). Esta prueba no activa despliegues ni tareas programadas.

### Comprobación y publicación opcional

El [flujo de Pages](.github/workflows/pages.yml) comprueba la rama `feature/pages-preview` en Ubuntu. Ejecuta las pruebas, genera la copia y la abre con Chromium usando un servidor de archivos. El resumen de GitHub Actions distingue fuentes consultadas sin registros y fuentes sin respuesta. Esta comprobación no publica archivos.

Cuando el flujo llegue a `main`, se podrá ejecutar desde **Actions → Entorno-alert · GitHub Pages → Run workflow**. Por defecto solo comprueba. Para desplegar una copia pública después de revisar las fuentes, configura **Settings → Pages → Source → GitHub Actions**, selecciona `main` y marca la opción de publicación. La publicación es puntual. Sin otra ejecución, la copia caduca y el directorio sigue disponible.

## Probar en el móvil

Ejecuta `npm run mobile` en el ordenador y abre en el móvil la dirección que imprime la terminal. Ambos deben estar en la misma red Wi-Fi de confianza y la red debe permitir conexiones entre dispositivos. El servidor de prueba escucha en el puerto 5180 de una dirección IPv4 privada y limita el acceso a su subred. Cualquier dispositivo de esa subred puede consultar la aplicación. Si hay varias interfaces, indica la dirección deseada con `MOBILE_IP`. Usa Ctrl+C para detenerlo.

1. Por HTTP pulsa **Elegir zona**, desplaza el mapa hasta centrar la mira y pulsa **Buscar en esta zona**. También puedes buscar por municipio.
2. Ajusta el radio en el buscador. Pulsa **Lista** para consultar los resultados ordenados por distancia y **Mapa** para volver al mapa.
3. En una conexión [segura](https://developer.mozilla.org/es/docs/Web/API/Geolocation/getCurrentPosition), pulsa **Mi ubicación** y concede permiso para obtener una posición puntual. El acceso al GPS desde el teléfono requiere HTTPS con un certificado válido y de confianza para la dirección elegida. El comando admite las rutas `MOBILE_CERT` y `MOBILE_KEY` fuera del repositorio. La excepción de localhost solo sirve en el dispositivo que ejecuta el servidor.

## Mapas

- Sin clave se utiliza el [mapa base del IGN](https://www.ign.es/) mediante Leaflet, con la opción de vista satélite de Esri. El botón de capas permite cambiar de mapa.
- En HTTPS o localhost, en **Capas del mapa → Google Maps** puedes introducir una clave de navegador para la sesión de la pestaña. La aplicación intenta usar Google y vuelve al IGN si falla la carga o la autorización.
- Para configurarlo de forma persistente, copia `.env.example` a `.env.local`, asigna `VITE_GOOGLE_MAPS_KEY` y reinicia el servidor. Configura tu propio `VITE_GOOGLE_MAP_ID` si distribuyes el proyecto. El valor de demostración permite probar los [marcadores avanzados](https://developers.google.com/maps/documentation/javascript/advanced-markers/start).
- Google requiere un proyecto con facturación y [Maps JavaScript API](https://developers.google.com/maps/documentation/javascript/get-api-key) habilitada. La clave del navegador es visible al cliente. [Restríngela](https://developers.google.com/maps/api-security-best-practices) a esta API y a los orígenes permitidos, por ejemplo `http://127.0.0.1:5173/*`. El uso puede generar costes. Nunca uses una clave privada de servidor.
- Las fichas abren Google Maps por coordenadas. Las instalaciones ofrecen indicaciones. Estas acciones funcionan sin configurar la API del mapa integrado.

## Uso

Busca un municipio, usa el botón de ubicación o desplaza el mapa y pulsa **Buscar en esta zona**. El radio inicial es de 25 km. El selector junto al buscador permite elegir entre 500 m y 300 km. La elección se conserva al cambiar de sección. Los números de las pestañas cuentan todos los resultados geolocalizados en el radio antes de filtrar por categoría, fuente o guardados. Si faltan datos, aparece una elipsis o un signo + junto al recuento parcial. Las distancias son en línea recta al punto indicado o al límite de una zona meteorológica. Si el centro está dentro de la zona, la distancia es cero. En los tramos viales se toma un punto de referencia.

Alterna entre **Alertas**, **Comunicados**, **Transporte**, **Energía** y **Servicios**. En móvil usa **Lista** para consultar las fichas. Los grupos de una categoría indican su total. Un signo + indica puntos adicionales de varias categorías. Amplía el mapa para separarlos. En la lista, Destacadas prioriza una incidencia por categoría y ordena el resto según relevancia y fecha. Esta ordenación no constituye una escala oficial de gravedad.

La ubicación se solicita al pulsar el botón correspondiente. Las distancias y búsquedas se calculan en el navegador. Los proveedores de cartografía reciben solicitudes de la zona visible. Los identificadores de los guardados se almacenan en el navegador y las fichas caducadas dejan de aparecer.

## Comunicados oficiales

La pestaña **Comunicados** reúne publicaciones de la [Policía Nacional](https://www.policia.es/_es/comunicacion_salaprensa.php), la [Guardia Civil](https://web.guardiacivil.es/es/destacados/noticias/index.html), la [Ertzaintza](https://www.ertzaintza.euskadi.eus/lfr/web/ertzaintza/ultimas-noticias), [Protección Civil](https://www.proteccioncivil.es/sala-de-prensa/notas-prensa), el [112 de Canarias](https://www.112canarias.com/112/noticias/) y el [Ayuntamiento de Alcalá de Henares](https://www.ayto-alcaladehenares.es/).

También incluye los avisos ciudadanos de [INCIBE](https://www.incibe.es/ciudadania/avisos) y las alertas alimentarias de [AESAN](https://www.aesan.gob.es/alertas/alertas-alimentarias) bajo **Seguridad**.

Los filtros distinguen robos y hurtos, seguridad, cortes y otros avisos. Se revisan los últimos titulares disponibles de cada organismo y se descartan los que superan los 30 días. El número de entradas publicadas en cada portada es limitado. No es un archivo completo ni una relación de incidentes activos. La fecha es la de publicación. Para conocer el estado y los detalles consulta el enlace oficial.

Solo se coloca un marcador cuando se puede asociar la publicación con un municipio. El marcador representa el municipio de referencia y el radio se calcula respecto a ese punto. Las notas municipales de Alcalá se asocian a Alcalá de Henares. Las publicaciones regionales sin municipio y las ambiguas se mantienen en la lista de toda España. La selección por palabras y la identificación de municipios pueden contener errores.

## Transporte

- [Renfe Cercanías](https://data.renfe.com/dataset/incidencias-avisos) publica avisos GTFS-RT. Se filtran por periodo de vigencia y se distinguen los de accesibilidad. Los avisos con una única estación conocida aparecen en el mapa. Las líneas o tramos sin un punto único permanecen en la lista. Los nombres de líneas y posiciones se extraen del [GTFS de Cercanías](https://ssl.renfe.com/ftransit/Fichero_CER_FOMENTO/fomento_transit.zip) de Renfe, diciembre de 2026. Para regenerarlos usa `python3 scripts/renfe.py`. Datos de Renfe adaptados bajo [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- El [Consorcio Regional de Transportes de Madrid](https://www.crtm.es/comunicacion/actualidad-del-servicio/) proporciona niveles de Metro, Metro Ligero, autobuses EMT, interurbanos y Cercanías. Un nivel verde puede coexistir con desvíos programados. Cada ficha enlaza la página del medio correspondiente.
- Se rechazan estados de transporte con más de diez minutos de antigüedad. La cobertura se limita a estas redes.

## Energía

- El [Consejo de Seguridad Nuclear](https://www.csn.es/) publica sucesos notificados. Se conserva la fecha de publicación y se usa el municipio de referencia cuando se reconoce la central. La ficha enlaza al documento del CSN.
- Los titulares de [Red Eléctrica](https://www.ree.es/es/sala-de-prensa/actualidad) se filtran por indicios de incidencias o restablecimientos del suministro. Estas notas y las del CSN se conservan hasta 30 días mientras sigan apareciendo en la fuente.
- El canal público de [OMIE](https://umm.omie.es/electricity) recoge avisos recientes de indisponibilidad de generación hidroeléctrica, nuclear y otras tecnologías. Se toma la última revisión disponible de cada mensaje de la zona española y se muestran los activos en curso o que comienzan en 24 horas. Puede haber eventos prolongados fuera del canal reciente. Se distinguen las indisponibilidades programadas e imprevistas. Un código de unidad sin ubicación verificada se conserva en la lista. La reducción de capacidad por sí sola no determina que exista una emergencia ni un apagón.

## Notificaciones

**Avisarme** funciona por separado en Comunicados, Transporte y Energía. Solicita permiso para notificar novedades de todas las fuentes y temas de la sección mientras la pestaña permanezca abierta. La primera consulta correcta de cada fuente sirve de referencia. Se aplica el radio seleccionado. Puedes activar **Incluir avisos sin ubicación de toda España** en cada sección para incluir también esas publicaciones en la lista y los avisos.

Las novedades se marcan dentro de la aplicación. El navegador puede suspender la pestaña o restringir las notificaciones, especialmente en móvil. Las suscripciones terminan al recargar o cerrar. No se realiza seguimiento continuo de la posición.

## Marca

El [símbolo vectorial](public/brand/mark.svg) combina el marcador, las ondas y el pulso. La paleta usa azul noche `#0B1424`, cian `#3FDCF5`, naranja `#FF791E` y blanco. El modo claro se activa en la cabecera. La preferencia se guarda en el navegador. Con Chromium de Playwright instalado, `npm run brand` regenera los iconos y la portada del repositorio.

## Datos y limitaciones

El servidor consulta fuentes predeterminadas. La aplicación actualiza mientras está abierta cada tres minutos y al recuperar el foco. La caché dura 90 segundos para los avisos generales, 170 segundos para comunicados y energía, ocho minutos para los archivos africanos de FIRMS y cinco minutos para el directorio. La hora en cabecera señala la consulta más reciente, no la detección de cada evento. Pulsa el estado de la cabecera para abrir **Fuentes y cobertura**.

El panel incluye 24 fuentes externas y el directorio local. Muestra cobertura, última consulta y último éxito. La antigüedad corresponde a la última lectura válida o, cuando está disponible en transporte, a la actualización del operador. «Sin registros» indica una consulta válida con resultado vacío. Activa **Solo problemas** para ver errores y datos caducados.

**Actualizar** respeta la caché del servidor. En Pages vuelve a leer la copia publicada. El último éxito se conserva en memoria durante la sesión o en la caché del servidor. Las compilaciones estáticas independientes no comparten historial.

| Fuente | Contenido |
| --- | --- |
| [© AEMET](https://www.aemet.es/es/eltiempo/prediccion/avisos/ayuda) | Archivo GeoJSON de avisos vigentes y de inicio en las próximas 24 horas. Se conservan las zonas y periodos de validez. |
| [DGT](https://nap.dgt.es/es/dataset?_tags_limit=0&license_id=cc-by&tags=incidencias) | Registros activos en DATEX II 3.7, incluidas incidencias por meteorología e incendios de vehículos. Red cubierta por la DGT, con limitaciones en País Vasco y Cataluña. Cada tramo puede aparecer por separado. |
| [NASA FIRMS](https://firms.modaps.eosdis.nasa.gov/content/active_fire/) | Detecciones térmicas VIIRS de NOAA-20 y NOAA-21, últimas 24 horas, confianza nominal o alta. Se consultan Europa y, para Canarias, el norte y centro de África. Puede haber varias observaciones de un mismo foco. **Un foco térmico no confirma un incendio forestal.** |
| [IGN](https://www.ign.es/web/ultimos-terremotos/-/ultimos-terremotos/index.html) | Seísmos de las últimas 24 horas con epicentro dentro del contorno terrestre usado por la aplicación. Puede excluir seísmos marinos. |
| [© colaboradores de OpenStreetMap](https://www.openstreetmap.org/copyright) | Directorio orientativo, ODbL 1.0, obtenido de [Geofabrik](https://download.geofabrik.de/europe/spain.html) con un complemento de bases de Protección Civil de Madrid extraído mediante Overpass. Diciembre de 2026. La cobertura de Protección Civil es especialmente parcial. No se verifican horarios, disponibilidad, acceso público ni existencia de urgencias. |
| [GeoNames](https://www.geonames.org/) | Nombres y posiciones de referencia de municipios, CC BY 4.0. Contornos provinciales de [Click That Hood](https://github.com/codeforgermany/click_that_hood/blob/main/public/data/spain-provinces.geojson). El municipio más cercano es orientativo. |

Si Node no consigue completar la cadena de certificados del Ayuntamiento de Alcalá, de la Ertzaintza o de OMIE, el servidor intenta la misma consulta con `curl` y la verificación TLS activa.

Los scripts de actualización de los datos de referencia son opcionales. Se ejecutan desde la raíz con `uv run --with shapely scripts/towns.py` y `uv run --with remotezip --with pyshp scripts/services.py`. El segundo reutiliza los archivos de `.services-cache` si existen. Para obtener una nueva instantánea usa una caché vacía. El complemento `data/civil-madrid.json` contiene puntos OSM de ambulancias y respuesta a emergencias con Protección Civil en el nombre. Se actualiza por separado.

## Pruebas

- `npm test` comprueba la lectura de las fuentes, los filtros temporales, las coordenadas y el directorio con datos locales.
- `npm run build` valida TypeScript y genera la aplicación.
- Con el servidor en marcha, ejecuta `npx playwright install chromium` y `npm run test:ui`. Acepta `CHROMIUM_PATH` y `TEST_URL`. Esta prueba de integración requiere conexión, mapa IGN inicial y registros disponibles de AEMET y FIRMS. Simula la caída de AEMET y la indisponibilidad de Google Maps sin usar una clave real.

El código se distribuye bajo GPL-3.0-or-later. Las fuentes y capas conservan sus licencias y atribuciones.
