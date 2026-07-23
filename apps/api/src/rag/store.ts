import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STORE_FILE = path.join(__dirname, "../data/rag/chunks.json");

export interface PolicyChunk {
  id: string;
  bank: string;
  packageId?: string;
  section: string;
  text: string;
  embedding: number[];
}

// Flat in-memory array — no vector DB needed at this scale (a handful of docs).
const chunks: PolicyChunk[] = [];

export function addChunk(chunk: PolicyChunk) {
  chunks.push(chunk);
}

export function getAllChunks(): PolicyChunk[] {
  return chunks;
}

export function clearStore() {
  chunks.length = 0;
}

export function saveStore() {
  fs.mkdirSync(path.dirname(STORE_FILE), { recursive: true });
  fs.writeFileSync(STORE_FILE, JSON.stringify(chunks, null, 2), "utf-8");
}

export function loadStore() {
  if (fs.existsSync(STORE_FILE)) {
    const data = fs.readFileSync(STORE_FILE, "utf-8");
    const parsed = JSON.parse(data);
    chunks.length = 0;
    chunks.push(...parsed);
  }
}

// Load at boot
loadStore();
