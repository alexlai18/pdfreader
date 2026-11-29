# Backend setup

Everything you need to switch Folio from local (in-browser) storage to the cloud. 📝 marks a value you'll need later for environment variables.

## AWS

### 1. Account
- New account: choose the **Free plan** at sign-up.
- Billing → **Budgets** → create a monthly cost budget of $5 with an email alert (the first two budgets are free).
- Billing → Billing preferences → turn on **Free Tier alerts**.
- Pick one region and use it everywhere below. 📝 `AWS_REGION` (e.g. `ap-southeast-2`)

### 2. S3 bucket
1. S3 → **Create bucket**, e.g. `folio-books-<random>`. Leave **Block all public access** on. 📝 `S3_BUCKET`
2. Bucket → Permissions → **CORS** (browser uploads go straight to S3):
   ```json
   [
     {
       "AllowedOrigins": ["http://localhost:5173", "http://localhost:3000", "https://<your-app-domain>"],
       "AllowedMethods": ["PUT"],
       "AllowedHeaders": ["*"],
       "ExposeHeaders": ["ETag"],
       "MaxAgeSeconds": 3000
     }
   ]
   ```
3. Optional: Management → Lifecycle rule → delete incomplete multipart uploads after 1 day.

Files are stored as `users/{userId}/{bookId}/book.pdf` and `cover.jpg`.

### 3. CloudFront distribution
1. CloudFront → **Create distribution** → origin = your bucket.
2. Origin access → **Origin access control settings** → create a new OAC. After creating the distribution, copy the bucket policy CloudFront shows you into the bucket (Permissions → Bucket policy).
3. Viewer protocol policy: **Redirect HTTP to HTTPS**. Allowed methods: **GET, HEAD, OPTIONS**.
4. Cache policy: **CachingOptimized**. Origin request policy: **CORS-S3Origin**.
5. Response headers policy → **Create policy** (CORS):
   - Access-Control-Allow-Origin: `http://localhost:5173`, `http://localhost:3000`, `https://<your-app-domain>`
   - Access-Control-Allow-Methods: `GET, HEAD, OPTIONS`
   - Access-Control-Allow-Headers: `Range`
   - Access-Control-Expose-Headers: `Content-Range, Accept-Ranges, Content-Length`
   - Optional, under Custom headers: `Cache-Control: public, max-age=31536000, immutable` (book files never change, so browsers can keep them)
6. Note the domain once deployed. 📝 `VITE_CDN_URL` = `https://dxxxx.cloudfront.net`
7. Check: upload any PDF to the bucket in the console, then
   ```bash
   curl -I -H "Range: bytes=0-99" https://dxxxx.cloudfront.net/<key>
   ```
   should return `206 Partial Content`.

> Files are readable by anyone who has the exact URL. URLs contain the user id and a random book id, so they can't be guessed. You said that's fine; if it ever isn't, switch to CloudFront signed URLs.

### 4. IAM user for the signing API
1. IAM → Users → **Create user** `folio-signer`, without console access.
2. Permissions → **Create inline policy** → JSON:
   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       {
         "Effect": "Allow",
         "Action": ["s3:PutObject", "s3:DeleteObject"],
         "Resource": "arn:aws:s3:::<bucket-name>/users/*"
       }
     ]
   }
   ```
3. Security credentials → **Create access key** → "Application running outside AWS". 📝 `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` (server only)

## Supabase

### 5. Project
Create a free project in a region near your bucket.

### 6. Auth
- Authentication → Providers → **Email**: on, **Confirm email: off** (sign-up works instantly, no emails).
- Once your friends have signed up: Authentication → Settings → turn off **Allow new users to sign up**.

### 7. Database
SQL editor → paste [`supabase/migrations/001_init.sql`](../supabase/migrations/001_init.sql) → **Run**.

Settings → API: 📝 **Project URL** → `VITE_SUPABASE_URL` and `SUPABASE_URL`; **anon public key** → `VITE_SUPABASE_ANON_KEY` and `SUPABASE_ANON_KEY`.

## Vercel

### 8. Import the repo
New project → import `pdfreader`. The framework preset (Vite), build command and output directory are picked up from `vercel.json` and `package.json`.

### 9. Environment variables
Add everything from [`.env.example`](../.env.example) with your real values. Leave `VITE_BACKEND=cloud` and `VITE_API_BASE_URL` empty.

### 10. CORS
Add your Vercel domain (and any custom domain) to the S3 CORS list (step 2) and the CloudFront CORS policy (step 3), then redeploy.

## Running cloud mode locally

`npm run dev` only serves the frontend. To run the `/api` functions too:

```bash
npx vercel dev
```

It serves on port 3000 by default, which is why that port is in the CORS lists. Put the variables in `.env.local` with `VITE_BACKEND=cloud`. To go back to in-browser storage, set `VITE_BACKEND=local`.
