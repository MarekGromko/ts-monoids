import { Maybe } from '../src/maybe.ts';
import { Result } from '../src/result.ts';
import { ResultAsync } from '../src/result-async.ts';
import { LazyAsync, isLazyAsync } from '../src/lazy-async.ts';

describe('isLazyAsync', () => {
    it('recognizes LazyAsync instances and exposes isLazyAsync as a static property', () => {
        expect(isLazyAsync(LazyAsync.of(1))).to.equal(true);
        expect(isLazyAsync(LazyAsync.defer(() => 2))).to.equal(true);
        expect(LazyAsync.isLazyAsync).to.equal(isLazyAsync);
        expect(LazyAsync.isLazyAsync(LazyAsync.of(1))).to.equal(true);
    });

    it('rejects values that are not LazyAsync instances', () => {
        expect(isLazyAsync(null)).to.equal(false);
        expect(isLazyAsync(undefined)).to.equal(false);
        expect(isLazyAsync(1)).to.equal(false);
        expect(isLazyAsync(Promise.resolve(1))).to.equal(false);
        expect(isLazyAsync({ force: () => Promise.resolve(1) })).to.equal(false);
    });
});

describe('LazyAsync', () => {
    describe('constructor and defer', () => {
        it('does not invoke the thunk until the value is forced', async () => {
            let calls = 0;
            const lazy = new LazyAsync(() => {
                calls += 1;
                return 1;
            });

            expect(lazy).to.be.instanceOf(LazyAsync);
            expect(calls).to.equal(0);
            expect(await lazy.force()).to.equal(1);
            expect(calls).to.equal(1);
        });

        it('accepts a thunk that returns a promise', async () => {
            const lazy = LazyAsync.defer(() => Promise.resolve('value'));

            expect(lazy).to.be.instanceOf(LazyAsync);
            expect(await lazy.force()).to.equal('value');
        });

        it('defer creates an unevaluated computation equivalent to the constructor', async () => {
            let calls = 0;
            const lazy = LazyAsync.defer(() => {
                calls += 1;
                return 'value';
            });

            expect(calls).to.equal(0);
            expect(await lazy.force()).to.equal('value');
            expect(calls).to.equal(1);
        });
    });

    describe('of', () => {
        it('yields the supplied value when forced', async () => {
            expect(await LazyAsync.of(42).force()).to.equal(42);
        });

        it('yields the resolved value of a supplied promise', async () => {
            expect(await LazyAsync.of(Promise.resolve('done')).force()).to.equal('done');
        });

        it('preserves nullish values without treating them as absent', async () => {
            expect(await LazyAsync.of(null).force()).to.equal(null);
            expect(await LazyAsync.of(undefined).force()).to.equal(undefined);
        });
    });

    describe('force', () => {
        it('returns a promise', () => {
            expect(LazyAsync.of(1).force()).to.be.instanceOf(Promise);
        });

        it('memoizes the result so the thunk runs at most once', async () => {
            let calls = 0;
            const lazy = LazyAsync.defer(async () => {
                calls += 1;
                return { id: calls };
            });

            const first = await lazy.force();
            const second = await lazy.force();

            expect(calls).to.equal(1);
            expect(second).to.equal(first);
        });

        it('runs the thunk at most once even when forced concurrently', async () => {
            let calls = 0;
            const lazy = LazyAsync.defer(async () => {
                calls += 1;
                await Promise.resolve();
                return calls;
            });

            const results = await Promise.all([lazy.force(), lazy.force(), lazy.force()]);

            expect(calls).to.equal(1);
            expect(results).to.deep.equal([1, 1, 1]);
        });

        it('caches a nullish result instead of re-running the thunk', async () => {
            let calls = 0;
            const lazy = LazyAsync.defer<string | undefined>(() => {
                calls += 1;
                return undefined;
            });

            expect(await lazy.force()).to.equal(undefined);
            expect(await lazy.force()).to.equal(undefined);
            expect(calls).to.equal(1);
        });

        it('rejects when the thunk throws synchronously', async () => {
            const lazy = LazyAsync.defer(() => {
                throw new Error('boom');
            });

            await expect(lazy.force()).to.be.rejectedWith('boom');
        });

        it('rejects when the thunk returns a rejected promise', async () => {
            const lazy = LazyAsync.defer(() => Promise.reject(new Error('async boom')));

            await expect(lazy.force()).to.be.rejectedWith('async boom');
        });

        it('caches a rejection rather than re-running the thunk', async () => {
            let calls = 0;
            const lazy = LazyAsync.defer(() => {
                calls += 1;
                throw new Error('boom');
            });

            await expect(lazy.force()).to.be.rejectedWith('boom');
            await expect(lazy.force()).to.be.rejectedWith('boom');
            expect(calls).to.equal(1);
        });
    });

    describe('map', () => {
        it('transforms the represented value', async () => {
            const mapped = LazyAsync.of(2).map((value) => value * 10);

            expect(mapped).to.be.instanceOf(LazyAsync);
            expect(await mapped.force()).to.equal(20);
        });

        it('does not force the source until the mapped result is forced', async () => {
            let calls = 0;
            const mapped = LazyAsync.defer(() => {
                calls += 1;
                return 3;
            }).map((value) => value + 1);

            expect(calls).to.equal(0);
            expect(await mapped.force()).to.equal(4);
            expect(calls).to.equal(1);
        });

        it('invokes the mapping function at most once across repeated forces', async () => {
            let mapCalls = 0;
            const mapped = LazyAsync.of(1).map((value) => {
                mapCalls += 1;
                return value + 1;
            });

            await mapped.force();
            await mapped.force();

            expect(mapCalls).to.equal(1);
        });

        it('propagates rejection from the source without calling the mapping function', async () => {
            let mapCalls = 0;
            const mapped = LazyAsync.defer(() => Promise.reject(new Error('source failed'))).map(
                (value: unknown) => {
                    mapCalls += 1;
                    return value;
                },
            );

            await expect(mapped.force()).to.be.rejectedWith('source failed');
            expect(mapCalls).to.equal(0);
        });
    });

    describe('bind and flatMap', () => {
        it('sequences a lazy computation that depends on the value', async () => {
            const computation = LazyAsync.of(3).bind((value) => LazyAsync.of(value * 2));

            expect(computation).to.be.instanceOf(LazyAsync);
            expect(await computation.force()).to.equal(6);
        });

        it('does not force either computation until the result is forced', async () => {
            let outerCalls = 0;
            let innerCalls = 0;
            const computation = LazyAsync.defer(() => {
                outerCalls += 1;
                return 1;
            }).bind((value) =>
                LazyAsync.defer(() => {
                    innerCalls += 1;
                    return value + 1;
                }),
            );

            expect(outerCalls).to.equal(0);
            expect(innerCalls).to.equal(0);
            expect(await computation.force()).to.equal(2);
            expect(outerCalls).to.equal(1);
            expect(innerCalls).to.equal(1);
        });

        it('flatMap behaves identically to bind', async () => {
            const viaBind = LazyAsync.of(5).bind((value) => LazyAsync.of(value + 1));
            const viaFlatMap = LazyAsync.of(5).flatMap((value) => LazyAsync.of(value + 1));

            expect(await viaFlatMap.force()).to.equal(await viaBind.force());
            expect(await viaFlatMap.force()).to.equal(6);
        });

        it('awaits asynchronous inner computations', async () => {
            const computation = LazyAsync.of(2).bind((value) =>
                LazyAsync.defer(async () => {
                    await Promise.resolve();
                    return value * 5;
                }),
            );

            expect(await computation.force()).to.equal(10);
        });

        it('supports chaining multiple bind steps', async () => {
            const result = await LazyAsync.of(1)
                .bind((value) => LazyAsync.of(value + 1))
                .bind((value) => LazyAsync.of(value * 10))
                .force();

            expect(result).to.equal(20);
        });

        it('propagates rejection from the inner computation', async () => {
            const computation = LazyAsync.of(1).bind(() =>
                LazyAsync.defer(() => Promise.reject(new Error('inner failed'))),
            );

            await expect(computation.force()).to.be.rejectedWith('inner failed');
        });

        it('satisfies the left identity law', async () => {
            const f = (value: number) => LazyAsync.of(value * 2);

            expect(await LazyAsync.of(4).bind(f).force()).to.equal(await f(4).force());
        });

        it('satisfies the right identity law', async () => {
            const lazy = LazyAsync.of('x');

            expect(await lazy.bind((value) => LazyAsync.of(value)).force()).to.equal(
                await lazy.force(),
            );
        });

        it('satisfies the associativity law', async () => {
            const f = (value: number) => LazyAsync.of(value + 1);
            const g = (value: number) => LazyAsync.of(value * 2);
            const lazy = LazyAsync.of(3);

            const left = await lazy.bind(f).bind(g).force();
            const right = await lazy.bind((value) => f(value).bind(g)).force();

            expect(left).to.equal(right);
        });
    });

    describe('toMaybe', () => {
        it('resolves to Some for a non-nullish value', async () => {
            const maybe = await LazyAsync.of(7).toMaybe();

            expect(maybe).to.be.instanceOf(Maybe.Some);
            expect(maybe.kind).to.equal('some');
            expect(maybe.getOrElse(0)).to.equal(7);
        });

        it('resolves to None for null', async () => {
            expect((await LazyAsync.of(null).toMaybe()).kind).to.equal('none');
        });

        it('resolves to None for undefined', async () => {
            expect((await LazyAsync.of(undefined).toMaybe()).kind).to.equal('none');
        });

        it('treats falsy non-nullish values as present', async () => {
            expect((await LazyAsync.of(0).toMaybe()).kind).to.equal('some');
            expect((await LazyAsync.of('').toMaybe()).kind).to.equal('some');
            expect((await LazyAsync.of(false).toMaybe()).kind).to.equal('some');
        });

        it('rejects when the computation rejects', async () => {
            const maybe = LazyAsync.defer(() => Promise.reject(new Error('boom'))).toMaybe();

            await expect(maybe).to.be.rejectedWith('boom');
        });
    });

    describe('toResult', () => {
        it('returns a ResultAsync resolving to a success containing the forced value', async () => {
            const result = LazyAsync.of(9).toResult();

            expect(result).to.be.instanceOf(ResultAsync);
            const settled = await result.toPromise();
            expect(settled.kind).to.equal('success');
            expect(settled.get()).to.equal(9);
        });

        it('captures a rejected Error as a failure instead of propagating it', async () => {
            const error = new Error('boom');
            const settled = await LazyAsync.defer(() => Promise.reject(error))
                .toResult()
                .toPromise();

            expect(settled.kind).to.equal('failure');
            expect(settled.getError()).to.equal(error);
            expect(Result.isResult(settled)).to.equal(true);
        });

        it('captures a synchronously thrown Error as a failure', async () => {
            const error = new Error('sync boom');
            const settled = await LazyAsync.defer(() => {
                throw error;
            })
                .toResult()
                .toPromise();

            expect(settled.kind).to.equal('failure');
            expect(settled.getError()).to.equal(error);
        });

        it('wraps a non-Error rejection reason in an Error', async () => {
            const settled = await LazyAsync.defer(() => Promise.reject('plain string'))
                .toResult()
                .toPromise();

            expect(settled.kind).to.equal('failure');
            expect(settled.getError()).to.be.instanceOf(Error);
        });
    });
});
