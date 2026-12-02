import type { Monad } from './monad.ts';
import { Stream } from './stream.ts';

/**
 * Represents an optional value that is either present as {@link Some} or absent as {@link None}.
 *
 * @typeParam T - The type of the value represented when this instance is {@link Some}.
 * @group Optional & Result
 */
export interface MaybeLike<T> extends Monad<T> {
    /**
     * Discriminates between a present (`some`) and absent (`none`) value.
     *
     * @category Accessors
     */
    readonly kind: 'some' | 'none';

    /**
     * Returns the contained value, or the supplied fallback when this is {@link None}.
     *
     * @param defaultValue - Value returned when no value is present.
     * @returns The contained value for {@link Some}, otherwise `defaultValue`.
     * @category Accessors
     */
    getOrElse(defaultValue: T): T;

    /**
     * Returns the contained value.
     *
     * @returns The value for {@link Some}.
     * @throws {Error} {@link None} throws because it has no value to return.
     * @category Accessors
     */
    get(): T | undefined;

    /**
     * Eliminates this optional value by invoking the handler for its current variant.
     *
     * @typeParam U - Return type of the {@link None} handler.
     * @typeParam V - Return type of the {@link Some} handler.
     * @param onNone - Handler invoked when this is {@link None}.
     * @param onSome - Handler invoked with the contained value when this is {@link Some}.
     * @returns The result of the handler corresponding to this variant.
     * @category Folding
     */
    fold<U, V>(onNone: () => U, onSome: (value: T) => V): U | V;

    /**
     * Applies a function that returns another {@link Maybe}, flattening the result.
     *
     * @typeParam U - Type of the value in the resulting {@link Maybe}.
     * @param fn - Function applied to the contained value; it is not called for {@link None}.
     * @returns The function result for {@link Some}, or an absent {@link Maybe} for {@link None}.
     * @category Transformation
     */
    flatMap<U>(fn: (value: T) => Maybe<U>): Maybe<U>;

    /**
     * Applies a function that returns another {@link Maybe}.
     *
     * @typeParam U - Type of the value in the resulting {@link Maybe}.
     * @param fn - Function applied to the contained value; it is not called for {@link None}.
     * @returns The function result for {@link Some}, or an absent {@link Maybe} for {@link None}.
     * @category Transformation
     */
    bind<U>(fn: (value: T) => Maybe<U>): Maybe<U>;

    /**
     * Transforms the contained value while preserving the optional context.
     * A `null` or `undefined` result becomes {@link None}.
     *
     * @typeParam U - Type returned by the mapping function.
     * @param fn - Function applied to the contained value; it is not called for {@link None}.
     * @returns A {@link Maybe} containing the mapped value, or {@link None} when absent/nullish.
     * @category Transformation
     */
    map<U>(fn: (value: T) => U): Maybe<U>;

    /**
     * Type guard that narrows this instance to {@link Some}.
     *
     * @returns `true` when this instance is {@link Some}; otherwise `false`.
     * @category Type Guards
     */
    isSome(): this is Some<T>;

    /**
     * Type guard that narrows this instance to {@link None}.
     *
     * @returns `true` when this instance is {@link None}; otherwise `false`.
     * @category Type Guards
     */
    isNone(): this is None<T>;

    /**
     * Converts this optional value into a {@link Stream} containing its value when present,
     * or an empty stream when absent.
     *
     * @returns A {@link Stream} with one value for {@link Some}, or no values for {@link None}.
     * @category Conversion
     */
    toStream(): Stream<T>;
}

/**
 * A value that is either present as {@link Some} or absent as {@link None}.
 *
 * @typeParam T - Type of the contained value.
 * @group Optional & Result
 */
export type Maybe<T> = Some<T> | None<T>;

/**
 * A {@link Maybe} variant that contains a value.
 *
 * @typeParam T - Type of the contained value.
 * @group Optional & Result
 */
export class Some<T> implements MaybeLike<T> {
    /** The value stored by this instance. */
    private readonly value: T;

