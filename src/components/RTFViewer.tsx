import { useEffect, useRef } from 'react';

interface RTFViewerProps {
  content: string;
  pageNumber?: number;
  totalPages?: number;
  onScroll?: (scrollPercent: number, scrollHeight?: number, clientHeight?: number) => void;
  syncScrollTop?: number | null;
}

export const RTFViewer = ({ 
  content, 
  onScroll, 
  syncScrollTop 
}: RTFViewerProps) => {
  const containerRef = useRef<HTMLDivElement>(null);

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

  if (!content) {
    return (
      <div className="flex items-center justify-center h-full bg-gray-50 text-gray-500">
        <p>No RTF content loaded</p>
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
        <div className="bg-white shadow-lg p-8 max-w-4xl w-full">
          <div className="prose max-w-none font-mono text-sm whitespace-pre-wrap">
            {content}
          </div>
        </div>
      </div>
    </div>
  );
};

