import { Maybe } from './maybe.ts';
import type { Monad } from './monad.ts';
import { ResultAsync } from './result-async.ts';

/**
 * Describes an asynchronous value whose computation is deferred until it is forced.
 * The computation runs at most once; its promise is cached and reused by later forces.
 *
 * @typeParam T - Type of the value represented by this lazy asynchronous computation.
 */
export class LazyAsync<T> implements Monad<T> {
    private readonly thunk: () => T | PromiseLike<T>;
    private promise: Promise<T> | undefined;

    /** Checks whether a value is a `LazyAsync` instance. */
    static isLazyAsync: typeof isLazyAsync;

    /**
     * Creates a lazy asynchronous computation from a thunk. The thunk is not invoked until the
     * value is forced. The thunk may return a value or a promise of one.
     *
     * @param thunk - Function producing the value (or a promise of it) when forced.
     */
    constructor(thunk: () => T | PromiseLike<T>) {
        this.thunk = thunk;
    }

    /**
     * Creates a lazy asynchronous computation that already holds `value`.
     *
     * @typeParam T - Type of the value.
     * @param value - Value, or promise of a value, to store.
     * @returns A lazy asynchronous computation that yields `value` when forced.
     */
    static of<T>(value: T | PromiseLike<T>): LazyAsync<T> {
        return new LazyAsync(() => value);
    }

    /**
     * Creates a lazy asynchronous computation from a thunk. Alias for the constructor.
     *
     * @typeParam T - Type of the value produced by the thunk.
     * @param thunk - Function producing the value (or a promise of it) when forced.
     * @returns A deferred lazy asynchronous computation.
     */
    static defer<T>(thunk: () => T | PromiseLike<T>): LazyAsync<T> {
        return new LazyAsync(thunk);
    }

    /**
     * Starts the computation if it has not been started yet and returns its promise. A synchronous
     * throw from the thunk, or a rejected promise, is captured as a rejection of the returned promise.
     *
     * @returns A promise resolving to the represented value.
     */
    force(): Promise<T> {
        if (!this.promise) {
            this.promise = new Promise<T>((resolve) => resolve(this.thunk()));
        }
        return this.promise;
    }

    /**
     * Transforms the represented value without forcing this computation until the result is forced.
     *
     * @typeParam U - Type returned by the mapping function.
     * @param fn - Function applied to the represented value.
     * @returns A lazy asynchronous computation producing the mapped value.
     */
    map<U>(fn: (value: T) => U): LazyAsync<U> {
        return new LazyAsync(() => this.force().then(fn));
    }

    /**
     * Sequences a lazy asynchronous computation that depends on the represented value.
     *
     * @typeParam U - Type of the value produced by the resulting computation.
     * @param fn - Function receiving the represented value and returning the next lazy computation.
     * @returns A lazy asynchronous computation that forces this computation, then the one returned by `fn`.
     */
    bind<U>(fn: (value: T) => LazyAsync<U>): LazyAsync<U> {
        return new LazyAsync(() => this.force().then((value) => fn(value).force()));
    }

    /**
     * Alias for {@link bind} that sequences a function returning another lazy asynchronous computation.
     *
     * @typeParam U - Type of the value produced by the resulting computation.
     * @param fn - Function receiving the represented value and returning the next lazy computation.
     * @returns A lazy asynchronous computation that forces this computation, then the one returned by `fn`.
     */
    flatMap<U>(fn: (value: T) => LazyAsync<U>): LazyAsync<U> {
        return this.bind(fn);
    }

    /**
     * Forces the computation and wraps the eventual value in a `Maybe`. Nullish values become `None`.
     *
     * @returns A promise resolving to `None` when the value is `null` or `undefined`, otherwise `Some`.
     */
    toMaybe(): Promise<Maybe<T>> {
        return this.force().then((value) =>
            value === null || value === undefined ? Maybe.none<T>() : Maybe.some(value),
        );
    }

    /**
     * Forces the computation, capturing any rejection as a failure instead of propagating it.
     *
     * @returns A `ResultAsync` resolving to a success containing the value, or a failure containing the `Error`.
     */
    toResult(): ResultAsync<T, Error> {
        return ResultAsync.fromPromise(this.force());
    }
}

/**
 * Checks whether a value is a `LazyAsync` instance.
 *
 * @typeParam T - Type of the value represented by the lazy asynchronous computation.
 * @param value - Value to check.
 * @returns `true` when `value` is a `LazyAsync` instance; otherwise `false`.
 */
export function isLazyAsync<T = unknown>(value: unknown): value is LazyAsync<T> {
    return value instanceof LazyAsync;
}

LazyAsync.isLazyAsync = isLazyAsync;
