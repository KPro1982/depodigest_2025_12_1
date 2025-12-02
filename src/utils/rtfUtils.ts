/**
 * RTF (Rich Text Format) utilities for parsing and extracting text from RTF files
 */

// @ts-ignore - rtf2text doesn't have TypeScript definitions
import rtf2text from 'rtf2text';

export interface RTFContent {
  text: string;
  pages?: string[]; // For pagination if needed
}

/**
 * Extracts plain text from RTF content
 * Uses a comprehensive approach to handle various RTF formats
 */
export const extractTextFromRTF = async (rtfContent: string): Promise<string> => {
  console.log('=== Starting RTF extraction ===');
  console.log('RTF content length:', rtfContent.length);
  console.log('RTF starts with:', rtfContent.substring(0, 100));
  
  // Try comprehensive parser first
  let text = extractTextComprehensive(rtfContent);
  
  console.log('Comprehensive parser result length:', text.length);
  console.log('Comprehensive parser preview (first 300 chars):', text.substring(0, 300));
  
  // If we got very little text, use aggressive parser
  if (!text || text.trim().length < 50) {
    console.log('Comprehensive parser produced little text, using aggressive parser...');
    text = extractTextAggressive(rtfContent);
    console.log('Aggressive parser result length:', text.length);
    console.log('Aggressive parser preview (first 300 chars):', text.substring(0, 300));
  }
  
  // Final cleanup - remove codes and numbers that aren't part of text
  // Remove panose numbers and similar long digit sequences
  text = text.replace(/\d{10,}/g, ' '); // Replace long digit sequences with space
  
  // Remove patterns like "f4020b0604020202020204" (letter followed by many digits)
  text = text.replace(/[a-zA-Z]\d{8,}/g, ' ');
  
  // Remove lines that are mostly codes/numbers
  const lines = text.split('\n');
  const cleanedLines = lines.map(line => {
    const trimmed = line.trim();
    if (trimmed.length === 0) return '';
    
    // If line is mostly digits or has very few letters, it's likely a code
    const digitCount = (trimmed.match(/\d/g) || []).length;
    const letterCount = (trimmed.match(/[a-zA-Z]/g) || []).length;
    const totalChars = trimmed.length;
    
    // Skip lines that are mostly digits or have very few letters
    if (totalChars > 0 && (digitCount / totalChars > 0.7 || letterCount / totalChars < 0.2)) {
      return '';
    }
    
    return line;
  }).filter(line => line.trim().length > 0);
  
  text = cleanedLines.join('\n');
  
  // Normalize whitespace
  text = text
    .replace(/\r\n/g, '\n') // Normalize line endings
    .replace(/\r/g, '\n')
    .replace(/\n{3,}/g, '\n\n') // Collapse multiple blank lines
    .replace(/[ \t]+\n/g, '\n') // Remove trailing spaces
    .replace(/\n[ \t]+/g, '\n') // Remove leading spaces
    .replace(/[ \t]{2,}/g, ' ') // Multiple spaces to single space
    .trim();
  
  console.log('=== Final extracted text ===');
  console.log('Final length:', text.length);
  console.log('Final preview (first 500 chars):', text.substring(0, 500));
  
  return text;
};

/**
 * Comprehensive RTF parser that extracts text properly
 */
