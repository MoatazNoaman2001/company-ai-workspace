/** Injection tokens for non-class providers. */
export const APP_CONFIG = Symbol('APP_CONFIG');
export const DB = Symbol('DB');
export const HANDLERS = Symbol('HANDLERS');
export const CLOCK = Symbol('CLOCK');
/** fetch used for calls to connector providers (ERPNext); tests swap in a fake. */
export const HTTP_FETCH = Symbol('HTTP_FETCH');
export const OAUTH_PROVIDERS = Symbol('OAUTH_PROVIDERS');

export type Clock = () => Date;

export type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;
