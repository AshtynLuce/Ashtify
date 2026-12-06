import { handleUpload } from '@vercel/blob/client';

// Issues a token so the browser uploads straight to Blob (bypasses function size limits).
export async function POST(req) {
  const body = await req.json();
  const json = await handleUpload({
    body, request: req,
    onBeforeGenerateToken: async () => ({
      allowedContentTypes: ['audio/*', 'image/*', 'application/octet-stream'],
      addRandomSuffix: true,
    }),
    onUploadCompleted: async () => {},
  });
  return Response.json(json);
}
