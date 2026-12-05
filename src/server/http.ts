import { ZodError } from "zod";
import { NextResponse } from "next/server";
import { ConflictError, NotFoundError } from "@/core/repo";
import { formatZodError } from "@/core/schema";
import { ImageValidationError } from "@/core/images";
import { OpError } from "@/core/ops";

/** Wrap a route handler so thrown errors become clean JSON responses. */
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response> | Response) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (e) {
      return errorResponse(e);
    }
  };
}

export function errorResponse(e: unknown): Response {
  if (e instanceof ZodError) return NextResponse.json({ error: `Invalid data: ${formatZodError(e)}` }, { status: 400 });
  if (e instanceof NotFoundError) return NextResponse.json({ error: e.message }, { status: 404 });
  if (e instanceof ConflictError) return NextResponse.json({ error: e.message, currentRevision: e.currentRevision }, { status: 409 });
  if (e instanceof ImageValidationError || e instanceof OpError) return NextResponse.json({ error: e.message }, { status: 400 });
  console.error(e);
  return NextResponse.json({ error: (e as Error)?.message ?? "Unexpected error" }, { status: 500 });
}

export const json = (data: unknown, status = 200) => NextResponse.json(data, { status });

export async function readJson<T = unknown>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new OpError("Request body must be JSON.");
  }
}
