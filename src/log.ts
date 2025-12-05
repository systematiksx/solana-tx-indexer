const levels = { debug: 10, info: 20, warn: 30, error: 40 } as const
type Level = keyof typeof levels

const min = levels[(process.env.LOG_LEVEL as Level) ?? 'info'] ?? levels.info

// error messages can contain the rpc url, and the url contains the key
const redact = (s: string) => s.replace(/api-key=[^&\s"']+/g, 'api-key=***')

function emit(level: Level, msg: string, extra?: Record<string, unknown>) {
  if (levels[level] < min) return
  const ts = new Date().toISOString().slice(11, 23)
  const tail = extra
    ? ' ' + JSON.stringify(extra, (_, v) => (typeof v === 'bigint' ? v.toString() : v))
    : ''
  const line = redact(`${ts} ${level.padEnd(5)} ${msg}${tail}`)
  if (level === 'error' || level === 'warn') console.error(line)
  else console.log(line)
}

export const log = {
  debug: (msg: string, extra?: Record<string, unknown>) => emit('debug', msg, extra),
  info: (msg: string, extra?: Record<string, unknown>) => emit('info', msg, extra),
  warn: (msg: string, extra?: Record<string, unknown>) => emit('warn', msg, extra),
  error: (msg: string, extra?: Record<string, unknown>) => emit('error', msg, extra),
}
