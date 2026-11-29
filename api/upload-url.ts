import { PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { requireUserId } from './_lib/auth.js';
import { bookKeys, CONTENT_TYPES, parseUploadRequest } from './_lib/books.js';
import { env } from './_lib/env.js';
import { errorResponse, json, readJson } from './_lib/http.js';
import { s3 } from './_lib/s3.js';

const EXPIRES_IN_SECONDS = 15 * 60;

async function signPut(key: string, contentType: string) {
  const command = new PutObjectCommand({ Bucket: env.bucket(), Key: key, ContentType: contentType });
  const url = await getSignedUrl(s3(), command, { expiresIn: EXPIRES_IN_SECONDS });
  // Content-Type is part of the signature, so the browser must send exactly this.
  return { key, url, headers: { 'Content-Type': contentType } };
}

/** POST { bookId, fileSize, format, hasCover } → pre-signed S3 PUT URLs for the book file (and cover). */
export async function POST(request: Request): Promise<Response> {
  try {
    const userId = await requireUserId(request);
    const { bookId, format, hasCover } = parseUploadRequest(await readJson(request));
    const keys = bookKeys(userId, bookId, format);
    const [file, cover] = await Promise.all([
      signPut(keys.file, CONTENT_TYPES[format]),
      hasCover ? signPut(keys.cover, 'image/jpeg') : Promise.resolve(null),
    ]);
    return json({ file, cover });
  } catch (error) {
    return errorResponse(error);
  }
}
