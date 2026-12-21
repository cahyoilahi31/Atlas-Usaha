export function backend() {
  const url = process.env.API_URL || process.env.NEXT_PUBLIC_API_URL;
  if (url) return url.replace(/\/+$/, '');
  if (process.env.NODE_ENV === 'development') return 'http://127.0.0.1:8000';
  throw new Error('Set API_URL for the scoring service');
}
