/** Shapes of the FAQ, support-ticket and feedback endpoints used by the Help page. */

export interface Faq {
  id: number;
  question: string;
  answer: string;
  displayOrder: number;
  viewCount: number;
}

export interface FaqCategory {
  id: number;
  name: string;
  displayOrder: number;
  faqs: Faq[];
}

export type TicketPriority = 'Low' | 'Medium' | 'High' | 'Critical';
export type TicketStatus = 'Open' | 'InProgress' | 'Resolved' | 'Closed';

export interface SupportTicket {
  id: number;
  subject: string;
  description: string;
  priority: TicketPriority;
  status: TicketStatus;
  resolution: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

export interface CreateSupportTicket {
  subject: string;
  description: string;
  priority: TicketPriority;
}

export interface CreateFeedback {
  subject: string;
  message: string;
  rating: number | null;
  category: string;
}

/** A user's own feedback, as returned by `GET /api/feedback/mine`. */
export interface Feedback {
  id: number;
  subject: string;
  message: string;
  rating: number | null;
  category: string;
  isReviewed: boolean;
  adminResponse: string | null;
  createdAt: string;
  reviewedAt: string | null;
}
