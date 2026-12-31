// 한남랭 실행기. Node와 브라우저 양쪽에서 쓸 수 있다.
const START = /^자 드가자~*$/
const END = /^닌 나가라~*$/
const LOOP_END = /^(아 )?줴줴이?야~*$/

export class HannamError extends Error {
  constructor(message, line) {
    super(line ? `${line}번째 줄: ${message}` : message)
    this.name = 'HannamError'
    this.line = line
  }
}

// 인자 하나: 엄(변수) 뒤에 ~(+1)나 .(-1)
function parseFactor(text, line) {
  const m = /^(엄*)([~.]*)$/.exec(text)
  if (!m || text === '') throw new HannamError(`"${text}" 이게 뭔데`, line)
  let add = 0n
  for (const c of m[2]) add += c === '~' ? 1n : -1n
  return { slot: m[1].length, add }
}

// 식: 띄어쓰기는 덧셈, ㅋ은 곱셈 (곱셈 먼저)
function parseExpr(text, line) {
  const terms = text.trim().split(/\s+/)
  if (terms[0] === '') throw new HannamError('값이 없음', line)
  return terms.map((t) => t.split('ㅋ').map((f) => parseFactor(f, line)))
}

function parseStatement(text, line) {
  let m
  if (END.test(text)) return { type: 'end' }
  if (LOOP_END.test(text)) return { type: 'loopEnd' }
  if ((m = /^요이~*(?:\s+(.+))?$/.exec(text)))
    return { type: 'loop', expr: m[1] ? parseExpr(m[1], line) : null }
  if ((m = /^아 예\?\s*(엄+)$/.exec(text))) return { type: 'input', slot: m[1].length }
  if ((m = /^오이~*\s+([^,]+),([^,]+),([^,]+)$/.exec(text)))
    return { type: 'draw', args: m.slice(1).map((e) => parseExpr(e, line)) }
  if ((m = /^쥐~*랄\s*(엄+)$/.exec(text))) return { type: 'key', slot: m[1].length }
  if ((m = /^태~*원\s+(엄+),(.+)$/.exec(text)))
    return { type: 'random', slot: m[1].length, expr: parseExpr(m[2], line) }
  if ((m = /^야이~*\s+(.+)$/.exec(text))) return { type: 'wait', expr: parseExpr(m[1], line) }
  if ((m = /^티(~*)원(?:\s+(.+))?$/.exec(text))) {
    if (!m[2]) return { type: 'newline' }
    return { type: m[1].length >= 2 ? 'char' : 'number', expr: parseExpr(m[2], line) }
  }
  if ((m = /^아뇨아뇨아뇨\s+([^,]+),\s*(.+)$/.exec(text)))
    return parseIf(m[1], m[2], line)
  if ((m = /^(엄+)(.+)$/.exec(text)))
    return { type: 'assign', slot: m[1].length, expr: parseExpr(m[2], line) }
  throw new HannamError(`"${text}" 이게 뭔데`, line)
}

function parseIf(cond, body, line) {
  const then = parseStatement(body, line)
  if (then.type === 'loop' || then.type === 'loopEnd')
    throw new HannamError('아뇨아뇨아뇨 뒤에는 요이나 줴줴야를 못 씀', line)
  return { type: 'if', expr: parseExpr(cond, line), then }
}

// 요이와 줴줴야의 짝을 찾아 서로의 위치를 적어 둔다
function linkLoops(program) {
  const open = []
  program.forEach((s, i) => {
    if (s?.type === 'loop') open.push(i)
    if (s?.type !== 'loopEnd') return
    if (!open.length) throw new HannamError('짝이 되는 요이가 없음', i + 1)
    s.start = open.pop()
    program[s.start].end = i
  })
  if (open.length) throw new HannamError('짝이 되는 줴줴야가 없음', open.at(-1) + 1)
}

