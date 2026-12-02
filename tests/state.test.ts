import { State, isState } from '../src/state.ts';

describe('isState', () => {
    it('recognizes State instances and exposes isState as a static property', () => {
        expect(isState(State.of(1))).to.equal(true);
        expect(isState(State.get())).to.equal(true);
        expect(State.isState).to.equal(isState);
        expect(State.isState(State.put(2))).to.equal(true);
    });

    it('rejects values that are not State instances', () => {
        expect(isState(null)).to.equal(false);
        expect(isState(undefined)).to.equal(false);
        expect(isState(1)).to.equal(false);
        expect(isState({ run: () => [1, 1] })).to.equal(false);
    });
});

describe('State', () => {
    describe('constructor and run', () => {
        it('passes the initial state to the transition and returns its value and next state', () => {
            const computation = new State<number, string>((current) => [
                `was ${current}`,
                current + 1,
            ]);

            expect(computation).to.be.instanceOf(State);
            expect(computation.run(1)).to.deep.equal(['was 1', 2]);
        });

        it('runs from each supplied initial state independently', () => {
            const increment = new State<number, number>((current) => [current, current + 1]);

            expect(increment.run(1)).to.deep.equal([1, 2]);
            expect(increment.run(10)).to.deep.equal([10, 11]);
        });
    });

    describe('evaluate and execute', () => {
        const computation = new State<number, string>((current) => ['value', current * 2]);

        it('evaluate returns only the produced value', () => {
            expect(computation.evaluate(4)).to.equal('value');
        });

        it('execute returns only the final state', () => {
            expect(computation.execute(4)).to.equal(8);
        });
    });

    describe('of', () => {
        it('produces the value without changing the state', () => {
            expect(State.of<number, string>('value').run(3)).to.deep.equal(['value', 3]);
        });
    });

    describe('get, put, and modify', () => {
        it('get produces the current state without changing it', () => {
            expect(State.get<number>().run(5)).to.deep.equal([5, 5]);
        });

        it('put replaces the state and produces undefined', () => {
            expect(State.put(9).run(5)).to.deep.equal([undefined, 9]);
        });

        it('modify replaces the state with the result of the function', () => {
            expect(State.modify<number>((current) => current * 3).run(5)).to.deep.equal([
                undefined,
                15,
            ]);
        });
    });

    describe('map', () => {
        it('transforms the produced value and keeps the state', () => {
            const mapped = State.of<number, number>(2).map((value) => value * 10);

            expect(mapped).to.be.instanceOf(State);
            expect(mapped.run(7)).to.deep.equal([20, 7]);
        });

        it('invokes the callback exactly once per run', () => {
            let calls = 0;
            const mapped = State.of<number, number>(2).map((value) => {
                calls += 1;
                return value + 1;
            });

            expect(mapped.run(0)).to.deep.equal([3, 0]);
            expect(calls).to.equal(1);
        });
    });

    describe('bind', () => {
        it('threads the state from the first computation into the second', () => {
            const computation = State.get<number>().bind((current) =>
                State.put(current + 1).map(() => current * 2),
            );

            expect(computation.run(4)).to.deep.equal([8, 5]);
        });

        it('defers running the callback until the composed computation is run', () => {
            const order: string[] = [];
            const first = new State<number, number>((state) => {
                order.push('first');
                return [state, state + 1];
            });
            const composed = first.bind((value) => {
                order.push('second');
                return State.of<number, number>(value);
            });

            expect(order).to.deep.equal([]);
            composed.run(0);
            expect(order).to.deep.equal(['first', 'second']);
        });
    });

    describe('flatMap', () => {
        it('composes a callback that returns a computation with the same behavior as bind', () => {
            const computation = State.of<number, number>(3).flatMap((value) =>
                State.modify<number>((state) => state + value).map(() => value * 2),
            );

            expect(computation.run(10)).to.deep.equal([6, 13]);
        });
    });

    describe('callbacks', () => {
        it('propagates callback errors from map, bind, and flatMap when run', () => {
            const callbackError = new Error('callback failed');
            const callback = () => {
                throw callbackError;
            };
            const computation = State.of<number, number>(1);

            expect(() => computation.map(callback).run(0)).to.throw(callbackError);
            expect(() => computation.bind(callback).run(0)).to.throw(callbackError);
            expect(() => computation.flatMap(callback).run(0)).to.throw(callbackError);
        });
    });

    describe('composition', () => {
        it('threads state through a sequence of operations', () => {
            const nextId = State.get<number>().bind((id) => State.put(id + 1).map(() => id));
            const program = nextId.bind((first) =>
                nextId.bind((second) => nextId.map((third) => [first, second, third])),
            );

            expect(program.run(1)).to.deep.equal([[1, 2, 3], 4]);
        });
    });

    describe('monadic laws', () => {
        const compose = (value: number) =>
            new State<number, number>((state) => [value + state, state * 2]);

        it('satisfies left identity', () => {
            expect(State.of<number, number>(5).bind(compose).run(1)).to.deep.equal(
                compose(5).run(1),
            );
        });

        it('satisfies right identity', () => {
            const wrapped = new State<number, number>((state) => [state + 1, state * 2]);

            expect(wrapped.bind((value) => State.of<number, number>(value)).run(3)).to.deep.equal(
                wrapped.run(3),
            );
        });

        it('satisfies associativity', () => {
            const wrapped = new State<number, number>((state) => [state, state + 1]);
            const first = (value: number) =>
                new State<number, number>((state) => [value + state, state * 2]);
            const second = (value: number) =>
                new State<number, number>((state) => [value * 3, state - 1]);
            const left = wrapped.bind(first).bind(second);
            const right = wrapped.bind((value) => first(value).bind(second));

            expect(left.run(2)).to.deep.equal(right.run(2));
        });
    });
});
