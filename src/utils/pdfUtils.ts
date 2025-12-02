import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import { createWorker } from 'tesseract.js';

// Set up the worker for pdf.js
pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.js`;

export const loadPDF = async (file: File): Promise<PDFDocumentProxy> => {
  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
  return await loadingTask.promise;
};

export const extractTextFromPage = async (
  page: PDFPageProxy,
  lineNumbers?: Map<number, string>
): Promise<string> => {
  // Get page viewport to understand coordinate system
  const viewport = page.getViewport({ scale: 1.0 });
  console.log(`Page viewport: width=${viewport.width}, height=${viewport.height}`);
  
  // Get text content from the page
  const textContent = await page.getTextContent();
  
  // Extract all text items with their positions
  interface TextItem {
    str: string;
    x: number;
    y: number;
    width: number;
  }
  
  const textItems: TextItem[] = [];
  
  // Debug: log total items
  console.log(`Total text items found: ${textContent.items.length}`);
  
  for (const item of textContent.items) {
    if ('str' in item && item.str !== undefined && item.str !== null) {
      const textItem = item as { 
        str: string; 
        transform: number[]; 
        width?: number;
        fontName?: string;
        height?: number;
        dir?: string;
      };
      
      // Include ALL text, even empty strings or single characters
      const text = textItem.str;
      
      // Transform matrix: [a, b, c, d, e, f]
      // a, d = scale factors (horizontal and vertical)
      // e = x translation, f = y translation
      const transform = textItem.transform;
      const x = transform[4];
      const y = transform[5];
      const scaleX = Math.abs(transform[0]) || 1;
      const scaleY = Math.abs(transform[3]) || 1;
      
      // Calculate width more accurately
      let width: number;
      if (textItem.width !== undefined && textItem.width > 0) {
        width = textItem.width;
      } else if (textItem.height !== undefined && textItem.height > 0) {
        // Estimate width based on character count and font size
        const avgCharWidth = (textItem.height * scaleX) * 0.5;
        width = text.length * avgCharWidth;
      } else {
        // Fallback: estimate based on scale
        const estimatedFontSize = scaleY * 12;
        width = text.length * estimatedFontSize * 0.6;
      }
      
      // Ensure minimum width
      width = Math.max(width, text.length * 3);
      
      // Debug: log ALL items, especially those that might be line numbers
      // Check for items at very low X positions (line numbers are typically at x < 100)
      if (x < 150) {
        console.log(`Left margin item: "${text}" (trimmed: "${text.trim()}") at x=${x.toFixed(2)}, y=${y.toFixed(2)}, width=${width.toFixed(2)}`);
      }
      
      // Also log any items that are pure numbers (potential line numbers)
      if (/^\d+$/.test(text.trim())) {
        console.log(`Number found: "${text}" at x=${x.toFixed(2)}, y=${y.toFixed(2)}`);
      }
      
      textItems.push({
        str: text,
        x,
        y,
        width,
      });
    }
  }
  
  console.log(`Processed ${textItems.length} text items`);
  
  // Debug: show distribution of X positions
  const xPositions = textItems.map(item => item.x).sort((a, b) => a - b);
  console.log(`X position range: ${xPositions[0]?.toFixed(2)} to ${xPositions[xPositions.length - 1]?.toFixed(2)}`);
  console.log(`Items in left 50px: ${textItems.filter(item => item.x < 50).length}`);
  console.log(`Items in left 100px: ${textItems.filter(item => item.x < 100).length}`);
  console.log(`Items in left 117px: ${textItems.filter(item => item.x < 117).length}`);
  console.log(`Items in left 150px: ${textItems.filter(item => item.x < 150).length}`);
  
  // Check for numeric-only strings (potential line numbers)
  const numericItems = textItems.filter(item => /^\d+$/.test(item.str.trim()));
  console.log(`Numeric-only items found: ${numericItems.length}`);
  if (numericItems.length > 0) {
    console.log(`Numeric items:`, numericItems.slice(0, 10).map(item => `"${item.str}"@x=${item.x.toFixed(1)}`));
  }
  
  // Sort by Y position (top to bottom), then by X position (left to right)
  // Note: In PDF coordinates, Y=0 is at the bottom, so higher Y values are lower on the page
  // We want to sort from top to bottom, so we reverse the Y comparison
  textItems.sort((a, b) => {
    const yDiff = Math.abs(a.y - b.y);
    if (yDiff > 5) {
      // Different lines - sort by Y (higher Y = lower on page, so we reverse for top-to-bottom)
      return b.y - a.y;
    }
    // Same line (within 5 pixels) - sort by X (left to right)
    return a.x - b.x;
  });
  
  // Group items into lines with a more tolerant Y threshold
  // Use a larger threshold to account for line numbers that might be slightly offset
  // Start scanning at y=5 (skip top 5 pixels) and x=5 (skip left 5 pixels)
  // End at 5mm from bottom (skip bottom 5mm)
  const lines: TextItem[][] = [];
  let currentLine: TextItem[] = [];
  let currentLineY = -1;
  const Y_THRESHOLD = 8; // Pixels - increased threshold to catch line numbers that might be slightly offset
  const START_Y = 5; // Start scanning 5 pixels from top (in PDF coordinates, top is at viewport.height)
  const START_X = 5; // Start scanning 5 pixels from left
  const minY = viewport.height - START_Y; // Minimum Y to include (skip top 5 pixels)
  // Convert 5mm to pixels: at 72 DPI, 1mm ≈ 2.83 pixels, so 5mm ≈ 14.15 pixels
  const BOTTOM_MARGIN_MM = 5;
  const BOTTOM_MARGIN_PX = (BOTTOM_MARGIN_MM * 72) / 25.4; // Convert mm to pixels at 72 DPI
  const maxY = BOTTOM_MARGIN_PX; // Maximum Y to include (skip bottom 5mm, in PDF coordinates bottom is at y=0)
  
  for (const item of textItems) {
    // Skip items in the top 5 pixels
    if (item.y > minY) {
      continue;
    }
    // Skip items in the bottom 5mm
    if (item.y < maxY) {
      continue;
    }
    // Skip items in the left 5 pixels
    if (item.x < START_X) {
      continue;
    }
    if (currentLineY === -1 || Math.abs(item.y - currentLineY) <= Y_THRESHOLD) {
      // Same line
      if (currentLineY === -1) {
        currentLineY = item.y;
      }
      currentLine.push(item);
    } else {
      // New line - save previous line and start new one
      if (currentLine.length > 0) {
        lines.push([...currentLine]);
      }
      currentLine = [item];
      currentLineY = item.y;
    }
  }
  
  // Don't forget the last line
  if (currentLine.length > 0) {
    lines.push(currentLine);
  }
  
  console.log(`Grouped into ${lines.length} lines`);
  
  // If we have OCR line numbers, sort them by Y position (top to bottom)
  // This will help with sequential matching if Y coordinate matching fails
  let sortedLineNumbers: Array<{y: number, num: string}> = [];
  if (lineNumbers && lineNumbers.size > 0) {
    sortedLineNumbers = Array.from(lineNumbers.entries())
      .map(([y, num]) => ({ y, num }))
      .sort((a, b) => b.y - a.y); // Sort descending (top to bottom, since higher Y = lower on page)
    console.log(`Sorted ${sortedLineNumbers.length} OCR line numbers by Y position`);
  }
  
  // Build the final text string
  let fullText = '';
  
  for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
    const line = lines[lineIdx];
    // Sort line items by X position (left to right) to ensure line numbers come first
    line.sort((a, b) => a.x - b.x);
    
    // Get the Y position of this line (use the first item's Y)
    const lineY = line.length > 0 ? line[0].y : -1;
    
    // Try to find a matching line number from OCR
    let lineNumber = '';
    if (lineNumbers && lineY !== -1 && lineNumbers.size > 0) {
      // Find the closest Y position in line numbers (within 30 pixels for better matching)
      let closestDistance = Infinity;
      let closestNumber = '';
      
      for (const [ocrY, num] of lineNumbers.entries()) {
        const distance = Math.abs(ocrY - lineY);
        if (distance < 30 && distance < closestDistance) {
          closestDistance = distance;
          closestNumber = num;
        }
      }
      
      if (closestNumber) {
        lineNumber = closestNumber;
        if (lineIdx < 5) {
          console.log(`Matched OCR line number "${lineNumber}" to text line at Y=${lineY.toFixed(1)} (distance: ${closestDistance.toFixed(1)})`);
        }
      } else if (lineIdx < 5) {
        // Debug: show why no match was found
        const distances = Array.from(lineNumbers.entries()).map(([ocrY, num]) => ({
          num,
          y: ocrY,
          distance: Math.abs(ocrY - lineY)
        })).sort((a, b) => a.distance - b.distance).slice(0, 3);
        console.log(`No OCR match for line at Y=${lineY.toFixed(1)}. Closest OCR numbers:`, distances);
      }
      
      // Fallback: try sequential matching if Y coordinate matching failed
      // This works if line numbers are in order but Y coordinates don't align perfectly
      if (!lineNumber && sortedLineNumbers.length > 0 && lineIdx < sortedLineNumbers.length) {
        lineNumber = sortedLineNumbers[lineIdx].num;
        console.log(`Using sequential fallback: line ${lineIdx + 1} -> line number "${lineNumber}"`);
      }
    }
    
    // Also try to extract line number directly from text content
    // Look for numbers at the left margin (x < 150) that look like line numbers
    if (!lineNumber && line.length > 0) {
      const firstItem = line[0];
      // Check if first item is a number at left margin
      if (firstItem.x < 150) {
        const firstText = firstItem.str.trim();
        // Check if it's a 1-3 digit number (possibly with period or space)
        const cleanFirstText = firstText.replace(/[^\d]/g, '');
        if (/^\d{1,3}$/.test(cleanFirstText)) {
          lineNumber = cleanFirstText;
          console.log(`Found line number in text: "${lineNumber}" at x=${firstItem.x.toFixed(1)}, y=${lineY.toFixed(1)}`);
        }
      }
    }
    
    // Debug first few lines to see what we're getting
    if (lineIdx < 10) {
      console.log(`Line ${lineIdx + 1} has ${line.length} items, Y=${lineY.toFixed(1)}, lineNumber="${lineNumber}":`, line.map(item => `"${item.str}"@x=${item.x.toFixed(1)}`).join(', '));
    }
    
    // Add line number if found
    if (lineNumber) {
      fullText += lineNumber + ' ';
    }
    
    // Combine items in the line with appropriate spacing
    // Skip the first item if it was identified as a line number
    let startIdx = 0;
    if (lineNumber && line.length > 0 && line[0].x < 150) {
      const firstText = line[0].str.trim();
      const cleanFirstText = firstText.replace(/[^\d]/g, '');
      if (/^\d{1,3}$/.test(cleanFirstText)) {
        // Skip the line number item since we already added it
        startIdx = 1;
      }
    }
    
    for (let i = startIdx; i < line.length; i++) {
      const current = line[i];
      const prev = i > startIdx ? line[i - 1] : null;
      
      if (prev) {
        // Calculate gap between items
        const gap = current.x - (prev.x + prev.width);
        // Add space if gap is significant
        // Use a smaller threshold to preserve spacing between line numbers and text
        if (gap > 5) {
          // Larger gap - definitely add space
          fullText += ' ';
        } else if (gap > 2) {
          // Medium gap - add space to separate elements
          fullText += ' ';
        }
        // Small gaps (< 2px) are likely part of the same word, no space
      }
      
      fullText += current.str;
    }
    
    fullText += '\n';
  }
  
  return fullText.trim();
};

// Extract line numbers from canvas using OCR
export const extractLineNumbersFromCanvas = async (
  canvas: HTMLCanvasElement,
  viewport: { width: number; height: number }
): Promise<Map<number, string>> => {
  // Create a worker for OCR
  const worker = await createWorker('eng');
  
  // Line numbers are typically in the left 100-150 pixels
  // We'll extract a vertical strip from the left margin
  // Scale up for better OCR accuracy
  const scale = 2; // Scale up 2x for better OCR
  const leftMarginWidth = 150;
  const ocrCanvas = document.createElement('canvas');
  ocrCanvas.width = leftMarginWidth * scale;
  ocrCanvas.height = canvas.height * scale;
  const ocrCtx = ocrCanvas.getContext('2d');
  
  if (!ocrCtx) {
    await worker.terminate();
    return new Map();
  }
  
  // Scale up the context for better image quality
  ocrCtx.scale(scale, scale);
  ocrCtx.imageSmoothingEnabled = true;
  ocrCtx.imageSmoothingQuality = 'high';
  
  // Draw the left margin area to the OCR canvas
  ocrCtx.drawImage(
    canvas,
    0, 0, leftMarginWidth, canvas.height, // Source: left margin
    0, 0, leftMarginWidth, canvas.height  // Destination: full OCR canvas (scaled)
  );
  
  try {
    // Run OCR on the left margin
    const { data } = await worker.recognize(ocrCanvas);
    await worker.terminate();
    
    // Parse OCR results to extract line numbers
    // OCR returns words with bounding boxes in canvas coordinates
    // We need to convert these to PDF coordinates (Y=0 at bottom, increases upward)
    const lineNumbers = new Map<number, string>();
    
    // Group words by Y position (line)
    const wordsByLine = new Map<number, Array<{ text: string; y: number }>>();
    
    const START_Y = 5; // Start scanning 5 pixels from top (canvas coordinates, y=0 at top)
    const START_X = 5; // Start scanning 5 pixels from left
    // Convert 5mm to pixels: at 72 DPI, 1mm ≈ 2.83 pixels, so 5mm ≈ 14.15 pixels
    const BOTTOM_MARGIN_MM = 5;
    const BOTTOM_MARGIN_PX = (BOTTOM_MARGIN_MM * 72) / 25.4; // Convert mm to pixels at 72 DPI
    const maxCanvasY = canvas.height - BOTTOM_MARGIN_PX; // Maximum canvas Y to include (skip bottom 5mm)
    
    // Type assertion for tesseract.js OCR data
    const ocrData = data as { words?: Array<{ text: string; bbox: { x0: number; y0: number; x1: number; y1: number } }> };
    const words = ocrData.words || [];
    
    for (const word of words) {
      // OCR coordinates are in the scaled canvas, so divide by scale
      const y = word.bbox.y0 / scale; // Canvas Y (top to bottom), unscaled
      const x = word.bbox.x0 / scale; // Canvas X (left to right), unscaled
      
      // Skip items in the top 5 pixels
      if (y < START_Y) {
        continue;
      }
      // Skip items in the bottom 5mm
      if (y > maxCanvasY) {
        continue;
      }
      // Skip items in the left 5 pixels
      if (x < START_X) {
        continue;
      }
      
      const text = word.text.trim();
      
      // Check if this looks like a line number
      // Accept 1-3 digit numbers (some transcripts have 3-digit line numbers)
      // Also check for numbers with trailing periods, spaces, or other punctuation
      const cleanText = text.replace(/[^\d]/g, '');
      if (/^\d{1,3}$/.test(cleanText)) {
        // Also check if it's in the left margin (x position should be low)
        if (x < 150) { // Only consider numbers in the left margin
          // Convert canvas Y to PDF Y coordinate
          // Canvas: Y=0 at top, increases downward
          // PDF: Y=0 at bottom, increases upward
          // PDF Y = viewport.height - canvas Y
          const pdfY = viewport.height - y;
          
          // Round Y to nearest 5 to group similar Y positions
          const lineY = Math.round(pdfY / 5) * 5;
          
          if (!wordsByLine.has(lineY)) {
            wordsByLine.set(lineY, []);
          }
          wordsByLine.get(lineY)!.push({ text: cleanText, y: pdfY });
          console.log(`OCR found line number: "${cleanText}" at canvas Y=${y.toFixed(1)}, PDF Y=${pdfY.toFixed(1)}, x=${x.toFixed(1)}`);
        }
      }
    }
    
    // Convert to line number map (using PDF Y position as key)
    for (const [lineY, words] of wordsByLine.entries()) {
      // Take the first number (they should all be similar Y)
      if (words.length > 0) {
        // Sort by actual Y to get the most accurate one
        const sortedWords = words.sort((a, b) => a.y - b.y);
        lineNumbers.set(lineY, sortedWords[0].text);
      }
    }
    
    console.log(`OCR extracted ${lineNumbers.size} line numbers`);
    if (lineNumbers.size > 0) {
      const entries = Array.from(lineNumbers.entries()).slice(0, 20);
      console.log('Line numbers (Y position -> number):', entries.map(([y, num]) => `${y.toFixed(1)}->${num}`).join(', '));
    } else {
      console.warn('No line numbers found via OCR. This might mean:');
      console.warn('1. Line numbers are not visible in the left margin');
      console.warn('2. OCR needs more time or better image quality');
      console.warn('3. Line numbers are in a different format');
    }
    return lineNumbers;
  } catch (error) {
    console.error('OCR error:', error);
    await worker.terminate();
    return new Map();
  }
};

// Determine if line numbers begin on the second page
// This checks if page 1 has few/no line numbers but page 2 has many
export const detectLineNumbersStartOnPage2 = async (
  pdfDoc: PDFDocumentProxy
): Promise<boolean> => {
  try {
    // Check if document has at least 2 pages
    if (pdfDoc.numPages < 2) {
      console.log('Document has less than 2 pages, line numbers cannot start on page 2');
      return false;
    }

    // Get page 1 and page 2
    const page1 = await pdfDoc.getPage(1);
    const page2 = await pdfDoc.getPage(2);

    // Create temporary canvases to render pages for OCR
    const viewport1 = page1.getViewport({ scale: 1.0 });
    const viewport2 = page2.getViewport({ scale: 1.0 });

    // Render page 1 to canvas
    const canvas1 = document.createElement('canvas');
    canvas1.width = viewport1.width;
    canvas1.height = viewport1.height;
    const ctx1 = canvas1.getContext('2d');
    if (!ctx1) {
      console.error('Could not get canvas context for page 1');
      return false;
    }

    // Render page 2 to canvas
    const canvas2 = document.createElement('canvas');
    canvas2.width = viewport2.width;
    canvas2.height = viewport2.height;
    const ctx2 = canvas2.getContext('2d');
    if (!ctx2) {
      console.error('Could not get canvas context for page 2');
      return false;
    }

    // Render both pages
    const renderContext1 = {
      canvasContext: ctx1,
      viewport: viewport1,
    };
    const renderContext2 = {
      canvasContext: ctx2,
      viewport: viewport2,
    };

    await page1.render(renderContext1).promise;
    await page2.render(renderContext2).promise;

    // Wait a bit for rendering to complete
    await new Promise(resolve => setTimeout(resolve, 500));

    // Extract line numbers from both pages
    console.log('Checking page 1 for line numbers...');
    const lineNumbers1 = await extractLineNumbersFromCanvas(canvas1, viewport1);
    console.log(`Page 1 has ${lineNumbers1.size} line numbers`);

    console.log('Checking page 2 for line numbers...');
    const lineNumbers2 = await extractLineNumbersFromCanvas(canvas2, viewport2);
    console.log(`Page 2 has ${lineNumbers2.size} line numbers`);

    // Determine if line numbers start on page 2
    // Criteria: page 1 has very few line numbers (0-2) and page 2 has many (5+)
    const page1Count = lineNumbers1.size;
    const page2Count = lineNumbers2.size;
    
    const lineNumbersStartOnPage2 = page1Count <= 2 && page2Count >= 5;
    
    if (lineNumbersStartOnPage2) {
      console.log(`✓ Line numbers detected to start on page 2 (page 1: ${page1Count}, page 2: ${page2Count})`);
    } else {
      console.log(`✗ Line numbers do not start on page 2 (page 1: ${page1Count}, page 2: ${page2Count})`);
    }

    return lineNumbersStartOnPage2;
  } catch (error) {
    console.error('Error detecting line number start page:', error);
    return false;
  }
};

