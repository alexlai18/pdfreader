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
2. Bucket → Permissions → **CORS**. `PUT` is for browser uploads. `GET`/`HEAD` let S3 answer CORS preflight checks that CloudFront passes through when the reader fetches parts of a PDF:
   ```json
   [
     {
       "AllowedOrigins": ["http://localhost:5173", "http://localhost:3000", "https://<your-app-domain>"],
       "AllowedMethods": ["PUT", "GET", "HEAD"],
       "AllowedHeaders": ["*"],
       "ExposeHeaders": ["ETag"],
       "MaxAgeSeconds": 3000
     }
   ]
   ```
3. Optional: Management → Lifecycle rule → delete incomplete multipart uploads after 1 day.

Files are stored as `users/{userId}/{bookId}/book.pdf` (or `book.docx`) and `cover.jpg`.

### 3. CloudFront distribution

**a. Create the distribution**
1. CloudFront → **Create distribution**. If it asks for a pricing plan, pick **Free**.
2. Give it a name, e.g. `folio-books`, and choose single website/app. Skip the custom domain.
3. Origin type: **Amazon S3** → **Browse S3** → your bucket.
4. Keep the recommended origin and cache settings, and make sure the option to give CloudFront **private access to the S3 bucket** (origin access control, OAC) is on, with the bucket policy updated automatically.
5. Security / WAF: leave the defaults, or turn it off if you're on pay-as-you-go to avoid WAF charges.
6. Review → **Create distribution**. 📝 `VITE_CDN_URL` = `https://dxxxx.cloudfront.net` (the distribution domain name).

**b. Check the bucket policy**
S3 → bucket → Permissions → **Bucket policy** should now have a statement allowing `cloudfront.amazonaws.com` to `s3:GetObject`. If it's empty, open the distribution → Origins → select the origin → Edit → **Copy policy**, paste it here and save.

**c. Create the CORS response headers policy**
CloudFront → Policies → **Response headers** → Create response headers policy:
- Name: `folio-cors`
- **Configure CORS**: on
  - Access-Control-Allow-Origin: **Customize** → `http://localhost:5173`, `http://localhost:3000`, `https://<your-app-domain>`
  - Access-Control-Allow-Headers: **Customize** → `Range`
  - Access-Control-Allow-Methods: **Customize** → `GET`, `HEAD`, `OPTIONS`
  - Access-Control-Expose-Headers: **Customize** → `Content-Range`, `Accept-Ranges`, `Content-Length`
  - Access-Control-Max-Age: `86400`
  - **Origin override**: on
- Optional, under Custom headers: `Cache-Control` = `public, max-age=31536000, immutable`, with Origin override on (book files never change, so browsers can keep them).

**d. Point the distribution's behavior at it**
Distribution → **Behaviors** → select the default `*` behavior → **Edit**:
- Viewer protocol policy: **Redirect HTTP to HTTPS**
- Allowed HTTP methods: **GET, HEAD, OPTIONS**
- Cache policy: **CachingOptimized**
- Origin request policy: **CORS-S3Origin**
- Response headers policy: **folio-cors**
- Save changes.

**e. Test it** once the status shows deployed (a few minutes): upload any PDF to the bucket in the console, then
```bash
curl -I -H "Origin: http://localhost:5173" -H "Range: bytes=0-99" https://dxxxx.cloudfront.net/<key>
```
You should get `206 Partial Content` and an `access-control-allow-origin` header.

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
SQL editor → paste [`supabase/migrations/001_init.sql`](../supabase/migrations/001_init.sql) → **Run**, then do the same with [`002_book_format.sql`](../supabase/migrations/002_book_format.sql) (Word document support).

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
