import { HttpError } from '@pts/server/http-errors'

/**
 * What a server action tells the browser about an error it caught. Our own
 * errors (the HttpError classes: BadRequestError, NotFoundError, …) carry a
 * message written for people, so it passes through; anything else (database,
 * driver or library text) is replaced with `fallback`. Log the error before
 * calling this: the original is only kept on the server.
 */
export function actionErrorMessage(error: unknown, fallback: string): string {
  return error instanceof HttpError ? error.message : fallback
}
