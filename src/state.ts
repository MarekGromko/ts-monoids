import type { Monad } from './monad.ts';

/**
 * Describes a computation that reads and replaces a state value while producing a result.
 * A computation does nothing until it is run with an initial state, and running it again
 * with the same initial state produces the same result.
 *
 * @typeParam S - Type of the state threaded through the computation.
 * @typeParam A - Type of the value produced by the computation.
 * @group Deferred
 */
export class State<S, A> implements Monad<A> {
    private readonly transition: (state: S) => [A, S];

    /**
     * Checks whether a value is a {@link State} instance.
     *
     * @category Type Guards
     */
    static isState: typeof isState;

    /**
     * Creates a computation from a function that maps the current state to a value and the next
     * state.
     *
     * @param transition - Function receiving the current state and returning the produced value
     * and the updated state.
     */
    constructor(transition: (state: S) => [A, S]) {
        this.transition = transition;
    }

    /**
     * Creates a computation that produces `value` and leaves the state unchanged.
     *
     * @typeParam S - Type of the state threaded through the computation.
     * @typeParam A - Type of the value produced.
     * @param value - Value to produce.
     * @returns A {@link State} that produces `value` without modifying the state.
     * @category Construction
     */
    static of<S, A>(value: A): State<S, A> {
        return new State<S, A>((state) => [value, state]);
    }

    /**
     * Creates a computation that produces the current state without changing it.
     *
     * @typeParam S - Type of the state.
     * @returns A {@link State} that produces the current state.
     * @category Construction
     */
    static get<S>(): State<S, S> {
        return new State<S, S>((state) => [state, state]);
    }

    /**
     * Creates a computation that replaces the current state.
     *
     * @typeParam S - Type of the state.
     * @param nextState - State to store, replacing the current state.
     * @returns A {@link State} that produces `undefined` and stores `nextState`.
     * @category Construction
     */
    static put<S>(nextState: S): State<S, void> {
        return new State<S, void>(() => [undefined, nextState]);
    }

    /**
     * Creates a computation that replaces the current state with the result of `fn`.
     *
     * @typeParam S - Type of the state.
     * @param fn - Function that computes the next state from the current state.
     * @returns A {@link State} that produces `undefined` and stores the result of `fn`.
     * @category Construction
     */
    static modify<S>(fn: (state: S) => S): State<S, void> {
        return new State<S, void>((state) => [undefined, fn(state)]);
    }

    /**
     * Runs the computation from an initial state.
     *
     * @param initialState - State supplied to the computation.
     * @returns A tuple containing the produced value and the final state.
     * @category Evaluation
     */
    run(initialState: S): [A, S] {
        return this.transition(initialState);
    }

    /**
     * Runs the computation and returns only the produced value.
     *
     * @param initialState - State supplied to the computation.
     * @returns The value produced by the computation.
     * @category Evaluation
     */
    evaluate(initialState: S): A {
        return this.run(initialState)[0];
    }

    /**
     * Runs the computation and returns only the final state.
     *
     * @param initialState - State supplied to the computation.
     * @returns The state left by the computation.
     * @category Evaluation
     */
    execute(initialState: S): S {
        return this.run(initialState)[1];
    }

    /**
     * Transforms the produced value while leaving the state untouched.
     *
     * @typeParam B - Type returned by the mapping function.
     * @param fn - Function applied to the produced value.
     * @returns A {@link State} that produces the mapped value.
     * @category Transformation
     */
    map<B>(fn: (value: A) => B): State<S, B> {
        return new State<S, B>((state) => {
            const [value, nextState] = this.run(state);
            return [fn(value), nextState];
        });
    }

    /**
     * Sequences a computation that depends on the value produced by this one.
     *
     * @typeParam B - Type of the value produced by the resulting computation.
     * @param fn - Function receiving the produced value and returning the next computation.
     * @returns A {@link State} that runs this computation, then the one returned by `fn`.
     * @category Transformation
     */
    bind<B>(fn: (value: A) => State<S, B>): State<S, B> {
        return new State<S, B>((state) => {
            const [value, nextState] = this.run(state);
            return fn(value).run(nextState);
        });
    }

    /**
     * Alias for {@link bind} that sequences a function returning another {@link State}.
     *
     * @typeParam B - Type of the value produced by the resulting computation.
     * @param fn - Function receiving the produced value and returning the next computation.
     * @returns A {@link State} that runs this computation, then the one returned by `fn`.
     * @category Transformation
     */
    flatMap<B>(fn: (value: A) => State<S, B>): State<S, B> {
        return this.bind(fn);
    }
}

/**
 * Checks whether a value is a {@link State} instance.
 *
 * @typeParam S - Type of the state threaded through the computation.
 * @typeParam A - Type of the value produced by the computation.
 * @param value - Value to check.
 * @returns `true` when `value` is a {@link State} instance; otherwise `false`.
 * @group Deferred
 * @category Type Guards
 */
export function isState<S = unknown, A = unknown>(value: unknown): value is State<S, A> {
    return value instanceof State;
}

State.isState = isState;
