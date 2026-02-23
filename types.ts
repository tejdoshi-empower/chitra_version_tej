
export interface ImageConcept {
  id: number;
  title: string;
  source_section_title: string;
  use_case: string;
  course_relevance: string;
  visual_details: string;
  prompt_used: string;
}

export interface CourseData {
  course_topic: string;
  requested_images: number;
  extra_images: number;
  total_images: number;
  image_set: ImageConcept[];
}

export interface GeneratedImage {
  conceptId: number;
  imageUrl: string;
  promptUsed: string;
  isLoading: boolean;
  error?: string;
}
