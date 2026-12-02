import { Identity, identity, isIdentity } from '../src/identity.ts';

describe('Identity', () => {
    describe('constructor and get', () => {
        it('stores the supplied value and returns it from get', () => {
            const value = { name: 'value' };
            const wrapped = new Identity(value);

            expect(wrapped).to.be.instanceOf(Identity);
            expect(wrapped.get()).to.equal(value);
        });

        it('preserves null, undefined, and falsy values', () => {
            expect(new Identity<null>(null).get()).to.equal(null);
            expect(new Identity<undefined>(undefined).get()).to.equal(undefined);
            expect(new Identity(0).get()).to.equal(0);
            expect(new Identity(false).get()).to.equal(false);
            expect(new Identity('').get()).to.equal('');
        });
    });

    describe('map', () => {
        it('transforms the value into a new Identity', () => {
            const original = new Identity(5);
            const mapped = original.map((value) => value.toString());

            expect(mapped).to.be.instanceOf(Identity);
            expect(mapped).not.to.equal(original);
            expect(mapped.get()).to.equal('5');
            expect(original.get()).to.equal(5);
        });

        it('passes the value to the callback exactly once', () => {
            let calls = 0;
            const mapped = new Identity(4).map((value) => {
                calls += 1;
                return value * 2;
            });

            expect(calls).to.equal(1);
            expect(mapped.get()).to.equal(8);
        });

        it('preserves null, undefined, and falsy mapped values', () => {
            expect(new Identity(1).map(() => null).get()).to.equal(null);
            expect(new Identity(1).map(() => undefined).get()).to.equal(undefined);
            expect(new Identity(1).map(() => 0).get()).to.equal(0);
            expect(new Identity(1).map(() => false).get()).to.equal(false);
            expect(new Identity(1).map(() => '').get()).to.equal('');
        });
    });

    describe('bind', () => {
        it('passes the value to the callback and returns its Identity unchanged', () => {
            const result = new Identity(5).bind((value) => identity(value + 1));

            expect(result).to.be.instanceOf(Identity);
            expect(result.get()).to.equal(6);
        });

        it('invokes the callback exactly once', () => {
            let calls = 0;
            const result = new Identity('input').bind((value) => {
                calls += 1;
                return identity(value.toUpperCase());
            });

            expect(calls).to.equal(1);
            expect(result.get()).to.equal('INPUT');
        });

        it('returns the exact Identity instance produced by the callback', () => {
            const inner = identity('inner');
            const result = new Identity('outer').bind(() => inner);

            expect(result).to.equal(inner);
        });
    });

    describe('flatMap', () => {
        it('composes a callback without nesting its Identity result', () => {
            const inner = identity('inner');
            const result = new Identity('outer').flatMap(() => inner);

            expect(result).to.equal(inner);
            expect(result.get()).to.equal('inner');
        });

        it('passes the value to the callback exactly once', () => {
            let calls = 0;
            const result = new Identity(3).flatMap((value) => {
                calls += 1;
                return identity(value * 3);
            });

            expect(calls).to.equal(1);
            expect(result.get()).to.equal(9);
        });
    });

    describe('callbacks', () => {
        it('propagates callback errors from map, bind, and flatMap', () => {
            const callbackError = new Error('callback failed');
            const callback = () => {
                throw callbackError;
            };

            expect(() => new Identity(1).map(callback)).to.throw(callbackError);
            expect(() => new Identity(1).bind(callback)).to.throw(callbackError);
            expect(() => new Identity(1).flatMap(callback)).to.throw(callbackError);
        });
    });

    describe('factories and type guard', () => {
        it('creates an Identity with the identity factory', () => {
            const wrapped = identity('value');

            expect(wrapped).to.be.instanceOf(Identity);
            expect(wrapped.get()).to.equal('value');
        });

        it('creates a new instance for each factory call', () => {
            expect(identity(1)).not.to.equal(identity(1));
        });

        it('recognizes Identity instances with isIdentity', () => {
            expect(isIdentity(new Identity(1))).to.equal(true);
            expect(isIdentity(identity('value'))).to.equal(true);
        });

        it('rejects values that are not Identity instances', () => {
            expect(isIdentity(null)).to.equal(false);
            expect(isIdentity(undefined)).to.equal(false);
            expect(isIdentity(1)).to.equal(false);
            expect(isIdentity({ value: 1 })).to.equal(false);
        });

        it('exposes the factory and type guard as static properties', () => {
            expect(Identity.identity).to.equal(identity);
            expect(Identity.isIdentity).to.equal(isIdentity);
            expect(Identity.identity(2).get()).to.equal(2);
            expect(Identity.isIdentity(new Identity(2))).to.equal(true);
        });
    });

    describe('monadic laws', () => {
        it('satisfies left identity', () => {
            const value = 5;
            const compose = (input: number) => identity(input * 2);

            expect(identity(value).bind(compose).get()).to.equal(compose(value).get());
        });

        it('satisfies right identity', () => {
            const wrapped = identity(5);

            expect(wrapped.bind(identity).get()).to.equal(wrapped.get());
        });

        it('satisfies associativity', () => {
            const wrapped = identity(2);
            const first = (value: number) => identity(value + 3);
            const second = (value: number) => identity(value * 4);
            const left = wrapped.bind(first).bind(second);
            const right = wrapped.bind((value) => first(value).bind(second));

            expect(left.get()).to.equal(right.get());
        });
    });
});
