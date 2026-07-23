// Run with: npx tsx src/rag/ingestCli.ts
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ingestPolicyDoc } from './ingest';
import { saveStore } from './store';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DOCS_DIR = path.join(__dirname, '../data/policyDocs');

const DOCS: { file: string; bank: string; packageId?: string }[] = [
  { file: 'vietcombank-oto.txt', bank: 'Vietcombank', packageId: 'vcb-oto-01' },
  { file: 'bidv-nha.txt', bank: 'BIDV', packageId: 'bidv-nha-01' },
];

async function main() {
  for (const doc of DOCS) {
    const count = await ingestPolicyDoc(path.join(DOCS_DIR, doc.file), doc.bank, doc.packageId);
    console.log(`Ingested ${doc.file}: ${count} chunk(s)`);
  }
  saveStore();
  console.log('Saved store to chunks.json');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
