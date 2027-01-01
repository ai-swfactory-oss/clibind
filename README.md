# clibind

clibind binds a command line to an existing TypeScript SDK's typed operations, the way OpenAPI binds an HTTP API to code. A CLI is described by a JSON file: which command calls which operation, with which flags, output form and exit codes. The SDK stays unaware of the CLI, and no code is generated.

## Install

A CLI needs a `package.json` with its name and version, which `--version` prints:

```json
{ "name": "calls", "version": "1.0.0", "type": "module" }
```

The packages come from GitHub Packages, which asks for a token also for a public package. The token is a personal access token (classic) with the scope `read:packages`. Keep it in a variable, here `GITHUB_TOKEN`, and name only the variable in the `.npmrc` beside the `package.json`:

```ini
@ai-swfactory-oss:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${GITHUB_TOKEN}
```

Install the runtime, and let npm show the versions of the packages that it depends on:

```sh
npm install @ai-swfactory-oss/clibind-runtime
npm view @ai-swfactory-oss/clibind-runtime dependencies
```

Then install the ports and `fp`, which has the `Result` that an operation returns, each with the version shown in place of `<version>`:

```sh
npm install --save-exact @ai-swfactory-oss/clock@<version> @ai-swfactory-oss/files@<version> @ai-swfactory-oss/fp@<version> @ai-swfactory-oss/process@<version> @ai-swfactory-oss/terminal@<version>
npm install --save-dev typescript @types/node
```

Do the same after each update of the runtime. An old `files` or `process` can pass npm and `tsc` without a warning, and the CLI is then slow or answers a signal late.

## A first example

This file, `cli.json`, describes a CLI with one command:

```json
{
  "name": "calls",
  "description": "Reads phone calls.",
  "globals": {
    "account": { "string": { "flag": "--account", "env": "CALLS_ACCOUNT", "description": "The account to read." } }
  },
  "groups": { "calls": "Reads calls." },
  "commands": {
    "calls": {
      "list": {
        "calls list": {
          "description": "Lists calls.",
          "input": {
            "filter": { "since": { "optional-string": { "flag": "--since", "description": "First day." } } },
            "limit": { "number": { "flag": "--limit", "default": 20, "description": "How many calls." } }
          },
          "output": { "json": {} },
          "exits": { "not-found": 3 }
        }
      }
    }
  }
}
```

Every name that belongs to the SDK is a key, because TypeScript keeps the keys of an imported JSON file and widens its values.

## Commands

The keys above a command are the path of its operation in the SDK, here `calls.list`. The command's own key is its words. An operation returns a `Result<T, F>` or a promise of one, where every failure in `F` has a `kind` and a `message`. `exits` gives a failure kind its exit code.

