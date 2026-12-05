// How an application records a run for `spock trace`: one JSON line per step of the model, written
// where the step takes effect, with the model's action name and only the values this code knows.
import { appendFileSync } from 'node:fs'

const TRACE = process.env.SPOCK_TRACE // unset in production: nothing is written

export function observe(
  action: string | null,
  state: Record<string, unknown>,
  args: unknown[] = [],
) {
  if (TRACE)
    appendFileSync(
      TRACE,
      JSON.stringify(action === null ? { state } : { action, args, state }) + '\n',
    )
}

// At start-up:           observe(null, { sent: 0, charges: 0, confirmed: false });
// In the client's send:  observe('send', { sent: attempts });
// In the server:         observe('handle', { charges: await countCharges(key) });
// On the reply:          observe('receive', { confirmed: true });
