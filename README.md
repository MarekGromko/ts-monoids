# ts-monoids

A small, dependency-free TypeScript library of monads for optional values, error handling, deferred computation, state and sequences.

<div align="center">

[![CI](https://github.com/MarekGromko/bind-ts-monoids/actions/workflows/ci.yml/badge.svg)](https://github.com/MarekGromko/bind-ts-monoids/actions/workflows/ci.yml)
[![Coverage](https://img.shields.io/badge/coverage-100%25-brightgreen)](https://marekgromko.github.io/ts-monoids/coverage/)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Node](https://img.shields.io/badge/node-%3E%3D22.18-026e00?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Dependencies](https://img.shields.io/badge/dependencies-0-success)](package.json)
[![npm](https://img.shields.io/npm/v/monadic-js)](https://www.npmjs.com/package/monadic-js)
[![License](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

[Overview](#overview) · [Getting started](#getting-started) · [Examples](#examples) · [API reference](#api-reference) · [Development](#development)

[Documentation](https://marekgromko.github.io/ts-monoids/typedoc/) · [Coverage](https://marekgromko.github.io/ts-monoids/coverage/)

</div>

## Overview

Every type shares one small contract, [`Monad<T>`](src/monad.ts): `map`, `bind`, and `flatMap` (an alias of `bind`). Once you know one type, the others follow the same shape.

| Type                                   | Purpose                                                | Source                                   |
| -------------------------------------- | ------------------------------------------------------ | ---------------------------------------- |
| `Maybe<T>` (`Some` / `None`)           | A value that may be absent.                            | [`maybe.ts`](src/maybe.ts)               |
| `Result<T, E>` (`Success` / `Failure`) | A computation that either succeeds or fails.           | [`result.ts`](src/result.ts)             |
| `ResultAsync<T, E>`                    | A `Result` that arrives asynchronously; never rejects. | [`result-async.ts`](src/result-async.ts) |
| `Lazy<T>`                              | A computation that runs once, on demand, then caches.  | [`lazy.ts`](src/lazy.ts)                 |
| `LazyAsync<T>`                         | The asynchronous counterpart of `Lazy`.                | [`lazy-async.ts`](src/lazy-async.ts)     |
| `State<S, A>`                          | A computation that threads state through a pipeline.   | [`state.ts`](src/state.ts)               |
| `Stream<T>`                            | Lazy, chainable pipelines over iterables.              | [`stream.ts`](src/stream.ts)             |
| `Identity<T>`                          | A plain value with no added behavior.                  | [`identity.ts`](src/identity.ts)         |

## Getting started

Install from npm:

```bash
npm install ts-monoids
```

Then import from the package:

```ts
import { Maybe, Result } from 'ts-monoids';
```

To work on the source instead, clone the repository and run `npm install`. Node 22.18 or newer can run the TypeScript source directly, so no build step is needed for development.

```bash
git clone https://github.com/MarekGromko/ts-monoids.git
cd ts-monoids
npm install
```

To emit JavaScript and type declarations, run `npm run build`; the output goes to `dist/`.

## Examples

### Maybe

Chain operations on a value that might be missing. `None` skips every step.

```ts
const findUser = (id: number): Maybe<string> => (id === 1 ? Maybe.some('Ada') : Maybe.none());

findUser(1)
    .map((name) => name.toUpperCase())
    .getOrElse('unknown'); // "ADA"

findUser(2)
    .map((name) => name.toUpperCase())
    .getOrElse('unknown'); // "unknown"
```

`bind` is for steps that can themselves come back empty:

```ts
const half = (n: number): Maybe<number> => (n % 2 === 0 ? Maybe.some(n / 2) : Maybe.none());

Maybe.some(8).bind(half).bind(half).getOrElse(0); // 2
Maybe.some(6).bind(half).bind(half).getOrElse(0); // 0 (3 is odd)
```

### Result

Return errors as values instead of throwing.

```ts
const parseAge = (input: string): Result<number, string> => {
    const age = Number(input);
    return Number.isNaN(age) ? Result.failure('not a number') : Result.success(age);
};

parseAge('41')
    .map((age) => age + 1)
    .getOrElse(0); // 42
parseAge('abc').getError(); // "not a number"
```

`Result.attempt` turns code that throws into a `Result`:

```ts
Result.attempt(() => JSON.parse('{"ok": true}')).getOrElse({}); // { ok: true }
Result.attempt(() => JSON.parse('{oops')).isFailure(); // true
```

### ResultAsync

Wrap a promise so that a rejection becomes a `Failure` instead of an exception.

```ts
// fetchUser: (id: number) => Promise<{ name: string }>
const message = await ResultAsync.fromPromise(fetchUser(1))
    .map((user) => user.name)
    .fold(
        (error) => `Failed: ${error.message}`,
        (name) => `Hello, ${name}!`,
    );
```

### Lazy

Nothing runs until `force()`, and the result is cached. `LazyAsync` works the same way for promises.

```ts
const answer = Lazy.defer(() => {
    console.log('computing…');
    return 6 * 7;
});

answer.force(); // logs "computing…", returns 42
answer.force(); // returns 42, no log
```

### Stream

Build pipelines that evaluate only as much as needed, including infinite ones.

```ts
Stream.range(1, 11) // 1 to 10
    .filter((n) => n % 2 === 0)
    .map((n) => n * n)
    .toArray(); // [4, 16, 36, 64, 100]

Stream.iterate(1, (n) => n * 2)
    .limit(5)
    .toArray(); // [1, 2, 4, 8, 16]
```

### State

Describe state changes as values, then run them from an initial state.

```ts
const increment = State.modify<number>((n) => n + 1);

const program = increment
    .bind(() => increment)
    .bind(() => State.get<number>())
    .map((n) => `count: ${n}`);

program.run(0); // ["count: 2", 2]  (value, final state)
program.evaluate(0); // "count: 2"
program.execute(0); // 2
```

### Converting between types

```ts
Result.success(1).toMaybe(); // Some(1)
Result.failure('oops').toMaybe(); // None
Maybe.toStream(Maybe.some(1)).toArray(); // [1]
Lazy.of(5).toResult(); // Success(5)
```

## API reference

Every type below also provides `map`, `bind` and `flatMap`, and a static type guard (`Maybe.isMaybe`, `Result.isResult`, `Lazy.isLazy`, and so on).

| Type          | Factories                         | Methods                                                               |
| ------------- | --------------------------------- | --------------------------------------------------------------------- |
| `Maybe`       | `some` `none` `fromNullable`      | `get` `getOrElse` `fold` `isSome` `isNone` · static `toStream`        |
| `Result`      | `success` `failure` `attempt`     | `get` `getError` `getOrElse` `fold` `isSuccess` `isFailure` `toMaybe` |
| `ResultAsync` | `success` `failure` `fromPromise` | `get` `getError` `fold` `toPromise` `toMaybe`                         |
| `Lazy`        | `of` `defer`                      | `force` `toIdentity` `toMaybe` `toResult` `toStream`                  |
| `LazyAsync`   | `of` `defer`                      | `force` `toMaybe` `toResult`                                          |
| `State`       | `of` `get` `put` `modify`         | `run` `evaluate` `execute`                                            |
| `Identity`    | `identity`                        | `get`                                                                 |

`Stream` methods:

- **Create:** `of` `from` `empty` `range` `iterate` `generate` `concat`
- **Transform (lazy):** `map` `filter` `flatMap` `bind` `peek` `distinct` `sorted` `skip` `limit` `take` `takeWhile` `dropWhile` `zip`
- **Consume:** `toArray` `forEach` `reduce` `count` `find` `findFirst` `some` `every` `includes` `isEmpty` `min` `max` `sum` `average` `join` `toSet` `toMap`

> [!NOTE]
> `get()` throws on `None` and on `Failure` (and `getError()` throws on `Success`). Prefer `getOrElse`, `fold`, or narrow first with `isSome()` / `isSuccess()`.
>
> `Maybe.map` converts a `null` or `undefined` result into `None`.

## Development

| Command                | Description                                          |
| ---------------------- | ---------------------------------------------------- |
| `npm test`             | Run the Mocha + Chai test suite                      |
| `npm run coverage:100` | Run tests with a 100% coverage gate (used on `main`) |
| `npm run coverage:80`  | Run tests with an 80% coverage gate (PRs, `develop`) |
| `npm run build`        | Compile `src/` to `dist/` with type declarations     |
| `npm run format`       | Format the codebase with Prettier                    |

The suite currently has 245 tests at 100% coverage. CI builds and tests every push and pull request, and pushes to `main` publish the [coverage report](https://marekgromko.github.io/bind-ts-monoids/) to GitHub Pages.

```
src/     monad · maybe · result · result-async · lazy · lazy-async · state · stream · identity
tests/   one *.test.ts per module
```

## License

[MIT](LICENSE) © 2026 Marek Gromko
