#!/usr/bin/env node
// Stands in for `claude` or `codex`: replays a recorded JSONL turn, records its argv.
import { readFileSync, writeFileSync } from "node:fs";
if (process.env.FAKE_ARGS_OUT) writeFileSync(process.env.FAKE_ARGS_OUT, JSON.stringify(process.argv.slice(2)));
if (process.env.FAKE_FAIL) {
  process.stderr.write(process.env.FAKE_FAIL + "\n");
  process.exit(1);
}
process.stdout.write(readFileSync(process.env.FAKE_FIXTURE, "utf8"));
