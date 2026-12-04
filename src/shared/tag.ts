/** "abc0o" -> "#ABC00". Players often type O for 0; tags never contain the letter O. */
export function normalizeTag(raw: string): string {
  const body = raw.trim().replace(/^#/, '').trim().toUpperCase().replace(/O/g, '0');
  return body ? '#' + body : '';
}
