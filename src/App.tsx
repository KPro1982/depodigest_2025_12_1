import { useState, useEffect, useCallback } from 'react';
import { PDFUploader } from './components/PDFUploader';
import { PDFViewer } from './components/PDFViewer';
import { TextViewer } from './components/TextViewer';
import { NavigationControls } from './components/NavigationControls';
import { usePDF } from './hooks/usePDF';
import { useTextExtraction } from './hooks/useTextExtraction';
import { detectLineNumbersStartOnPage2 } from './utils/pdfUtils';

function App() {
  const [file, setFile] = useState<File | null>(null);
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [totalPages, setTotalPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [pdfScrollPercent, setPdfScrollPercent] = useState<number | null>(null);
  const [textScrollPercent, setTextScrollPercent] = useState<number | null>(null);
  const [isScrolling, setIsScrolling] = useState(false);

  const {
    pdfDoc,
    loading,
    error,
    loadDocument,
    getPage,
  } = usePDF();

  const [currentPageObj, setCurrentPageObj] = useState<any>(null);
  const [lineNumbers, setLineNumbers] = useState<Map<number, string>>(new Map());
  const [lineNumbersStartOnPage2, setLineNumbersStartOnPage2] = useState<boolean>(false);

  // Detect if line numbers start on page 2 when document loads
  useEffect(() => {
    if (pdfDoc && totalPages >= 2) {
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
  }, [pdfDoc, totalPages]);

  useEffect(() => {
    if (pdfDoc && currentPage) {
      getPage(currentPage).then((page) => {
        setCurrentPageObj(page);
      });
    } else {
      setCurrentPageObj(null);
    }
    // Reset line numbers when page changes
    setLineNumbers(new Map());
  }, [pdfDoc, currentPage, getPage]);

  const { text, loading: textLoading, error: textError } = useTextExtraction(
    currentPageObj,
    currentPage,
    lineNumbers
  );

  const handleFileSelect = async (selectedFile: File) => {
    // Clean up previous blob URL if it exists
    if (fileUrl) {
      URL.revokeObjectURL(fileUrl);
    }
    
    // Create blob URL for react-pdf
    const url = URL.createObjectURL(selectedFile);
    setFile(selectedFile);
    setFileUrl(url);
    setCurrentPage(1);
    setTotalPages(0);
    await loadDocument(selectedFile);
  };

  const handleDocumentLoadSuccess = useCallback(({ numPages }: { numPages: number }) => {
    setTotalPages(numPages);
  }, []);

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

  const handlePdfScroll = (scrollPercent: number) => {
    if (!isScrolling) {
      setIsScrolling(true);
      setPdfScrollPercent(null);
      setTextScrollPercent(scrollPercent);
      setTimeout(() => setIsScrolling(false), 100);
    }
  };

  const handleTextScroll = (scrollPercent: number) => {
    if (!isScrolling) {
      setIsScrolling(true);
      setTextScrollPercent(null);
      setPdfScrollPercent(scrollPercent);
      setTimeout(() => setIsScrolling(false), 100);
    }
  };

  return (
    <div className="h-screen flex flex-col">
      <PDFUploader onFileSelect={handleFileSelect} loading={loading} />
      
      {error && (
        <div className="p-4 bg-red-100 text-red-700 border-b border-red-200">
          Error: {error}
        </div>
      )}

      {file ? (
        <>
          <div className="flex-1 flex overflow-hidden">
            <div className="w-1/2 border-r border-gray-200">
              <PDFViewer
                file={fileUrl}
                pageNumber={currentPage}
                onScroll={handlePdfScroll}
                syncScrollTop={pdfScrollPercent}
                onDocumentLoadSuccess={handleDocumentLoadSuccess}
                onLineNumbersExtracted={setLineNumbers}
              />
            </div>
            <div className="w-1/2">
              <TextViewer
                text={text}
                loading={textLoading}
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
            <p className="text-lg mb-2">PDF Viewer with Text Extraction</p>
            <p>Upload a PDF file to get started</p>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;