function extractTextComprehensive(rtfContent: string): string {
  let text = '';
  let i = 0;
  const len = rtfContent.length;
  let unicodeSkip = 0;
  let inGroup = 0;
  
  // Skip RTF header and metadata tables
  // RTF structure: {\rtf1...{\fonttbl{...}}{\colortbl{...}}...\pard...actual content
  // We need to skip: fonttbl, colortbl, stylesheet, etc.
  
  // Find the end of metadata tables - look for \pard or \plain which typically start the document body
  let startPos = 0;
  
  // First, find and skip font table
  const fontTableStart = rtfContent.indexOf('{\\fonttbl');
  if (fontTableStart > 0) {
    // Find the matching closing brace for font table
    let depth = 0;
    let fontTableEnd = fontTableStart;
    for (let j = fontTableStart; j < len && j < fontTableStart + 50000; j++) {
      if (rtfContent[j] === '{') depth++;
      if (rtfContent[j] === '}') {
        depth--;
        if (depth === 0) {
          fontTableEnd = j + 1;
          break;
        }
      }
    }
    startPos = Math.max(startPos, fontTableEnd);
    console.log(`Skipped font table: ${fontTableStart} to ${fontTableEnd}`);
  }
  
  // Skip color table
  const colorTableStart = rtfContent.indexOf('{\\colortbl', startPos);
  if (colorTableStart > 0) {
    let depth = 0;
    let colorTableEnd = colorTableStart;
    for (let j = colorTableStart; j < len && j < colorTableStart + 10000; j++) {
      if (rtfContent[j] === '{') depth++;
      if (rtfContent[j] === '}') {
        depth--;
        if (depth === 0) {
          colorTableEnd = j + 1;
          break;
        }
      }
    }
    startPos = Math.max(startPos, colorTableEnd);
    console.log(`Skipped color table: ${colorTableStart} to ${colorTableEnd}`);
  }
  
  // Skip stylesheet
  const stylesheetStart = rtfContent.indexOf('{\\stylesheet', startPos);
  if (stylesheetStart > 0) {
    let depth = 0;
    let stylesheetEnd = stylesheetStart;
    for (let j = stylesheetStart; j < len && j < stylesheetStart + 50000; j++) {
      if (rtfContent[j] === '{') depth++;
      if (rtfContent[j] === '}') {
        depth--;
        if (depth === 0) {
          stylesheetEnd = j + 1;
          break;
        }
      }
    }
    startPos = Math.max(startPos, stylesheetEnd);
    console.log(`Skipped stylesheet: ${stylesheetStart} to ${stylesheetEnd}`);
  }
  
  // Now look for actual content markers after metadata
  const markers = ['\\pard', '\\plain', '\\par '];
  for (const marker of markers) {
    const pos = rtfContent.indexOf(marker, startPos);
    if (pos > startPos && pos < startPos + 10000) {
      startPos = pos;
      console.log(`Found content marker "${marker}" at position ${pos}`);
      break;
    }
  }
  
  // If we still haven't found a good start, skip a reasonable amount
  if (startPos < 1000) {
    startPos = Math.min(5000, len); // Skip first 5000 chars as header/metadata
    console.log(`Using default start position: ${startPos}`);
  }
  
  i = startPos;
  
  while (i < len) {
    // Handle unicode skip
    if (unicodeSkip > 0) {
      unicodeSkip--;
      i++;
      continue;
    }
    
    const char = rtfContent[i];
    
    // Handle backslash (control sequences)
    if (char === '\\') {
      i++;
      if (i >= len) break;
      
      const nextChar = rtfContent[i];
      
      // Hex character: \'XX (most common for special chars)
      if (nextChar === '\'') {
        if (i + 2 < len) {
          const hex = rtfContent.substring(i + 1, i + 3);
          const code = parseInt(hex, 16);
          if (!isNaN(code) && code >= 0 && code < 256) {
            // Convert hex to character
            const decoded = String.fromCharCode(code);
            // Only add printable characters
            if (code >= 32 || code === 9 || code === 10 || code === 13) {
              text += decoded;
            }
          }
          i += 3; // Skip past \'XX
        } else {
          i++;
        }
        continue;
      }
      
      // Control symbol (single char after \)
      if (!/[a-zA-Z]/.test(nextChar)) {
        if (nextChar === '\\') {
          text += '\\';
        } else if (nextChar === '{') {
          text += '{';
        } else if (nextChar === '}') {
          text += '}';
        }
        i++;
        continue;
      }
      
      // Control word (letters after \)
      let controlWord = '';
      while (i < len && /[a-zA-Z]/.test(rtfContent[i])) {
        controlWord += rtfContent[i];
        i++;
      }
      
      // Get numeric parameter if present
      let param = '';
      if (i < len && (rtfContent[i] === '-' || /[0-9]/.test(rtfContent[i]))) {
        if (rtfContent[i] === '-') {
          param += '-';
          i++;
        }
        while (i < len && /[0-9]/.test(rtfContent[i])) {
          param += rtfContent[i];
          i++;
        }
      }
      
      // Skip space after control word if present
      if (i < len && rtfContent[i] === ' ') {
        i++;
      }
      
      // Process important control words
      if (controlWord === 'par' || controlWord === 'line') {
        text += '\n';
      } else if (controlWord === 'tab') {
        text += '\t';
      } else if (controlWord === 'u') {
        // Unicode character
        const code = parseInt(param, 10);
        if (!isNaN(code)) {
          const unicode = code < 0 ? 65536 + code : code;
          if (unicode > 0 && unicode <= 0x10FFFF) {
            try {
              text += String.fromCharCode(unicode);
            } catch (e) {
              // Ignore invalid unicode
            }
          }
        }
        // Skip following characters (fallback representation)
        unicodeSkip = 1;
      } else if (controlWord === 'uc') {
        // Unicode count - how many chars to skip after \u
        unicodeSkip = parseInt(param, 10) || 0;
      } else if (controlWord === 'page') {
        text += '\n--- Page Break ---\n';
      } else if (controlWord === 'emdash') {
        text += '—';
      } else if (controlWord === 'endash') {
        text += '–';
      } else if (controlWord === 'lquote') {
        text += '\u2018';
      } else if (controlWord === 'rquote') {
        text += '\u2019';
      } else if (controlWord === 'ldblquote') {
        text += '"';
      } else if (controlWord === 'rdblquote') {
        text += '"';
      }
      // All other control words are formatting and are ignored
      continue;
    }
    
    // Handle groups
    if (char === '{') {
      inGroup++;
      i++;
      continue;
    }
    
    if (char === '}') {
      inGroup--;
      i++;
      continue;
    }
    
    // Capture actual text characters
    // Only capture if we're in a content group (inGroup > 0) or if it's clearly text
    // Skip if we're in a metadata group (fonttbl, colortbl, etc.)
    if (inGroup >= 0) {
      // Check if we're in a metadata group by looking back
      // If we see fonttbl, colortbl, stylesheet, etc. nearby, skip
      const lookback = Math.min(100, i);
      const context = rtfContent.substring(i - lookback, i + 10).toLowerCase();
      const isMetadataGroup = 
        context.includes('\\fonttbl') ||
        context.includes('\\colortbl') ||
        context.includes('\\stylesheet') ||
        context.includes('\\info') ||
        context.includes('\\generator') ||
        context.includes('\\panose') ||
        context.includes('\\fcharset');
      
      if (!isMetadataGroup) {
        // Include printable ASCII, newlines, tabs
        if ((char >= ' ' && char <= '~') || char === '\n' || char === '\t') {
          text += char;
        }
        // Also include some extended ASCII if it looks like text
        else if (char.charCodeAt(0) > 127 && char.charCodeAt(0) < 256) {
          text += char;
        }
      }
    }
    
    i++;
  }
  
  // Check if we got meaningful text (not just metadata)
  const trimmedText = text.trim();
  const hasRealContent = trimmedText.length > 100 && 
    // Check if it has actual words (not just font names and numbers)
    /[a-zA-Z]{3,}/.test(trimmedText) &&
    // Check that it's not mostly numbers and special chars
    (trimmedText.match(/[a-zA-Z]/g) || []).length > trimmedText.length * 0.1;
  
  if (!hasRealContent) {
    console.log('Primary parser got metadata instead of content, trying aggressive fallback...');
    console.log('Text sample:', trimmedText.substring(0, 200));
    return extractTextAggressive(rtfContent);
  }
  
  console.log('Comprehensive parser extracted meaningful content');
  return text;
}

