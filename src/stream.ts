import { Maybe } from './maybe.ts';

/**
 * A lazy, synchronous, re-iterable sequence of values.
 *
 * @typeParam T - Type of each value produced by this stream.
 */
export class Stream<T> implements Iterable<T> {
    private readonly iteratorFactory: () => Iterator<T>;

    /** Checks whether a value is a `Stream` instance. */
    static isStream: typeof isStream;

    private constructor(iteratorFactory: () => Iterator<T>) {
        this.iteratorFactory = iteratorFactory;
    }

    /**
     * Creates a stream from an iterable source.
     *
     * @typeParam T - Type of each value produced by the source.
     * @param source - Iterable whose iterator is requested only when the stream is consumed.
     * @returns A stream that yields values from `source`.
     */
    static from<T>(source: Iterable<T>): Stream<T> {
        return new Stream(() => source[Symbol.iterator]());
    }

    /**
     * Creates a stream from the supplied values.
     *
     * @typeParam T - Type of each supplied value.
     * @param values - Values to emit in encounter order.
     * @returns A stream that yields `values`.
     */
    static of<T>(...values: T[]): Stream<T> {
        return Stream.from(values);
    }

    /**
     * Creates an empty stream.
     *
     * @typeParam T - Type that would be produced if values were present.
     * @returns A stream with no values.
     */
    static empty<T>(): Stream<T> {
        return Stream.of<T>();
    }

    /**
     * Creates a finite numeric stream from `start` up to, but excluding, `end`.
     *
     * @param start - First candidate value.
     * @param end - Exclusive bound that terminates iteration.
     * @param step - Increment applied between emitted values; may be negative.
     * @returns A finite stream of numbers following the configured progression.
     * @throws {RangeError} Thrown when `step` is zero or non-finite.
     */
    static range(start: number, end: number, step = 1): Stream<number> {
        if (!Number.isFinite(step) || step === 0) {
            throw new RangeError('step must be a finite, non-zero number');
        }

        return new Stream(function* () {
            if (step > 0) {
                for (let value = start; value < end; value += step) yield value;
            } else {
                for (let value = start; value > end; value += step) yield value;
            }
        });
    }

    /**
     * Creates an infinite stream by repeatedly applying `next`.
     *
     * @typeParam T - Type of values in the generated sequence.
     * @param seed - Initial value emitted first.
     * @param next - Function used to compute each subsequent value.
     * @returns An infinite stream beginning at `seed`.
     */
    static iterate<T>(seed: T, next: (value: T) => T): Stream<T> {
        return new Stream(function* () {
            let value = seed;
            while (true) {
                yield value;
                value = next(value);
            }
        });
    }

    /**
     * Creates an infinite stream by calling `supplier` for each requested value.
     *
     * @typeParam T - Type of values returned by `supplier`.
     * @param supplier - Function invoked once per emitted value.
     * @returns An infinite stream of supplied values.
     */
    static generate<T>(supplier: () => T): Stream<T> {
        return new Stream(function* () {
            while (true) yield supplier();
        });
    }

    /**
     * Concatenates iterables in argument order.
     *
     * @typeParam T - Type of values in all input iterables.
     * @param streams - Iterables to traverse sequentially.
     * @returns A stream that yields all values from each iterable in order.
     */
    static concat<T>(...streams: Iterable<T>[]): Stream<T> {
        return new Stream(function* () {
            for (const stream of streams) yield* stream;
        });
    }

    /**
     * Returns an iterator that evaluates this stream pipeline.
     *
     * @returns A fresh iterator for this stream.
     */
    [Symbol.iterator](): Iterator<T> {
        return this.iteratorFactory();
    }

    /**
     * Lazily transforms each value.
     *
     * @typeParam U - Type of values produced by the mapper.
     * @param mapper - Function applied to each value and zero-based index.
     * @returns A stream of mapped values.
     */
    map<U>(mapper: (value: T, index: number) => U): Stream<U> {
        const source = this;
        return new Stream(function* () {
            let index = 0;
            for (const value of source) yield mapper(value, index++);
        });
    }

    /**
     * Lazily keeps values accepted by `predicate`.
     *
     * @param predicate - Function that decides whether each value should be emitted.
     * @returns A stream containing only accepted values.
     */
    filter(predicate: (value: T, index: number) => boolean): Stream<T> {
        const source = this;
        return new Stream(function* () {
            let index = 0;
            for (const value of source) {
                if (predicate(value, index++)) yield value;
            }
        });
    }

