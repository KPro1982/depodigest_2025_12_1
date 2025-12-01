import { useState, useEffect, useCallback } from 'react';
import type { PDFPageProxy } from 'pdfjs-dist';
import { extractTextFromPage } from '../utils/pdfUtils';

export const useTextExtraction = (
  page: PDFPageProxy | null,
  pageNumber: number,
  lineNumbers?: Map<number, string>
) => {
  const [text, setText] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const extractText = useCallback(async () => {
    if (!page) {
      setText('');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const extractedText = await extractTextFromPage(page, lineNumbers);
      setText(extractedText);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to extract text');
      setText('');
    } finally {
      setLoading(false);
    }
  }, [page, lineNumbers]);

  useEffect(() => {
    extractText();
  }, [extractText, pageNumber]);

  return { text, loading, error };
};


