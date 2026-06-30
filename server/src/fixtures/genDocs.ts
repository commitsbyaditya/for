// Generates the 3 seeded demo document images (OCR-readable property
// certificates) into the fixtures folder. Run once: `npm run gen:docs`.
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));

interface Doc {
  file: string;
  propertyId: string;
  owner: string;
  propertyType: string;
  area: string;
  value: string;
  income: string;
  note: string;
}

const docs: Doc[] = [
  {
    file: 'case1_doc.png',
    propertyId: 'PROP-1001',
    owner: 'Rajesh Kumar',
    propertyType: 'Residential Building',
    area: '1,850 sq ft',
    value: 'Rs 9,000,000',
    income: 'Rs 1,000,000',
    note: 'Genuine application — all sources expected to agree.',
  },
  {
    file: 'case2_doc.png',
    propertyId: 'PROP-2002',
    owner: 'Rajesh Kumar',
    propertyType: 'Residential Building',
    area: '4,000 sq ft',
    value: 'Rs 6,500,000',
    income: 'Rs 2,500,000',
    note: 'Owner & land-use contradict registry / satellite records.',
  },
  {
    file: 'case3_doc.png',
    propertyId: 'PROP-3003',
    owner: 'Mohammed Irfan',
    propertyType: 'Residential Plot',
    area: '1,200 sq ft',
    value: 'Rs 18,000,000',
    income: 'Rs 600,000',
    note: 'Valuation far exceeds circle rate; fabricated transactions.',
  },
];

function svg(d: Doc): string {
  const row = (label: string, val: string, y: number) => `
    <text x="60" y="${y}" font-family="Arial" font-size="22" fill="#222">${label}</text>
    <text x="320" y="${y}" font-family="Arial" font-size="22" font-weight="bold" fill="#000">${val}</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="820" height="560">
    <rect width="820" height="560" fill="#ffffff"/>
    <rect x="20" y="20" width="780" height="520" fill="none" stroke="#333" stroke-width="3"/>
    <text x="410" y="70" text-anchor="middle" font-family="Arial" font-size="28" font-weight="bold" fill="#0b3d91">PROPERTY VALUATION CERTIFICATE</text>
    <text x="410" y="100" text-anchor="middle" font-family="Arial" font-size="15" fill="#555">Sub-Registrar Office · Issued for loan underwriting</text>
    <line x1="60" y1="120" x2="760" y2="120" stroke="#ccc" stroke-width="1"/>
    ${row('Property ID:', d.propertyId, 170)}
    ${row('Owner:', d.owner, 215)}
    ${row('Property Type:', d.propertyType, 260)}
    ${row('Area:', d.area, 305)}
    ${row('Declared Value:', d.value, 350)}
    ${row('Annual Income:', d.income, 395)}
    <line x1="60" y1="430" x2="760" y2="430" stroke="#ccc" stroke-width="1"/>
    <text x="60" y="470" font-family="Arial" font-size="14" fill="#888">Authorized signatory</text>
    <text x="60" y="500" font-family="cursive" font-size="26" fill="#1a1a6e">A. Sharma</text>
    <circle cx="650" cy="480" r="46" fill="none" stroke="#0b3d91" stroke-width="2"/>
    <text x="650" y="478" text-anchor="middle" font-family="Arial" font-size="11" fill="#0b3d91">OFFICIAL</text>
    <text x="650" y="492" text-anchor="middle" font-family="Arial" font-size="11" fill="#0b3d91">SEAL</text>
  </svg>`;
}

async function main() {
  for (const d of docs) {
    const out = join(here, d.file);
    await sharp(Buffer.from(svg(d))).png().toFile(out);
    console.log(`  wrote ${d.file}  (${d.note})`);
  }
  console.log('Done.');
}

main();
