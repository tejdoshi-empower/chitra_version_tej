
import React, { useState, useRef } from 'react';
import { UploadIcon, ImageIcon, DocumentIcon, ZipIcon, DownloadIcon } from './icons';

interface UploaderProps {
    onGenerate: (data: { files: File[]; topic: string }) => void;
    isGenerating: boolean;
    aspectRatio: '16:9' | '9:16';
    onAspectRatioChange: (ratio: '16:9' | '9:16') => void;
    imageCount: number | string;
    onImageCountChange: (count: number | string) => void;
    onDownloadImages: () => void;
    onDownloadXAPIPackage: () => void;
    isDownloadReady: boolean;
}

const Uploader: React.FC<UploaderProps> = ({
    onGenerate,
    isGenerating,
    aspectRatio,
    onAspectRatioChange,
    imageCount,
    onImageCountChange,
    onDownloadImages,
    onDownloadXAPIPackage,
    isDownloadReady
}) => {
    const [files, setFiles] = useState<File[]>([]);
    const [topic, setTopic] = useState('');
    const [error, setError] = useState('');

    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleContentFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        const selectedFiles = event.target.files;
        const supportedExtensions = ['.txt', '.md', '.json', '.js', '.ts', '.py', '.html', '.css', '.xml', '.pdf', '.docx', '.pptx'];

        if (selectedFiles) {
            const validFiles: File[] = [];
            let ignoredCount = 0;

            Array.from(selectedFiles).forEach((file: File) => {
                const extension = '.' + file.name.split('.').pop()?.toLowerCase();
                if (supportedExtensions.includes(extension)) {
                    validFiles.push(file);
                } else {
                    ignoredCount++;
                }
            });

            setFiles(validFiles);
            if (ignoredCount > 0) {
                setError(`Ignored ${ignoredCount} unsupported file(s). Please use: ${supportedExtensions.join(', ')}`);
            } else {
                setError('');
            }
        }
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (files.length === 0 && !topic.trim()) {
            setError("Please provide course content files or enter a topic.");
            return;
        }

        setError('');
        onGenerate({ files, topic });
    };

    const triggerFileInput = () => fileInputRef.current?.click();

    const fileInputAccept = ".txt,.md,.json,.js,.ts,.py,.html,.css,.xml,.pdf,.docx,.pptx";
    const numericImageCount = parseInt(String(imageCount)) || 0;
    const extraImages = Math.ceil(numericImageCount * 0.5);
    const totalImages = numericImageCount + extraImages;

    return (
        <form className="bg-white p-6 rounded-xl shadow-lg border border-gray-200 flex flex-col gap-6" onSubmit={handleSubmit}>
            <div className="border-b border-gray-200 pb-6">
                <label className="block text-xl font-bold text-gray-900 mb-2">
                    1. Course Context
                </label>
                <p className="text-gray-500 mb-4 text-sm">Upload context files or describe the course topic directly.</p>

                <div className="mb-4">
                    <label htmlFor="topic" className="block text-sm font-medium text-gray-700 mb-1">
                        Topic or Course Description
                    </label>
                    <textarea
                        id="topic"
                        rows={3}
                        className="w-full bg-gray-100 border border-gray-300 rounded-md py-2 px-3 text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-colors resize-none"
                        placeholder="e.g. 'Fire Safety in the Office' or paste a summary here..."
                        value={topic}
                        onChange={(e) => setTopic(e.target.value)}
                        disabled={isGenerating}
                    />
                </div>

                <div className="flex gap-2">
                    <button type="button" onClick={triggerFileInput} disabled={isGenerating} className="w-full flex items-center justify-center gap-2 border border-gray-300 hover:border-indigo-500 text-gray-700 font-bold py-3 px-4 rounded-lg transition-colors cursor-pointer bg-white hover:bg-gray-50">
                        <UploadIcon className="h-5 w-5" />
                        Attach Document
                    </button>
                </div>
                <input type="file" ref={fileInputRef} className="sr-only" onChange={handleContentFileChange} multiple disabled={isGenerating} accept={fileInputAccept} />

                {files.length > 0 && (
                    <div className="mt-4 max-h-24 overflow-y-auto bg-gray-100 p-2 rounded-md border border-gray-200">
                        <ul className="text-sm text-gray-600 space-y-1">
                            {files.map((file, index) => (
                                <li key={index} className="flex items-center gap-2 truncate">
                                    <DocumentIcon className="h-4 w-4 flex-shrink-0" />
                                    <span className="truncate">{file.webkitRelativePath || file.name}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}
            </div>

            <div>
                <label className="block text-xl font-bold text-gray-900 mb-3">
                    2. Generation Settings
                </label>

                <div className="flex flex-col gap-4">
                    <div>
                        <div className="flex justify-between items-center mb-1">
                            <p className="text-gray-500 text-sm">Number of Main Images</p>
                            <span className="text-xs text-indigo-600 font-semibold">Total: {totalImages} (incl. backup)</span>
                        </div>
                        <input
                            type="number"
                            max={20}
                            value={imageCount}
                            onChange={(e) => onImageCountChange(e.target.value)}
                            onBlur={(e) => {
                                const num = parseInt(e.target.value, 10);
                                if (isNaN(num) || num < 1) {
                                    onImageCountChange(1);
                                } else if (num > 20) {
                                    onImageCountChange(20);
                                }
                            }}
                            className="w-full bg-gray-100 border border-gray-300 rounded-md py-2 px-3 text-gray-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-colors"
                        />
                        <p className="text-xs text-gray-500 mt-1">We automatically generate +50% extra images for variety.</p>
                    </div>

                    <div>
                        <p className="text-gray-500 text-sm mb-2">Orientation</p>
                        <div className="flex gap-2 rounded-lg bg-gray-200 p-1">
                            <button
                                type="button"
                                onClick={() => onAspectRatioChange('16:9')}
                                className={`w-full py-2 rounded-md text-sm font-semibold transition-colors ${aspectRatio === '16:9' ? 'bg-indigo-600 text-white shadow' : 'bg-transparent text-gray-600 hover:bg-gray-300'}`}
                            >
                                Landscape (16:9)
                            </button>
                            <button
                                type="button"
                                onClick={() => onAspectRatioChange('9:16')}
                                className={`w-full py-2 rounded-md text-sm font-semibold transition-colors ${aspectRatio === '9:16' ? 'bg-indigo-600 text-white shadow' : 'bg-transparent text-gray-600 hover:bg-gray-300'}`}
                            >
                                Portrait (9:16)
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {error && <p className="text-red-600 text-sm bg-red-100 p-3 rounded-md border border-red-200">{error}</p>}

            <div className="flex flex-col gap-3 mt-4">
                <button
                    type="submit"
                    disabled={isGenerating || (files.length === 0 && !topic.trim())}
                    className="flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-200 disabled:text-gray-500 disabled:cursor-not-allowed text-white font-bold py-3 px-6 rounded-lg transition-all duration-300 transform hover:scale-105 text-lg"
                >
                    <ImageIcon className="h-6 w-6" />
                    {isGenerating ? 'Generating...' : `Generate ${totalImages} Images`}
                </button>
                <div className="grid grid-cols-2 gap-3">
                    <button
                        type="button"
                        onClick={onDownloadImages}
                        disabled={!isDownloadReady || isGenerating}
                        className="flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-200 disabled:text-gray-500 disabled:cursor-not-allowed text-white font-bold py-3 px-4 rounded-lg transition-all duration-300 text-sm md:text-base"
                    >
                        <DownloadIcon className="h-5 w-5" />
                        Download All Images
                    </button>
                    <button
                        type="button"
                        onClick={onDownloadXAPIPackage}
                        disabled={!isDownloadReady || isGenerating}
                        className="flex items-center justify-center gap-2 bg-green-600 hover:bg-green-700 disabled:bg-green-200 disabled:text-gray-500 disabled:cursor-not-allowed text-white font-bold py-3 px-4 rounded-lg transition-all duration-300 text-sm md:text-base"
                    >
                        <ZipIcon className="h-5 w-5" />
                        Download xAPI Package
                    </button>
                </div>
            </div>
        </form>
    );
};

export default React.memo(Uploader);