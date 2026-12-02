/**
 * Package public API.
 *
 * @packageDocumentation
 * @groupDescription Deferred
 * Lazy or deferred computations evaluated only when explicitly run or forced.
 *
 * @groupDescription Async
 * Promise-backed asynchronous abstractions and utilities.
 *
 * @groupDescription Optional & Result
 * Optional and success/failure value abstractions with constructors and type guards.
 *
 * @groupDescription Monad
 * Shared monadic interfaces and core composition contracts.
 *
 * @groupDescription Streams
 * Lazy, synchronous stream processing APIs and helpers.
 */

export * from './identity.ts';
export * from './lazy.ts';
export * from './lazy-async.ts';
export * from './maybe.ts';
export * from './result.ts';
export * from './result-async.ts';
export * from './state.ts';
export * from './stream.ts';
