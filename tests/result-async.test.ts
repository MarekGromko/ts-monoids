import { Maybe, None, Some } from '../src/maybe.ts';
import { Result } from '../src/result.ts';
import { ResultAsync, isResultAsync } from '../src/result-async.ts';

describe('isResultAsync', () => {
    it('recognizes ResultAsync instances and exposes isResultAsync as a static property', () => {
        expect(isResultAsync(ResultAsync.success(1))).to.equal(true);
        expect(isResultAsync(ResultAsync.failure('error'))).to.equal(true);
        expect(ResultAsync.isResultAsync).to.equal(isResultAsync);
        expect(ResultAsync.isResultAsync(ResultAsync.success(2))).to.equal(true);
    });

    it('rejects values that are not ResultAsync instances', () => {
        expect(isResultAsync(null)).to.equal(false);
        expect(isResultAsync(undefined)).to.equal(false);
        expect(isResultAsync(Result.success(1))).to.equal(false);
        expect(isResultAsync(Promise.resolve(Result.success(1)))).to.equal(false);
    });
});

describe('ResultAsync', () => {
    describe('factories', () => {
        it('success resolves to a success result containing the value', async () => {
            const result = await ResultAsync.success(42).toPromise();

            expect(result.kind).to.equal('success');
            expect(result.get()).to.equal(42);
        });

        it('failure resolves to a failure result containing the error', async () => {
            const result = await ResultAsync.failure<number, string>('problem').toPromise();

            expect(result.kind).to.equal('failure');
            expect(result.getError()).to.equal('problem');
        });

        it('wraps a constructor-supplied promise without altering its result', async () => {
            const inner = Result.success('value');
            const result = await new ResultAsync(Promise.resolve(inner)).toPromise();

            expect(result).to.equal(inner);
        });

        it('fromPromise resolves to a success when the promise fulfils', async () => {
            const result = await ResultAsync.fromPromise(Promise.resolve('data')).toPromise();

            expect(result.kind).to.equal('success');
            expect(result.get()).to.equal('data');
        });

        it('fromPromise resolves to a failure holding the rejection Error unchanged', async () => {
            const error = new Error('network down');
            const result = await ResultAsync.fromPromise(Promise.reject(error)).toPromise();

            expect(result.kind).to.equal('failure');
            expect(result.getError()).to.equal(error);
        });

        it('fromPromise wraps non-Error rejection reasons in an Error', async () => {
            const result = await ResultAsync.fromPromise(
                Promise.reject('plain string'),
            ).toPromise();

            expect(result.getError()).to.be.instanceOf(Error);
            expect(result.getError().message).to.equal('plain string');
        });

        it('fromPromise uses the supplied toError to convert rejection reasons', async () => {
            const result = await ResultAsync.fromPromise(
                Promise.reject(404),
                (cause) => `status ${String(cause)}`,
            ).toPromise();

            expect(result.kind).to.equal('failure');
            expect(result.getError()).to.equal('status 404');
        });

        it('fromPromise does not call toError when the promise fulfils', async () => {
            let called = false;
            const result = await ResultAsync.fromPromise(Promise.resolve('ok'), () => {
                called = true;
                return 'unused';
            }).toPromise();

            expect(result.get()).to.equal('ok');
            expect(called).to.equal(false);
        });
    });

    describe('toPromise', () => {
        it('returns a promise that resolves to the held Result', async () => {
            const promise = ResultAsync.success(1).toPromise();

            expect(promise).to.be.instanceOf(Promise);
            expect((await promise).get()).to.equal(1);
        });
    });

    describe('toMaybe', () => {
        it('resolves to Some for a success', async () => {
            const maybe = await ResultAsync.success('value').toMaybe();

            expect(maybe).to.be.instanceOf(Some);
            expect(maybe.get()).to.equal('value');
        });

        it('resolves to None for a failure', async () => {
            const maybe = await ResultAsync.failure<string, string>('absent').toMaybe();

            expect(maybe).to.be.instanceOf(None);
        });

        it('resolves to Some containing null or undefined for a success holding them', async () => {
            expect((await ResultAsync.success<null>(null).toMaybe()).get()).to.equal(null);
            expect((await ResultAsync.success<undefined>(undefined).toMaybe()).get()).to.equal(
                undefined,
            );
        });
    });

    describe('get and getError', () => {
        it('get resolves to the success value', async () => {
            expect(await ResultAsync.success(7).get()).to.equal(7);
        });

        it('get rejects for a failure', async () => {
            await expect(ResultAsync.failure('problem').get()).to.be.rejectedWith(
                Error,
                'Cannot get value from Failure',
            );
        });

        it('getError resolves to the failure value', async () => {
            expect(await ResultAsync.failure<number, string>('problem').getError()).to.equal(
                'problem',
            );
        });

        it('getError rejects for a success', async () => {
            await expect(ResultAsync.success(1).getError()).to.be.rejectedWith(
                Error,
                'Cannot get error from Success',
            );
        });
    });

    describe('fold', () => {
        it('invokes onSuccess and resolves to its value for a success', async () => {
            const onFailure = () => {
                throw new Error('onFailure should not be called');
            };

            expect(await ResultAsync.success(3).fold(onFailure, (value) => value * 2)).to.equal(6);
        });

        it('invokes onFailure and resolves to its value for a failure', async () => {
            const onSuccess = () => {
                throw new Error('onSuccess should not be called');
            };

            expect(
                await ResultAsync.failure<number, string>('problem').fold(
                    (error) => `error: ${error}`,
                    onSuccess,
                ),
            ).to.equal('error: problem');
        });
    });

    describe('map', () => {
        it('transforms the success value into a new success', async () => {
            const result = await ResultAsync.success(5)
                .map((value) => value.toString())
                .toPromise();

            expect(result.kind).to.equal('success');
            expect(result.get()).to.equal('5');
        });

        it('preserves falsy, null, and undefined mapped values as successes', async () => {
            expect(
                await ResultAsync.success(1)
                    .map(() => 0)
                    .get(),
            ).to.equal(0);
            expect(
                await ResultAsync.success(1)
                    .map(() => false)
                    .get(),
            ).to.equal(false);
            expect(
                await ResultAsync.success(1)
                    .map(() => '')
                    .get(),
            ).to.equal('');
            expect(
                await ResultAsync.success(1)
                    .map(() => null)
                    .get(),
            ).to.equal(null);
            expect(
                await ResultAsync.success(1)
                    .map(() => undefined)
                    .get(),
            ).to.equal(undefined);
        });

        it('keeps the same failure and error for a failure without calling fn', async () => {
            let called = false;
            const result = await ResultAsync.failure<number, string>('problem')
                .map(() => {
                    called = true;
                    return 'value';
                })
                .toPromise();

            expect(result.kind).to.equal('failure');
            expect(result.getError()).to.equal('problem');
            expect(called).to.equal(false);
        });

        it('rejects when the mapping function throws', async () => {
            const error = new Error('map failed');

            await expect(
                ResultAsync.success(1)
                    .map(() => {
                        throw error;
                    })
                    .toPromise(),
            ).to.be.rejectedWith(error);
        });
    });

    describe('bind and flatMap', () => {
        it('binds a success to a sync Result returned by the callback', async () => {
            const result = await ResultAsync.success(5)
                .bind((value) => Result.success(value + 1))
                .toPromise();

            expect(result.kind).to.equal('success');
            expect(result.get()).to.equal(6);
        });

        it('binds a success to a ResultAsync returned by the callback', async () => {
            const result = await ResultAsync.success(5)
                .bind((value) => ResultAsync.success(value + 1))
                .toPromise();

            expect(result.kind).to.equal('success');
            expect(result.get()).to.equal(6);
        });

        it('binds a success to a failure from a sync Result', async () => {
            const result = await ResultAsync.success(1)
                .bind(() => Result.failure('bind failed'))
                .toPromise();

            expect(result.kind).to.equal('failure');
            expect(result.getError()).to.equal('bind failed');
        });

        it('binds a success to a failure from a ResultAsync', async () => {
            const result = await ResultAsync.success(1)
                .bind(() => ResultAsync.failure('async failed'))
                .toPromise();

            expect(result.kind).to.equal('failure');
            expect(result.getError()).to.equal('async failed');
        });

        it('flatMap behaves identically to bind', async () => {
            const inner = ResultAsync.success('inner');
            const result = await ResultAsync.success('outer')
                .flatMap(() => inner)
                .toPromise();
            const failed = await ResultAsync.success(1)
                .flatMap(() => Result.failure('flatMap failed'))
                .toPromise();

            expect(result.get()).to.equal('inner');
            expect(failed.kind).to.equal('failure');
            expect(failed.getError()).to.equal('flatMap failed');
        });

        it('preserves a failure without invoking the callback', async () => {
            let calls = 0;
            const callback = () => {
                calls += 1;
                return ResultAsync.success('value');
            };

            const bound = await ResultAsync.failure<number, string>('problem')
                .bind(callback)
                .toPromise();
            const flatMapped = await ResultAsync.failure<number, string>('problem')
                .flatMap(callback)
                .toPromise();

            expect(bound.getError()).to.equal('problem');
            expect(flatMapped.getError()).to.equal('problem');
            expect(calls).to.equal(0);
        });

        it('rejects when the callback throws', async () => {
            const error = new Error('callback failed');

            await expect(
                ResultAsync.success(1)
                    .bind(() => {
                        throw error;
                    })
                    .toPromise(),
            ).to.be.rejectedWith(error);
        });

        it('rejects when a returned ResultAsync rejects', async () => {
            const error = new Error('inner rejected');

            await expect(
                ResultAsync.success(1)
                    .bind(() => new ResultAsync(Promise.reject(error)))
                    .toPromise(),
            ).to.be.rejectedWith(error);
        });

        it('wraps a rejected ResultAsync as a failure through fromPromise when chained', async () => {
            const result = await ResultAsync.success(1)
                .bind(() => ResultAsync.fromPromise(Promise.reject(new Error('io'))))
                .toPromise();

            expect(result.kind).to.equal('failure');
            expect(result.getError().message).to.equal('io');
        });
    });

    describe('composition', () => {
        it('chains map, bind, and flatMap across successes', async () => {
            const result = await ResultAsync.success(2)
                .map((value) => value + 1)
                .bind((value) => ResultAsync.success(value * 10))
                .flatMap((value) => Result.success(`${value}!`))
                .toPromise();

            expect(result.get()).to.equal('30!');
        });

        it('short-circuits at the first failure and keeps its error', async () => {
            let calls = 0;
            const result = await ResultAsync.failure<number, string>('problem')
                .map((value) => {
                    calls += 1;
                    return value + 1;
                })
                .bind((value) => {
                    calls += 1;
                    return ResultAsync.success(value + 1);
                })
                .flatMap((value) => {
                    calls += 1;
                    return Result.success(value + 1);
                })
                .toPromise();

            expect(result.kind).to.equal('failure');
            expect(result.getError()).to.equal('problem');
            expect(calls).to.equal(0);
        });

        it('stops at a failure produced mid-chain and skips later steps', async () => {
            let calls = 0;
            const result = await ResultAsync.success(1)
                .bind(() => ResultAsync.failure<number, string>('mid'))
                .map((value) => {
                    calls += 1;
                    return value;
                })
                .toPromise();

            expect(result.getError()).to.equal('mid');
            expect(calls).to.equal(0);
        });

        it('returns a new instance from each operation without mutating the original', async () => {
            const original = ResultAsync.success(1);
            const mapped = original.map((value) => value + 1);

            expect(mapped).not.to.equal(original);
            expect(await original.get()).to.equal(1);
            expect(await mapped.get()).to.equal(2);
        });
    });

    describe('monad laws', () => {
        it('satisfies left identity: success(a).bind(f) equals f(a)', async () => {
            const f = (value: number) => ResultAsync.success(value * 2);

            expect(await ResultAsync.success(3).bind(f).get()).to.equal(await f(3).get());
        });

        it('satisfies right identity: m.bind(success) equals m', async () => {
            const successful = ResultAsync.success(3);
            const failed = ResultAsync.failure<number, string>('problem');
            const identity = <T>(value: T) => ResultAsync.success(value);

            expect(await successful.bind(identity).get()).to.equal(3);
            expect(await failed.bind(identity).getError()).to.equal('problem');
        });

        it('satisfies associativity for successful compositions', async () => {
            const first = (value: number) => ResultAsync.success(value + 2);
            const second = (value: number) => ResultAsync.success(value * 3);

            const left = await ResultAsync.success(4).bind(first).bind(second).get();
            const right = await ResultAsync.success(4)
                .bind((item) => first(item).bind(second))
                .get();

            expect(left).to.equal(right);
        });

        it('satisfies associativity when a composition fails', async () => {
            const first = (value: number) => ResultAsync.success(value + 2);
            const second = (value: number) =>
                ResultAsync.failure<number, string>(`failed at ${value}`);

            const left = await ResultAsync.success(4).bind(first).bind(second).getError();
            const right = await ResultAsync.success(4)
                .bind((item) => first(item).bind(second))
                .getError();

            expect(left).to.equal(right);
        });
    });

    describe('Maybe interoperability', () => {
        it('represents success as Some and failure as None', async () => {
            const success = await ResultAsync.success('present').toMaybe();
            const failure = await ResultAsync.failure<string, string>('absent').toMaybe();

            expect(success).to.be.instanceOf(Some);
            expect(success.get()).to.equal('present');
            expect(failure).to.be.instanceOf(None);
            expect(failure).to.deep.equal(Maybe.none());
        });
    });
});