    /**
     * Creates a {@link Some} containing the supplied value.
     *
     * @param value - Value to store; `null` or `undefined` are permitted when included in `T`.
     */
    constructor(value: T) {
        this.value = value;
    }

    /**
     * Identifies this instance as the present variant.
     *
     * @category Accessors
     */
    get kind(): 'some' {
        return 'some';
    }

    /**
     * Returns the contained value; the fallback is unused for {@link Some}.
     *
     * @param _defaultValue - Fallback value, unused by this variant.
     * @returns The contained value.
     * @category Accessors
     */
    getOrElse(_defaultValue: T): T {
        return this.value;
    }

    /**
     * Returns the contained value.
     *
     * @returns The stored value.
     * @category Accessors
     */
    get(): T {
        return this.value;
    }

    /**
     * Invokes the present-value handler.
     *
     * @typeParam V - Return type of the present-value handler.
     * @param _onNone - Handler used by {@link None}; unused for {@link Some}.
     * @param onSome - Handler invoked with the stored value.
     * @returns The result of `onSome`.
     * @category Folding
     */
    fold<V>(_onNone: () => never, onSome: (value: T) => V): V {
        return onSome(this.value);
    }

    /**
     * Applies a function to the stored value and returns its {@link Maybe} result.
     *
     * @typeParam U - Type of the resulting value.
     * @param fn - Function applied to the stored value.
     * @returns The {@link Maybe} returned by `fn`.
     * @category Transformation
     */
    bind<U>(fn: (value: T) => Maybe<U>): Maybe<U> {
        return fn(this.value);
    }

    /**
     * Maps the stored value into a new {@link Maybe}.
     *
     * @typeParam U - Type returned by the mapping function.
     * @param fn - Function applied to the stored value.
     * @returns A {@link Some} of the mapped value, or {@link None} for `null` or `undefined`.
     * @category Transformation
     */
    map<U>(fn: (value: T) => U): ReturnType<typeof fromNullable<U>> {
        return Maybe.fromNullable(fn(this.value));
    }

    /**
     * Applies a function returning {@link Maybe}; this is an alias for {@link bind}.
     *
     * @typeParam U - Type of the resulting value.
     * @param fn - Function applied to the stored value.
     * @returns The function result without adding another {@link Maybe} layer.
     * @category Transformation
     */
    flatMap<U>(fn: (value: T) => Maybe<U>): Maybe<U> {
        return this.bind(fn);
    }

    /**
     * Narrows this instance to {@link Some}.
     *
     * @returns Always `true`.
     * @category Type Guards
     */
    isSome(): this is Some<T> {
        return true;
    }

    /**
     * Checks whether this instance is {@link None}.
     *
     * @returns Always `false`.
     * @category Type Guards
     */
    isNone(): this is None<T> {
        return false;
    }

    /**
     * Converts this present value into a single-value {@link Stream}.
     *
     * @returns A {@link Stream} containing the stored value.
     * @category Conversion
     */
    toStream(): Stream<T> {
        return Stream.of(this.value);
    }
}

/**
 * A {@link Maybe} variant that represents the absence of a value.
 *
 * @typeParam T - Type of the value this instance would contain if present.
 * @group Optional & Result
 */
export class None<T> implements MaybeLike<T> {
    /**
     * Identifies this instance as the absent variant.
     *
     * @category Accessors
     */
    get kind(): 'none' {
        return 'none';
    }

    /**
     * Returns the supplied fallback because this instance contains no value.
     *
     * @param defaultValue - Value to return.
     * @returns `defaultValue`.
     * @category Accessors
     */
    getOrElse(defaultValue: T): T {
        return defaultValue;
    }

    /**
     * Attempts to retrieve a value from this absent instance.
     *
     * @returns This method never returns.
     * @throws {Error} Always throws because {@link None} contains no value.
     * @category Accessors
     */
    get(): never {
        throw new Error('Cannot get value from None');
    }

    /**
     * Invokes the absent-value handler.
     *
     * @typeParam U - Return type of the absent-value handler.
     * @param onNone - Handler invoked for this instance.
     * @param _onSome - Handler used by {@link Some}; unused for {@link None}.
     * @returns The result of `onNone`.
     * @category Folding
     */
    fold<U>(onNone: () => U, _onSome: (value: T) => never): U {
        return onNone();
    }

