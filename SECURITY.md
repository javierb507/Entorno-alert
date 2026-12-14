# Seguridad de Entorno-alert

## Revisión de v1.0.0

El 14 de diciembre de 2026 se revisaron las entradas de la API local, las descargas de fuentes, el tratamiento de enlaces, la configuración de Google Maps y el acceso desde la red local. Se ejecutaron Gitleaks 8.30.1 sobre el historial Git y los archivos de la versión, y `npm audit` sobre las dependencias, incluidas las de desarrollo. No se detectaron secretos ni vulnerabilidades conocidas de dependencias en esas comprobaciones. El análisis automatizado y la revisión manual tienen un alcance limitado.

La API solo admite lectura y fuentes predefinidas. Las consultas de Node restringen las redirecciones al origen HTTPS inicial y limitan el volumen de texto recibido. El archivo comprimido de AEMET tiene un control adicional durante la extracción. Se aplican cabeceras para evitar la inclusión en marcos ajenos y restringir permisos del navegador.

## Uso local

- Utiliza la vista móvil únicamente en una red privada de confianza. Cualquier equipo de la misma subred puede abrirla. HTTP no cifra el tráfico. Detén el servidor con Ctrl+C al terminar. No expongas los servidores de desarrollo o de vista previa a Internet.
- Mantén los certificados y sus claves privadas fuera del proyecto. Usa una clave de Google Maps de navegador restringida por API y origen. Las [variables VITE_](https://vite.dev/guide/env-and-mode) se incluyen en el código cliente al compilar. El formulario para introducir una clave se ofrece solo en contextos seguros. La configuración de compilación es independiente del formulario.
- Si se publica una credencial por error, revócala, sustitúyela y revisa el historial antes de distribuir otra versión.
- El mapa depende de fuentes y servicios externos. La ausencia de avisos y los periodos sin datos no acreditan que una zona sea segura.

## Repetir las comprobaciones

Con las dependencias instaladas y [Gitleaks](https://github.com/gitleaks/gitleaks) disponible, ejecuta desde la raíz en un entorno compatible con Bash o Zsh.

```sh
npm audit
npm test
npm run build
gitleaks git --redact --log-opts="--all" .
gitleaks dir --redact dist
```

Para comunicar un problema evita publicar claves, ubicaciones personales o registros completos en incidencias públicas. Incluye la versión afectada y una descripción del impacto sin información sensible.
