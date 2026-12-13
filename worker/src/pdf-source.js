// Only canonical GitHub Issue attachments. No caller-supplied hosts or query strings.
export function pdfId(url) {
  if (typeof url !== 'string') return null;
  const file = /^https:\/\/github\.com\/user-attachments\/files\/(\d{1,20})\/([^/?#\\\s]+)$/i.exec(url);
  if (file && !/%(?:2f|5c)/i.test(file[2]) && /\.pdf$/i.test(file[2])) return file[1];
  const asset = /^https:\/\/github\.com\/user-attachments\/assets\/([a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})$/i.exec(url);
  return asset?.[1].toLowerCase() || null;
}
