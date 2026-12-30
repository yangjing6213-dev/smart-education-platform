function hasUnusualControl(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code <= 8 || (code >= 14 && code <= 31) || (code >= 127 && code <= 159)) return true;
  }
  return false;
}

export function decodeCampusText(bytes: Uint8Array, truncated: boolean): string | undefined {
  const utf8Bom = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
  const encodings = bytes[0] === 0xff && bytes[1] === 0xfe ? ["utf-16le"]
    : bytes[0] === 0xfe && bytes[1] === 0xff ? ["utf-16be"]
      : utf8Bom ? ["utf-8"] : ["utf-8", "gb18030"];
  for (const encoding of encodings) {
    try {
      // A preview boundary may split a UTF-8 or GB18030 character.
      const text = new TextDecoder(encoding, { fatal: true }).decode(bytes, { stream: truncated });
      if (!hasUnusualControl(text)) return text;
    } catch {
      // Existing uploads did not record an encoding.
    }
  }
}
