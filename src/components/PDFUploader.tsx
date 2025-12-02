import { useRef } from 'react';
import { isRTFFile } from '../utils/rtfUtils';

interface FileUploaderProps {
  onFileSelect: (file: File) => void;
  loading?: boolean;
}

export const FileUploader = ({ onFileSelect, loading }: FileUploaderProps) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const isPDF = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      const isRTF = isRTFFile(file);
      
      if (isPDF || isRTF) {
        onFileSelect(file);
      } else {
        alert('Please select a PDF or RTF file');
      }
    }
  };

  const handleButtonClick = () => {
    fileInputRef.current?.click();
  };

  return (
    <div className="p-4 border-b border-gray-200 bg-white">
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,application/pdf,.rtf,application/rtf,text/rtf,application/x-rtf"
        onChange={handleFileChange}
        className="hidden"
        disabled={loading}
      />
      <button
        onClick={handleButtonClick}
        disabled={loading}
        className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors"
      >
        {loading ? 'Loading...' : 'Upload Transcript (PDF or RTF)'}
      </button>
    </div>
  );
};

// Keep PDFUploader for backward compatibility
export const PDFUploader = FileUploader;



