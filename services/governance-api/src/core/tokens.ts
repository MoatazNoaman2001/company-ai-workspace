/** Injection tokens for non-class providers. */
export const APP_CONFIG = Symbol('APP_CONFIG');
export const DB = Symbol('DB');
export const HANDLERS = Symbol('HANDLERS');
export const CLOCK = Symbol('CLOCK');
/** fetch used for calls to connector providers (ERPNext); tests swap in a fake. */
export const HTTP_FETCH = Symbol('HTTP_FETCH');
export const OAUTH_PROVIDERS = Symbol('OAUTH_PROVIDERS');
/** Where token usage comes from (LibreChat's MongoDB); tests swap in a fake. */
export const USAGE_SOURCE = Symbol('USAGE_SOURCE');

export type Clock = () => Date;

export type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;
