/** Shapes of the admin FAQ endpoints (/api/faq/admin, /api/faq, /api/faq/categories). */

export interface AdminFaq {
  id: number;
  faqCategoryId: number;
  question: string;
  answer: string;
  displayOrder: number;
  viewCount: number;
  isPublished: boolean;
}

export interface AdminFaqCategory {
  id: number;
  name: string;
  displayOrder: number;
  faqs: AdminFaq[];
}

export interface SaveFaq {
  faqCategoryId: number;
  question: string;
  answer: string;
  displayOrder: number;
  isPublished: boolean;
}

export interface SaveFaqCategory {
  name: string;
  displayOrder: number;
}
