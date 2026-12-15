import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import {
  CourseProgress,
  CreateMoodLog,
  DailySession,
  ExerciseLogRequest,
  ExerciseLogResult,
  MoodLog,
  QuizResult,
  QuizStart,
  QuizSubmit,
  UserProfile,
} from './models';

/** Builds API URLs and wraps the write operations (reads use httpResource in components). */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  readonly baseUrl = environment.apiUrl.replace(/\/$/, '');

  url(path: string, query?: Record<string, string | number | boolean>): string {
    const params = query ? `?${new HttpParams({ fromObject: query }).toString()}` : '';
    return `${this.baseUrl}${path}${params}`;
  }

  /** Absolute URL for files served by the API (e.g. /uploads/avatars/x.png). */
  asset(path: string | null | undefined): string | null {
    if (!path) return null;
    return /^https?:\/\//.test(path) ? path : `${this.baseUrl}${path}`;
  }

  post<T>(path: string, body: unknown = {}): Promise<T> {
    return firstValueFrom(this.http.post<T>(this.url(path), body));
  }

  put<T>(path: string, body: unknown): Promise<T> {
    return firstValueFrom(this.http.put<T>(this.url(path), body));
  }

  delete<T>(path: string): Promise<T> {
    return firstValueFrom(this.http.delete<T>(this.url(path)));
  }

  get<T>(path: string, query?: Record<string, string | number | boolean>): Promise<T> {
    return firstValueFrom(this.http.get<T>(this.url(path, query)));
  }

  // ---- Training ----
  /** Returns today's open training session, starting a new one when needed. */
  async openSession(): Promise<DailySession> {
    const recent = await this.get<DailySession[]>('/api/sessions', { page: 1, pageSize: 10 });
    const open = recent.find((s) => s.status === 'InProgress');
    if (open) return open;
    return this.post<DailySession>('/api/sessions', { sessionDate: new Date().toISOString() });
  }

  async logExercise(log: ExerciseLogRequest): Promise<ExerciseLogResult> {
    const session = await this.openSession();
    return this.post<ExerciseLogResult>(`/api/sessions/${session.id}/exercises`, log);
  }

  // ---- Courses ----
  enroll(courseId: number) {
    return this.post<CourseProgress>(`/api/courses/${courseId}/enroll`);
  }

  completeLesson(courseId: number, lessonId: number) {
    return this.post<CourseProgress>(`/api/courses/${courseId}/lessons/${lessonId}/complete`);
  }

  // ---- Quizzes ----
  startQuiz(quizId: number) {
    return this.post<QuizStart>(`/api/quizzes/${quizId}/start`);
  }

  submitQuiz(submission: QuizSubmit) {
    return this.post<QuizResult>('/api/quizzes/submit', submission);
  }

  // ---- Mood journal ----
  logMood(entry: CreateMoodLog) {
    return this.post<MoodLog>('/api/mood-logs', entry);
  }

  deleteMoodLog(id: number) {
    return this.delete<void>(`/api/mood-logs/${id}`);
  }

  // ---- Profile ----
  updateProfile(profile: UserProfile) {
    return this.put<void>('/api/users/me/profile', profile);
  }

  changePassword(currentPassword: string, newPassword: string) {
    return this.post<void>('/api/auth/change-password', { currentPassword, newPassword });
  }

  /** Password may be empty for accounts created with Google or Facebook. */
  deleteAccount(password: string) {
    return firstValueFrom(this.http.delete<void>(this.url('/api/users/me'), { body: { password } }));
  }
}