    /**
     * Preserves the absent value without invoking the function.
     *
     * @typeParam U - Type of the value in the resulting {@link Maybe}.
     * @param fn - Function that would transform a present value; unused for {@link None}.
     * @returns This absent instance, typed as {@link None}.
     * @category Transformation
     */
    flatMap<U>(fn: (value: T) => Maybe<U>): None<U> {
        return this as unknown as None<U>;
    }

    /**
     * Preserves absence without invoking the function.
     *
     * @typeParam U - Type of the value in the resulting {@link Maybe}.
     * @param fn - Function that would transform a present value; unused for {@link None}.
     * @returns This absent instance, typed as {@link None}.
     * @category Transformation
     */
    bind<U>(fn: (value: T) => Maybe<U>): None<U> {
        return this as unknown as None<U>;
    }

    /**
     * Preserves absence without invoking the mapping function.
     *
     * @typeParam U - Type returned by the mapping function.
     * @param fn - Function that would transform a present value; unused for {@link None}.
     * @returns A new {@link None} instance typed for `U`.
     * @category Transformation
     */
    map<U>(fn: (value: T) => U): None<U> {
        return new None<U>();
    }

    /**
     * Checks whether this instance is {@link Some}.
     *
     * @returns Always `false`.
     * @category Type Guards
     */
    isSome(): this is Some<T> {
        return false;
    }

    /**
     * Checks whether this instance is {@link None}.
     *
     * @returns Always `true`.
     * @category Type Guards
     */
    isNone(): this is None<T> {
        return true;
    }

    /**
     * Converts this absent value into an empty {@link Stream}.
     *
     * @returns An empty {@link Stream}.
     * @category Conversion
     */
    toStream(): Stream<T> {
        return Stream.empty<T>();
    }
}

/**
 * Creates a {@link Some} containing the supplied value.
 *
 * @typeParam T - Type of the contained value.
 * @param value - Value to wrap.
 * @returns A new {@link Some} instance.
 * @group Optional & Result
 * @category Construction
 */
function some<T>(value: T): Some<T> {
    return new Some(value);
}

/**
 * Creates an empty {@link Maybe}.
 *
 * @typeParam T - Type of a value that may later be represented by this {@link Maybe}.
 * @returns A new {@link None} instance.
 * @group Optional & Result
 * @category Construction
 */
function none<T>(): None<T> {
    return new None();
}

/**
 * Infers the {@link Maybe} variant returned for a value of type `T`.
 *
 * @typeParam T - Type of the supplied value.
 * @param value - Value to inspect.
 * @returns A {@link None} when `T` is nullish; otherwise a {@link Some}.
 * @group Optional & Result
 * @category Construction
 */
function fromNullable<T>(value: T): T extends null | undefined ? None<T> : Some<T>;

/**
 * Wraps a value in the corresponding {@link Maybe} variant.
 *
 * @typeParam T - Type of the supplied value.
 * @param value - Value to inspect.
 * @returns A {@link Some} containing the value, or {@link None} for `null` or `undefined`.
 * @group Optional & Result
 * @category Construction
 */
function fromNullable<T>(value: T): Maybe<T> {
    return value === null || value === undefined ? new None() : new Some(value);
}

/**
 * Checks whether a value is an instance of {@link Some} or {@link None}.
 *
 * @typeParam T - Type of the value represented by the {@link Maybe}.
 * @param value - Value to check.
 * @returns `true` when `value` is a {@link Some} or {@link None} instance; otherwise `false`.
 * @group Optional & Result
 * @category Type Guards
 */
export function isMaybe<T = unknown>(value: unknown): value is Maybe<T> {
    return value instanceof Some || value instanceof None;
}

/**
 * Factory methods and variant constructors for creating {@link MaybeLike} values.
 *
 * @group Optional & Result
 */
export const Maybe = { Some, None, some, none, fromNullable, isMaybe };