`output` says how the result is printed: `json`, which is the default, `lines` (a list of strings, one per line) or `exit-code`, which prints nothing. With `child-ending`, the CLI ends as a program that the operation ran, as [Ending as a child ended](#ending-as-a-child-ended) says. With `json-stream` or `line-stream`, the operation returns `AsyncIterable<Result<T, F>>` instead, and each item is one line, written as it arrives. The first failure ends the stream and gives the exit code. When stdout is closed, no more items are read.

`text` describes short text for a person. `each` is the path to a list in the result, and `line` is the parts of the line that each item gives: a field of the item or fixed text, with nothing between them. Without `each`, the result itself is printed, one line per item when it is a list. A field must be a string, a number or a boolean. Without `line`, each item is printed as it is, so the items must be strings, numbers or booleans. An empty list prints nothing.

```json
{
  "text": {
    "each": { "calls": {} },
    "line": [{ "field": { "id": {} } }, { "text": "  " }, { "field": { "state": {} } }]
  }
}
```

There are no conditions. Text that depends on the result, such as a heading, comes from the SDK as finished lines. For `{"items":["a","b"],"lines":["2 items","a","b"]}`, the form `{ "text": { "each": { "lines": {} } } }` prints the three lines, and the JSON switch prints the whole result.

Three more keys choose exit codes. Every code is an integer from 0 to 125, and 0 lets a program that calls the CLI, such as a hook, go on after a failure.

```json
{
  "resultExits": { "ok": { "false": { "code": 1, "description": "There are findings." } } },
  "usageExit": 2,
  "defectExit": 2
}
```

- `resultExits` names one field of the result and gives a code to some of its values, here `ok` when it is `false`. The result is still printed, and a value that is not listed exits 0. The values of a result that is itself a string, a number or a boolean stand right under `resultExits`. `--help` lists each code with its description. A stream has no `resultExits`.
- `usageExit` is the code of a usage error of the command, 64 by default. It covers its inputs, the global options and a config that `create` refuses. Words that match no command always exit 64.
- `defectExit` is the code when the command stops on an unexpected error or its result cannot be printed, 1 by default.

An `exit-code` command exits 1 when its result is `false`, and 0 for any other result that `resultExits` does not list.

A result nested thousands of levels deep can be too deep to write as JSON, although an input that deep can be read. The command then exits its `defectExit` with a message on stderr. A `text` form and `resultExits` read the result as JSON too, so they fail in the same way, also for an `exit-code` command.

A command that only makes sense for a person, such as one that opens an editor, can require a terminal:

```json
{ "description": "Opens the editor.", "terminal": { "required": {} } }
```

When stdin or stdout is not a terminal, such as in a pipe or a CI job, the command is refused as a usage error before the SDK is created. Its `--help` still works and says that the command needs a terminal. If such a command also reads stdin, it can read only what is typed.

`groups` describes each group of commands. A CLI called with no command, or with only the words of a group, writes the help of that level to stderr and exits 64.

One command can have no words, and its key is the empty string. The CLI runs it when it is called with no command:

```json
{ "start": { "": { "description": "Starts a session." } } }
```

It can have options but no positional, because a mistyped command would fill it, and none of its flags can be spelled like a global one. Global options stand before its own options. A word that matches no command is still a usage error.

The JSON switch, described below, works before and after its options. One of its flags may be spelled like the switch: the flag is its own when the CLI is called with no command, and the switch when a command follows.

## Inputs

The keys above an input are its field in what the operation takes. Below them, one key says the type:

| Key                                                     | The SDK receives                                                                    |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `string`, `number`                                      | the value; the input is required, unless it has a `default`                         |
| `choice`                                                | one of the words that are the keys of `values`; required, unless it has a `default` |
| `optional-string`, `optional-number`, `optional-choice` | `{ kind: 'given', value }` or `{ kind: 'absent' }`, never `undefined`               |
| `strings`, `numbers`, `choices`                         | a read-only list with every value in order, empty when the input is left out        |
| `switch`                                                | `true` or `false`                                                                   |
| `constant`                                              | its `value`, which the user cannot change                                           |
| `constant-word`                                         | the one word that is its key, as a literal type                                     |
| `stdin-text`                                            | all of stdin as text, empty when stdin is empty                                     |
| `stdin-json`                                            | all of stdin as a parsed JSON value of any shape                                    |

An input of a command has a `flag` or a `position`, which counts from 1. `aliases` lists its other flags, such as `["-o"]` beside `"--output"`, for an input or a global, and messages name the `flag`. A value is the next word or follows an equals sign, as in `--output=out.txt`, and a switch takes none. A word right after an option that takes a value is always that value, even `--help`. An option given twice is a usage error.

`strings`, `numbers` and `choices` make an option that may be repeated: `--label a --label b` gives `["a", "b"]`. Each value is checked on its own. With a `position` in place of the `flag`, the list takes all the remaining words, so it must be the last positional: `copy a b c` gives `["a", "b", "c"]`, and words that start with a dash go after `--`. With `"required": true`, at least one is needed. A global is not a list.

An option of a command can name an environment variable with `env`, as in `"env": "CALLS_REGION"`. The flag wins, then the variable, then the default. `env` can also be a list, such as `["CALLS_REGION", "REGION"]`, for an option and for a global: the first variable that holds a value is used. For an input with an `env`, a value that is empty or only spaces counts as not given.

A word that is not in a choice is a usage error that lists the accepted ones, and upper and lower case matter.

A switch is off unless its `default` is `true`, and then it needs a `negation`, the flag that turns it off, such as `"--no-color"`. When both flags are given, the last one wins.

An input that takes a path can also read stdin. With `"stdin": {}` on a `string`, an `optional-string` or a `strings`, the word `-` means all of stdin, as in `merge --input a.json --input - < b.json`:

```json
{ "sources": { "strings": { "flag": "--input", "stdin": {}, "description": "A file to merge." } } }
```

The SDK then receives `{ kind: 'path', path }` for any other word and `{ kind: 'content', text }` for `-`, in the order of the words. It reads the file of a path itself and never reads stdin. A file that is named `-` is given as `./-`. A second `-` in one command is a usage error, because stdin can be read only once. Such an input has no `default` and no `env`.

An input that is always the whole of stdin has the type `stdin-text` or `stdin-json` and only a `description`, as in `config set theme < theme.json`:

```json
{ "value": { "stdin-json": { "description": "The value to store." } } }
```

The value is what `JSON.parse` returns, so a number that is too large arrives as `Infinity`. Text that is not valid JSON is a usage error, `stdin is not valid JSON`, and no message prints the text. An empty stdin is not valid JSON. A byte order mark at the start of the JSON is left out. `stdin-text` and the content of a `-` keep it. `tsc` checks that the field takes every JSON value, and the SDK checks the shape. A command with such an input has no other input that reads stdin.

Stdin is read until it ends, as UTF-8, and there is no limit on its size. Bytes that are not UTF-8 are replaced by U+FFFD, with no error, so binary content does not arrive unchanged. At a terminal it ends when the user ends the input. It is read after the words, the globals and the config are accepted, and only when a command needs it. A global is never read from stdin.

When an operation takes several arguments, the first keys of `input` are their places, `"0"`, `"1"` and so on. An input that is a whole argument has a `name`, which the help prints. One that is the whole of stdin needs none.

A command or an input with `"hidden": true` still works, but `--help` leaves it out, and the OpenCLI document marks it. A group is hidden when all of its commands are. A required input cannot be hidden.

## Globals

`globals` fills the config of the SDK. Global options are read only before the command words, as in `calls --account acme calls list`, and every flag after the first command word belongs to the command. Only the JSON switch, described below, also works after them. A command can therefore have a flag spelled like a global one. `--help`, `--version` and `--opencli` work in both places. The variable of a switch holds `1`, `true`, `0` or `false`.

Each global has a `flag`, an `env` (its environment variable) or both, and a switch always has a `flag`:

- **Both:** it is read from the flag, then from the variable, and only then from its default.
- **Only an `env`:** it is read from its variable, then from its default. Use this for a secret, such as a token. Other programs can see a command line, and a shell can keep it in its history.
- **Only a `flag`:** it is read from the flag, then from its default. Leave out the `env` for a value of one run, because a variable that stays set changes every later run without a word. When a global has only a flag, an empty value such as `--settings ''` is a value, and a number or a choice refuses it. No message or help names a variable.

## The JSON switch

A CLI can serve both a person and a script. `jsonSwitch`, beside `globals`, declares one switch that prints JSON whatever the command's form is:

```json
{ "jsonSwitch": { "flag": "--json", "description": "Print JSON." } }
```

With the switch, a result is one line of JSON on stdout, and so is each item of a stream. An `exit-code` command still prints nothing. A failure is `{"error": …}` on stderr. The exit code does not change. The word is not the switch after `--` or as the value of an option.

A usage error and an unexpected error have the same shape, with a `kind` and a `message`, as in `{"error":{"kind":"unknown-option","message":"the option --all is unknown"}}`. A config that `create` refuses has the kind of the SDK's failure. A CLI called with no command gives `missing-command` instead of the help. `--help`, `--version` and `--opencli` print as they do without the switch.

Progress lines stay plain text on stderr with the switch. So stderr can hold progress lines before the line with the JSON error, and a script that reads the error takes the last line.

The switch is read before the command words and after them. A command may have a flag of its own with the same spelling. After the words of that command the flag is the command's, and before them it is the switch. So `tool --json item view 7` prints JSON, and `tool item view 7 --json id,title` gives `id,title` to the command.

## What a usage error prints

A usage error goes to stderr, and so into the logs of a CI job. It does not repeat what can be a secret, as text or with the JSON switch:

- **An option** is named without its value: `mirror --tokn=abc` gives `the option --tokn is unknown`. For one dash with more letters, which can be a flag with its value, only the first letter is printed: `the option -t… is unknown`.
- **A word that starts with a dash and is not an option name** is not printed: `key set NAME "-----BEGIN MADE UP KEY-----…"` gives `an option is unknown`. An option name is one or two dashes, a letter, and then only letters, digits and dashes. A flag that the CLI declares is always named, also `--2fa`.
- **A command that is not found** is named without the words after it: `miror --token abc` gives `no command matches 'miror'`.
- **An argument too many** is counted: `the command 'key set' takes 1 argument, but 2 are given`.
- **An option of the command with no words that stands before another command** has the kind `option-before-command`: `--key is given before 'build': put the command first, then its own options`.

It does print:

- the first word that matches no command, unless it starts with a dash and is not an option name;
- the word given for a number or a choice, with the same exception, as in `the option --limit takes a number, not 'five'`;
- a value joined to an option name without a sign between them, because it is read as part of the name: `--toknSECRET` is printed whole. So is a secret of two dashes, a letter, and then only letters, digits and dashes.

When a value is left out, the words after it shift. In `--model --token VALUE build`, `--token` is the value of `--model`, and `VALUE` is printed as the first word that matches no command.

A value that came from a variable is never printed.

## Running a CLI

`runCli` reads the file, gives `create` the config that the globals fill, and runs the command:

```ts
import { createCliRunner } from '@ai-swfactory-oss/clibind-runtime'
import { createStandardClock } from '@ai-swfactory-oss/clock/standard'
import { createNodeFiles } from '@ai-swfactory-oss/files/node'
import { createNodeOwnProcess } from '@ai-swfactory-oss/process/node'
import { createNodeTerminal } from '@ai-swfactory-oss/terminal/node'

import data from './cli.json' with { type: 'json' }
import { createCalls } from './sdk.ts'

const ports = {
  clock: createStandardClock(),
  files: createNodeFiles({ root: '/' }),
  process: createNodeOwnProcess(),
  terminal: createNodeTerminal(),
}

await createCliRunner({ ports }).runCli(
  {
    argv: process.argv.slice(2),
    env: process.env,
    stdinIsTerminal: process.stdin.isTTY,
    stdoutIsTerminal: process.stdout.isTTY,
    versionFrom: { packageName: 'calls', fromPath: import.meta.filename.slice(1) },
  },
  data,
  config => createCalls(config),
)
```

With Node 24, `node cli.ts` runs this as it stands. `tsc` checks it with this `tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "nodenext",
    "strict": true,
    "noEmit": true,
    "allowImportingTsExtensions": true,
    "erasableSyntaxOnly": true,
    "resolveJsonModule": true,
    "types": ["node"]
  },
  "include": ["*.ts"]
}
```

Node runs no TypeScript below `node_modules`, so a CLI that others install is compiled or bundled to JavaScript first. `packageName` is the `name` in the `package.json` of the CLI.

`isTTY` is `undefined` when the stream is not a terminal, and the runtime takes that as no terminal.

`create` also passes the adapters of the ports that the SDK takes, such as `http` and `random`:

```ts
config => createCalls({ config, ports: { http: createNodeHttp(), random: createStandardRandom() } })
```

`tsc` refuses a `create` that leaves out a port. `create` returns a `Result`, so an SDK can refuse its config. Its second argument reports progress, which is written to stderr.

`tsc` checks the file against the SDK that `create` returns. It refuses an operation, a field, an input type, a choice word, a field of a text form or a failure that the SDK does not have, and a required field with no value. The error names the operation, such as `the operation calls.list has no field filter.from`. What a type cannot see, such as a flag declared twice, is checked when the CLI starts: an invalid file is refused on stderr with exit code 1, before any command runs.

## Closing the SDK

An SDK that holds a browser, a connection or a session can have an operation that closes it. `close`, beside `globals` and `commands`, is the path of that operation, as keys:

```json
{ "close": { "session": { "end": {} } } }
```

This calls `sdk.session.end()` once after the command, also when the command failed or stopped on an unexpected error. What the command prints is written first. The SDK is not closed when none was created, as with `--help`, `--version`, `--opencli`, a usage error or a config that `create` refuses. The operation takes no input and returns a `Result`, and `tsc` refuses any other, also one that is optional in the SDK. An operation that is also a command is called twice when that command runs, once as the command and once to close, so it must be safe to call twice.

Closing fails when the operation returns a failure, rejects, or has not ended after 5 seconds. Its message is then the last line on stderr, as JSON with the JSON switch. The result stays on stdout. A command that would exit 0 with a result exits its `defectExit` instead, and every other exit code stays.

The process then ends, as soon as stdout and stderr are written, also without a `close`. An open timer or socket does not hold it. Work that the SDK left running is cut off and not waited for, such as a request without an answer or a file half written. An SDK that needs such work finished waits for it in its operation, or in the one that `close` names.

Nothing after `await runCli(...)` runs, because the process has ended: not a `finally`, not a later `process.exitCode`, not a second `runCli`, and no `beforeExit` handler. Only `exit` handlers still run. `tsc` gives no warning. Cleanup belongs in the operation that `close` names:

```ts
// The browser is never closed, because the process ends inside runCli.
try {
  await createCliRunner({ ports }).runCli(input, data, create)
} finally {
  await browser.close()
}
```

The same holds for `main` of `createClibindRuntime`. It has no `close`, so there the cleanup belongs in the operations.

## Stopping on Ctrl-C

The third argument of `create` is a function that returns a standard `AbortSignal`. An SDK that can stop early takes that signal:

```ts
;(config, _report, stopSignal) => createCalls({ config, signal: stopSignal() })
```

Call `stopSignal()` inside `create`. A later call works only when the file has a `close`, because otherwise the runtime does not listen for signals.

On Ctrl-C (SIGINT) or SIGTERM while a command runs, the runtime:

1. aborts the signal;
2. waits at most 5 seconds for the command to stop. A command that has not stopped is left behind, with a message on stderr;
3. closes the SDK, for at most 5 seconds;
4. ends the process by the signal, so a shell sees 130 for SIGINT and 143 for SIGTERM.

After the signal, no result, failure or further item of a stream is printed. What was already printed stays, so a long result or a long item of a stream can end in the middle. A `json-stream` can then end with half a line. When `create` does not call the function, the runtime does not wait for the command. When the file has no `close` either, a signal ends the process at once. It also does during `--help`, a usage error and `create`.

A second Ctrl-C, 50 ms or more after the first signal, ends the process at once. A SIGTERM that comes after the first signal is ignored, because the CLI is already stopping. For a few milliseconds after the result was printed, a signal still ends the process by the signal. A later one changes nothing, but a second Ctrl-C then also ends the process at once.

- `exit` handlers do not run, because the process ends by the signal.
- The operation that `close` names must not use the aborted signal for its own work.
- The runtime looks for a signal while it prints, about every 50 ms. Code of the SDK that keeps the process busy without a pause is not interrupted: the signal is handled when that code returns or pauses. When it never does, only SIGKILL stops it.
- A listener of the `AbortSignal` that throws ends the process with the error of Node and exit code 1, and the SDK may not be closed.
- Output that was already written is delivered first. When nobody reads it, the process waits, and further signals are needed to end it. Code after `await runCli(...)` can then still run after a second Ctrl-C.
- `pnpm exec` gives the terminal back at once after a Ctrl-C, while the CLI still stops.

`--help` and the OpenCLI document list 130 as `interrupted` and 143 as `terminated`.

## Ending as a child ended

A command that runs an interactive child, hands over the terminal and ends as its child ends, such as one that opens a shell, uses `child-ending`:

```json
{ "description": "Opens a shell.", "output": { "child-ending": {} }, "terminal": { "required": {} } }
```

The operation returns how the child ended, as the `AttachedEnding` of `@ai-swfactory-oss/process`: `{ "kind": "exited", "exitCode": 3 }` or `{ "kind": "signalled", "signal": "SIGQUIT" }`. `tsc` refuses any other result. The port that runs the child is `AttachProcess`, from version 14.0.0 of that package, and `create` passes its adapter:

```ts
import { createNodeAttachProcess } from '@ai-swfactory-oss/process/node'

const attachProcess = createNodeAttachProcess({ root: '/', host, forward: ['SIGTERM', 'SIGHUP'] })

await createCliRunner({ ports }).runCli(input, data, (config, _report, stopSignal) => {
  stopSignal()
  return createCalls({ config, ports: { attachProcess } })
})
```

`create` calls `stopSignal()` for such a command, also when the SDK does not use the signal. The CLI then waits up to 5 seconds after a SIGTERM for the child to clean up. Without the call it ends without waiting for the command, and a child that is still cleaning up, such as an editor, writes over the new prompt or can no longer restore the terminal.

`host` holds the facts of the machine, which `cli.ts` passes as data. `forward` lists the signals that the CLI sends on to the child. SIGINT and SIGQUIT are left out, because the terminal sends both to the child itself, and it would get one Ctrl-C twice.

The port can also answer `not-started`, `attach-failed` or `unknown-attached-invocation`, which has no message. The operation turns those into failures:

```ts
import { err, ok, type Result } from '@ai-swfactory-oss/fp'
import type { AttachedEnding, AttachProcess } from '@ai-swfactory-oss/process'

interface ShellNotRun {
  readonly kind: 'shell-not-run'
  readonly message: string
}

const SHARED = { kind: 'shared' } as const

type Env = Readonly<Record<string, string>>

const openShell = async (attachProcess: AttachProcess, cwd: string, env: Env): Promise<Result<AttachedEnding, ShellNotRun>> => {
  const shell = { program: { package: 'bash', version: '5' }, location: 'bin/bash', args: [], cwd, env }
  const outcome = await attachProcess.attach(shell, { stdin: SHARED, stdout: SHARED, stderr: SHARED })
  switch (outcome.kind) {
    case 'exited':
    case 'signalled':
      return ok(outcome)
    case 'not-started':
    case 'attach-failed':
      return err({ kind: 'shell-not-run', message: outcome.message })
    case 'unknown-attached-invocation':
      return err({ kind: 'shell-not-run', message: 'the shell is not one that this port runs' })
  }
}
```

- The CLI prints nothing, also with the JSON switch. It exits with the code of the child, or ends by the signal that ended the child.
- When the CLI cannot end by that signal, it exits 128 plus the number of the signal. SIGBUS, SIGUSR1, SIGUSR2, SIGSYS and SIGIO have other numbers on macOS than on Linux, so for those it exits the `defectExit`.
- A child that cannot be started is a failure of the operation, with its message on stderr and its code from `exits`.
- `--help` and the OpenCLI document cannot list the codes of the child.
- The form has no `resultExits`. When closing the SDK fails, a child's code 0 becomes the `defectExit`, and every other ending stays.

While the operation runs, Ctrl-C belongs to the child, and the CLI ignores it. SIGTERM stops the command as [Stopping on Ctrl-C](#stopping-on-ctrl-c) says, and the CLI then ends by SIGTERM, whatever the child did. With any other form, a Ctrl-C stops the command also while a child runs.

- Ctrl-C is ignored for the whole operation, also before the child started and between two children. An operation that runs two looks at how the first one ended before it starts the second.
- A SIGINT that is sent only to the CLI, as with `kill -INT <pid>`, does not reach the child and does not stop the command. Use SIGTERM.
- After a Ctrl-C, `pnpm exec` also sends a SIGTERM to the program it started, so it ends such a command although the child may go on.
- When the child ends by a signal of a crash, such as SIGABRT, the CLI ends by it too, so the system may write a crash report for node as well.
- Terminal settings that the child changed and left are put back when the CLI exits with a code.
- A child that ignores SIGTERM can live on after the CLI ended by it.
- Node reports a child that ended by a signal it has no name for, such as SIGEMT on macOS, as exit code 0.
- An operation that blocks the process while its child runs, such as a synchronous spawn, holds a SIGTERM back until the child ended.

## A tool as an SDK

A JSON file can also describe an existing executable, such as git. `createTool` reads it and gives one typed function for each operation, with no generated code:

```json
{
  "name": "git",
  "operations": {
    "log": {
      "description": "Lists commits.",
      "args": ["log", "--format=%H"],
      "input": {
        "limit": { "number": { "flag": "--max-count", "description": "How many." } },
        "revision": { "string": { "position": 1, "description": "Where to start." } }
      },
      "output": { "lines": {} },
      "exits": { "not-a-repository": 128 }
    }
  }
}
```

```ts
const git = createTool(data, {
  program: { package: 'git', version: '2.52.0' },
  location: 'usr/bin/git',
  cwd: 'work/repository',
  env: { LC_ALL: 'C' },
  input: { entries: [] },
  timeLimitMs: 10_000,
  ports: { process },
})
if (git.ok) await git.value.log({ limit: 5, revision: 'HEAD' })
```

`process` is the process port of `@ai-swfactory-oss/process`, and everything beside `ports` is what that port needs to run the program. An invalid file is refused before anything is spawned.

- **The argv** is `args`, then the options, then the positionals. Nothing else is added, and no shell reads it. A positional that starts with a dash is refused, because the program would read it as an option.
- **The inputs** have the types of a command's inputs, without aliases, `env`, defaults, constants, stdin, hidden inputs or nested fields. A file with one of these is refused.
- **`output`** names the parser: `lines`, `json`, `porcelain-v2` (the status of git) or `exit-code`, which reads 0 as `true` and 1 as `false`.
- **`exits`** names exit codes, and a failure with such a code is a `named-exit` that holds the `name`. Any other code that is not a result is `failed`, with its `exitCode`. The message is what the program wrote to stderr.
- **The other failures** are `invalid-input`, `unreadable-output`, `not-started`, `timed-out`, `signalled` and `run-failed`, when the process port could not complete the run.

The files a run changes are not part of the result.

## Moving from 10.0.0

- **The process port of `createCliRunner` and `createClibindRuntime`:** it must be that of `@ai-swfactory-oss/process` 13.0.0 or later, which answers a signal at once. Install 14.0.1, so that the CLI has only one copy of `@ai-swfactory-oss/files`. With 12.0.0, `tsc` gives no warning.
- **The files port of both:** it must be that of `@ai-swfactory-oss/files` 8.0.2 or later. With 8.0.1, `--version` and `--opencli` open every folder beside a `package.json`, so they are slow in a large one and can fail on one that cannot be read. `tsc` gives no warning, because the types are the same.
- **The clock port of both:** it must be that of `@ai-swfactory-oss/clock` 6.0.0. With 5.0.0, `tsc` refuses `cli.ts`.
- **Ctrl-C and SIGTERM:** a CLI with a `close`, or whose `create` asks for the stop signal, stops as [Stopping on Ctrl-C](#stopping-on-ctrl-c) says. Before, a signal ended it at once.
- **Exit codes:** `--help` and the OpenCLI document also list 130 and 143.
- **Types:** `OutputForm` and `Ending` have one more member, so a `switch` over one of them needs one more case.
- **The messages of usage errors:** they no longer repeat the value of an option, the words after a mistyped command or an argument too many, as [What a usage error prints](#what-a-usage-error-prints) says. A script that compares a whole message has to be adapted.
- **An option of the command with no words before another command:** with the JSON switch its kind is `option-before-command`. Before, it was `unknown-command`.
- **The type `CommandUsageError`:** its `unexpected-arguments` has `command`, `takes` and `given` in place of `words`. The `flag` of `unknown-option` and every `text` are `{ kind: 'given', value }`, or `{ kind: 'absent' }` when the word is not printed.

## Moving from 9.0.0

- **The ports of `createCliRunner` and `createClibindRuntime`:** they need `clock`, from `@ai-swfactory-oss/clock` 5.0.0, and the process port of `@ai-swfactory-oss/process` 12.0.0, which can end the process.
- **Code after `await runCli(...)`:** it no longer runs, and `tsc` gives no warning. This holds for a `finally`, a later `process.exitCode`, a second `runCli` and a `beforeExit` handler. Move cleanup to the operation that `close` names, as [Closing the SDK](#closing-the-sdk) says. With `main` of `createClibindRuntime`, move it into the operations.
- **The end of a CLI:** the process ends when the output is written. Before, Node waited for the work that the SDK left running. An SDK that needs it finished now waits for it.
- **A result with `resultExits` that cannot be written as JSON:** it exits the `defectExit` with a message. Before, an `exit-code` command exited 0.
- **`CliData`:** it needs `close`.

## Moving from 8.0.0

For the user of a CLI:

- **An option given twice:** it is a usage error, for an option of a command and for a global. Before, the last value won. An option with a list type, such as `strings`, can be repeated, and so can a switch.
- **Global options:** they are read only before the command words. After them, only the JSON switch works. `calls calls list --account acme` becomes `calls --account acme calls list`.
- **An empty or blank value of a global with an `env`:** it counts as not given, from the flag and from the variable. Then the next source is used, and a required global with no other value is refused.
- **An `exit-code` command whose result is `false`:** it exits 1. Before, it exited 0.
- **Two errors at once:** an error in the inputs of the command is reported before one in the globals. Before, it was the other way round.

A usage error exits 64, unless the command has a `usageExit`.

For the author of a CLI, the first argument of `runCli` needs two more fields, `stdinIsTerminal: process.stdin.isTTY` and `stdoutIsTerminal: process.stdout.isTTY`.

For code that also uses the other types or `createClibindRuntime`:

- `MainInput` and `CliData` need `jsonSwitch`.
- `CommandData` needs `resultExits`, `usageExit`, `defectExit` and `needsTerminal`.
- Options, switches and `OpenCliOption` need `aliases`.
- `env` is a list of names, and an option of a command needs it too. It can be empty there.
- `Command` has `usageExit` and `defectExit`, its `prepare` also takes the environment, and a `CommandCall` also takes a `Printing` and a function that reads stdin.
- `CommandInput`, `InputData`, `OutputForm`, `CommandUsageError`, the entries of `exits` and those of the root command's `metadata` in `OpenCliTemplate` have more members, so a `switch` over one of them needs more cases.

## Package

The repository holds one package, `@ai-swfactory-oss/clibind-runtime`: the runtime a CLI runs on. `createCliRunner` runs a CLI, `readCli` checks the file and refuses an invalid one with the place of each problem, and `openCliOf` gives its OpenCLI document. `createTool` makes an SDK of an existing executable.

## Licence

MIT