    /**
     * Lazily maps each value to an iterable and flattens the results.
     *
     * @typeParam U - Type of values produced by flattened iterables.
     * @param mapper - Function that maps each value to an iterable of output values.
     * @returns A stream containing the flattened mapped values.
     */
    flatMap<U>(mapper: (value: T, index: number) => Iterable<U>): Stream<U> {
        const source = this;
        return new Stream(function* () {
            let index = 0;
            for (const value of source) yield* mapper(value, index++);
        });
    }

    /**
     * Applies a function returning an iterable and flattens the result.
     * This is an alias for {@link flatMap}.
     *
     * @typeParam U - Type of values produced by flattened iterables.
     * @param mapper - Function applied to each value and index.
     * @returns A stream containing the flattened mapped values.
     */
    bind<U>(mapper: (value: T, index: number) => Iterable<U>): Stream<U> {
        return this.flatMap(mapper);
    }

    /**
     * Runs an action for each consumed value without changing the stream.
     *
     * @param action - Side-effect function invoked with each value and index.
     * @returns A stream that yields the original values.
     */
    peek(action: (value: T, index: number) => void): Stream<T> {
        const source = this;
        return new Stream(function* () {
            let index = 0;
            for (const value of source) {
                action(value, index++);
                yield value;
            }
        });
    }

    /**
     * Lazily removes duplicate values using `Set` membership.
     *
     * @returns A stream that emits only the first occurrence of each distinct value.
     */
    distinct(): Stream<T> {
        const source = this;
        return new Stream(function* () {
            const seen = new Set<T>();
            for (const value of source) {
                if (!seen.has(value)) {
                    seen.add(value);
                    yield value;
                }
            }
        });
    }

    /**
     * Sorts values when consumed.
     *
     * @param comparator - Comparison function used by `Array.prototype.sort`.
     * @returns A stream of sorted values.
     */
    sorted(comparator: (left: T, right: T) => number = compareValues): Stream<T> {
        const source = this;
        return new Stream(function* () {
            const values = Array.from(source);
            values.sort(comparator);
            yield* values;
        });
    }

    /**
     * Lazily skips the first `count` values.
     *
     * @param count - Number of leading values to skip.
     * @returns A stream without the first `count` values.
     * @throws {RangeError} Thrown when `count` is negative or not an integer.
     */
    skip(count: number): Stream<T> {
        assertCount(count, 'skip');
        const source = this;
        return new Stream(function* () {
            let skipped = 0;
            for (const value of source) {
                if (skipped++ >= count) yield value;
            }
        });
    }

    /**
     * Lazily emits at most the first `count` values.
     *
     * @param count - Maximum number of values to emit.
     * @returns A stream truncated to at most `count` values.
     * @throws {RangeError} Thrown when `count` is negative or not an integer.
     */
    limit(count: number): Stream<T> {
        assertCount(count, 'limit');
        const source = this;
        return new Stream(function* () {
            if (count === 0) return;
            let emitted = 0;
            for (const value of source) {
                yield value;
                if (++emitted >= count) return;
            }
        });
    }

    /**
     * Emits at most the first `count` values.
     * This is an alias for {@link limit}.
     *
     * @param count - Maximum number of values to emit.
     * @returns A stream truncated to at most `count` values.
     * @throws {RangeError} Thrown when `count` is negative or not an integer.
     */
    take(count: number): Stream<T> {
        return this.limit(count);
    }

    /**
     * Emits values until `predicate` first returns `false`.
     *
     * @param predicate - Function that decides whether iteration should continue.
     * @returns A stream of the longest prefix accepted by `predicate`.
     */
    takeWhile(predicate: (value: T, index: number) => boolean): Stream<T> {
        const source = this;
        return new Stream(function* () {
            let index = 0;
            for (const value of source) {
                if (!predicate(value, index++)) return;
                yield value;
            }
        });
    }

    /**
     * Skips values while `predicate` returns `true`, then emits the rest.
     *
     * @param predicate - Function that decides whether values should be dropped.
     * @returns A stream beginning at the first value that fails `predicate`.
     */
    dropWhile(predicate: (value: T, index: number) => boolean): Stream<T> {
        const source = this;
        return new Stream(function* () {
            let dropping = true;
            let index = 0;
            for (const value of source) {
                if (dropping && predicate(value, index++)) continue;
                dropping = false;
                yield value;
            }
        });
    }

