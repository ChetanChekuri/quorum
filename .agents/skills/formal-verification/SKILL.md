---
name: formal-verification
description: 'Model-check or prove a design with spock (one native binary, no Java): write a small model of the code, check every reachable state, prove invariants for every size, check recorded runs of the real code against the model, and report any counterexample in the code''s own words. Use for races, retries, timeouts, locks, leases, queues, state machines, graph rules such as which Nodes may link, distributed protocols, or when asked to "model-check this", "prove this invariant", or "can these steps happen in a bad order?".'
---

# Formal verification with spock

A test checks the cases someone thought to write. A model checker checks every order of steps in a small model of the design. Use it when the question is "can these events happen in an order that breaks a promise?" and the answer depends on interleavings or combinations that tests rarely reach.

A model is a hand copy of the code, so a pass covers the model. Two things narrow that gap: a proof (`spock prove`) covers every size, not only the bounds you checked, and a trace check (`spock trace`) confirms a recorded run of the real code is a behavior the model allows.

## The tool

`spock` is a pinned devDependency (`pnpm exec spock`). Run `pnpm exec spock skill` once per task and read it: it is the reference for the language, the model settings, the trace format and the exit codes. `spock prove`, and `spock test` on a model with unbound types or constants, need `z3` on PATH.

```sh
pnpm exec spock test DIR_OR_FILE                       # every model against its `expect`
pnpm exec spock check FILE --model NAME --no-cache     # one model, with timing
pnpm exec spock prove FILE --model NAME                # induction proof for every size
pnpm exec spock trace FILE run.jsonl --model NAME      # a recorded run against the model
```

## How to do it

1. **Pick the promise.** One sentence the code is supposed to keep, where a break harms users: "a card is charged at most once", "a call graph has no loop". Read the code first and take the promise from it; ask the user only what you cannot see.
2. **Model the steps, not the code.** One field per piece of state that matters, one action per step that can interleave with others. What the model treats as one step must be one indivisible step in the code: a read followed by a write is two actions unless a lock or transaction makes it one. Include the failures: lost messages, timeouts, crashes, retries. Use the code's names, and put a comment on each action naming the function it stands for.
3. **Bound it.** Constants and atom sets in the `code` model keep it finite (2 or 3 workers, 3 retries). Most design bugs show up at these sizes.
4. **State the properties.** Range types on the fields catch modelling mistakes. Then the promise as an invariant ("never bad"), a step property ("every step keeps this"), or a temporal property ("eventually good", which needs fairness).
5. **Run it and read the result.** On a violation, retell the shortest behavior as a short story in the code's words. Then decide: is this a real bug, or did the model allow a step the code cannot take? Replay it against the real code before changing either.
6. **See it fail.** A check that has never failed proves nothing. Give each guard a constant, and commit a bug model that flips it and `expect`s the rule it protects, so `spock test` fails if the rule stops catching the break.
7. **Prove it when the bound matters.** Add a model with the bounds removed and `inductive = [...]` invariants that make the rules inductive. A failed obligation prints a counterexample to induction and says whether its pre-state is reachable: reachable is a bug, unreachable means the inductive invariant needs strengthening.
8. **Tie it to the code.** Record runs of the real code, ideally from a test that drives it through many random moves, and check them with `spock trace`. Steps the code takes but does not log go in the model's `hidden`.
9. **Report honestly.** Say what was checked or proved, at which bounds, under which assumptions, and what the model leaves out.

Do not weaken a property or the model to get a pass, and do not change product code unless asked: a counterexample on the current code is a finding to report. Until the code is fixed, keep the finding as a model named after it that `expect`s the violation.

## Worked example

[`example/charge.spock`](example/charge.spock) models a client that retries a card charge when the reply is lost. The promise is `charged_at_most_once`, and `eventually_confirmed` is a liveness property under weak fairness on sending, handling and receiving. The constant `IDEMPOTENT` says whether the server remembers the request key.

```sh
cd .agents/skills/formal-verification/example
pnpm exec spock test charge.spock      # code: ok, 29 states; not_idempotent: fails as expected
```

`not_idempotent` fails with this behavior, which reads: the client sends, times out and sends again; the server handles both requests and charges twice.

```
1  State::init     sent = 0, in_flight = 0, charges = 0, ...
2  State::send     sent = 1, in_flight = 1
3  State::send     sent = 2, in_flight = 2
4  State::handle   charges = 1
5  State::handle   charges = 2
```

## Check the real code against the model

Log one JSON line per step of the model, where the step takes effect in the code, with the model's action name, its arguments, and the fields the code can see after the step. [`example/observe.ts`](example/observe.ts) is all it takes. `charge-ok.jsonl` is a run with one retry; `charge-double.jsonl` is a run where the server charged again on the retry.

```sh
pnpm exec spock trace charge.spock charge-ok.jsonl --model code       # exit 0
pnpm exec spock trace charge.spock charge-double.jsonl --model code   # exit 14
```

```
error: no behavior of code matches line 5 of charge-double.jsonl
5 | {"action":"handle","state":{"charges":2}}
the spec's State::handle gives charges = 1, and the line says charges = 2
```

Read it as: the model says the second `handle` leaves `charges` at 1, the code made it 2. Here the code is wrong. Against `not_idempotent` the same run is allowed and breaks the promise instead (exit 12).

- On a mismatch, decide against the code which side is wrong, as with a counterexample. Prefer fixing the logging to loosening the check.
- Log steps in the order they happened. Log a step while the code still holds what makes it atomic.
- A move the code refused is not a step, and neither is an accepted move that changed nothing the trace observes.
- Log the fields the promise is about. A field the code computes on each read, rather than stores, is usually not state.
- A pass covers the runs recorded, on the fields logged. It is a test, not a proof: keep it in CI next to the model check.

In this repo, `packages/simulation/test/spock.ts` exports `traceRefusal(file, model, lines)` for Vitest tests.

## Leaving it for the next change

If the check should outlive this task, commit the `.spock` file next to the code it describes and record in its header: which files and functions each action stands for, the bounds, and what the model leaves out. Name the commit at which the model was last confirmed against the code where the repo keeps that (for the Simulation, the `verify-simulation` skill).
