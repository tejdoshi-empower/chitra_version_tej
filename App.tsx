
import React, { useState, useCallback, useEffect } from 'react';
import { CourseData, GeneratedImage, ImageConcept } from './types';
import { generateImage } from './services/geminiService';
import Uploader from './components/ImageUploader';
import ImageGrid from './components/ImageDisplay';
import { ImageIcon } from './components/icons';
import { GoogleGenAI, Type } from '@google/genai';
import * as mammoth from 'mammoth';
import * as pdfjsLib from 'pdfjs-dist';
import * as JSZip from 'jszip';
import ImagePreviewModal from './components/ImagePreviewModal';
import { RefreshIcon } from './components/icons';

// Setup for pdf.js worker
pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdn.jsdelivr.net/npm/pdfjs-dist@4.4.168/build/pdf.worker.min.mjs`;

// Robust JSZip constructor retrieval helper
const getJSZip = () => {
  // Check the global window object first (typical for UMD CDN loads)
  if (typeof (window as any).JSZip === 'function') return (window as any).JSZip;
  // Check the direct import
  if (typeof JSZip === 'function') return JSZip;
  // Check the default export from the namespace import
  if ((JSZip as any).default && typeof (JSZip as any).default === 'function') return (JSZip as any).default;
  throw new Error("JSZip library could not be initialized as a constructor.");
};

const sanitizeFileName = (name: string) => {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/[\s-]+/g, '_')
    .substring(0, 50);
};

const readFileContent = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = async (event) => {
      try {
        const arrayBuffer = event.target?.result as ArrayBuffer;
        if (!arrayBuffer) {
          resolve('');
          return;
        }
        const extension = file.name.split('.').pop()?.toLowerCase() || '';

        if (extension === 'docx') {
          let result;
          let extractRawTextFn: any;

          // @ts-ignore
          if (mammoth.default && typeof mammoth.default.extractRawText === 'function') {
            // @ts-ignore
            extractRawTextFn = mammoth.default.extractRawText;
          } else if (typeof mammoth.extractRawText === 'function') {
            extractRawTextFn = mammoth.extractRawText;
          } else if ((window as any).mammoth && typeof (window as any).mammoth.extractRawText === 'function') {
            extractRawTextFn = (window as any).mammoth.extractRawText;
          }

          if (extractRawTextFn) {
            result = await extractRawTextFn({ arrayBuffer });
            resolve(result.value);
          } else {
            throw new Error("mammoth.js content extraction failed.");
          }
        } else if (extension === 'pptx') {
          const JSZipConstructor = getJSZip();
          const zip = await JSZipConstructor.loadAsync(arrayBuffer);
          const slideFiles = Object.keys(zip.files).filter(name => name.startsWith('ppt/slides/slide') && name.endsWith('.xml'));
          let fullText = '';
          for (const fileName of slideFiles) {
            const slideXml = await zip.file(fileName)!.async('string');
            const textNodes = slideXml.match(/<a:t>(.*?)<\/a:t>/g) || [];
            fullText += textNodes.map(node => node.replace(/<\/?[^>]+(>|$)/g, "")).join(' ') + '\n';
          }
          resolve(fullText);
        } else if (extension === 'pdf') {
          const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) }).promise;
          let fullText = '';
          for (let i = 1; i <= pdf.numPages; i++) {
            const page = await pdf.getPage(i);
            const textContent = await page.getTextContent();
            fullText += textContent.items.map(item => 'str' in item ? item.str : '').join(' ') + '\n';
          }
          resolve(fullText);
        } else if (file.type.startsWith('text/')) {
          const textDecoder = new TextDecoder('utf-8');
          resolve(textDecoder.decode(arrayBuffer));
        } else {
          resolve('');
        }
      } catch (error) {
        reject(error);
      }
    };
    reader.onerror = () => reject(new Error(`Failed to read file: ${file.name}`));
    reader.readAsArrayBuffer(file);
  });
};

const App: React.FC = () => {
  const [images, setImages] = useState<GeneratedImage[]>([]);
  const [courseData, setCourseData] = useState<CourseData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '9:16'>('16:9');
  const [imageCount, setImageCount] = useState<number | string>(4);
  const [lastContext, setLastContext] = useState<{ files: File[]; topic: string; courseData: CourseData; aspectRatio: '16:9' | '9:16'; contextText: string; seed: number; } | null>(null);
  const [previewImage, setPreviewImage] = useState<{ concept: ImageConcept; image: GeneratedImage } | null>(null);
  const [selectedImageIds, setSelectedImageIds] = useState<Set<number>>(new Set());

  const STRICT_STYLE_SUFFIX = " Professional high-end DSLR photography. Absolute photorealism, cinematic lighting, and 8k resolution. Physically grounded environment: everything in the scene must follow the laws of physics. No impossible objects, no surrealism, no objects popping out of surfaces, no floating items, and no distorted anatomy. The scene must be logically consistent and appear 100% real. ABSOLUTE CRITICAL RULE ON TEXT: Any text in the scene (on screens, signs, posters, or papers) MUST resemble English letterforms but be rendered as COMPLETELY UNREADABLE through HEAVY, REALISTIC BLURRING. The text must be blurred out enough so that not a single word or letter is legible. No hallucinations of garbage text, coherent words, or gibberish; use authentic photographic depth-of-field blur.";



  const analyzeContentAndPlanImages = async (contextText: string, requestedCount: number): Promise<CourseData> => {
    const ai = new GoogleGenAI({
      // @ts-ignore
      apiKey: import.meta.env.VITE_GEMINI_API_KEY || ''
    });
    const extraImages = Math.ceil(requestedCount * 0.5);
    const totalImages = requestedCount + extraImages;

    const structureSchema = {
      type: Type.OBJECT,
      properties: {
        course_topic: { type: Type.STRING },
        requested_images: { type: Type.INTEGER },
        extra_images: { type: Type.INTEGER },
        total_images: { type: Type.INTEGER },
        image_set: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.INTEGER },
              title: { type: Type.STRING },
              source_section_title: { type: Type.STRING },
              use_case: { type: Type.STRING },
              course_relevance: { type: Type.STRING },
              visual_details: { type: Type.STRING },
              prompt_used: { type: Type.STRING },
            },
            required: ["id", "title", "source_section_title", "use_case", "course_relevance", "visual_details", "prompt_used"]
          }
        }
      },
      required: ["course_topic", "requested_images", "extra_images", "total_images", "image_set"]
    };

    const systemInstruction = `You are an expert AI Art Director for high-end instructional materials. Your task is to plan physically grounded, photorealistic images. IMPORTANT: Do not restrict the scenes to a corporate or office workspace. The images should feature widely diverse environments (e.g., outdoors, industrial, residential, abstract, nature, retail, etc.) depending entirely on the specific context of each concept. All image concepts must be realistic, logical, and avoid any impossible or surreal elements. Ensure prompts explicitly describe scenes where any text is heavily blurred and unreadable.`;

    const prompt = `Analyze content and generate ${totalImages} concepts:\n"""\n${contextText}\n"""`;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3-pro-preview',
        contents: prompt,
        config: {
          systemInstruction: systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: structureSchema,
        }
      });

      if (!response.text) throw new Error("Empty response from content analysis.");
      return JSON.parse(response.text);
    } catch (error: any) {
      const msg = String(error.message).toLowerCase();
      if (msg.includes('quota') || msg.includes('resource_exhausted') || msg.includes('quota_exceeded')) {
        throw new Error('QUOTA_EXCEEDED: You exceeded your current quota. Please check your plan and billing details.');
      }
      if (msg.includes('permission') || msg.includes('not found') || msg.includes('unauthorized') || msg.includes('key')) {
        throw new Error('PERMISSION_DENIED: The API key is invalid or lacks permission. Please select a valid key from a paid GCP project.');
      }
      throw error;
    }
  };

  const handleGenerate = useCallback(async ({ files, topic }: { files: File[], topic: string }) => {
    setIsLoading(true);
    setError(null);
    setImages([]);
    setCourseData(null);
    setSelectedImageIds(new Set());

    try {
      const fileReadPromises = files.map(readFileContent);
      const fileContents = await Promise.all(fileReadPromises);
      let contextText = fileContents.filter(content => content).join('\n\n---\n\n');

      if (topic.trim()) {
        contextText = `USER TOPIC:\n${topic}\n\n---\n\nFILE CONTENT:\n${contextText}`;
      }

      if (!contextText.trim()) throw new Error("Please provide course content.");

      const numericImageCount = Math.max(1, parseInt(String(imageCount), 10) || 1);
      const sessionSeed = Math.floor(Math.random() * 1000000);

      const generatedCourseData = await analyzeContentAndPlanImages(contextText, numericImageCount);
      setCourseData(generatedCourseData);
      setLastContext({ files, topic, courseData: generatedCourseData, aspectRatio, contextText, seed: sessionSeed });

      const initialImages = generatedCourseData.image_set.map(concept => ({
        conceptId: concept.id,
        imageUrl: '',
        promptUsed: '',
        isLoading: true,
      }));
      setImages(initialImages);

      // Generate images in parallel (bounded concurrency to avoid rate limits)
      const MAX_CONCURRENT_IMAGES = 4;
      const runOne = async (concept: ImageConcept) => {
        try {
          const finalPrompt = `Generate a safe-for-work, physically grounded, photorealistic image: ${concept.prompt_used}. ${STRICT_STYLE_SUFFIX}`;
          const result = await generateImage(finalPrompt, aspectRatio, contextText, sessionSeed);
          setImages(prev => prev.map(img => img.conceptId === concept.id ? { ...img, imageUrl: result.base64, promptUsed: result.prompt, isLoading: false } : img));
        } catch (imageError: any) {
          const errMsg = imageError.message || '';
          if (errMsg.includes('QUOTA_EXCEEDED') || errMsg.includes('PERMISSION_DENIED')) throw imageError;
          setImages(prev => prev.map(img => img.conceptId === concept.id ? { ...img, isLoading: false, imageUrl: 'ERROR', error: errMsg } : img));
        }
      };
      const queue = [...generatedCourseData.image_set];
      const workers = Array(Math.min(MAX_CONCURRENT_IMAGES, queue.length)).fill(null).map(async () => {
        while (queue.length > 0) {
          const concept = queue.shift();
          if (concept) await runOne(concept);
        }
      });
      await Promise.all(workers);

    } catch (err: any) {
      const errMsg = err.message || '';
      setError(errMsg);
      setImages([]);
    } finally {
      setIsLoading(false);
    }
  }, [aspectRatio, imageCount, STRICT_STYLE_SUFFIX]);

  const handleRegenerate = useCallback(async (conceptId: number) => {
    if (!lastContext) return;
    const { courseData, aspectRatio: savedAspectRatio, contextText, seed } = lastContext;
    const conceptToRegen = courseData.image_set.find(c => c.id === conceptId);
    if (!conceptToRegen) return;

    setImages(prev => prev.map(img => img.conceptId === conceptId ? { ...img, isLoading: true, error: undefined } : img));
    try {
      const finalPrompt = `Generate a safe-for-work, physically grounded, photorealistic image: ${conceptToRegen.prompt_used}. ${STRICT_STYLE_SUFFIX}`;
      const result = await generateImage(finalPrompt, savedAspectRatio, contextText, seed);
      setImages(prev => prev.map(img => img.conceptId === conceptId ? { ...img, imageUrl: result.base64, promptUsed: result.prompt, isLoading: false } : img));
    } catch (err: any) {
      const errMsg = err.message || '';
      setError(errMsg);
      setImages(prev => prev.map(img => img.conceptId === conceptId ? { ...img, isLoading: false, imageUrl: 'ERROR', error: errMsg.replace(/QUOTA_EXCEEDED: |PERMISSION_DENIED: /, '') } : img));
    }
  }, [lastContext, STRICT_STYLE_SUFFIX]);

  const handleRegenerateSelected = useCallback(async () => {
    if (!lastContext || selectedImageIds.size === 0) return;
    const { courseData, aspectRatio: savedAspectRatio, contextText, seed } = lastContext;

    // Filter concepts that are actually selected
    const conceptsToRegen = courseData.image_set.filter(c => selectedImageIds.has(c.id));
    if (conceptsToRegen.length === 0) return;

    // Mark them all as loading
    setImages(prev => prev.map(img => selectedImageIds.has(img.conceptId) ? { ...img, isLoading: true, error: undefined } : img));

    // Deselect them after clicking regenerate
    setSelectedImageIds(new Set());

    // Generate them in parallel (using the same queue logic as initial generation, but strictly for the selected ones)
    const MAX_CONCURRENT_IMAGES = 4;
    const runOne = async (concept: ImageConcept) => {
      try {
        const finalPrompt = `Generate a safe-for-work, physically grounded, photorealistic image: ${concept.prompt_used}. ${STRICT_STYLE_SUFFIX}`;
        const result = await generateImage(finalPrompt, savedAspectRatio, contextText, seed);
        setImages(prev => prev.map(img => img.conceptId === concept.id ? { ...img, imageUrl: result.base64, promptUsed: result.prompt, isLoading: false } : img));
      } catch (imageError: any) {
        const errMsg = imageError.message || '';
        if (errMsg.includes('QUOTA_EXCEEDED') || errMsg.includes('PERMISSION_DENIED')) {
          setError(errMsg);
          setImages(prev => prev.map(img => img.conceptId === concept.id ? { ...img, isLoading: false, imageUrl: 'ERROR', error: errMsg.replace(/QUOTA_EXCEEDED: |PERMISSION_DENIED: /, '') } : img));
        } else {
          setImages(prev => prev.map(img => img.conceptId === concept.id ? { ...img, isLoading: false, imageUrl: 'ERROR', error: errMsg.replace(/QUOTA_EXCEEDED: |PERMISSION_DENIED: /, '') } : img));
        }
      }
    };

    const queue = [...conceptsToRegen];
    const workers = Array(Math.min(MAX_CONCURRENT_IMAGES, queue.length)).fill(null).map(async () => {
      while (queue.length > 0) {
        const concept = queue.shift();
        if (concept) await runOne(concept);
      }
    });

    try {
      await Promise.all(workers);
    } catch (err: any) {
      setError(err.message || 'Batch generation failed.');
    }

  }, [lastContext, selectedImageIds, STRICT_STYLE_SUFFIX]);

  const toggleImageSelection = useCallback((conceptId: number) => {
    setSelectedImageIds(prev => {
      const newSet = new Set(prev);
      if (newSet.has(conceptId)) newSet.delete(conceptId);
      else newSet.add(conceptId);
      return newSet;
    });
  }, []);

  const handleOpenPreview = useCallback((conceptId: number) => {
    if (!courseData) return;
    const concept = courseData.image_set.find(c => c.id === conceptId);
    const image = images.find(img => img.conceptId === conceptId);
    if (concept && image) setPreviewImage({ concept, image });
  }, [courseData, images]);

  const handleDownloadImages = useCallback(async () => {
    if (!courseData) return;
    const JSZipConstructor = getJSZip();
    const zip = new JSZipConstructor();
    for (const image of images) {
      const concept = courseData.image_set.find(c => c.id === image.conceptId);
      if (concept && image.imageUrl) {
        zip.file(`${sanitizeFileName(concept.title)}.png`, image.imageUrl, { base64: true });
      }
    }
    const content = await zip.generateAsync({ type: 'blob' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(content);
    link.download = `${sanitizeFileName(courseData.course_topic)}_images.zip`;
    link.click();
    URL.revokeObjectURL(link.href);
  }, [courseData, images]);

  const handleDownloadXAPIPackage = useCallback(async () => {
    if (!courseData) return;
    const JSZipConstructor = getJSZip();
    const zip = new JSZipConstructor();
    zip.file('course.json', JSON.stringify(courseData, null, 2));
    const imgFolder = zip.folder('assets/images');
    if (imgFolder) {
      for (const image of images) {
        const concept = courseData.image_set.find(c => c.id === image.conceptId);
        if (concept && image.imageUrl) {
          imgFolder.file(`${sanitizeFileName(concept.title)}.png`, image.imageUrl, { base64: true });
        }
      }
    }
    const content = await zip.generateAsync({ type: 'blob' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(content);
    link.download = `${sanitizeFileName(courseData.course_topic)}_xAPI.zip`;
    link.click();
    URL.revokeObjectURL(link.href);
  }, [courseData, images]);

  const isDownloadReady = !isLoading && !!courseData && images.length > 0 && images.every(img => !img.isLoading && img.imageUrl !== 'ERROR');

  return (
    <div className="min-h-screen bg-gray-50 text-gray-800 font-sans">
      <main className="container mx-auto p-4 sm:p-8">
        <div className="text-center py-4">
          <h1 className="text-5xl font-extrabold text-[#1E40AF] flex items-center justify-center gap-3">
            <ImageIcon className="h-10 w-10 text-indigo-600" />
            CHITRA
          </h1>
          <span className="text-md text-gray-500 block mt-1">AI Course Image Generator</span>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start mt-8">
          <div className="lg:col-span-4">
            <Uploader
              onGenerate={handleGenerate}
              isGenerating={isLoading}
              aspectRatio={aspectRatio}
              onAspectRatioChange={setAspectRatio}
              imageCount={imageCount}
              onImageCountChange={setImageCount}
              onDownloadImages={handleDownloadImages}
              onDownloadXAPIPackage={handleDownloadXAPIPackage}
              isDownloadReady={isDownloadReady}
            />
          </div>
          <div className="lg:col-span-8">
            {selectedImageIds.size > 0 && (
              <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-4 mb-6 flex justify-between items-center shadow-sm">
                <p className="text-indigo-800 font-semibold">
                  <span className="bg-indigo-600 text-white rounded-full w-6 h-6 inline-flex items-center justify-center text-xs mr-2">{selectedImageIds.size}</span>
                  Images Selected
                </p>
                <button
                  onClick={handleRegenerateSelected}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg font-semibold shadow-sm transition flex items-center gap-2 text-sm"
                >
                  <RefreshIcon className="h-4 w-4" />
                  Regenerate Selected
                </button>
              </div>
            )}
            <ImageGrid
              courseData={courseData}
              images={images}
              isLoading={isLoading}
              selectedImageIds={selectedImageIds}
              onToggleSelection={toggleImageSelection}
              onRegenerate={handleRegenerate}
              onOpenPreview={handleOpenPreview}
            />
          </div>
        </div>
        {error && (
          <div className="fixed bottom-5 right-5 bg-red-500 text-white py-3 px-5 rounded-lg shadow-lg cursor-pointer z-50" onClick={() => setError(null)}>
            <p className="font-semibold text-sm">{error}</p>
          </div>
        )}
      </main>
      <ImagePreviewModal data={previewImage} onClose={() => setPreviewImage(null)} onRegenerate={handleRegenerate} />
    </div>
  );
};

export default App;
