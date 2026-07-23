import fs from 'node:fs';
import path from 'node:path';
import { addChunk, type PolicyChunk } from './store';
import { embedText } from './embed';

const CHUNK_SIZE_WORDS = 400; // ~300-500 tokens proxy, per pipeline doc section 4.2
const OVERLAP_WORDS = 50;

function chunkText(text: string): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const pieces: string[] = [];
  for (let i = 0; i < words.length; i += CHUNK_SIZE_WORDS - OVERLAP_WORDS) {
    pieces.push(words.slice(i, i + CHUNK_SIZE_WORDS).join(' '));
    if (i + CHUNK_SIZE_WORDS >= words.length) break;
  }
  return pieces.length > 0 ? pieces : [text];
}

/** Offline, one-time ingestion of a single policy document (see pipeline doc §4.2). */
export async function ingestPolicyDoc(filePath: string, bank: string, packageId?: string) {
  const raw = fs.readFileSync(filePath, 'utf-8');
  const section = path.basename(filePath, path.extname(filePath));
  const pieces = chunkText(raw);

  for (let i = 0; i < pieces.length; i++) {
    const embedding = await embedText(pieces[i]);
    const chunk: PolicyChunk = { id: `${bank}-${section}-${i}`, bank, packageId, section, text: pieces[i], embedding };
    addChunk(chunk);
  }
  return pieces.length;
}
