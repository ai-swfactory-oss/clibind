# clibind

clibind binds a command line to an existing TypeScript SDK's typed operations, the way OpenAPI binds an HTTP API to code, and compiles the CLI from that binding. The binding is a mapping, which is plain JSON: which command calls which operation, with which flags, output form and exit codes. The compiler checks it against the SDK's types and writes the whole CLI. The SDK stays unaware of the CLI.

An operation a command calls returns `Promise<Result<T, F>>`, where every failure in `F` has a `kind` and a `message`. A command's `exits` gives a failure kind its exit code. A `field` is a path into what the operation takes. When an operation takes one object, the path starts inside it. When it takes several arguments, `arguments` lists their names in order, and each path starts with one of them.

Every positional, option and global option states its `presence`. An input with `{ "kind": "required" }` must be given. One with `{ "kind": "defaulted", "value": 20 }` takes the default when it is left out. One with `{ "kind": "optional" }` may be left out, and its field receives `{ kind: 'given', value }` or `{ kind: 'absent' }`, never `undefined`.

An entry of `globals` states its `kind`. An `"option"` is read from its flag, then from its environment variable, and only then from its presence. An `"environment"` setting, such as a token, has no flag and is read only from its environment variable. No message prints its value.

Each of them also states its `type`: `"string"`, `"number"` or a list of accepted words, such as `{ "kind": "choice", "values": ["open", "closed"] }`. The words are checked against the SDK's field, and the SDK receives them as their literal types. Any other word is a usage error that lists the accepted ones, and upper and lower case matter.

A `"switch"`, in a command or in `globals`, takes no value and fills its field with `true` or `false`. It states its `default`, and in `negation` the flag that turns it off, such as `{ "kind": "flag", "flag": "--no-color" }`, or `{ "kind": "none" }`. A switch that is on by default needs a negation. When both flags are given, the last one wins. A global switch that is not given is read from its environment variable, which holds `1`, `true`, `0` or `false`.

## Packages

The workspace's packages:

- `@ai-swfactory-oss/clibind-sdk`: the compiler, which takes plain data and returns files.
- `@ai-swfactory-oss/clibind`: the `clibind` command line over that compiler.
- `@ai-swfactory-oss/clibind-runtime`: the runtime every generated CLI runs on, whose typed commands call the SDK's operations, print the result or the failure and set the exit code.
- `@ai-swfactory-oss/typescript-source`: turns a plain-data description of a TypeScript module into its final, deterministic source text.

## Licence

MIT
