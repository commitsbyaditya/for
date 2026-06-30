# Forensiq AI — Intelligent Document Integrity System

> Agentic, cross-source document integrity for loan underwriting — with **real-time anomaly detection**.

Banks process thousands of underwriting applications using land records, valuation
reports and financial statements. Most verification is manual and **document-by-document**.
Forensiq AI flips that: instead of asking *"is this one image edited?"*, it asks
**"does the entire application story hold up across independent sources?"** — and
explains its answer in real time.

---

## Why this is different

Almost every open document-fraud project does the same thing: single-image
forensics (ELA / copy-move / a CNN classifier) producing a **forged-vs-genuine
score + heatmap** for one document in isolation. Forensiq adds the three things
they don't:

1. **Cross-source narrative consistency.** It verifies the document against an
   independent **land registry**, **GIS / satellite imagery**, **ownership records**
   and **bank transactions** — catching contradictions a single-document tool
   *structurally cannot* see (e.g. *document claims a residential building, but
   satellite shows vacant land and the registry lists a different owner*).
2. **Agentic, explainable reasoning.** A Claude `claude-opus-4-8` agent decides
   which checks to run, calls forensic / financial / registry **tools**, and
   records every alert as **Claim → Evidence → Reasoning** with source provenance —
   not a black-box number.
3. **Real-time "watch it think" UX.** The agent's tool calls, findings and
   reasoning **stream live** into the dashboard over Server-Sent Events.

Plus a **Consistency Knowledge-Graph** where the contradicting edge lights up red.

---

## What's real vs simulated

| Module | Status |
|---|---|
| Document forensics (metadata, ELA, OCR, AI vision tamper check) | **Real** |
| Financial anomaly detection (Benford, outliers, round-number/duplicate, income coherence) | **Real** |
| Explainable risk reasoning (Claude agent) | **Real** |
| Registry / ownership / GIS-satellite | **Simulated** with seeded fixtures (these APIs aren't accessible in a hackathon). The tool interface is shaped like a real client so it can be swapped for live integrations. |

---

## Architecture

```
client/  React + Vite + TS + Tailwind   → upload, live reasoning stream, dashboard, graph, evidence
server/  Node + Express + TS
  agent/orchestrator.ts   Claude agentic loop (tool use) + deterministic fallback
  agent/tools.ts          zod/JSON tools wrapping the modules
  modules/forensics.ts    metadata · ELA (sharp) · OCR (tesseract) · AI vision (Claude)
  modules/financial.ts    Benford / z-score / velocity anomaly detection
  modules/crossSource.ts  registry/GIS/ownership lookups vs OCR claims (simulated)
  modules/consistencyGraph.ts  entity graph + conflict edges
  routes/analyze.ts       POST /api/analyze + /api/demo/:key
  routes/stream.ts        GET  /api/stream/:caseId  (SSE)
```

Flow: **upload → agent investigates with tools → each finding streams live → final
explainable RiskReport + consistency graph.**

---

## Setup

Requires Node 18+ (tested on Node 22).

```bash
# 1. Server
cd server
npm install
cp .env.example .env        # add ANTHROPIC_API_KEY for the AI agent (optional)
npm run gen:docs            # generate the 3 demo document images (one-time)
npm run dev                 # → http://localhost:3001

# 2. Client (separate terminal)
cd client
npm install
npm run dev                 # → http://localhost:5173
```

Open **http://localhost:5173**.

### With vs without an API key
- **With `ANTHROPIC_API_KEY`:** the Claude `claude-opus-4-8` agent drives the
  investigation — you watch it reason and call tools live, and it writes the
  explainable alerts. Document images also get an AI vision tamper check.
- **Without a key:** a deterministic rule-based pipeline runs the same real
  modules and produces the same scored report — so the demo **never blanks**.

---

## 90-second demo script

1. Click **Contradiction** (seeded demo). Watch the **Live agent reasoning** panel
   stream tool calls and findings in real time.
2. The dashboard escalates: the agent extracted owner *Rajesh Kumar* and a
   *Residential Building* claim, then found the **registry lists a different owner
   (Anita Desai)**, **satellite imagery shows vacant land**, the property is
   **disputed and mortgaged**, and **declared income isn't supported by transactions**.
3. Point at the **Consistency Knowledge-Graph** — the document→registry,
   document→GIS and valuation→registry edges are **red**.
4. Click **Inflated** → valuation 3.7× the registry circle rate + a transaction
   statement that **fails Benford's Law** (fabricated). See the Benford chart in Evidence.
5. Click **Clean** → everything reconciles → **Approve**, graph all-green.

> Or upload your own property document (image/PDF) + a transaction CSV.

---

## Verification

```bash
cd server
npm run test:financial   # unit checks: Benford/round/duplicate flag fabricated data, clean data passes
npm run typecheck        # server typechecks
# end-to-end (server running):
curl -s -X POST localhost:3001/api/demo/contradiction        # → {caseId}
curl -sN localhost:3001/api/stream/<caseId>                  # → live SSE ending in a RiskReport
```

---

## Tech

TypeScript end-to-end · Express · React + Vite + Tailwind · `@anthropic-ai/sdk`
(`claude-opus-4-8`, adaptive thinking, tool use, vision) · `sharp` · `tesseract.js`
· `exifr` · `pdf-parse` · `papaparse` · `recharts` · Server-Sent Events.

Model: **claude-opus-4-8**. Secrets are never committed — `.env` is git-ignored.
