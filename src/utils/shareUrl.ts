function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function encodeProjectToShareUrl(
  jsonText: string,
  baseUrl?: string
): Promise<string> {
  const utf8 = new TextEncoder().encode(jsonText);
  let payload: string;

  if (typeof CompressionStream !== 'undefined') {
    const cs = new CompressionStream('gzip');
    const writer = cs.writable.getWriter();
    await writer.write(utf8);
    await writer.close();
    const compressed = new Uint8Array(await new Response(cs.readable).arrayBuffer());
    payload = `gz.${bytesToBase64Url(compressed)}`;
  } else {
    payload = `raw.${bytesToBase64Url(utf8)}`;
  }

  const base =
    baseUrl ??
    (typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://blocka.local/');
  return `${base}#play=${payload}`;
}

export async function decodeProjectFromHash(hash: string): Promise<string | null> {
  if (!hash.startsWith('#play=')) {
    return null;
  }
  const encoded = hash.slice('#play='.length);
  if (!encoded) return null;

  if (encoded.startsWith('gz.') && typeof DecompressionStream !== 'undefined') {
    const bytes = base64UrlToBytes(encoded.slice(3));
    const ds = new DecompressionStream('gzip');
    const writer = ds.writable.getWriter();
    await writer.write(bytes as unknown as BufferSource);
    await writer.close();
    const decompressed = await new Response(ds.readable).arrayBuffer();
    return new TextDecoder().decode(decompressed);
  }

  if (encoded.startsWith('raw.')) {
    const bytes = base64UrlToBytes(encoded.slice(4));
    return new TextDecoder().decode(bytes);
  }

  return null;
}
