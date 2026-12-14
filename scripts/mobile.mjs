import { networkInterfaces } from "node:os";
import { readFileSync } from "node:fs";
import { BlockList } from "node:net";
import { preview } from "vite";

const interfaces = Object.values(networkInterfaces())
  .flat()
  .filter(
    (i) =>
      i?.family === "IPv4" &&
      !i.internal &&
      /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address),
  );
const local = process.env.MOBILE_IP
  ? interfaces.find((i) => i.address === process.env.MOBILE_IP)
  : interfaces[0];
if (!local?.cidr)
  throw Error(
    "Conecta el equipo a una red privada o indica la IPv4 privada con MOBILE_IP.",
  );
const clients = new BlockList();
clients.addSubnet(local.address, Number(local.cidr.split("/")[1]));
const { MOBILE_CERT: cert, MOBILE_KEY: key } = process.env;
if (!!cert !== !!key)
  throw Error("Indica tanto MOBILE_CERT como MOBILE_KEY para usar HTTPS.");
const server = await preview({
  preview: {
    host: local.address,
    port: 5180,
    strictPort: true,
    cors: false,
    https: cert
      ? { cert: readFileSync(cert), key: readFileSync(key) }
      : undefined,
  },
  plugins: [
    {
      name: "red-local",
      enforce: "pre",
      configurePreviewServer(server) {
        server.middlewares.use((req, res, next) => {
          if (
            !clients.check(req.socket.remoteAddress) ||
            (req.headers.host ?? req.headers[":authority"]) !==
              local.address + ":5180"
          ) {
            res.writeHead(403).end();
            return;
          }
          res.setHeader("Permissions-Policy", "geolocation=(self)");
          res.setHeader("Referrer-Policy", "no-referrer");
          next();
        });
      },
    },
  ],
});
server.printUrls();
console.log(
  "Abre el enlace en la misma red Wi-Fi. Usa Ctrl+C para cerrar el acceso.",
);
if (!cert)
  console.log(
    "Por HTTP puedes elegir un municipio o el centro del mapa. El GPS requiere HTTPS.",
  );
