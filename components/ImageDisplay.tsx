
import React from 'react';
import { GeneratedImage, CourseData, ImageConcept } from '../types';
import Spinner from './Spinner';
import { DownloadIcon, RefreshIcon, ImageIcon, ErrorIcon, ZoomInIcon } from './icons';

interface ImageGridProps {
    courseData: CourseData | null;
    images: GeneratedImage[];
    isLoading: boolean;
    selectedImageIds: Set<number>;
    onToggleSelection: (conceptId: number) => void;
    onRegenerate: (conceptId: number) => void;
    onOpenPreview: (conceptId: number) => void;
}

const sanitizeFileName = (name: string) => {
    return name
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, '') // Remove special characters except spaces and hyphens
        .trim()
        .replace(/[\s-]+/g, '_') // Replace spaces and hyphens with a single underscore
        .substring(0, 50);
};


const ImageGrid: React.FC<ImageGridProps> = ({ courseData, images, isLoading, selectedImageIds, onToggleSelection, onRegenerate, onOpenPreview }) => {

    if (!courseData || courseData.image_set.length === 0) {
        return (
            <div className="bg-white border-2 border-dashed border-gray-300 rounded-xl shadow-sm flex items-center justify-center p-8 text-center w-full min-h-[400px]">
                {isLoading ? (
                    <div className="flex flex-col items-center">
                        <Spinner />
                        <h3 className="text-lg font-bold text-gray-700 mt-4">Analyzing Content...</h3>
                        <p className="text-sm text-gray-500">Planning image concepts for your course.</p>
                    </div>
                ) : (
                    <div>
                        <ImageIcon className="h-16 w-16 mx-auto text-gray-400 mb-4" />
                        <h3 className="text-lg font-bold text-gray-700">Your Realistic Images Will Appear Here</h3>
                        <p className="text-sm text-gray-500">Upload course content to generate a set of professional visuals.</p>
                    </div>
                )}
            </div>
        )
    }

    const completedImages = images.filter(img => !img.isLoading && img.imageUrl).length;
    const totalImages = courseData.image_set.length;
    const progress = (completedImages / totalImages) * 100;
    const isGenerating = images.some(img => img.isLoading);

    return (
        <div className="flex flex-col gap-6">
            <div className="bg-white/50 p-4 rounded-lg border border-gray-200 flex flex-col gap-4">
                <div className="flex justify-between items-center flex-wrap gap-4">
                    <div>
                        <h2 className="text-xl font-bold text-indigo-600">{courseData.course_topic}</h2>
                        <p className="text-sm text-gray-500">
                            {courseData.requested_images} Main + {courseData.extra_images} Backup = {courseData.total_images} Total Images
                        </p>
                    </div>
                    {isGenerating && (
                        <div className="text-right">
                            <span className="text-xs font-bold text-indigo-600 uppercase tracking-wider">Generating: {completedImages} / {totalImages}</span>
                        </div>
                    )}
                </div>

                {isGenerating && (
                    <div className="w-full bg-gray-200 rounded-full h-2.5 overflow-hidden">
                        <div
                            className="bg-indigo-600 h-2.5 rounded-full transition-all duration-500 ease-out"
                            style={{ width: `${progress}%` }}
                        ></div>
                    </div>
                )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 gap-8">
                {courseData.image_set.map(concept => {
                    const imageState = images.find(img => img.conceptId === concept.id);
                    return (
                        <ImageCard
                            key={concept.id}
                            concept={concept}
                            imageState={imageState}
                            isSelected={selectedImageIds.has(concept.id)}
                            onToggleSelect={() => onToggleSelection(concept.id)}
                            onRegenerate={() => onRegenerate(concept.id)}
                            onOpenPreview={() => onOpenPreview(concept.id)}
                        />
                    );
                })}
            </div>
        </div>
    )
}

interface ImageCardProps {
    concept: ImageConcept;
    imageState?: GeneratedImage;
    isSelected: boolean;
    onToggleSelect: () => void;
    onRegenerate: () => void;
    onOpenPreview: () => void;
}

const ImageCard: React.FC<ImageCardProps> = React.memo(({ concept, imageState, isSelected, onToggleSelect, onRegenerate, onOpenPreview }) => {
    const [format, setFormat] = React.useState<'png' | 'jpeg' | 'webp'>('png');
    const isReady = imageState && !imageState.isLoading && imageState.imageUrl && imageState.imageUrl !== 'ERROR';

    const handleDownload = () => {
        if (!isReady || !imageState) return;

        // Create an off-canvas canvas to convert image formats
        const img = new Image();
        img.src = `data:image/png;base64,${imageState.imageUrl}`;
        img.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width = img.width;
            canvas.height = img.height;
            const ctx = canvas.getContext('2d');
            if (ctx) {
                ctx.drawImage(img, 0, 0);
                const dataUrl = canvas.toDataURL(`image/${format}`, 1.0);
                const link = document.createElement('a');
                link.href = dataUrl;
                const sectionTitle = sanitizeFileName(concept.source_section_title);
                const imageTitle = sanitizeFileName(concept.title);
                link.download = `${sectionTitle}__${imageTitle}__id${concept.id}.${format}`;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
            }
        };
    };

    return (
        <div className={`bg-white rounded-xl shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 overflow-hidden flex flex-col border ${isSelected ? 'border-indigo-400 ring-2 ring-indigo-400/20' : 'border-gray-100'}`}>
            {/* Image Section */}
            <div
                className="relative w-full aspect-video bg-gray-100 flex items-center justify-center text-gray-500 border-b border-gray-100 overflow-hidden group"
                onClick={isReady ? onOpenPreview : undefined}
                role={isReady ? 'button' : undefined}
                aria-label={isReady ? 'Preview image' : undefined}
            >
                {/* Select Checkbox */}
                <div
                    className="absolute top-2 left-2 z-20 p-2 cursor-pointer bg-white/90 backdrop-blur-sm rounded-lg hover:bg-white shadow hover:scale-105 transition-all"
                    onClick={(e) => { e.stopPropagation(); onToggleSelect(); }}
                    title={isSelected ? "Deselect image" : "Select image for regeneration"}
                >
                    <input
                        type="checkbox"
                        checked={isSelected}
                        readOnly
                        className="w-6 h-6 text-indigo-600 bg-white border-gray-300 rounded focus:ring-indigo-500 cursor-pointer pointer-events-none block"
                    />
                </div>
                {imageState?.isLoading && (
                    <div className="flex flex-col items-center">
                        <Spinner />
                        <p className="mt-2 text-sm text-indigo-500">Rendering high-quality image...</p>
                    </div>
                )}
                {isReady && imageState && (
                    <>
                        <img
                            src={`data:image/png;base64,${imageState.imageUrl}`}
                            alt={concept.title}
                            className="object-cover w-full h-full transition-transform duration-300 group-hover:scale-105"
                        />
                        <div className="absolute inset-0 bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300 cursor-pointer">
                            <ZoomInIcon className="w-12 h-12 text-white" />
                        </div>
                    </>
                )}
                {imageState?.imageUrl === 'ERROR' && (
                    <div className="flex flex-col items-center text-center p-4 text-red-500">
                        <ErrorIcon className="h-12 w-12" />
                        <p className="mt-2 text-sm font-semibold">Generation Failed</p>
                        {imageState.error && <p className="mt-1 text-xs text-red-500/80 max-w-full break-words">{imageState.error.replace('Gemini API Error: ', '')}</p>}
                    </div>
                )}
            </div>

            {/* Details Section */}
            <div className="p-5 w-full flex flex-col flex-grow">
                <div className="mb-4">
                    <div className="flex justify-between items-start mb-1.5">
                        <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="font-bold text-lg text-gray-900 leading-tight">
                                {concept.title}
                            </h3>
                            {imageState?.isLoading ? (
                                <span className="inline-block bg-blue-50 text-blue-600 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider border border-blue-200">Generating</span>
                            ) : imageState?.imageUrl === 'ERROR' ? (
                                <span className="inline-block bg-red-50 text-red-600 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider border border-red-200">Failed</span>
                            ) : isReady ? (
                                <span className="inline-block bg-green-50 text-green-600 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider border border-green-200">Ready</span>
                            ) : (
                                <span className="inline-block bg-gray-50 text-gray-500 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider border border-gray-200">Pending</span>
                            )}
                        </div>
                        <span className="inline-block bg-indigo-50 text-indigo-500 text-[10px] font-bold px-2 py-0.5 rounded border border-indigo-100 whitespace-nowrap">
                            ID: {concept.id}
                        </span>
                    </div>
                    <p className="text-xs text-gray-400 font-medium tracking-wide">
                        SECTION: <span className="font-bold text-gray-700">{concept.source_section_title}</span>
                    </p>
                </div>

                <div className="space-y-3 text-sm flex-grow">
                    <div>
                        <span className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-0.5">Use Case</span>
                        <p className="text-gray-600 text-sm leading-snug">{concept.use_case}</p>
                    </div>
                    <div>
                        <span className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-0.5">Course Relevance</span>
                        <p className="text-gray-600 text-sm leading-snug">{concept.course_relevance}</p>
                    </div>
                    <div className="bg-gray-50 p-3 rounded-lg border border-gray-100 mt-2">
                        <span className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">Visual Details</span>
                        <p className="text-gray-500 text-xs italic leading-relaxed">"{concept.visual_details}"</p>
                    </div>
                </div>

                <div className="mt-5 pt-4 border-t border-gray-100 shadow-sm">
                    <div className="flex flex-col sm:flex-row items-center gap-3">
                        <button
                            onClick={onRegenerate}
                            disabled={imageState?.isLoading}
                            className="w-full sm:flex-1 flex items-center justify-center gap-2 bg-gray-100 hover:bg-gray-200 disabled:bg-gray-50 disabled:text-gray-400 disabled:cursor-not-allowed text-gray-700 font-semibold py-2 px-3 rounded-xl transition-colors text-sm"
                        >
                            <RefreshIcon className="h-4 w-4" />
                            Regenerate
                        </button>
                        <div className="w-full sm:flex-1 flex items-center gap-2">
                            <select
                                value={format}
                                onChange={(e) => setFormat(e.target.value as 'png' | 'jpeg' | 'webp')}
                                disabled={!isReady}
                                className="bg-gray-50 border border-gray-200 text-gray-700 text-sm rounded-xl focus:ring-indigo-500 focus:border-indigo-500 block w-24 p-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer font-medium"
                            >
                                <option value="png">PNG</option>
                                <option value="jpeg">JPG</option>
                                <option value="webp">WEBP</option>
                            </select>
                            <button
                                onClick={handleDownload}
                                disabled={!isReady}
                                className="flex-1 flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 disabled:cursor-not-allowed text-white font-semibold py-2 px-3 rounded-xl transition-colors text-sm"
                            >
                                <DownloadIcon className="h-4 w-4" />
                                Download
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
});


export default React.memo(ImageGrid);
