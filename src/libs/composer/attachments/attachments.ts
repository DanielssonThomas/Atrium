import { containsReference } from '../../runtime';
export type StagedFile = {
  id: number;
  name: string;
  text?: string;
  png?: string;
  scope?: string;
  error?: string;
};
const extensions =
  /\.(txt|md|markdown|json|jsonl|csv|ts|tsx|js|jsx|svelte|css|html|xml|yaml|yml|toml|ini|py|rs|c|h|cpp|java|sh|ps1|sql|log)$/i;
const maxBytes = 256 * 1024;

export async function readAttachment(file: File, id: number, scope?: string): Promise<StagedFile> {
  const name = file.name.replace(/[\\/\r\n]/g, '_');
  const png = /\.png$/i.test(name) && (!file.type || file.type === 'image/png');
  if (png && file.size > 2 * 1024 * 1024) return { id, name, error: 'PNG exceeds 2 MiB' };
  if (!png && file.size > maxBytes) return { id, name, error: 'File exceeds 256 KB' };
  if (
    !png &&
    (!extensions.test(name) ||
      (file.type && !/^(text\/|application\/(json|xml|javascript|x-yaml))/.test(file.type)))
  ) {
    return { id, name, error: 'Unsupported file type' };
  }
  try {
    const bytes = await new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.onerror = () => reject(reader.error);
      reader.readAsArrayBuffer(file);
    });
    if (png) {
      const view = new DataView(bytes);
      if (
        bytes.byteLength < 33 ||
        view.getUint32(0) !== 0x89504e47 ||
        view.getUint32(4) !== 0x0d0a1a0a ||
        view.getUint32(12) !== 0x49484452 ||
        !view.getUint32(16) ||
        !view.getUint32(20) ||
        view.getUint32(16) > 4096 ||
        view.getUint32(20) > 4096 ||
        view.getUint32(16) * view.getUint32(20) > 4194304
      )
        return { id, name, error: 'Use a valid PNG up to 4 megapixels and 4096 pixels per side.' };
      const data = new Uint8Array(bytes);
      let binary = '';
      for (let i = 0; i < data.length; i += 8192)
        binary += String.fromCharCode(...data.subarray(i, i + 8192));
      return { id, name, scope, png: btoa(binary) };
    }
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    if (text.includes('\0')) throw new Error('binary');
    if (containsReference(name) || containsReference(text)) {
      return { id, name, error: 'Remove Hermes reference directives before attaching this file.' };
    }
    return { id, name, text };
  } catch {
    return { id, name, error: png ? 'Could not read the PNG' : 'File is not valid UTF-8 text' };
  }
}

function formatAttachments(files: StagedFile[]): string {
  return files
    .map(({ name, text }) => `--- Begin file: ${name} ---\n${text}\n--- End file: ${name} ---`)
    .join('\n\n');
}

export function prepareDraft(
  draft: string,
  files: StagedFile[],
  skill?: boolean,
  scope?: string,
): { error: string } | { text: string; png?: string } {
  const image = files.find((file) => file.png);
  if (image && (files.length !== 1 || !skill || !scope || image.scope !== scope))
    return { error: 'Attach a single PNG in this conversation and select a Hermes skill.' };
  if (draft.startsWith('/') && files.length && !image)
    return { error: 'Remove staged files before running a command' };
  const text = files.length && !image ? `${draft}\n\n${formatAttachments(files)}` : draft;
  if (new TextEncoder().encode(text).length > 65536)
    return { error: 'Reduce the draft and files to 64 KiB in total.' };
  return { text, png: image?.png };
}
