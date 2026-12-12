const types = new Set('pdf ppt pptx doc docx xls xlsx md txt csv py cpp ipynb png jpg jpeg gif webp zip rar 7z'.split(' '));

function escape(value) {
  return value.replaceAll('&', '&amp;').replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

// GitHub may emit an HTML image instead of Markdown when users paste a screenshot.
// Retain only its public attachment URL, never the submitted HTML attributes.
export function normalizeImages(text) {
  return text.replace(/<img\b[^>]*>/gi, tag => {
    const src = tag.match(/\ssrc="(https:\/\/github\.com\/user-attachments\/assets\/[a-f0-9-]+)"/i);
    return src ? '![图片](' + src[1] + ')' : tag;
  });
}

export function formatAttachments(text) {
  let fence = '';
  return text.split(/\r?\n/).map(line => {
    const marker = line.match(/^ {0,3}(\x60{3,}|~{3,})/);
    if (marker) {
      if (!fence) fence = marker[1];
      else if (marker[1].startsWith(fence)) fence = '';
      return line;
    }
    if (fence) return line;
    const match = line.match(/^ {0,3}(?:[-*+] +)?(!?)\[([^\]]*)\]\((https?:\/\/[^\s<>"]+)\)\s*$/i);
    if (!match) return line;
    const [, image, label, href] = match;
    let url, file;
    try {
      url = new URL(href);
      file = decodeURIComponent(url.pathname.split('/').pop());
    } catch { return line; }
    const name = label.trim() || file || '附件';
    const ext = [file, name].map(s => s.match(/\.([a-z0-9]+)$/i)?.[1].toLowerCase()).find(t => types.has(t))
      || (image ? 'image' : '');
    if (!ext) return line;
    const previewable = ['pdf','jpg','jpeg','png','webp','gif','image'].includes(ext);
    const link = 'href="' + escape(url.href) + '" rel="noopener noreferrer" target="_blank"';
    const preview = previewable ? '<a ' + link + '>预览</a>' : '';
    return '\n<div class="attachment ' + ext + '"><span>' + (ext === 'image' ? '图片' : ext.toUpperCase()) +
      '</span><div><b>' + escape(name) + '</b><small>' + escape(url.hostname) +
      '</small></div>' + preview + '<a download ' + link + '>下载 ↓</a></div>\n';
  }).join('\n');
}
