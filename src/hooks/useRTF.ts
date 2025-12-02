import { useState, useCallback } from 'react';
import { loadRTF, type RTFContent } from '../utils/rtfUtils';

export const useRTF = () => {
  const [rtfContent, setRtfContent] = useState<RTFContent | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [totalPages, setTotalPages] = useState(0);

  const loadDocument = useCallback(async (file: File) => {
    setLoading(true);
    setError(null);
    try {
      const content = await loadRTF(file);
      setRtfContent(content);
      // If RTF has pages, use that count, otherwise treat as single page
      setTotalPages(content.pages ? content.pages.length : 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load RTF');
      setRtfContent(null);
      setTotalPages(0);
    } finally {
      setLoading(false);
    }
  }, []);

  const getPageContent = useCallback((pageNumber: number): string => {
    if (!rtfContent) return '';
    
    if (rtfContent.pages && rtfContent.pages.length > 0) {
      const pageIndex = pageNumber - 1;
      if (pageIndex >= 0 && pageIndex < rtfContent.pages.length) {
        return rtfContent.pages[pageIndex];
      }
      return '';
    }
    
    // If no pages, return full content
    return rtfContent.text;
  }, [rtfContent]);

  return {
    rtfContent,
    loading,
    error,
    totalPages,
    loadDocument,
    getPageContent,
  };
};

