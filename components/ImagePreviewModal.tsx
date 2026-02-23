
import React, { useEffect } from 'react';
import { GeneratedImage, ImageConcept } from '../types';
import { CloseIcon, DownloadIcon, RefreshIcon } from './icons';
import Spinner from './Spinner';

interface ImagePreviewModalProps {
  data: {
    concept: ImageConcept;
    image: GeneratedImage;
  } | null;
  onClose: () => void;
  onRegenerate: (conceptId: number) => void;
}

const sanitizeFileName = (name: string) => {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '') // Remove special characters except spaces and hyphens
    .trim()
    .replace(/[\s-]+/g, '_') // Replace spaces and hyphens with a single underscore
    .substring(0, 50);
};

const ImagePreviewModal: React.FC<ImagePreviewModalProps> = ({ data, onClose, onRegenerate }) => {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    if (data) {
      window.addEventListener('keydown', handleKeyDown);
    }

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [data, onClose]);

  if (!data) {
    return null;
  }

  const { concept, image } = data;

  const handleDownload = () => {
    if (!image?.imageUrl) return;
    const link = document.createElement('a');
    link.href = `data:image/png;base64,${image.imageUrl}`;
    const sectionTitle = sanitizeFileName(concept.source_section_title);
    const imageTitle = sanitizeFileName(concept.title);
    link.download = `${sectionTitle}__${imageTitle}__id${concept.id}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const isReady = image && !image.isLoading && image.imageUrl && image.imageUrl !== 'ERROR';

  return (
    <div
      className="fixed inset-0 bg-gray-900/70 backdrop-blur-sm z-50 flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="image-preview-title"
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col relative"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-4 border-b border-gray-200 flex justify-between items-center">
          <h2 id="image-preview-title" className="text-xl font-bold text-gray-900 truncate pr-10">{concept.title}</h2>
          <button
            onClick={onClose}
            className="p-2 rounded-full text-gray-500 hover:bg-gray-200 hover:text-gray-800 transition-colors"
            aria-label="Close image preview"
          >
            <CloseIcon className="w-6 h-6" />
          </button>
        </div>

        <div className="flex-grow flex items-center justify-center overflow-hidden p-4 bg-gray-100">
          {image.isLoading ? (
            <Spinner />
          ) : isReady ? (
            <img
              src={`data:image/png;base64,${image.imageUrl}`}
              alt={concept.title}
              className="max-w-full max-h-full object-contain rounded-lg shadow-md"
            />
          ) : null}
        </div>

        <div className="p-4 border-t border-gray-200 flex flex-col sm:flex-row items-center justify-between gap-4">
           <p className="text-sm text-gray-500 text-center sm:text-left">
              <span className="font-semibold text-gray-700">Use Case:</span> {concept.use_case}
            </p>
            <div className="flex items-center gap-3">
                <button
                    onClick={() => onRegenerate(concept.id)}
                    disabled={image.isLoading}
                    className="flex items-center justify-center gap-2 bg-gray-200 hover:bg-gray-300 disabled:bg-gray-100 disabled:text-gray-400 disabled:cursor-not-allowed text-gray-800 font-semibold py-2 px-4 rounded-lg transition-colors text-sm"
                >
                    <RefreshIcon className="h-4 w-4" />
                    Regenerate
                </button>
                <button
                    onClick={handleDownload}
                    disabled={!isReady}
                    className="flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-200 disabled:text-gray-500 disabled:cursor-not-allowed text-white font-semibold py-2 px-4 rounded-lg transition-colors text-sm"
                >
                    <DownloadIcon className="h-4 w-4" />
                    Download
                </button>
            </div>
        </div>
      </div>
    </div>
  );
};

export default ImagePreviewModal;
