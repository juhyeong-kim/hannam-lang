import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { run } from '../src/index.js'

const path = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const exec = async (source, inputs = []) => {
  let out = ''
  const queue = [...inputs]
  await run(source, { input: () => queue.shift(), output: (s) => (out += s), maxSteps: 10000 })
  return out
}
const body = (code, inputs) => exec(`자 드가자~\n${code}\n닌 나가라`, inputs)
const example = (name, ...inputs) => exec(readFileSync(path(`examples/${name}.gg`), 'utf8'), inputs)

test('예제', async () => {
  assert.equal(await example('hello'), 'T1!\n')
  assert.equal(await example('double', '21'), '42\n')
  assert.equal(await example('countdown', '3'), '3\n2\n1\n0\n')
  assert.equal(await example('factorial', '0'), '1\n')
  assert.equal(await example('factorial', '25'), '15511210043330985984000000\n')
  const dan = Array.from({ length: 9 }, (_, i) => `7x${i + 1}=${7 * (i + 1)}\n`).join('')
  assert.equal(await example('gugudan', '7'), dan)
})

test('식: 덧셈, 뺄셈, 곱셈 우선', async () => {
  assert.equal(await body('엄~~~\n엄엄..\n티~원 엄 엄엄'), '1')
  assert.equal(await body('티~원 ~ ~~ㅋ~~~'), '7')
  assert.equal(await body('티~원 엄엄엄'), '0')
})

test('조건문은 0일 때만 실행', async () => {
  assert.equal(await body('아뇨아뇨아뇨 엄, 티~원 ~\n아뇨아뇨아뇨 ~, 티~원 ~~'), '1')
})

test('반복문', async () => {
  assert.equal(await body('요이 엄\n티~원 ~\n줴줴야'), '')
  assert.equal(await body('엄~~\n요이 엄\n엄엄~~~\n요이 엄엄\n티~원 엄엄\n엄엄 엄엄.\n줴줴이야\n엄 엄.\n아 줴줴이야~'), '321321')
  assert.equal(await body('엄~~~\n요이~\n티~원 엄\n엄 엄.\n아뇨아뇨아뇨 엄, 닌 나가라\n줴줴야'), '321')
})

test('쥐~랄은 가장 안쪽 반복만 탈출', async () => {
  assert.equal(await body('엄~~~~~\n요이~\n티~원 엄\n엄 엄.\n아뇨아뇨아뇨 엄, 쥐~랄\n줴줴야\n티~~원 ~~~ㅋ~~~~~~~~~~~'), '54321!')
  assert.equal(await body('엄~~\n요이 엄\n요이~\n티~원 엄\n쥐랄\n티~원 ~~~~~~~~~\n줴줴야\n엄 엄.\n줴줴야\n티~원 엄'), '210')
  assert.equal(await body('요이~\n아뇨아뇨아뇨 엄, 아뇨아뇨아뇨 엄엄, 쥐~랄\n줴줴야\n티~원 ~'), '1')
  await assert.rejects(body('쥐~랄'), /2번째 줄: 쥐~랄은 요이 안에서만/)
  await assert.rejects(body('요이 엄\n줴줴야\n아뇨아뇨아뇨 엄, 쥐~랄'), /4번째 줄: 쥐~랄은/)
})

test('표기 변형과 자모 분리(NFD), CRLF', async () => {
  assert.equal(await exec('자 드가자\r\n티원 ~\r\n닌 나가라~'), '1')
  assert.equal(await exec('자 드가자~\n티~원 ~\n닌 나가라'.normalize('NFD')), '1')
})

test('에러', async () => {
  await assert.rejects(exec('티~원 ~\n닌 나가라'), /드가자~ 로 시작/)
  await assert.rejects(exec('자 드가자~\n티~원 ~'), /나가라 로 끝/)
  await assert.rejects(body('뭐임'), /2번째 줄/)
  await assert.rejects(body('아 예? 엄', ['abc']), /정수/)
  await assert.rejects(body('아 예? 엄'), /정수/)
  await assert.rejects(body('요이~\n줴줴야'), /무한 루프/)
  await assert.rejects(body('요이 엄'), /2번째 줄: 짝이 되는 줴줴야/)
  await assert.rejects(body('줴줴야'), /2번째 줄: 짝이 되는 요이/)
  await assert.rejects(body('아뇨아뇨아뇨 엄, 줴줴야'), /못 씀/)
  await assert.rejects(body('티~~원 .'), /글자는 없음/)
})

test('signal로 멈추기', async () => {
  const stop = new AbortController()
  setTimeout(() => stop.abort(), 20)
  await run('자 드가자~\n요이~\n줴줴야\n닌 나가라', { signal: stop.signal })
})

test('CLI', () => {
  const cli = (args, input) => spawnSync(process.execPath, [path('bin/hannam.js'), ...args], { input, encoding: 'utf8' })
  assert.equal(cli([path('examples/double.gg')], '4\n').stdout, '8\n')
  assert.equal(cli([]).status, 1)
  assert.equal(cli(['없는파일.gg']).status, 1)
})
