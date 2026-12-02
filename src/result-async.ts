import { Maybe } from './maybe.ts';
import type { Monad } from './monad.ts';
import { Result } from './result.ts';

/**
 * An asynchronous {@link Result} backed by a promise of a `Result`. Operations such as
 * {@link map} and {@link bind} run only when the underlying result is a success; failures
 * retain their error value unchanged.
 *
 * @typeParam T - Type of the successful value.
 * @typeParam E - Type of the failure value.
 */
export class ResultAsync<T, E> implements Monad<T> {
    /** The eventual `Result` stored by this instance. */
    private readonly promise: Promise<Result<T, E>>;

    /** Checks whether a value is a `ResultAsync` instance. */
    static isResultAsync: typeof isResultAsync;

    /**
     * Creates an asynchronous result from a promise of a {@link Result}.
     *
     * @param promise - Promise that resolves to the result.
     */
    constructor(promise: Promise<Result<T, E>>) {
        this.promise = promise;
    }

    /**
     * Creates an already-successful asynchronous result.
     *
     * @typeParam T - Type of the success value.
     * @typeParam E - Type of the failure value; defaults to `never`.
     * @param value - Value to wrap as a success.
     * @returns A `ResultAsync` resolving to a success containing `value`.
     */
    static success<T, E = never>(value: T): ResultAsync<T, E> {
        return new ResultAsync(Promise.resolve(Result.success<T, E>(value)));
    }

    /**
     * Creates an already-failed asynchronous result.
     *
     * @typeParam T - Type of the success value; defaults to `never`.
     * @typeParam E - Type of the failure value.
     * @param error - Value to wrap as a failure.
     * @returns A `ResultAsync` resolving to a failure containing `error`.
     */
    static failure<T = never, E = unknown>(error: E): ResultAsync<T, E> {
        return new ResultAsync(Promise.resolve(Result.failure<T, E>(error)));
    }

    /**
     * Converts a promise into a `ResultAsync`, resolving to a success on fulfilment and an
     * `Error` failure on rejection.
     *
     * @typeParam T - Type of the fulfilled value.
     * @param promise - Promise to convert.
     * @returns A `ResultAsync` resolving to a success or an `Error` failure.
     */
    static fromPromise<T>(promise: Promise<T>): ResultAsync<T, Error>;
    /**
     * Converts a promise into a `ResultAsync`, resolving to a success on fulfilment and a
     * failure produced by `toError` on rejection.
     *
     * @typeParam T - Type of the fulfilled value.
     * @typeParam E - Type of the failure value.
     * @param promise - Promise to convert.
     * @param toError - Converts the rejection reason into the failure value.
     * @returns A `ResultAsync` resolving to a success or a failure.
     */
    static fromPromise<T, E>(
        promise: Promise<T>,
        toError: (cause: unknown) => E,
    ): ResultAsync<T, E>;
    static fromPromise<T, E>(
        promise: Promise<T>,
        toError: (cause: unknown) => E | Error = defaultToError,
    ): ResultAsync<T, E | Error> {
        return new ResultAsync(
            promise.then(
                (value) => Result.success<T, E | Error>(value),
                (cause) => Result.failure<T, E | Error>(toError(cause)),
            ),
        );
    }

    /**
     * Returns the underlying promise of the {@link Result}.
     *
     * @returns A promise resolving to the `Result` held by this instance.
     */
    toPromise(): Promise<Result<T, E>> {
        return this.promise;
    }

    /**
     * Converts the eventual success value to a `Maybe`.
     *
     * @returns A promise resolving to `Some` for a success, or `None` for a failure.
     */
    toMaybe(): Promise<Maybe<T>> {
        return this.promise.then((result) => result.toMaybe());
    }

    /**
     * Returns the eventual success value.
     *
     * @returns A promise resolving to the contained value.
     * @throws {Error} The returned promise rejects when the result is a failure.
     */
    get(): Promise<T> {
        return this.promise.then((result) => result.get());
    }

    /**
     * Returns the eventual failure value.
     *
     * @returns A promise resolving to the contained error.
     * @throws {Error} The returned promise rejects when the result is a success.
     */
    getError(): Promise<E> {
        return this.promise.then((result) => result.getError());
    }

    /**
     * Handles both variants by invoking the callback for the resolved result.
     *
     * @typeParam U - Return type of the failure handler.
     * @typeParam V - Return type of the success handler.
     * @param onFailure - Callback invoked with the error when the result is a failure.
     * @param onSuccess - Callback invoked with the value when the result is a success.
     * @returns A promise resolving to the value returned by the matching callback.
     */
    fold<U, V>(onFailure: (error: E) => U, onSuccess: (value: T) => V): Promise<U | V> {
        return this.promise.then((result) =>
            result.isSuccess() ? onSuccess(result.get()) : onFailure(result.getError()),
        );
    }

    /**
     * Transforms the success value while preserving failures and their error type.
     *
     * @typeParam U - Type returned by the mapping function.
     * @param fn - Function applied to a success value; not called for a failure.
     * @returns An asynchronous result containing the mapped value, or the unchanged failure.
     */
    map<U>(fn: (value: T) => U): ResultAsync<U, E> {
        return new ResultAsync(
            this.promise.then((result) =>
                result.isSuccess()
                    ? Result.success<U, E>(fn(result.get()))
                    : Result.failure<U, E>(result.getError()),
            ),
        );
    }

    /**
     * Composes a function that returns another result, avoiding a nested result.
     *
     * @typeParam U - Type of the value in the resulting result.
     * @typeParam F - Error type that may be returned by `fn`; defaults to `E`.
     * @param fn - Function applied to a success value; not called for a failure. May return
     * a `Result` or a `ResultAsync`.
     * @returns An asynchronous result holding the outcome of `fn` for a success, or the
     * unchanged failure. The error type includes both `E` and `F`.
     */
    bind<U, F = E>(fn: (value: T) => Result<U, F> | ResultAsync<U, F>): ResultAsync<U, E | F> {
        return new ResultAsync(
            this.promise.then(async (result): Promise<Result<U, E | F>> => {
                if (result.isFailure()) {
                    return Result.failure<U, E | F>(result.getError());
                }
                const next = fn(result.get());
                return Result.isResult<U, F>(next) ? next : next.toPromise();
            }),
        );
    }

    /**
     * Alias for {@link bind}.
     *
     * @typeParam U - Type of the value in the resulting result.
     * @typeParam F - Error type that may be returned by `fn`; defaults to `E`.
     * @param fn - Function applied to a success value; not called for a failure.
     * @returns The composed asynchronous result, with error type `E | F`.
     */
    flatMap<U, F = E>(fn: (value: T) => Result<U, F> | ResultAsync<U, F>): ResultAsync<U, E | F> {
        return this.bind<U, F>(fn);
    }
}

function defaultToError(cause: unknown): Error {
    return cause instanceof Error ? cause : new Error(String(cause));
}

/**
 * Checks whether a value is a `ResultAsync` instance.
 *
 * @typeParam T - Type of the successful value.
 * @typeParam E - Type of the failure value.
 * @param value - Value to check.
 * @returns `true` when `value` is a `ResultAsync` instance; otherwise `false`.
 */
export function isResultAsync<T = unknown, E = unknown>(
    value: unknown,
): value is ResultAsync<T, E> {
    return value instanceof ResultAsync;
}

ResultAsync.isResultAsync = isResultAsync;
