export type Blog = {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  featuredImage: string;
  imageAlt: string;
  category: string;
  tags: string[];
  author: string;
  status: string;
  publishAt: string;
  updatedAt?: string;
  seo?: Record<string, string>;
};
export type Category = { id: string; name: string; slug: string };
export const createEmptyBlog = (): Blog => ({
  id: "",
  title: "",
  slug: "",
  excerpt: "",
  content: "",
  featuredImage: "",
  imageAlt: "",
  category: "",
  tags: [],
  author: "",
  status: "draft",
  publishAt: "",
  seo: { title: "", description: "", keywords: "" },
});
