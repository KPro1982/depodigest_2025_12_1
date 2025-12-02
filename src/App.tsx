import { useState, useEffect, useCallback } from 'react';
import { FileUploader } from './components/PDFUploader';
import { PDFViewer } from './components/PDFViewer';
import { RTFViewer } from './components/RTFViewer';
import { TextViewer } from './components/TextViewer';
import { NavigationControls } from './components/NavigationControls';
import { usePDF } from './hooks/usePDF';
import { useRTF } from './hooks/useRTF';
import { useTextExtraction } from './hooks/useTextExtraction';
import { detectLineNumbersStartOnPage2 } from './utils/pdfUtils';
import { isRTFFile } from './utils/rtfUtils';

function App() {
  const [file, setFile] = useState<File | null>(null);
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [fileType, setFileType] = useState<'pdf' | 'rtf' | null>(null);
  const [totalPages, setTotalPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [pdfScrollPercent, setPdfScrollPercent] = useState<number | null>(null);
  const [textScrollPercent, setTextScrollPercent] = useState<number | null>(null);
  const [isScrolling, setIsScrolling] = useState(false);

  const {
    pdfDoc,
    loading: pdfLoading,
    error: pdfError,
    loadDocument: loadPDFDocument,
    getPage,
  } = usePDF();

  const {
    loading: rtfLoading,
    error: rtfError,
    totalPages: rtfTotalPages,
    loadDocument: loadRTFDocument,
    getPageContent,
  } = useRTF();

  const [currentPageObj, setCurrentPageObj] = useState<any>(null);
  const [lineNumbers, setLineNumbers] = useState<Map<number, string>>(new Map());
  const [_lineNumbersStartOnPage2, setLineNumbersStartOnPage2] = useState<boolean>(false);
  
  const loading = pdfLoading || rtfLoading;
  const error = pdfError || rtfError;

  // Detect if line numbers start on page 2 when document loads (PDF only)
  useEffect(() => {
    if (fileType === 'pdf' && pdfDoc && totalPages >= 2) {
      detectLineNumbersStartOnPage2(pdfDoc).then((startsOnPage2) => {
        setLineNumbersStartOnPage2(startsOnPage2);
        if (startsOnPage2) {
          console.log('Line numbers start on page 2 - restarting extraction from page 2');
          // Restart: reset to page 2 and clear line numbers
          setCurrentPage(2);
          setLineNumbers(new Map());
        }
      });
    } else {
      setLineNumbersStartOnPage2(false);
    }
  }, [fileType, pdfDoc, totalPages]);

  // Load PDF page when current page changes (PDF only)
  useEffect(() => {
    if (fileType === 'pdf' && pdfDoc && currentPage) {
      getPage(currentPage).then((page) => {
        setCurrentPageObj(page);
      });
    } else {
      setCurrentPageObj(null);
    }
    // Reset line numbers when page changes
    setLineNumbers(new Map());
  }, [fileType, pdfDoc, currentPage, getPage]);

  // Extract text from PDF page
  const { text: pdfText, loading: textLoading, error: textError } = useTextExtraction(
    fileType === 'pdf' ? currentPageObj : null,
    currentPage,
    lineNumbers
  );

  // Get RTF text for current page
  const rtfText = fileType === 'rtf' ? getPageContent(currentPage) : '';

  // Determine which text to display
  const displayText = fileType === 'pdf' ? pdfText : rtfText;
  const displayTextLoading = fileType === 'pdf' ? textLoading : false;

  const handleFileSelect = async (selectedFile: File) => {
    // Clean up previous blob URL if it exists
    if (fileUrl) {
      URL.revokeObjectURL(fileUrl);
    }
    
    // Detect file type
    const isRTF = isRTFFile(selectedFile);
    const type = isRTF ? 'rtf' : 'pdf';
    setFileType(type);
    
    // Create blob URL for react-pdf (only needed for PDF)
    const url = type === 'pdf' ? URL.createObjectURL(selectedFile) : null;
    setFile(selectedFile);
    setFileUrl(url);
    setCurrentPage(1);
    setTotalPages(0);
    
    // Load document based on type
    if (type === 'pdf') {
      await loadPDFDocument(selectedFile);
    } else {
      await loadRTFDocument(selectedFile);
    }
  };

  // Update total pages when RTF loads
  useEffect(() => {
    if (fileType === 'rtf' && rtfTotalPages > 0) {
      setTotalPages(rtfTotalPages);
    }
  }, [fileType, rtfTotalPages]);

  const handleDocumentLoadSuccess = useCallback(({ numPages }: { numPages: number }) => {
    if (fileType === 'pdf') {
      setTotalPages(numPages);
    }
  }, [fileType]);

  const nextPage = useCallback(() => {
    if (currentPage < totalPages) {
      setCurrentPage(prev => prev + 1);
    }
  }, [currentPage, totalPages]);

  const previousPage = useCallback(() => {
    if (currentPage > 1) {
      setCurrentPage(prev => prev - 1);
    }
  }, [currentPage]);

  const handlePdfScroll = (scrollPercent: number, _scrollHeight?: number, _clientHeight?: number) => {
    if (!isScrolling) {
      setIsScrolling(true);
      setPdfScrollPercent(null);
      setTextScrollPercent(scrollPercent);
      setTimeout(() => setIsScrolling(false), 100);
    }
  };

  const handleTextScroll = (scrollPercent: number, _scrollHeight?: number, _clientHeight?: number) => {
    if (!isScrolling) {
      setIsScrolling(true);
      setTextScrollPercent(null);
      setPdfScrollPercent(scrollPercent);
      setTimeout(() => setIsScrolling(false), 100);
    }
  };

  return (
    <div className="h-screen flex flex-col">
      <FileUploader onFileSelect={handleFileSelect} loading={loading} />
      
      {error && (
        <div className="p-4 bg-red-100 text-red-700 border-b border-red-200">
          Error: {error}
        </div>
      )}

      {file ? (
        <>
          <div className="flex-1 flex overflow-hidden">
            <div className="w-1/2 border-r border-gray-200">
              {fileType === 'pdf' ? (
                <PDFViewer
                  file={fileUrl}
                  pageNumber={currentPage}
                  onScroll={handlePdfScroll}
                  syncScrollTop={pdfScrollPercent}
                  onDocumentLoadSuccess={handleDocumentLoadSuccess}
                  onLineNumbersExtracted={setLineNumbers}
                />
              ) : (
                <RTFViewer
                  content={rtfText}
                  pageNumber={currentPage}
                  totalPages={totalPages}
                  onScroll={handlePdfScroll}
                  syncScrollTop={pdfScrollPercent}
                />
              )}
            </div>
            <div className="w-1/2">
              <TextViewer
                text={displayText}
                loading={displayTextLoading}
                error={textError}
                onScroll={handleTextScroll}
                syncScrollTop={textScrollPercent}
              />
            </div>
          </div>
          {totalPages > 0 && (
            <NavigationControls
              currentPage={currentPage}
              totalPages={totalPages}
              onPrevious={previousPage}
              onNext={nextPage}
              disabled={loading}
            />
          )}
        </>
      ) : (
        <div className="flex-1 flex items-center justify-center bg-gray-50">
          <div className="text-center text-gray-500">
            <p className="text-lg mb-2">Transcript Viewer with Text Extraction</p>
            <p>Upload a PDF or RTF file to get started</p>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;

