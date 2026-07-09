import fs from "node:fs/promises";
import { config } from "./config.js";

export async function readTokenData() {
    try {
        return JSON.parse(await fs.readFile(config.tokenFile, "utf8"));
    } catch {
        return null;
    }
}

export async function writeTokenData(data) {
    await fs.writeFile(config.tokenFile, JSON.stringify(data, null, 2));
}

export async function clearTokenData() {
    try {
        await fs.rm(config.tokenFile);
    } catch {}
}
