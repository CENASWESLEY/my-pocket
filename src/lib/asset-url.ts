/** Public assets need the same build-time prefix as Next.js routes on GitHub Pages. */
export function assetUrl(path: string) {
  return `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}${path}`;
}
