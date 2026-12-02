import { Maybe } from '../src/maybe.ts';
import { Stream, isStream } from '../src/stream.ts';

describe('isStream', () => {
    it('recognizes Stream instances and exposes isStream as a static property', () => {
        expect(isStream(Stream.of(1, 2))).to.equal(true);
        expect(isStream(Stream.empty())).to.equal(true);
        expect(Stream.isStream).to.equal(isStream);
        expect(Stream.isStream(Stream.range(0, 3))).to.equal(true);
    });

    it('rejects values that are not Stream instances', () => {
        expect(isStream(null)).to.equal(false);
        expect(isStream(undefined)).to.equal(false);
        expect(isStream([1, 2])).to.equal(false);
        expect(isStream({ [Symbol.iterator]: () => [][Symbol.iterator]() })).to.equal(false);
    });
});

describe('Stream', () => {
    describe('factories', () => {
        it('creates streams from values, iterables, and empty input', () => {
            expect(Stream.of(1, 2).toArray()).to.deep.equal([1, 2]);
            expect(Stream.from(new Set([3, 4])).toArray()).to.deep.equal([3, 4]);
            expect(Stream.empty<number>().toArray()).to.deep.equal([]);
        });

        it('is re-iterable when backed by a re-iterable source', () => {
            const stream = Stream.from([1, 2]);

            expect(stream.toArray()).to.deep.equal([1, 2]);
            expect(stream.toArray()).to.deep.equal([1, 2]);
        });

        it('creates ranges with positive and negative steps', () => {
            expect(Stream.range(1, 6, 2).toArray()).to.deep.equal([1, 3, 5]);
            expect(Stream.range(5, 0, -2).toArray()).to.deep.equal([5, 3, 1]);
            expect(Stream.range(5, 1).toArray()).to.deep.equal([]);
            expect(() => Stream.range(0, 5, 0)).to.throw(RangeError);
            expect(() => Stream.range(0, 5, Infinity)).to.throw(RangeError);
        });

        it('creates lazy infinite streams with iterate and generate', () => {
            let generated = 0;
            const iterated = Stream.iterate(1, (value) => value * 2).limit(4);
            const supplied = Stream.generate(() => ++generated).limit(3);

            expect(iterated.toArray()).to.deep.equal([1, 2, 4, 8]);
            expect(generated).to.equal(0);
            expect(supplied.toArray()).to.deep.equal([1, 2, 3]);
            expect(generated).to.equal(3);
        });

        it('concatenates iterables lazily', () => {
            let calls = 0;
            const source = function* () {
                calls++;
                yield 2;
            };
            const stream = Stream.concat([1], source());

            expect(calls).to.equal(0);
            expect(stream.toArray()).to.deep.equal([1, 2]);
            expect(calls).to.equal(1);
        });
    });

    describe('intermediate operations', () => {
        it('defers map and filter callbacks until consumption', () => {
            const calls: string[] = [];
            const stream = Stream.of(1, 2, 3)
                .map((value, index) => {
                    calls.push(`map:${index}`);
                    return value * 2;
                })
                .filter((value, index) => {
                    calls.push(`filter:${index}`);
                    return value > 2;
                });

            expect(calls).to.deep.equal([]);
            expect(stream.toArray()).to.deep.equal([4, 6]);
            expect(calls).to.deep.equal([
                'map:0',
                'filter:0',
                'map:1',
                'filter:1',
                'map:2',
                'filter:2',
            ]);
        });

        it('flatMaps and binds iterable results', () => {
            expect(
                Stream.of(1, 2)
                    .flatMap((value) => [value, value * 10])
                    .toArray(),
            ).to.deep.equal([1, 10, 2, 20]);
            expect(
                Stream.of(1, 2)
                    .bind((value) => Stream.of(value, -value))
                    .toArray(),
            ).to.deep.equal([1, -1, 2, -2]);
        });

        it('runs peek only for consumed values', () => {
            const observed: number[] = [];
            const stream = Stream.range(1, 10)
                .peek((value) => observed.push(value))
                .limit(2);

            expect(observed).to.deep.equal([]);
            expect(stream.toArray()).to.deep.equal([1, 2]);
            expect(observed).to.deep.equal([1, 2]);
            expect(
                Stream.of(7)
                    .peek((value) => observed.push(value))
                    .toArray(),
            ).to.deep.equal([7]);
            expect(observed).to.deep.equal([1, 2, 7]);
        });

        it('removes duplicates and sorts values', () => {
            expect(Stream.of(3, 1, 3, 2, 1).distinct().sorted().toArray()).to.deep.equal([1, 2, 3]);
            expect(
                Stream.of('bb', 'a', 'cc')
                    .sorted((left, right) => left.length - right.length)
                    .toArray(),
            ).to.deep.equal(['a', 'bb', 'cc']);
        });

        it('skips and limits values, including short-circuiting infinite sources', () => {
            expect(Stream.range(0, 10).skip(3).limit(2).toArray()).to.deep.equal([3, 4]);
            expect(
                Stream.iterate(0, (value) => value + 1)
                    .skip(5)
                    .take(2)
                    .toArray(),
            ).to.deep.equal([5, 6]);
            expect(Stream.of(1, 2).limit(0).toArray()).to.deep.equal([]);
            expect(Stream.of(1, 2).limit(5).toArray()).to.deep.equal([1, 2]);
            expect(Stream.of(1, 2).skip(5).toArray()).to.deep.equal([]);
            expect(() => Stream.of(1).skip(-1)).to.throw(RangeError);
            expect(() => Stream.of(1).limit(1.5)).to.throw(RangeError);
        });

        it('supports takeWhile and dropWhile', () => {
            expect(
                Stream.of(1, 2, 3, 1)
                    .takeWhile((value) => value < 3)
                    .toArray(),
            ).to.deep.equal([1, 2]);
            expect(
                Stream.of(1, 2)
                    .takeWhile(() => true)
                    .toArray(),
            ).to.deep.equal([1, 2]);
            expect(
                Stream.of(1, 2, 3, 1)
                    .dropWhile((value) => value < 3)
                    .toArray(),
            ).to.deep.equal([3, 1]);
        });

        it('zips values until either input is exhausted', () => {
            expect(
                Stream.of('a', 'b', 'c')
                    .zip([1, 2], (letter, number) => `${letter}${number}`)
                    .toArray(),
            ).to.deep.equal(['a1', 'b2']);
            expect(
                Stream.of('a')
                    .zip([1, 2], (letter, number) => `${letter}${number}`)
                    .toArray(),
            ).to.deep.equal(['a1']);
        });
    });

    describe('terminal operations', () => {
        it('reduces with or without an initial value', () => {
            expect(Stream.of(1, 2, 3).reduce((total, value) => total + value)).to.deep.equal(
                Maybe.some(6),
            );
            expect(Stream.of(1, 2, 3).reduce((text, value) => text + value, 'values:')).to.equal(
                'values:123',
            );
            expect(Stream.empty<number>().reduce((left, right) => left + right)).to.deep.equal(
                Maybe.none(),
            );
        });

        it('counts and finds values as Maybe', () => {
            expect(Stream.of(1, 2, 3).count()).to.equal(3);
            expect(Stream.of(1, 2, 3).findFirst()).to.deep.equal(Maybe.some(1));
            expect(Stream.of(1, 2, 3).find((value) => value > 1)).to.deep.equal(Maybe.some(2));
            expect(Stream.of(1, 2, 3).find((value) => value > 3)).to.deep.equal(Maybe.none());
            expect(Stream.of(1, 2, 3).findAny()).to.deep.equal(Maybe.some(1));
            expect(Stream.empty<number>().findFirst()).to.deep.equal(Maybe.none());
        });

        it('wraps present null and undefined elements in Some', () => {
            expect(Stream.of<number | undefined>(undefined).findFirst()).to.deep.equal(
                Maybe.some(undefined),
            );
            expect(Stream.of<number | null>(null).findAny()).to.deep.equal(Maybe.some(null));
        });

        it('supports short-circuiting predicates and membership checks', () => {
            let visited = 0;
            expect(
                Stream.of(1, 2, 3).some((value) => {
                    visited++;
                    return value === 2;
                }),
            ).to.equal(true);
            expect(visited).to.equal(2);
            expect(Stream.of(1, 2, 3).every((value) => value < 4)).to.equal(true);
            expect(Stream.of(1, 2, 3).every((value) => value < 3)).to.equal(false);
            expect(Stream.of(1, 2).some((value) => value > 5)).to.equal(false);
            expect(Stream.of(NaN, 1).includes(NaN)).to.equal(true);
            expect(Stream.of(0).includes(-0)).to.equal(true);
            expect(Stream.of(1, 2).includes(3)).to.equal(false);
            expect(Stream.empty<number>().isEmpty()).to.equal(true);
            expect(Stream.of(1).isEmpty()).to.equal(false);
            expect(
                Stream.from<number>({
                    [Symbol.iterator]: () => ({ next: () => ({ value: 1 }) }),
                }).isEmpty(),
            ).to.equal(false);
        });

        it('finds minimum and maximum values as Maybe', () => {
            expect(Stream.of(3, 1, 4, 2).min()).to.deep.equal(Maybe.some(1));
            expect(Stream.of(3, 1, 4, 2).max()).to.deep.equal(Maybe.some(4));
            expect(Stream.of(2, 2).min()).to.deep.equal(Maybe.some(2));
            expect(Stream.empty<number>().min()).to.deep.equal(Maybe.none());
            expect(
                Stream.of('a', 'bbb', 'cc').max((left, right) => left.length - right.length),
            ).to.deep.equal(Maybe.some('bbb'));
        });

        it('calculates sums and averages', () => {
            expect(Stream.of(1, 2, 3).sum()).to.equal(6);
            expect(Stream.of('a', 'bb').sum((value) => value.length)).to.equal(3);
            expect(Stream.of(1, 2, 3).average()).to.deep.equal(Maybe.some(2));
            expect(Stream.empty<number>().average()).to.deep.equal(Maybe.none());
        });

        it('collects values into strings, sets, and maps', () => {
            expect(Stream.of('a', 'b').join('-')).to.equal('a-b');
            expect(Stream.of('a', 'b').join()).to.equal('a,b');
            expect(Stream.of(1, 1, 2).toSet()).to.deep.equal(new Set([1, 2]));
            expect(
                Stream.of('Ada', 'Lin').toMap(
                    (name) => name.length,
                    (name) => name.toUpperCase(),
                ),
            ).to.deep.equal(new Map([[3, 'LIN']]));
        });

        it('visits values in encounter order', () => {
            const values: number[] = [];
            Stream.of(1, 2).forEach((value) => values.push(value));
            Stream.of(3, 4).forEachOrdered((value) => values.push(value));

            expect(values).to.deep.equal([1, 2, 3, 4]);
        });
    });
});