    /**
     * Combines values pairwise, stopping when either input is exhausted.
     *
     * @typeParam U - Type of values from the other iterable.
     * @typeParam R - Type of values produced by the zipper.
     * @param other - Iterable zipped with this stream.
     * @param zipper - Function combining values from both inputs and the pair index.
     * @returns A stream of combined values.
     */
    zip<U, R>(other: Iterable<U>, zipper: (left: T, right: U, index: number) => R): Stream<R> {
        const source = this;
        return new Stream(function* () {
            const leftIterator = source[Symbol.iterator]();
            const rightIterator = other[Symbol.iterator]();
            let index = 0;
            while (true) {
                const left = leftIterator.next();
                const right = rightIterator.next();
                if (left.done || right.done) return;
                yield zipper(left.value, right.value, index++);
            }
        });
    }

    /**
     * Consumes the stream and invokes `action` for each value in encounter order.
     *
     * @param action - Function invoked with each value and zero-based index.
     */
    forEach(action: (value: T, index: number) => void): void {
        let index = 0;
        for (const value of this) action(value, index++);
    }

    /**
     * Consumes the stream and invokes `action` for each value in encounter order.
     * This is an alias for {@link forEach}.
     *
     * @param action - Function invoked with each value and zero-based index.
     */
    forEachOrdered(action: (value: T, index: number) => void): void {
        this.forEach(action);
    }

    /**
     * Materializes the stream as an array.
     *
     * @returns An array containing all stream values in encounter order.
     */
    toArray(): T[] {
        return Array.from(this);
    }

    /**
     * Reduces stream values using the first value as the initial accumulator.
     *
     * @param reducer - Function combining the accumulator with each subsequent value.
     * @returns A `Maybe` containing the reduced value, or `None` when the stream is empty.
     */
    reduce(reducer: (accumulator: T, value: T, index: number) => T): Maybe<T>;
    /**
     * Reduces stream values using an explicit initial accumulator.
     *
     * @typeParam U - Type of the accumulator and final result.
     * @param reducer - Function combining the accumulator with each stream value.
     * @param initialValue - Initial accumulator value.
     * @returns The reduced value.
     */
    reduce<U>(reducer: (accumulator: U, value: T, index: number) => U, initialValue: U): U;
    reduce<U>(
        reducer: (accumulator: U | T, value: T, index: number) => U | T,
        initialValue?: U,
    ): U | T | Maybe<T> {
        const iterator = this[Symbol.iterator]();
        let index = 0;
        let accumulator: U | T;

        if (arguments.length > 1) {
            accumulator = initialValue as U;
        } else {
            const first = iterator.next();
            if (first.done) return Maybe.none<T>();
            accumulator = first.value;
        }

        for (let next = iterator.next(); !next.done; next = iterator.next()) {
            accumulator = reducer(accumulator, next.value, index++);
        }
        return arguments.length > 1 ? accumulator : Maybe.some(accumulator as T);
    }

    /**
     * Counts values by consuming the stream.
     *
     * @returns The number of emitted values.
     */
    count(): number {
        let count = 0;
        for (const _value of this) count++;
        return count;
    }

    /**
     * Returns the first value.
     *
     * @returns A `Maybe` containing the first value, or `None` when the stream is empty.
     */
    findFirst(): Maybe<T> {
        const first = this[Symbol.iterator]().next();
        return first.done ? Maybe.none<T>() : Maybe.some(first.value);
    }

    /**
     * Returns the first value accepted by `predicate`.
     *
     * @param predicate - Function used to test each value and index.
     * @returns A `Maybe` containing the first matching value, or `None` when no value matches.
     */
    find(predicate: (value: T, index: number) => boolean): Maybe<T> {
        let index = 0;
        for (const value of this) {
            if (predicate(value, index++)) return Maybe.some(value);
        }
        return Maybe.none<T>();
    }

    /**
     * Returns one matching value from this stream.
     * This is an alias for {@link findFirst} in this sequential implementation.
     *
     * @returns A `Maybe` containing the first value, or `None` when the stream is empty.
     */
    findAny(): Maybe<T> {
        return this.findFirst();
    }

    /**
     * Checks whether at least one value is accepted by `predicate`.
     *
     * @param predicate - Function used to test each value and index.
     * @returns `true` when any value matches; otherwise `false`.
     */
    some(predicate: (value: T, index: number) => boolean): boolean {
        let index = 0;
        for (const value of this) {
            if (predicate(value, index++)) return true;
        }
        return false;
    }

