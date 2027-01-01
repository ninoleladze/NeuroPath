import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';
import { adminGuard, authGuard, guestGuard } from './core/guards';
import { Shell } from './layout/shell';

export const routes: Routes = [
  {
    path: '',
    component: Shell,
    children: [
      { path: '', title: 'NeuroPath — Train your brain', loadComponent: () => import('./features/landing/landing').then((m) => m.Landing) },

      // Auth (paths under /auth match the links the API puts in e-mails)
      { path: 'login', title: 'Log in · NeuroPath', canActivate: [guestGuard], loadComponent: () => import('./features/auth/login').then((m) => m.Login) },
      { path: 'register', title: 'Sign up · NeuroPath', canActivate: [guestGuard], loadComponent: () => import('./features/auth/register').then((m) => m.Register) },
      { path: 'forgot-password', title: 'Forgot password · NeuroPath', loadComponent: () => import('./features/auth/forgot-password').then((m) => m.ForgotPassword) },
      { path: 'auth/verify-email', title: 'Verify e-mail · NeuroPath', loadComponent: () => import('./features/auth/verify-email').then((m) => m.VerifyEmail) },
      { path: 'auth/reset-password', title: 'Reset password · NeuroPath', loadComponent: () => import('./features/auth/reset-password').then((m) => m.ResetPassword) },

      // Public catalogue
      { path: 'brain-areas', title: 'Brain areas · NeuroPath', loadComponent: () => import('./features/brain-areas/brain-area-list').then((m) => m.BrainAreaList) },
      { path: 'brain-areas/:id', title: 'Brain area · NeuroPath', loadComponent: () => import('./features/brain-areas/brain-area-detail').then((m) => m.BrainAreaDetailPage) },
      { path: 'games', title: 'Brain games · NeuroPath', loadComponent: () => import('./features/games/games-page').then((m) => m.GamesPage) },
      // The exercise list was merged into the games hub; old links (including ?area=) keep working.
      { path: 'exercises', pathMatch: 'full', redirectTo: ({ queryParams }) => inject(Router).createUrlTree(['/games'], { queryParams }) },
      { path: 'exercises/:id', title: 'Exercise · NeuroPath', loadComponent: () => import('./features/exercises/exercise-detail').then((m) => m.ExerciseDetailPage) },
      { path: 'courses', title: 'Courses · NeuroPath', loadComponent: () => import('./features/courses/course-list').then((m) => m.CourseList) },
      { path: 'courses/:id', title: 'Course · NeuroPath', loadComponent: () => import('./features/courses/course-detail').then((m) => m.CourseDetailPage) },
      { path: 'quizzes', title: 'Quizzes · NeuroPath', loadComponent: () => import('./features/quizzes/quiz-list').then((m) => m.QuizList) },
      { path: 'help', title: 'Help & support · NeuroPath', loadComponent: () => import('./features/help/help').then((m) => m.Help) },
      { path: 'privacy', title: 'Privacy policy · NeuroPath', loadComponent: () => import('./features/legal/privacy').then((m) => m.Privacy) },
      { path: 'challenges', title: 'Weekly challenges · NeuroPath', loadComponent: () => import('./features/challenges/challenges').then((m) => m.Challenges) },
      { path: 'teams', title: 'Teams · NeuroPath', loadComponent: () => import('./features/teams/teams').then((m) => m.Teams) },
      { path: 'teams/:id', title: 'Team · NeuroPath', loadComponent: () => import('./features/teams/team-detail').then((m) => m.TeamDetail) },
      { path: 'leaderboard', title: 'Leaderboard · NeuroPath', loadComponent: () => import('./features/leaderboard/leaderboard').then((m) => m.Leaderboard) },

      // Signed-in area
      { path: 'dashboard', title: 'Dashboard · NeuroPath', canActivate: [authGuard], loadComponent: () => import('./features/dashboard/dashboard').then((m) => m.Dashboard) },
      { path: 'bonus', title: 'Daily bonus · NeuroPath', canActivate: [authGuard], loadComponent: () => import('./features/bonus/bonus-page').then((m) => m.BonusPage) },
      { path: 'journal', title: 'Mood journal · NeuroPath', canActivate: [authGuard], loadComponent: () => import('./features/journal/journal').then((m) => m.Journal) },
      { path: 'friends', title: 'Friends · NeuroPath', canActivate: [authGuard], loadComponent: () => import('./features/friends/friends').then((m) => m.Friends) },
      { path: 'messages', title: 'Messages · NeuroPath', canActivate: [authGuard], loadComponent: () => import('./features/messages/messages').then((m) => m.Messages) },
      { path: 'messages/:userId', title: 'Messages · NeuroPath', canActivate: [authGuard], loadComponent: () => import('./features/messages/messages').then((m) => m.Messages) },
      { path: 'quizzes/:id', title: 'Quiz · NeuroPath', canActivate: [authGuard], loadComponent: () => import('./features/quizzes/quiz-play').then((m) => m.QuizPlay) },
      { path: 'profile', title: 'Profile · NeuroPath', canActivate: [authGuard], loadComponent: () => import('./features/profile/profile').then((m) => m.Profile) },
      { path: 'plans', title: 'Training plans · NeuroPath', canActivate: [authGuard], loadComponent: () => import('./features/plans/plans').then((m) => m.Plans) },
      { path: 'plans/:id', title: 'Training plan · NeuroPath', canActivate: [authGuard], loadComponent: () => import('./features/plans/plan-detail').then((m) => m.PlanDetail) },
      { path: 'achievements', title: 'Achievements · NeuroPath', canActivate: [authGuard], loadComponent: () => import('./features/achievements/achievements').then((m) => m.Achievements) },

      // Admin
      { path: 'admin/support', title: 'Support inbox · NeuroPath', canActivate: [adminGuard], loadComponent: () => import('./features/admin/support-inbox').then((m) => m.SupportInbox) },
      { path: 'admin/faq', title: 'FAQ editor · NeuroPath', canActivate: [adminGuard], loadComponent: () => import('./features/admin/faq-editor').then((m) => m.FaqEditor) },
      { path: 'admin/challenges', title: 'Manage challenges · NeuroPath', canActivate: [adminGuard], loadComponent: () => import('./features/admin/challenge-admin').then((m) => m.ChallengeAdmin) },

      { path: '**', redirectTo: '' },
    ],
  },
];
