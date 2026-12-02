import { Identity } from '../src/identity.ts';
import { Lazy, isLazy } from '../src/lazy.ts';
import { Maybe } from '../src/maybe.ts';
import { Result } from '../src/result.ts';
import { Stream } from '../src/stream.ts';

describe('isLazy', () => {
    it('recognizes Lazy instances and exposes isLazy as a static property', () => {
        expect(isLazy(Lazy.of(1))).to.equal(true);
        expect(isLazy(Lazy.defer(() => 2))).to.equal(true);
        expect(Lazy.isLazy).to.equal(isLazy);
        expect(Lazy.isLazy(Lazy.of(1))).to.equal(true);
    });

    it('rejects values that are not Lazy instances', () => {
        expect(isLazy(null)).to.equal(false);
        expect(isLazy(undefined)).to.equal(false);
        expect(isLazy(1)).to.equal(false);
        expect(isLazy({ force: () => 1 })).to.equal(false);
    });
});

describe('Lazy', () => {
    describe('constructor and defer', () => {
        it('does not invoke the thunk until the value is forced', () => {
            let calls = 0;
            const lazy = new Lazy(() => {
                calls += 1;
                return 1;
            });

            expect(lazy).to.be.instanceOf(Lazy);
            expect(calls).to.equal(0);
            expect(lazy.force()).to.equal(1);
            expect(calls).to.equal(1);
        });

        it('defer creates an unevaluated computation equivalent to the constructor', () => {
            let calls = 0;
            const lazy = Lazy.defer(() => {
                calls += 1;
                return 'value';
            });

            expect(lazy).to.be.instanceOf(Lazy);
            expect(calls).to.equal(0);
            expect(lazy.force()).to.equal('value');
        });
    });

    describe('of', () => {
        it('yields the supplied value when forced', () => {
            expect(Lazy.of(42).force()).to.equal(42);
        });

        it('preserves nullish values without treating them as absent', () => {
            expect(Lazy.of(null).force()).to.equal(null);
            expect(Lazy.of(undefined).force()).to.equal(undefined);
        });
    });

    describe('force', () => {
        it('memoizes the result so the thunk runs at most once', () => {
            let calls = 0;
            const lazy = Lazy.defer(() => {
                calls += 1;
                return { id: calls };
            });

            const first = lazy.force();
            const second = lazy.force();

            expect(calls).to.equal(1);
            expect(second).to.equal(first);
        });

        it('caches a nullish result instead of re-running the thunk', () => {
            let calls = 0;
            const lazy = Lazy.defer<string | undefined>(() => {
                calls += 1;
                return undefined;
            });

            expect(lazy.force()).to.equal(undefined);
            expect(lazy.force()).to.equal(undefined);
            expect(calls).to.equal(1);
        });

        it('propagates errors thrown by the thunk', () => {
            const lazy = Lazy.defer(() => {
                throw new Error('boom');
            });

            expect(() => lazy.force()).to.throw('boom');
        });
    });

    describe('map', () => {
        it('transforms the represented value', () => {
            const mapped = Lazy.of(2).map((value) => value * 10);

            expect(mapped).to.be.instanceOf(Lazy);
            expect(mapped.force()).to.equal(20);
        });

        it('does not force the source until the mapped result is forced', () => {
            let calls = 0;
            const mapped = Lazy.defer(() => {
                calls += 1;
                return 3;
            }).map((value) => value + 1);

            expect(calls).to.equal(0);
            expect(mapped.force()).to.equal(4);
            expect(calls).to.equal(1);
        });

        it('invokes the mapping function at most once across repeated forces', () => {
            let mapCalls = 0;
            const mapped = Lazy.of(1).map((value) => {
                mapCalls += 1;
                return value + 1;
            });

            mapped.force();
            mapped.force();

            expect(mapCalls).to.equal(1);
        });
    });

    describe('bind and flatMap', () => {
        it('sequences a lazy computation that depends on the value', () => {
            const computation = Lazy.of(3).bind((value) => Lazy.of(value * 2));

            expect(computation).to.be.instanceOf(Lazy);
            expect(computation.force()).to.equal(6);
        });

        it('does not force either computation until the result is forced', () => {
            let outerCalls = 0;
            let innerCalls = 0;
            const computation = Lazy.defer(() => {
                outerCalls += 1;
                return 1;
            }).bind((value) =>
                Lazy.defer(() => {
                    innerCalls += 1;
                    return value + 1;
                }),
            );

            expect(outerCalls).to.equal(0);
            expect(innerCalls).to.equal(0);
            expect(computation.force()).to.equal(2);
            expect(outerCalls).to.equal(1);
            expect(innerCalls).to.equal(1);
        });

        it('flatMap behaves identically to bind', () => {
            const viaBind = Lazy.of(5).bind((value) => Lazy.of(value + 1));
            const viaFlatMap = Lazy.of(5).flatMap((value) => Lazy.of(value + 1));

            expect(viaFlatMap.force()).to.equal(viaBind.force());
            expect(viaFlatMap.force()).to.equal(6);
        });

        it('supports chaining multiple bind steps', () => {
            const result = Lazy.of(1)
                .bind((value) => Lazy.of(value + 1))
                .bind((value) => Lazy.of(value * 10))
                .force();

            expect(result).to.equal(20);
        });

        it('satisfies the left identity law', () => {
            const f = (value: number) => Lazy.of(value * 2);

            expect(Lazy.of(4).bind(f).force()).to.equal(f(4).force());
        });

        it('satisfies the right identity law', () => {
            const lazy = Lazy.of('x');

            expect(lazy.bind((value) => Lazy.of(value)).force()).to.equal(lazy.force());
        });

        it('satisfies the associativity law', () => {
            const f = (value: number) => Lazy.of(value + 1);
            const g = (value: number) => Lazy.of(value * 2);
            const lazy = Lazy.of(3);

            const left = lazy.bind(f).bind(g).force();
            const right = lazy.bind((value) => f(value).bind(g)).force();

            expect(left).to.equal(right);
        });
    });

    describe('toIdentity', () => {
        it('wraps the forced value in an Identity', () => {
            const identity = Lazy.of('value').toIdentity();

            expect(identity).to.be.instanceOf(Identity);
            expect(identity.get()).to.equal('value');
        });

        it('forces the computation', () => {
            let calls = 0;
            Lazy.defer(() => {
                calls += 1;
                return 1;
            }).toIdentity();

            expect(calls).to.equal(1);
        });
    });

    describe('toMaybe', () => {
        it('returns Some for a non-nullish value', () => {
            const maybe = Lazy.of(7).toMaybe();

            expect(maybe).to.be.instanceOf(Maybe.Some);
            expect(maybe.kind).to.equal('some');
            expect(maybe.getOrElse(0)).to.equal(7);
        });

        it('returns None for null', () => {
            expect(Lazy.of(null).toMaybe().kind).to.equal('none');
        });

        it('returns None for undefined', () => {
            expect(Lazy.of(undefined).toMaybe().kind).to.equal('none');
        });

        it('treats falsy non-nullish values as present', () => {
            expect(Lazy.of(0).toMaybe().kind).to.equal('some');
            expect(Lazy.of('').toMaybe().kind).to.equal('some');
            expect(Lazy.of(false).toMaybe().kind).to.equal('some');
        });
    });

    describe('toResult', () => {
        it('returns a success containing the forced value', () => {
            const result = Lazy.of(9).toResult();

            expect(result.kind).to.equal('success');
            expect(result.toMaybe().getOrElse(0)).to.equal(9);
        });

        it('captures a thrown Error as a failure instead of propagating it', () => {
            const error = new Error('boom');
            const result = Lazy.defer(() => {
                throw error;
            }).toResult();

            expect(result.kind).to.equal('failure');
            expect(result.toMaybe().kind).to.equal('none');
            expect(Result.isResult(result)).to.equal(true);
        });

        it('wraps a non-Error thrown value in an Error', () => {
            const result = Lazy.defer(() => {
                throw 'plain string';
            }).toResult();

            expect(result.kind).to.equal('failure');
        });
    });

    describe('toStream', () => {
        it('yields the forced value once when iterated', () => {
            expect([...Lazy.of('a').toStream()]).to.deep.equal(['a']);
        });

        it('does not force the computation until iteration begins', () => {
            let calls = 0;
            const stream = Lazy.defer(() => {
                calls += 1;
                return 5;
            }).toStream();

            expect(stream).to.be.instanceOf(Stream);
            expect(calls).to.equal(0);
            expect([...stream]).to.deep.equal([5]);
            expect(calls).to.equal(1);
        });

        it('is re-iterable without re-running the computation', () => {
            let calls = 0;
            const stream = Lazy.defer(() => {
                calls += 1;
                return 5;
            }).toStream();

            expect([...stream]).to.deep.equal([5]);
            expect([...stream]).to.deep.equal([5]);
            expect(calls).to.equal(1);
        });
    });
});
