export type SiteImage = {
  id: string;
  page: string;
  src: string;
  alt: string;
  url: string;
  videoUrl?: string;
};
export type ClientPartner = {
  id: string;
  name: string;
  image: string;
  alt: string;
  active: boolean;
  priority: number;
  publishAt: string;
  unpublishAt: string;
  createdAt?: string;
  updatedAt?: string;
};
