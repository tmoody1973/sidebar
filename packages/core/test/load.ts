import { readFileSync } from "node:fs";
import { join } from "node:path";

export const fixture = (name: string): unknown => JSON.parse(readFileSync(join(import.meta.dirname, "fixtures", name), "utf8"));

export const fixtureText = (name: string): string => readFileSync(join(import.meta.dirname, "fixtures", name), "utf8");
