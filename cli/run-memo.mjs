#!/usr/bin/env node
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { runAutonomousResearch } from '../src/lib/agentPipeline.ts';

function printUsage() {
  console.error(`
GeckoMemo — Autonomous Solana Token Due-Diligence CLI Agent
Powered by CoinGecko API, GeckoTerminal & Solana Mainnet RPC

Usage:
  npm run agent -- <solana-mint-or-symbol> [--json] [--out <filepath>]

Examples:
  npm run agent -- BONK
  npm run agent -- DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263 --json
  npm run agent -- JUP --out memo-jup.md

Environment variables (optional):
  COINGECKO_API_KEY   Optional CoinGecko Demo or Pro API key
  COINGECKO_API_TIER  "demo" (default) or "pro"
  SOLANA_RPC_URL      Optional Solana Mainnet RPC override
`);
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
    printUsage();
    process.exit(args.length === 0 ? 1 : 0);
  }

  let query = '';
  let outputJson = false;
  let outFile = '';

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--json') {
      outputJson = true;
    } else if (arg === '--out' && args[i + 1]) {
      outFile = args[++i];
    } else if (!arg.startsWith('-') && !query) {
      query = arg;
    }
  }

  if (!query) {
    printUsage();
    process.exit(1);
  }

  const seenCompleted = new Set();
  const report = await runAutonomousResearch(query, {
    config: {
      coingeckoApiKey: process.env.COINGECKO_API_KEY,
      coingeckoApiTier: process.env.COINGECKO_API_TIER === 'pro' ? 'pro' : 'demo',
      solanaRpcUrl: process.env.SOLANA_RPC_URL,
    },
    onTraceUpdate(trace) {
      for (const step of trace) {
        const key = `${step.id}:${step.status}`;
        if ((step.status === 'completed' || step.status === 'warning' || step.status === 'error') && !seenCompleted.has(key)) {
          seenCompleted.add(key);
          const icon = step.status === 'completed' ? 'OK' : step.status === 'warning' ? 'WARN' : 'ERR';
          const ms = step.durationMs !== null ? ` (${step.durationMs}ms)` : '';
          console.error(`[Step ${step.stepNumber}/5][${icon}] ${step.title}${ms}: ${step.summary}`);
        }
      }
    },
  });

  const payload = outputJson ? JSON.stringify(report, null, 2) : report.markdown;

  if (outFile) {
    const absPath = resolve(process.cwd(), outFile);
    await writeFile(absPath, payload, 'utf8');
    console.error(`\nSaved ${outputJson ? 'JSON evidence bundle' : 'Markdown memo'} to ${absPath}`);
  } else {
    process.stdout.write(`${payload}\n`);
  }
}

main().catch((err) => {
  console.error(`\n[GeckoMemo CLI Error] ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
