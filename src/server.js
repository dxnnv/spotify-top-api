import "dotenv/config";
import express from "express";
import { config } from "./config.js";
import { router } from "./routes.js";
import { readTokenData } from "./token-store.js";

const app = express();

app.disable("x-powered-by");

app.use(router);

(async () => {
    const accessToken = await readTokenData();
    app.listen(config.port, () => {
        console.log(`Listening on ${config.publicBaseUrl}`);
        if (!accessToken) {
            console.log(`Authorize Spotify at ${config.publicBaseUrl}/login`);
        }
    });
})();
