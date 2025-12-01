import { useState, useCallback } from 'react';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import { loadPDF } from '../utils/pdfUtils';

export const usePDF = () => {
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDocument = useCallback(async (file: File) => {
    setLoading(true);
    setError(null);
    try {
      const doc = await loadPDF(file);
      setPdfDoc(doc);
      setTotalPages(doc.numPages);
      setCurrentPage(1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load PDF');
      setPdfDoc(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const goToPage = useCallback((pageNumber: number) => {
    if (pdfDoc && pageNumber >= 1 && pageNumber <= totalPages) {
      setCurrentPage(pageNumber);
    }
  }, [pdfDoc, totalPages]);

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

  const getPage = useCallback(async (pageNumber: number): Promise<PDFPageProxy | null> => {
    if (!pdfDoc) return null;
    try {
      return await pdfDoc.getPage(pageNumber);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load page');
      return null;
    }
  }, [pdfDoc]);

  return {
    pdfDoc,
    currentPage,
    totalPages,
    loading,
    error,
    loadDocument,
    goToPage,
    nextPage,
    previousPage,
    getPage,
  };
};



