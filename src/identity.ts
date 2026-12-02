import type { Monad } from './monad.ts';

/**
 * Represents a value without adding computational context.
 *
 * @typeParam T - Type of the value represented by this {@link Identity}.
 * @group Deferred
 */
export class Identity<T> implements Monad<T> {
    private readonly value: T;

    /**
     * Wraps a value in an {@link Identity}.
     *
     * @category Construction
     */
    static identity: typeof identity;

    /**
     * Checks whether a value is an {@link Identity} instance.
     *
     * @category Type Guards
     */
    static isIdentity: typeof isIdentity;

    /**
     * Creates an {@link Identity} containing `value`.
     *
     * @param value - Value to store.
     */
    constructor(value: T) {
        this.value = value;
    }

    /**
     * Returns the represented value.
     *
     * @returns The stored value.
     * @category Accessors
     */
    get(): T {
        return this.value;
    }

    /**
     * Transforms the represented value while preserving the identity context.
     *
     * @typeParam U - Type returned by the mapping function.
     * @param fn - Function applied to the stored value.
     * @returns A new {@link Identity} containing the mapped value.
     * @category Transformation
     */
    map<U>(fn: (value: T) => U): Identity<U> {
        return new Identity(fn(this.value));
    }

    /**
     * Applies a function that returns another {@link Identity}, avoiding a nested identity.
     *
     * @typeParam U - Type of the value in the resulting {@link Identity}.
     * @param fn - Function applied to the stored value.
     * @returns The {@link Identity} returned by `fn`.
     * @category Transformation
     */
    bind<U>(fn: (value: T) => Identity<U>): Identity<U> {
        return fn(this.value);
    }

    /**
     * Alias for {@link bind} that composes a function returning another {@link Identity}.
     *
     * @typeParam U - Type of the value in the resulting {@link Identity}.
     * @param fn - Function applied to the stored value.
     * @returns The {@link Identity} returned by `fn`.
     * @category Transformation
     */
    flatMap<U>(fn: (value: T) => Identity<U>): Identity<U> {
        return this.bind(fn);
    }
}

/**
 * Wraps a value in an {@link Identity}.
 *
 * @typeParam T - Type of the value to wrap.
 * @param value - Value to store in the identity.
 * @returns An {@link Identity} containing `value`.
 * @group Deferred
 * @category Construction
 */
export function identity<T>(value: T): Identity<T> {
    return new Identity(value);
}

/**
 * Checks whether a value is an {@link Identity} instance.
 *
 * @typeParam T - Type of the value represented by the identity.
 * @param value - Value to check.
 * @returns `true` when `value` is an {@link Identity} instance; otherwise `false`.
 * @group Deferred
 * @category Type Guards
 */
export function isIdentity<T = unknown>(value: unknown): value is Identity<T> {
    return value instanceof Identity;
}

Identity.identity = identity;
Identity.isIdentity = isIdentity;
