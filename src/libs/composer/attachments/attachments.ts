import { containsReference } from '../../runtime';
export type StagedFile = { id: number; name: string; text?: string; error?: string };
const extensions =
  /\.(txt|md|markdown|json|jsonl|csv|ts|tsx|js|jsx|svelte|css|html|xml|yaml|yml|toml|ini|py|rs|c|h|cpp|java|sh|ps1|sql|log)$/i;
const maxBytes = 256 * 1024;

export async function readAttachment(file: File, id: number): Promise<StagedFile> {
  const name = file.name.replace(/[\\/\r\n]/g, '_');
  if (file.size > maxBytes) return { id, name, error: 'File exceeds 256 KB' };
  if (
    !extensions.test(name) ||
    (file.type && !/^(text\/|application\/(json|xml|javascript|x-yaml))/.test(file.type))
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
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    if (text.includes('\0')) throw new Error('binary');
    if (containsReference(name) || containsReference(text)) {
      return { id, name, error: 'Remove Hermes reference directives before attaching this file.' };
    }
    return { id, name, text };
  } catch {
    return { id, name, error: 'File is not valid UTF-8 text' };
  }
}

export function formatAttachments(files: StagedFile[]): string {
  return files
    .map(({ name, text }) => `--- Begin file: ${name} ---\n${text}\n--- End file: ${name} ---`)
    .join('\n\n');
}