export function parse(source) {
  const lines = source.replace(/^\uFEFF/, '').normalize('NFC').split(/\r?\n/).map((l) => l.trim())
  const used = lines.flatMap((l, i) => (l === '' || l.startsWith('#') ? [] : [i]))
  if (!used.length || !START.test(lines[used[0]])) throw new HannamError('자 드가자~ 로 시작해야 함')
  if (!END.test(lines[used.at(-1)])) throw new HannamError('닌 나가라 로 끝나야 함')
  const program = lines.map(() => null)
  for (const i of used.slice(1)) program[i] = parseStatement(lines[i], i + 1)
  linkLoops(program)
  return program
}

export const SCREEN_SIZE = 16
export const COLOR_COUNT = 10

const sleep = (ms) => new Promise((done) => setTimeout(done, ms))
const noScreen = () => {
  throw new Error('화면과 키 입력은 웹에서만 됨')
}

/**
 * @param {string} source 한남랭 코드
 * @param {object} io
 * @param {() => any} [io.input] 한 줄을 돌려준다(Promise 가능). 더 없으면 null
 * @param {(s: string) => void} [io.output]
 * @param {(x: number, y: number, color: number) => void} [io.draw]
 * @param {() => number} [io.key] 0 없음, 1 위, 2 아래, 3 왼쪽, 4 오른쪽, 5 스페이스
 * @param {(ms: number) => any} [io.wait]
 * @param {() => number} [io.random] 0 이상 1 미만
 * @param {AbortSignal} [io.signal] 중간에 멈출 때 쓴다
 * @param {number} [io.maxSteps]
 */
export async function run(source, {
  input = () => null,
  output = () => {},
  draw = noScreen,
  key = noScreen,
  wait = sleep,
  random = Math.random,
  signal,
  maxSteps = Infinity,
} = {}) {
  const program = parse(source)
  const vars = new Map()
  const get = (slot) => vars.get(slot) ?? 0n
  const evaluate = (expr) =>
    expr.reduce((sum, term) =>
      sum + term.reduce((p, f) => p * ((f.slot ? get(f.slot) : 0n) + f.add), 1n), 0n)

  let steps = 0
  for (let i = 0; i < program.length; ) {
    if (signal?.aborted) return
    let s = program[i]
    const line = ++i
    if (++steps > maxSteps) throw new HannamError(`${maxSteps}번 넘게 실행함. 무한 루프 같음`, line)
    if (steps % 10000 === 0) await sleep(0) // 브라우저가 멈추지 않게 쉬어 준다
    while (s?.type === 'if') s = evaluate(s.expr) === 0n ? s.then : null
    if (!s) continue
    switch (s.type) {
      case 'end': return
      case 'assign': vars.set(s.slot, evaluate(s.expr)); break
      case 'newline': output('\n'); break
      case 'number': output(String(evaluate(s.expr))); break
      case 'char': {
        const code = evaluate(s.expr)
        if (code < 0n || code > 0x10ffffn) throw new HannamError(`${code}번 글자는 없음`, line)
        output(String.fromCodePoint(Number(code)))
        break
      }
      case 'input': {
        const text = String((await input()) ?? '').trim()
        if (signal?.aborted) return
        if (!/^[+-]?\d+$/.test(text)) throw new HannamError('아 예? 정수를 넣어야 함', line)
        vars.set(s.slot, BigInt(text.replace(/^\+/, '')))
        break
      }
      case 'draw': {
        const [x, y, color] = s.args.map((e) => Number(evaluate(e)))
        if (color < 0 || color >= COLOR_COUNT) throw new HannamError(`${color}번 색은 없음`, line)
        if (x >= 0 && x < SCREEN_SIZE && y >= 0 && y < SCREEN_SIZE) draw(x, y, color)
        break
      }
      case 'key': vars.set(s.slot, BigInt(key())); break
      case 'random': {
        const n = Number(evaluate(s.expr))
        if (n < 1) throw new HannamError('태~원에는 1 이상을 넣어야 함', line)
        vars.set(s.slot, BigInt(Math.floor(random() * n)))
        break
      }
      case 'wait': await wait(Math.max(0, Number(evaluate(s.expr))) * 10); break
      case 'loop': if (s.expr && evaluate(s.expr) === 0n) i = s.end + 1; break
      case 'loopEnd': i = s.start; break
    }
  }
}