/**
 * Aggressive RTF text extraction - regex-based approach
 * Used as fallback when primary parser fails
 * This is the most aggressive parser - strips everything and extracts text
 */
function extractTextAggressive(rtfContent: string): string {
  console.log('Using aggressive RTF parser');
  
  // First, remove metadata tables completely using regex
  // Remove font table
  let text = rtfContent.replace(/\{\\fonttbl[^}]*(\{[^}]*\}[^}]*)*\}/gi, '');
  
  // Remove color table
  text = text.replace(/\{\\colortbl[^}]*(\{[^}]*\}[^}]*)*\}/gi, '');
  
  // Remove stylesheet
  text = text.replace(/\{\\stylesheet[^}]*(\{[^}]*\}[^}]*)*\}/gi, '');
  
  // Remove info group
  text = text.replace(/\{\\info[^}]*(\{[^}]*\}[^}]*)*\}/gi, '');
  
  console.log('Removed metadata tables, remaining length:', text.length);
  
  // Step 1: Convert hex characters FIRST (before removing control words)
  // This is critical - hex codes like \'41 represent actual characters
  let hexCount = 0;
  text = text.replace(/\\'([0-9a-fA-F]{2})/gi, (_match, hex) => {
    hexCount++;
    const code = parseInt(hex, 16);
    if (!isNaN(code) && code >= 0 && code < 256) {
      // Convert to character - even control chars might be important
      return String.fromCharCode(code);
    }
    return '';
  });
  console.log(`Converted ${hexCount} hex characters`);
  
  // Step 2: Convert unicode escapes
  let unicodeCount = 0;
  text = text.replace(/\\u(-?\d+)\s?/g, (_match, numStr) => {
    unicodeCount++;
    const num = parseInt(numStr, 10);
    if (!isNaN(num)) {
      const unicode = num < 0 ? 65536 + num : num;
      if (unicode > 0 && unicode <= 0x10FFFF) {
        try {
          return String.fromCharCode(unicode);
        } catch (e) {
          return '';
        }
      }
    }
    return '';
  });
  console.log(`Converted ${unicodeCount} unicode characters`);
  
  // Step 3: Convert special control words to text BEFORE removing other control words
  text = text.replace(/\\par\b/gi, '\n');
  text = text.replace(/\\line\b/gi, '\n');
  text = text.replace(/\\tab\b/gi, '\t');
  text = text.replace(/\\page\b/gi, '\n--- Page Break ---\n');
  
  // Step 4: Remove ALL RTF control words aggressively
  // Pattern: \ followed by letters, optionally digits, optionally space or other chars
  text = text.replace(/\\[a-z]+\d*\s*/gi, '');
  text = text.replace(/\\[a-z]+\d*[^a-zA-Z0-9{}'\\]/gi, '');
  
  // Step 5: Remove control symbols
  text = text.replace(/\\([^a-zA-Z'{}])/g, '');
  
  // Step 6: Remove groups by depth - this removes all RTF structure
  let result = '';
  let depth = 0;
  let removedGroups = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '{') {
      depth++;
      removedGroups++;
    } else if (text[i] === '}') {
      depth--;
    } else if (depth === 0) {
      result += text[i];
    }
  }
  text = result;
  console.log(`Removed ${removedGroups} group markers`);
  
  // Step 7: Remove any remaining backslashes and RTF artifacts
  text = text.replace(/\\/g, '');
  
  // Step 8: Remove panose numbers and similar code sequences
  // Panose numbers are long sequences of digits like "02020603050405020304"
  text = text.replace(/\d{10,}/g, ''); // Remove sequences of 10+ digits
  
  // Step 9: Remove sequences that look like codes (letters followed by many digits)
  text = text.replace(/[a-zA-Z]\d{8,}/g, ''); // Remove "f4020b0604020202020204" type patterns
  
  // Step 10: Remove control characters but keep printable chars, newlines, tabs
  text = text.replace(/[\x00-\x08\x0B-\x0C\x0E-\x1F]/g, '');
  
  // Step 11: Remove lines that are mostly numbers/codes (likely metadata remnants)
  const lines = text.split('\n');
  const cleanedLines = lines.filter(line => {
    const trimmed = line.trim();
    if (trimmed.length === 0) return true; // Keep empty lines
    // If line is mostly digits or special chars, skip it
    const digitCount = (trimmed.match(/\d/g) || []).length;
    const letterCount = (trimmed.match(/[a-zA-Z]/g) || []).length;
    // Keep lines that have meaningful text (at least 30% letters and not mostly digits)
    return letterCount > 0 && (letterCount / trimmed.length > 0.3) && (digitCount / trimmed.length < 0.7);
  });
  text = cleanedLines.join('\n');
  
  // Step 12: Clean up whitespace but preserve structure
  text = text.replace(/\r\n/g, '\n');
  text = text.replace(/\r/g, '\n');
  text = text.replace(/[ \t]{2,}/g, ' '); // Multiple spaces/tabs to single space
  text = text.replace(/\n{3,}/g, '\n\n'); // Multiple newlines to double newline
  
  console.log(`Aggressive parser result length: ${text.length}`);
  return text.trim();
}

/**
 * Loads and parses an RTF file using rtf2text library
 */
export const loadRTF = async (file: File): Promise<RTFContent> => {
  // Read as text with UTF-8 encoding
  const rtfContent = await file.text();
  
  // Debug: log first 500 chars to see what we're working with
  console.log('RTF file preview (first 500 chars):', rtfContent.substring(0, 500));
  
  let extractedText: string;
  
  try {
    // Try using rtf2text library first (if it works in browser)
    console.log('Attempting to use rtf2text library...');
    
    // rtf2text uses callback API, wrap it in a promise
    extractedText = await new Promise<string>((resolve, reject) => {
      try {
        // @ts-ignore
        rtf2text.string(rtfContent, (err: Error | null, result: string) => {
          if (err) {
            reject(err);
          } else {
            resolve(result);
          }
        });
      } catch (error) {
        reject(error);
      }
    });
    
    console.log('rtf2text library extracted text length:', extractedText.length);
    console.log('rtf2text preview (first 500 chars):', extractedText.substring(0, 500));
  } catch (error) {
    // If rtf2text doesn't work (e.g., Node.js only or browser compatibility issues), fall back to our custom parser
    console.log('rtf2text library failed, using custom parser:', error);
    extractedText = await extractTextFromRTF(rtfContent);
  }
  
  // Split into pages if there are page breaks
  const pages = extractedText.split('--- Page Break ---');
  
  return {
    text: extractedText,
    pages: pages.length > 1 ? pages : undefined,
  };
};

/**
 * Detects if a file is RTF format
 */
export const isRTFFile = (file: File): boolean => {
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  
  return (
    name.endsWith('.rtf') ||
    type === 'application/rtf' ||
    type === 'text/rtf' ||
    type === 'application/x-rtf'
  );
};

