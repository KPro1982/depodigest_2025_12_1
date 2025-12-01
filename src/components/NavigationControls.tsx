interface NavigationControlsProps {
  currentPage: number;
  totalPages: number;
  onPrevious: () => void;
  onNext: () => void;
  disabled?: boolean;
}

export const NavigationControls = ({
  currentPage,
  totalPages,
  onPrevious,
  onNext,
  disabled = false,
}: NavigationControlsProps) => {
  return (
    <div className="flex items-center justify-center gap-4 p-4 bg-white border-t border-gray-200">
      <button
        onClick={onPrevious}
        disabled={disabled || currentPage <= 1}
        className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 disabled:bg-gray-100 disabled:text-gray-400 disabled:cursor-not-allowed transition-colors"
        aria-label="Previous page"
      >
        ← Previous
      </button>
      <span className="text-gray-700 font-medium">
        Page {currentPage} of {totalPages}
      </span>
      <button
        onClick={onNext}
        disabled={disabled || currentPage >= totalPages}
        className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 disabled:bg-gray-100 disabled:text-gray-400 disabled:cursor-not-allowed transition-colors"
        aria-label="Next page"
      >
        Next →
      </button>
    </div>
  );
};



