import { useEffect, useRef, useState } from 'react';
import { Document, Page, pdfjs } from 'react-pdf';
import 'react-pdf/dist/esm/Page/AnnotationLayer.css';
import 'react-pdf/dist/esm/Page/TextLayer.css';
import { extractLineNumbersFromCanvas } from '../utils/pdfUtils';

// Configure pdf.js worker
pdfjs.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/pdf.worker.min.js`;

interface PDFViewerProps {
  file: File | string | null;
  pageNumber: number;
  onScroll?: (scrollTop: number, scrollHeight: number, clientHeight: number) => void;
  syncScrollTop?: number | null;
  onDocumentLoadSuccess?: (data: { numPages: number }) => void;
  onTextLayerRendered?: () => void;
  onLineNumbersExtracted?: (lineNumbers: Map<number, string>) => void;
}

export const PDFViewer = ({ file, pageNumber, onScroll, syncScrollTop, onDocumentLoadSuccess, onTextLayerRendered, onLineNumbersExtracted }: PDFViewerProps) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const [numPages, setNumPages] = useState<number>(0);
  const [pageHeight, setPageHeight] = useState<number>(0);

  useEffect(() => {
    if (syncScrollTop !== null && syncScrollTop !== undefined && containerRef.current) {
      const container = containerRef.current;
      const scrollHeight = container.scrollHeight;
      const clientHeight = container.clientHeight;
      if (scrollHeight > clientHeight) {
        const targetScroll = (syncScrollTop / 100) * (scrollHeight - clientHeight);
        container.scrollTop = targetScroll;
      }
    }
  }, [syncScrollTop]);

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const target = e.currentTarget;
    const scrollTop = target.scrollTop;
    const scrollHeight = target.scrollHeight;
    const clientHeight = target.clientHeight;
    
    if (onScroll && scrollHeight > clientHeight) {
      const scrollPercent = (scrollTop / (scrollHeight - clientHeight)) * 100;
      onScroll(scrollPercent, scrollHeight, clientHeight);
    }
  };

  const handleDocumentLoadSuccess = ({ numPages }: { numPages: number }) => {
    setNumPages(numPages);
    if (onDocumentLoadSuccess) {
      onDocumentLoadSuccess({ numPages });
    }
  };

  if (!file) {
    return (
      <div className="flex items-center justify-center h-full bg-gray-50 text-gray-500">
        <p>No PDF loaded</p>
      </div>
    );
  }

  return (
    <div 
      ref={containerRef}
      className="h-full overflow-auto bg-gray-100"
      onScroll={handleScroll}
    >
      <div className="flex justify-center p-4 min-h-full">
        <Document
          file={file}
          onLoadSuccess={handleDocumentLoadSuccess}
          onLoadError={(error) => {
            console.error('PDF load error:', error);
          }}
          loading={
            <div className="flex items-center justify-center p-8 min-h-[600px]">
              <div className="text-center">
                <p className="text-lg mb-2">Loading PDF...</p>
                <p className="text-sm text-gray-500">Please wait</p>
              </div>
            </div>
          }
          error={(error) => {
            console.error('PDF Document error:', error);
            return (
              <div className="flex flex-col items-center justify-center p-8 min-h-[600px] text-red-600">
                <p className="font-semibold mb-2 text-lg">Error loading PDF</p>
                <p className="text-sm">{error.message || 'Please try a different file.'}</p>
                <p className="text-xs mt-2 text-gray-500">Check the browser console for details</p>
              </div>
            );
          }}
        >
          <Page
            inputRef={pageRef}
            pageNumber={pageNumber}
            width={600}
            renderTextLayer={true}
            renderAnnotationLayer={true}
            onLoadSuccess={async (page) => {
              setPageHeight(page.height);
              
              // Extract line numbers from canvas using OCR
              // Wait longer for canvas to fully render
              setTimeout(async () => {
                if (pageRef.current) {
                  const canvas = pageRef.current.querySelector('canvas');
                  console.log('Looking for canvas, found:', !!canvas);
                  if (canvas && onLineNumbersExtracted) {
                    try {
                      console.log('Starting OCR for line numbers...');
                      console.log('Canvas dimensions:', canvas.width, 'x', canvas.height);
                      const viewport = page.getViewport({ scale: 1.0 });
                      console.log('Viewport dimensions:', viewport.width, 'x', viewport.height);
                      const lineNumbers = await extractLineNumbersFromCanvas(canvas, viewport);
                      onLineNumbersExtracted(lineNumbers);
                      console.log(`Extracted ${lineNumbers.size} line numbers via OCR`);
                      if (lineNumbers.size > 0) {
                        console.log('Sample line numbers:', Array.from(lineNumbers.entries()).slice(0, 5));
                      }
                    } catch (error) {
                      console.error('Error extracting line numbers:', error);
                    }
                  } else {
                    console.warn('Canvas not found or onLineNumbersExtracted not provided');
                  }
                }
              }, 2000); // Wait longer for canvas to render
            }}
            onRenderTextLayerSuccess={() => {
              // Text layer has been rendered - try to extract text from it
              setTimeout(() => {
                if (pageRef.current) {
                  const textLayer = pageRef.current.querySelector('.react-pdf__Page__textContent');
                  if (textLayer) {
                    // Extract all text spans from the text layer
                    const textSpans = textLayer.querySelectorAll('span');
                    console.log(`Found ${textSpans.length} text spans in rendered text layer`);
                    
                    // Check for line numbers (text at left positions)
                    const leftMarginSpans: Array<{text: string, left: number, top: number}> = [];
                    textSpans.forEach((span) => {
                      const rect = span.getBoundingClientRect();
                      const containerRect = pageRef.current?.getBoundingClientRect();
                      if (containerRect) {
                        const relativeLeft = rect.left - containerRect.left;
                        if (relativeLeft < 150) {
                          leftMarginSpans.push({
                            text: span.textContent || '',
                            left: relativeLeft,
                            top: rect.top - containerRect.top
                          });
                        }
                      }
                    });
                    
                    console.log(`Found ${leftMarginSpans.length} spans in left margin (x < 150)`);
                    leftMarginSpans.slice(0, 30).forEach((span, idx) => {
                      console.log(`Left margin span ${idx}: "${span.text}" at x=${span.left.toFixed(1)}, y=${span.top.toFixed(1)}`);
                    });
                  }
                }
                if (onTextLayerRendered) {
                  onTextLayerRendered();
                }
              }, 100);
            }}
            onLoadError={(error) => {
              console.error('PDF page load error:', error);
            }}
            loading={
              <div className="flex items-center justify-center p-8 min-h-[800px]">
                <div className="text-center">
                  <p className="text-lg mb-2">Loading page {pageNumber}...</p>
                  <p className="text-sm text-gray-500">Please wait</p>
                </div>
              </div>
            }
            error={
              <div className="flex flex-col items-center justify-center p-8 min-h-[800px] text-red-600">
                <p className="font-semibold mb-2">Error loading page {pageNumber}</p>
                <p className="text-sm">Please try again.</p>
              </div>
            }
          />
        </Document>
      </div>
    </div>
  );
};

