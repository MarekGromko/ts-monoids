import * as Chai from 'chai';
import chaiAsPromised from 'chai-as-promised';

Chai.use(chaiAsPromised);
Object.defineProperty(globalThis, 'expect', { value: Chai.expect });
declare global {
    const expect: typeof Chai.expect;
}
