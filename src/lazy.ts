import { Identity } from './identity.ts';
import { Maybe } from './maybe.ts';
import type { Monad } from './monad.ts';
import { Result } from './result.ts';
import { Stream } from './stream.ts';

/**
 * Describes a value whose computation is deferred until it is forced.
 * The computation runs at most once; its result is cached and reused by later forces.
 *
 * @typeParam T - Type of the value represented by this {@link Lazy}.
 * @group Deferred
 */
export class Lazy<T> implements Monad<T> {
    private thunk: (() => T) | undefined;
    private value!: T;

    /**
     * Checks whether a value is a {@link Lazy} instance.
     *
     * @category Type Guards
     */
    static isLazy: typeof isLazy;

    /**
     * Creates a lazy computation from a thunk. The thunk is not invoked until the value is forced.
     *
     * @param thunk - Function producing the value when forced.
     */
    constructor(thunk: () => T) {
        this.thunk = thunk;
    }

    /**
     * Creates a lazy computation that already holds `value`.
     *
     * @typeParam T - Type of the value.
     * @param value - Value to store.
     * @returns A {@link Lazy} that yields `value` when forced.
     * @category Construction
     */
    static of<T>(value: T): Lazy<T> {
        return new Lazy(() => value);
    }

    /**
     * Creates a lazy computation from a thunk. Alias for the constructor.
     *
     * @typeParam T - Type of the value produced by the thunk.
     * @param thunk - Function producing the value when forced.
     * @returns A deferred {@link Lazy}.
     * @category Construction
     */
    static defer<T>(thunk: () => T): Lazy<T> {
        return new Lazy(thunk);
    }

    /**
     * Evaluates the computation if it has not been evaluated yet and returns the value.
     *
     * @returns The represented value.
     * @category Evaluation
     */
    force(): T {
        if (this.thunk) {
            this.value = this.thunk();
            this.thunk = undefined;
        }
        return this.value;
    }

    /**
     * Transforms the represented value without forcing this computation until the result is forced.
     *
     * @typeParam U - Type returned by the mapping function.
     * @param fn - Function applied to the represented value.
     * @returns A {@link Lazy} producing the mapped value.
     * @category Transformation
     */
    map<U>(fn: (value: T) => U): Lazy<U> {
        return new Lazy(() => fn(this.force()));
    }

    /**
     * Sequences a lazy computation that depends on the represented value.
     *
     * @typeParam U - Type of the value produced by the resulting computation.
     * @param fn - Function receiving the represented value and returning the next lazy computation.
     * @returns A {@link Lazy} that forces this computation, then the one returned by `fn`.
     * @category Transformation
     */
    bind<U>(fn: (value: T) => Lazy<U>): Lazy<U> {
        return new Lazy(() => fn(this.force()).force());
    }

    /**
     * Alias for {@link bind} that sequences a function returning another {@link Lazy}.
     *
     * @typeParam U - Type of the value produced by the resulting computation.
     * @param fn - Function receiving the represented value and returning the next lazy computation.
     * @returns A {@link Lazy} that forces this computation, then the one returned by `fn`.
     * @category Transformation
     */
    flatMap<U>(fn: (value: T) => Lazy<U>): Lazy<U> {
        return this.bind(fn);
    }

    /**
     * Forces the computation and wraps the value in an {@link Identity}.
     *
     * @returns An {@link Identity} containing the forced value.
     * @category Conversion
     */
    toIdentity(): Identity<T> {
        return new Identity(this.force());
    }

    /**
     * Forces the computation and wraps the value in a {@link Maybe}. Nullish values become
     * {@link None}.
     *
     * @returns {@link None} when the forced value is `null` or `undefined`, otherwise {@link Some}.
     * @category Conversion
     */
    toMaybe(): Maybe<T> {
        const value = this.force();
        return value === null || value === undefined ? Maybe.none<T>() : Maybe.some(value);
    }

    /**
     * Forces the computation, capturing any thrown error as a failure instead of propagating it.
     *
     * @returns A {@link Success} containing the forced value, or a {@link Failure} containing the
     * thrown `Error`.
     * @category Conversion
     */
    toResult(): Result<T, Error> {
        return Result.attempt(() => this.force());
    }

    /**
     * Creates a {@link Stream} that yields the value once iterated, so the computation is not
     * forced until iteration begins.
     *
     * @returns A {@link Stream} containing the lazily produced value.
     * @category Conversion
     */
    toStream(): Stream<T> {
        const lazy = this;
        return Stream.from({
            *[Symbol.iterator]() {
                yield lazy.force();
            },
        });
    }
}

/**
 * Checks whether a value is a {@link Lazy} instance.
 *
 * @typeParam T - Type of the value represented by the lazy computation.
 * @param value - Value to check.
 * @returns `true` when `value` is a {@link Lazy} instance; otherwise `false`.
 * @group Deferred
 * @category Type Guards
 */
export function isLazy<T = unknown>(value: unknown): value is Lazy<T> {
    return value instanceof Lazy;
}

Lazy.isLazy = isLazy;