    /**
     * Checks whether every value is accepted by `predicate`.
     *
     * @param predicate - Function used to test each value and index.
     * @returns `true` when all values match or the stream is empty; otherwise `false`.
     */
    every(predicate: (value: T, index: number) => boolean): boolean {
        let index = 0;
        for (const value of this) {
            if (!predicate(value, index++)) return false;
        }
        return true;
    }

    /**
     * Checks whether the stream contains `value`.
     *
     * @param value - Value to search for.
     * @returns `true` when a matching value is present; otherwise `false`.
     */
    includes(value: T): boolean {
        for (const item of this) {
            if (Object.is(item, value) || item === value) return true;
        }
        return false;
    }

    /**
     * Checks whether the stream has no values.
     *
     * @returns `true` when the stream is empty; otherwise `false`.
     */
    isEmpty(): boolean {
        return this[Symbol.iterator]().next().done ?? false;
    }

    /**
     * Returns the smallest value according to `comparator`.
     *
     * @param comparator - Comparison function used to determine ordering.
     * @returns A `Maybe` containing the smallest value, or `None` when the stream is empty.
     */
    min(comparator: (left: T, right: T) => number = compareValues): Maybe<T> {
        return this.extreme(comparator, -1);
    }

    /**
     * Returns the largest value according to `comparator`.
     *
     * @param comparator - Comparison function used to determine ordering.
     * @returns A `Maybe` containing the largest value, or `None` when the stream is empty.
     */
    max(comparator: (left: T, right: T) => number = compareValues): Maybe<T> {
        return this.extreme(comparator, 1);
    }

    /**
     * Sums numeric values, optionally after projecting each value to a number.
     *
     * @param selector - Function mapping each value to a number.
     * @returns The arithmetic sum of projected values.
     */
    sum(selector: (value: T) => number = toNumber): number {
        let total = 0;
        for (const value of this) total += selector(value);
        return total;
    }

    /**
     * Computes the arithmetic mean of projected numeric values.
     *
     * @param selector - Function mapping each value to a number.
     * @returns A `Maybe` containing the arithmetic mean, or `None` when the stream is empty.
     */
    average(selector: (value: T) => number = toNumber): Maybe<number> {
        let total = 0;
        let count = 0;
        for (const value of this) {
            total += selector(value);
            count++;
        }
        return count === 0 ? Maybe.none<number>() : Maybe.some(total / count);
    }

    /**
     * Joins all values into a string.
     *
     * @param separator - String inserted between adjacent values.
     * @returns A string containing all values in encounter order.
     */
    join(separator = ','): string {
        return this.toArray().join(separator);
    }

    /**
     * Collects stream values into a `Set`.
     *
     * @returns A set containing the emitted values.
     */
    toSet(): Set<T> {
        return new Set(this);
    }

    /**
     * Collects stream values into a `Map`.
     *
     * @typeParam K - Type of keys produced by `keySelector`.
     * @typeParam V - Type of values produced by `valueSelector`.
     * @param keySelector - Function producing keys for each stream value.
     * @param valueSelector - Function producing mapped values for each stream value.
     * @returns A map containing selected key/value pairs; later duplicate keys replace earlier entries.
     */
    toMap<K, V>(keySelector: (value: T) => K, valueSelector: (value: T) => V): Map<K, V> {
        const result = new Map<K, V>();
        for (const value of this) result.set(keySelector(value), valueSelector(value));
        return result;
    }

    private extreme(comparator: (left: T, right: T) => number, direction: -1 | 1): Maybe<T> {
        const iterator = this[Symbol.iterator]();
        const first = iterator.next();
        if (first.done) return Maybe.none<T>();

        let selected = first.value;
        for (let next = iterator.next(); !next.done; next = iterator.next()) {
            if (comparator(next.value, selected) * direction > 0) selected = next.value;
        }
        return Maybe.some(selected);
    }
}

/**
 * Checks whether a value is a `Stream` instance.
 *
 * @typeParam T - Type of each value produced by the stream.
 * @param value - Value to check.
 * @returns `true` when `value` is a `Stream` instance; otherwise `false`.
 */
export function isStream<T = unknown>(value: unknown): value is Stream<T> {
    return value instanceof Stream;
}

Stream.isStream = isStream;

function assertCount(count: number, operation: string): void {
    if (!Number.isInteger(count) || count < 0) {
        throw new RangeError(`${operation} count must be a non-negative integer`);
    }
}

function compareValues<T>(left: T, right: T): number {
    if (left < right) return -1;
    if (left > right) return 1;
    return 0;
}

function toNumber<T>(value: T): number {
    return Number(value);
}
