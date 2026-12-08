/**
 * Entry point: node server/src/index.js
 * Reads configuration from environment variables (see .env.example).
 */
import http from "node:http";
import { createApp } from "./app.js";
import { config } from "./config.js";

const handler = createApp(config);
const server = http.createServer(handler);
server.listen(config.port, config.host, () => {
  console.log(`Tata 1mg Team Hub listening on http://${config.host === "0.0.0.0" ? "localhost" : config.host}:${config.port}`);
  if (!config.isProd) console.log("Development mode: cookies are not marked Secure.");
});

for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => server.close(() => process.exit(0)));
