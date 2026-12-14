export type Source = {
  title: string;
  url: string;
};

export type ImageAttachment = {
  data: string;
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif';
  preview: string;
  name: string;
  size: number;
};

export type Message = {
  id: string;
  role: 'user' | 'model';
  text: string;
  createdAt: number;
  imageUrl?: string;
  imageName?: string;
  imageMimeType?: ImageAttachment['mimeType'];
  imageData?: string;
  sources?: Source[];
  queries?: string[];
  searched?: boolean;
  model?: string;
  isError?: boolean;
};

export type Chat = {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: Message[];
};

export type ModelOption = {
  id: string;
  label: string;
  description: string;
};

export type HealthResponse = {
  ok: boolean;
  configured: boolean;
  defaultModel: string;
  models: ModelOption[];
  features?: {
    streaming?: boolean;
    searchGrounding?: boolean;
    imageUpload?: boolean;
  };
};

export type StreamEvent =
  | { type: 'meta'; model: string; search: boolean }
  | { type: 'search_queries'; queries: string[] }
  | { type: 'delta'; text: string }
  | { type: 'sources'; sources: Source[] }
  | {
      type: 'done';
      text: string;
      sources: Source[];
      queries: string[];
      searched: boolean;
      model: string;
    }
  | { type: 'error'; status?: number; error: string };

export type AuthUser = {
  id: string;
  email: string;
};
