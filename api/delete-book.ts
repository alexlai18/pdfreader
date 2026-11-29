import { DeleteObjectsCommand } from '@aws-sdk/client-s3';
import { requireUserId } from './_lib/auth.js';
import { allBookKeys, parseBookId } from './_lib/books.js';
import { env } from './_lib/env.js';
import { errorResponse, json, readJson } from './_lib/http.js';
import { s3 } from './_lib/s3.js';

/** POST { bookId } → deletes that book's file and cover from S3. */
export async function POST(request: Request): Promise<Response> {
  try {
    const userId = await requireUserId(request);
    const bookId = parseBookId((await readJson(request)).bookId);
    await s3().send(
      new DeleteObjectsCommand({
        Bucket: env.bucket(),
        Delete: { Objects: allBookKeys(userId, bookId).map((Key) => ({ Key })), Quiet: true },
      }),
    );
    return json({ deleted: true });
  } catch (error) {
    return errorResponse(error);
  }
}
