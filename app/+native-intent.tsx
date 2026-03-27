export function redirectSystemPath({
  path,
  initial,
}: { path: string; initial: boolean }) {
  if (path && path !== '/') {
    return path;
  }
  return '/';
}
