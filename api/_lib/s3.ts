import { S3Client } from '@aws-sdk/client-s3';
import { env } from './env.js';

let client: S3Client | null = null;

/** Credentials come from AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY via the SDK's default chain. */
export function s3(): S3Client {
  client ??= new S3Client({
    region: env.awsRegion(),
    // Newer SDKs add CRC32 checksum params to pre-signed PUT URLs by default,
    // which browsers can't satisfy, so uploads fail. Only send them when S3 requires them.
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  });
  return client;
}
