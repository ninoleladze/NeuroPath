/** Shapes of the admin support endpoints (/api/support-tickets, /api/feedback). */
import { TicketPriority, TicketStatus } from '../help/help.models';

export type { TicketPriority, TicketStatus };

export interface AdminTicket {
  id: number;
  userId: string;
  userName: string;
  subject: string;
  description: string;
  priority: TicketPriority;
  status: TicketStatus;
  assignedToUserId: string | null;
  assignedToUserName: string | null;
  resolution: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

export interface TicketCounts {
  open: number;
  inProgress: number;
  resolved: number;
  closed: number;
}

export interface AdminFeedback {
  id: number;
  userId: string;
  userName: string;
  subject: string;
  message: string;
  rating: number | null;
  category: string;
  isReviewed: boolean;
  adminResponse: string | null;
  createdAt: string;
}

export interface FeedbackCounts {
  total: number;
  unreviewed: number;
}
