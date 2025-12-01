import { useEffect, useRef } from 'react';

interface TextViewerProps {
  text: string;
  loading?: boolean;
  error?: string | null;
  onScroll?: (scrollTop: number, scrollHeight: number, clientHeight: number) => void;
  syncScrollTop?: number | null;
}

export const TextViewer = ({ text, loading, error, onScroll, syncScrollTop }: TextViewerProps) => {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (syncScrollTop !== null && syncScrollTop !== undefined && containerRef.current) {
      const container = containerRef.current;
      const scrollHeight = container.scrollHeight;
      const clientHeight = container.clientHeight;
      const targetScroll = (syncScrollTop / 100) * (scrollHeight - clientHeight);
      container.scrollTop = targetScroll;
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

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full bg-gray-50">
        <p className="text-gray-500">Extracting text...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-full bg-gray-50">
        <p className="text-red-600">Error: {error}</p>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="h-full overflow-auto bg-white p-6 font-mono text-sm whitespace-pre-wrap"
      onScroll={handleScroll}
    >
      {text || (
        <div className="text-gray-500">No text extracted</div>
      )}
    </div>
  );
};



