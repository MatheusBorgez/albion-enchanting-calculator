import { createApp } from "./app.js";
import { createCache } from "./cache/createCache.js";
import { loadConfig } from "./config.js";
import { AodpMarketClient } from "./market/aodp.js";

const config = loadConfig();
const cache = await createCache(config);
const market = new AodpMarketClient(cache, config.cacheTtlSeconds, config.aodpTimeoutMs);
const app = createApp({
  market,
  economy: config.economy,
  defaultStationFee: config.defaultStationFee,
});

app.listen(config.port, "0.0.0.0", () => {
  console.log(`API ouvindo na porta ${config.port} com cache ${config.driver}`);
});
