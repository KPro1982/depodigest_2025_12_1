# PDF Viewer with Text Extraction - Implementation Plan

## Overview
A web application that displays a PDF side-by-side with its extracted text, allowing users to navigate through pages and view the full content of each page. The user should also be able to scroll up and down within a page. In that case, the pdf and the extracted text should be synched.

## Technology Stack Recommendations

### Frontend Framework
- **React** (with TypeScript) - Modern, component-based UI
- **Vite** - Fast build tool and dev server
- Alternative: **Next.js** for full-stack capabilities

### PDF Processing Libraries
- **pdf.js** (Mozilla) - PDF rendering and text extraction
  - `react-pdf` - React wrapper for pdf.js
  - Handles both rendering and text extraction
- Alternative: **pdf-lib** for text extraction only

### UI Components
- **Tailwind CSS** - Utility-first CSS for simple, clean styling
- Minimal custom components for navigation buttons

### File Upload
- Native HTML5 file input or drag-and-drop
- Client-side processing (no backend required initially)

## Core Features

### 1. PDF Upload
- File input button for PDF selection
- Drag-and-drop support (optional enhancement)
- File validation (PDF format only)
- Support for standard 8.5" x 11" pages

### 2. Side-by-Side Display
- **Left Panel**: PDF page rendering
  - Maintain aspect ratio (8.5:11)
  - Scrollable if needed
  - Zoom controls (optional enhancement)
- **Right Panel**: Extracted text
  - Full page text content
  - Preserve formatting where possible
  - Scrollable for long content
  - Monospace font for readability

### 3. Page Navigation
- Previous/Next buttons
- Page counter (e.g., "Page 1 of 10")
- Keyboard shortcuts (arrow keys, optional)
- Jump to page input (optional enhancement)

### 4. Text Extraction
- Extract text from entire page
- Preserve text order and structure
- Handle multi-column layouts
- Handle rotated text
- Error handling for corrupted PDFs

## UI/UX Design

### Layout Structure
```
┌─────────────────────────────────────────────────────┐
│  [Upload PDF Button]                                │
├──────────────────┬──────────────────────────────────┤
│                  │                                  │
│   PDF Viewer     │   Extracted Text                 │
│   (Left Panel)   │   (Right Panel)                  │
│                  │                                  │
│   [Page Image]   │   [Text Content]                 │
│                  │                                  │
│                  │                                  │
├──────────────────┴──────────────────────────────────┤
│  [← Previous]  Page X of Y  [Next →]               │
└─────────────────────────────────────────────────────┘
```

### Design Principles
- **Minimalist**: Clean, uncluttered interface
- **Responsive**: Works on different screen sizes
- **Accessible**: Keyboard navigation, ARIA labels
- **Fast**: Efficient PDF loading and text extraction

## Implementation Steps

### Phase 1: Project Setup
1. Initialize React + TypeScript project with Vite
2. Install dependencies:
   - `react-pdf` (PDF rendering)
   - `pdfjs-dist` (PDF.js core)
   - `tailwindcss` (styling)
3. Configure Tailwind CSS
4. Set up project structure

### Phase 2: PDF Upload
1. Create file input component
2. Implement file validation
3. Load PDF using pdf.js
4. Store PDF document in state

### Phase 3: PDF Rendering
1. Create PDF viewer component
2. Render first page using react-pdf
3. Handle page dimensions (8.5" x 11")
4. Implement responsive sizing

### Phase 4: Text Extraction
1. Extract text from current page
2. Display extracted text in right panel
3. Handle text formatting and layout
4. Test with various PDF types

### Phase 5: Navigation
1. Implement Previous/Next buttons
2. Add page counter
3. Update both PDF and text on page change
4. Handle edge cases (first/last page)

### Phase 6: Polish & Testing
1. Error handling (invalid PDFs, extraction failures)
2. Loading states
3. Responsive design testing
4. Cross-browser testing

## Technical Considerations

### PDF.js Configuration
- Worker configuration for pdf.js
- Font rendering settings
- Text extraction options
- Performance optimization for large PDFs

### Text Extraction Strategy
- Use `page.getTextContent()` for structured text
- Combine text items with proper spacing
- Handle special characters and encoding
- Preserve paragraph breaks

### State Management
- PDF document object
- Current page number
- Total page count
- Extracted text cache (optional, for performance)

### Performance
- Lazy load pages (only load current page)
- Cache extracted text per page
- Optimize re-renders with React.memo
- Consider virtualization for very long documents

## File Structure
```
src/
├── components/
│   ├── PDFUploader.tsx       # File upload component
│   ├── PDFViewer.tsx         # PDF rendering component
│   ├── TextViewer.tsx        # Text display component
│   ├── NavigationControls.tsx # Previous/Next buttons
│   └── Layout.tsx            # Main layout wrapper
├── hooks/
│   ├── usePDF.ts             # PDF loading and management
│   └── useTextExtraction.ts  # Text extraction logic
├── utils/
│   └── pdfUtils.ts           # PDF utility functions
├── App.tsx                   # Main app component
└── main.tsx                  # Entry point
```

## Dependencies

### Core
- `react` ^18.0.0
- `react-dom` ^18.0.0
- `react-pdf` ^7.0.0
- `pdfjs-dist` ^3.0.0

### Development
- `typescript` ^5.0.0
- `vite` ^5.0.0
- `@vitejs/plugin-react` ^4.0.0
- `tailwindcss` ^3.0.0
- `autoprefixer` ^10.0.0
- `postcss` ^8.0.0

## Future Enhancements (Optional)
- Search functionality within extracted text
- Text highlighting
- Export extracted text to file
- Multi-page view
- Zoom controls for PDF
- Print functionality
- Dark mode
- Text selection and copy
- Annotation tools

## Testing Strategy
- Unit tests for text extraction logic
- Component tests for UI components
- Integration tests for navigation flow
- Manual testing with various PDF types:
  - Text-only PDFs
  - Scanned PDFs (images)
  - Multi-column layouts
  - Rotated text
  - Complex formatting

## Deployment Considerations
- Static site hosting (Vercel, Netlify, GitHub Pages)
- No backend required (client-side processing)
- Consider CDN for pdf.js worker files
- Optimize bundle size



