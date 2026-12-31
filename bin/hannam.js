#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { run } from '../src/index.js'

const file = process.argv[2]
if (!file) {
  console.error('사용법: hannam <파일.gg>')
  process.exit(1)
}

let rl, lines
const input = async () => {
  rl ??= createInterface({ input: process.stdin })
  lines ??= rl[Symbol.asyncIterator]()
  return (await lines.next()).value
}

try {
  await run(readFileSync(file, 'utf8'), { input, output: (s) => process.stdout.write(s) })
} catch (e) {
  console.error(e.message)
  process.exitCode = 1
} finally {
  rl?.close()
}
