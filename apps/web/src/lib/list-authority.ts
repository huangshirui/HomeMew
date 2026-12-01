import { ApiError } from './api-client';

/** A stale read must never survive an authoritative denial. */
export function isAuthorityError(error:unknown):boolean{
  return error instanceof ApiError&&[401,403,404].includes(error.status??0);
}
