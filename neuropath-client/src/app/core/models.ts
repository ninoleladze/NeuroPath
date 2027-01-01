// TypeScript mirrors of the NeuroPath.API DTOs (NeuroPath.Core/Models/DTOs).

// ---- Auth ----
export interface AuthResponse {
  accessToken: string | null;
  refreshToken: string | null;
  accessTokenExpiresAt: string | null;
  userId: string | null;
  userName: string | null;
  email: string | null;
  roles: string[];
  avatarUrl: string | null;
  message: string | null;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  userName: string;
  email: string;
  password: string;
  firstName: string;
  lastName: string;
}

export interface SessionUser {
  userId: string;
  userName: string;
  email: string;
  roles: string[];
  avatarUrl: string | null;
}

// ---- Users ----
export interface User {
  id: string;
  userName: string;
  email: string;
  isEmailVerified: boolean;
  avatarUrl: string | null;
  totalPoints: number;
  currentBalance: number;
  createdAt: string;
  roles: string[];
}

export interface UserProfile {
  firstName: string;
  lastName: string;
  bio: string | null;
  dateOfBirth: string | null;
  country: string | null;
  city: string | null;
  occupation: string | null;
  cognitiveGoal: string | null;
  dailyTrainingMinutes: number;
}

// ---- Brain science ----
export interface BrainArea {
  id: number;
  name: string;
  description: string;
  iconUrl: string | null;
  color: string | null;
  displayOrder: number;
  /** Number of active exercises that train this area. */
  exerciseCount: number;
}

export interface Neurotransmitter {
  id: number;
  name: string;
  description: string;
  function: string;
  chemicalFormula: string | null;
  boostTips: string | null;
  /** What it does in a specific brain area (only on a brain-area detail). */
  role?: string | null;
}

export interface CognitiveSkill {
  id: number;
  name: string;
  description: string;
  measurementUnit: string | null;
}

export interface BrainAreaRegion {
  id: number;
  name: string;
  latinName: string | null;
  description: string;
  functions: string;
  /** 1–5, strongest first. */
  connectionStrength: number;
}

export interface BrainAreaDetail extends BrainArea {
  scientificDescription: string | null;
  neurotransmitters: Neurotransmitter[];
  cognitiveSkills: CognitiveSkill[];
  regions: BrainAreaRegion[];
}

// ---- Exercises ----
export interface Exercise {
  id: number;
  title: string;
  description: string;
  durationMinutes: number;
  points: number;
  categoryName: string;
  difficultyName: string;
  imageUrl: string | null;
  isPremium: boolean;
  averageRating: number;
  totalCompletions: number;
  /** Brain areas this exercise trains, primary area first. */
  brainAreas: ExerciseBrainArea[];
}

export interface ExerciseBrainArea {
  brainAreaId: number;
  brainAreaName: string;
  impactLevel: number;
  isPrimary: boolean;
}

export interface ExerciseHint {
  id: number;
  hintText: string;
  hintOrder: number;
  pointPenalty: number;
}

export interface ExerciseDetail extends Exercise {
  instructions: string;
  videoUrl: string | null;
  hints: ExerciseHint[];
}

export interface DailySession {
  id: number;
  sessionDate: string;
  totalPoints: number;
  totalExercises: number;
  status: 'InProgress' | 'Completed' | 'Abandoned';
}

export interface ExerciseLogRequest {
  exerciseId: number;
  score: number;
  durationSeconds: number;
  accuracyPercent: number;
  hintsUsed: number;
}

export interface ExerciseLogResult {
  logId: number;
  pointsAwarded: number;
  sessionTotalPoints: number;
  sessionTotalExercises: number;
  bonus?: GameBonus | null;
}

// ---- Courses ----
export interface Course {
  id: number;
  title: string;
  shortDescription: string;
  description: string;
  imageUrl: string | null;
  difficultyName: string;
  durationWeeks: number;
  totalPoints: number;
  isFeatured: boolean;
  lessonCount: number;
}

export interface Lesson {
  id: number;
  title: string;
  content: string;
  videoUrl: string | null;
  durationMinutes: number;
  orderIndex: number;
  points: number;
}

export interface CourseDetail {
  id: number;
  title: string;
  shortDescription: string;
  description: string;
  imageUrl: string | null;
  durationWeeks: number;
  totalPoints: number;
  lessons: Lesson[];
}

export interface CourseProgress {
  id: number;
  courseModuleId: number;
  courseTitle: string;
  currentLessonId: number | null;
  completedAt: string | null;
  completedLessons: number;
  totalLessons: number;
  progressPercent: number;
  earnedPoints: number;
}

// ---- Quizzes ----
export interface Quiz {
  id: number;
  title: string;
  description: string;
  difficultyName: string;
  timeLimitMinutes: number | null;
  passingScorePercent: number;
  totalPoints: number;
  questionCount: number;
}

export interface QuizQuestion {
  id: number;
  questionText: string;
  questionType: string;
  points: number;
  orderIndex: number;
  imageUrl: string | null;
  answers: { id: number; answerText: string; orderIndex: number }[];
}

export interface QuizDetail {
  id: number;
  title: string;
  description: string;
  timeLimitMinutes: number | null;
  passingScorePercent: number;
  totalPoints: number;
  questions: QuizQuestion[];
}

export interface QuizStart {
  attemptId: number;
  quizId: number;
  attemptNumber: number;
  startedAt: string;
  expiresAt: string | null;
}

export interface QuizSubmit {
  quizId: number;
  attemptId: number | null;
  answers: { questionId: number; selectedAnswerId: number | null }[];
}

export interface QuizResult {
  id: number;
  quizId: number;
  quizTitle: string;
  score: number;
  maxScore: number;
  scorePercent: number;
  isPassed: boolean;
  attemptNumber: number;
  pointsAwarded: number;
  completedAt: string | null;
  answerResults: { questionId: number; questionText: string; selectedAnswerId: number | null; isCorrect: boolean; explanation: string | null }[];
}

// ---- Gamification & progress ----
export type LeaderboardPeriod = 'weekly' | 'monthly' | 'alltime';

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  userName: string;
  avatarUrl: string | null;
  totalPoints: number;
  exercisesCompleted: number;
  quizzesCompleted: number;
}

export interface Streak {
  currentStreak: number;
  longestStreak: number;
  lastActivityDate: string;
  totalActiveDays: number;
  streakFreezeCount: number;
}

export interface ProgressSummary {
  totalPoints: number;
  exercisesCompleted: number;
  quizzesCompleted: number;
  courseLessonsCompleted: number;
  streakDays: number;
  averageAccuracy: number;
  totalTrainingMinutes: number;
  topBrainArea: string | null;
  weakestBrainArea: string | null;
}

export interface BrainAreaProgress {
  brainAreaId: number;
  brainAreaName: string;
  color: string | null;
  currentLevel: number;
  experiencePoints: number;
  levelExperience: number;
  nextLevelExperience: number;
  totalExercises: number;
  averageAccuracy: number;
}

export interface DailyTip {
  id: number;
  title: string;
  content: string;
  category: string;
}

export interface UserAchievement {
  achievementId: number;
  achievementName: string;
  tier: string;
  iconUrl: string | null;
  earnedAt: string;
}

export type AchievementRequirementKind = 'points' | 'exercises' | 'streak' | 'quizzes' | 'courses';

export interface AchievementRequirement {
  kind: AchievementRequirementKind;
  current: number;
  required: number;
  isMet: boolean;
}

export interface AchievementProgress {
  id: number;
  name: string;
  description: string;
  iconUrl: string | null;
  tier: string;
  bonusPoints: number;
  isSecret: boolean;
  isEarned: boolean;
  earnedAt: string | null;
  /** 0–1 */
  progress: number;
  requirements: AchievementRequirement[];
}

export interface AchievementOverview {
  earnedCount: number;
  totalCount: number;
  bonusPointsEarned: number;
  /** Secret achievements not earned yet (not listed). */
  hiddenCount: number;
  achievements: AchievementProgress[];
}

// ---- Bonus (daily spin, login calendar, combo, chests) ----
export type SpinPrizeKind = 'points' | 'freeze' | 'boost';
export type ChestRarity = 'Common' | 'Rare' | 'Epic' | 'Legendary';

export interface SpinPrize {
  label: string;
  kind: SpinPrizeKind;
  amount: number;
  chancePercent: number;
}

export interface ChestTier {
  rarity: ChestRarity;
  minPoints: number;
  maxPoints: number;
  chancePercent: number;
}

export interface BonusStatus {
  spinAvailable: boolean;
  nextSpinAt: string;
  wheel: SpinPrize[];
  calendarRewards: number[];
  calendarDay: number;
  claimedToday: boolean;
  comboMultiplier: number;
  nextComboMultiplier: number;
  comboExpiresAt: string | null;
  boostUntil: string | null;
  chestsUntilEpic: number;
  chestsLeftToday: number;
  chestOdds: ChestTier[];
  balance: number;
}

export interface SpinResult {
  index: number;
  label: string;
  kind: SpinPrizeKind;
  amount: number;
  balance: number;
}

export interface DailyRewardResult {
  day: number;
  points: number;
  balance: number;
}

export interface Chest {
  rarity: ChestRarity;
  points: number;
  guaranteed: boolean;
}

export interface GameBonus {
  comboMultiplier: number;
  combo: number;
  boostActive: boolean;
  bonusPoints: number;
  chest: Chest | null;
  chestsUntilEpic: number;
}

// ---- Per-game / per-quiz leaderboards ----
export type BoardKind = 'game' | 'quiz';

export interface BoardEntry {
  rank: number;
  userId: string;
  userName: string;
  avatarUrl: string | null;
  score: number;
  accuracy: number | null;
  seconds: number | null;
  plays: number;
  achievedAt: string;
}

export interface Board {
  id: number;
  title: string;
  kind: BoardKind;
  players: number;
  entries: BoardEntry[];
  me: BoardEntry | null;
}

export interface Champion {
  id: number;
  title: string;
  kind: BoardKind;
  players: number;
  champion: BoardEntry | null;
  myRank: number | null;
}

export interface Champions {
  games: Champion[];
  quizzes: Champion[];
}

export interface StreakEntry {
  rank: number;
  userId: string;
  userName: string;
  avatarUrl: string | null;
  days: number;
}

export interface StreakBoard {
  current: StreakEntry[];
  longest: StreakEntry[];
}

// ---- Mood & wellness journal ----
export type MoodType = 'VeryLow' | 'Low' | 'Neutral' | 'Good' | 'Excellent';

export interface MoodLog {
  id: number;
  logDate: string;
  moodBefore: MoodType;
  moodAfter: MoodType | null;
  energyLevel: number;
  focusLevel: number;
  stressLevel: number;
  sleepHours: number | null;
  sleepQuality: number | null;
  waterIntakeLiters: number | null;
  physicalActivity: boolean;
  notes: string | null;
}

export interface CreateMoodLog {
  moodBefore: MoodType;
  energyLevel: number;
  focusLevel: number;
  stressLevel: number;
  sleepHours: number | null;
  sleepQuality: number | null;
  waterIntakeLiters: number | null;
  physicalActivity: boolean;
  notes: string | null;
}

export interface MoodStats {
  totalLogs: number;
  averageEnergy: number;
  averageFocus: number;
  averageStress: number;
  averageSleep: number;
  mostCommonMood: MoodType | null;
  physicalActivityDays: number;
}

// ---- Notifications ----
export type NotificationType =
  | 'AchievementUnlocked'
  | 'StreakReminder'
  | 'ChallengeStarted'
  | 'NewArticle'
  | 'LevelUp'
  | 'FriendRequest'
  | 'TeamInvite'
  | 'MessageReceived'
  | 'RewardEarned'
  | 'CertificateEarned'
  | 'EmailVerified'
  | 'SupportReply'
  | 'ChallengeCompleted';

export interface AppNotification {
  id: number;
  title: string;
  message: string;
  type: NotificationType | string;
  isRead: boolean;
  createdAt: string;
  referenceId: number | null;
  referenceType: string | null;
}

// ---- Friends ----
export interface Friend {
  friendId: string;
  friendUserName: string;
  friendAvatarUrl: string | null;
  createdAt: string;
}

export interface FriendRequest {
  id: number;
  senderId: string;
  senderUserName: string;
  senderAvatarUrl: string | null;
  status: string;
  sentAt: string;
  message: string | null;
}

export interface SentFriendRequest {
  id: number;
  receiverId: string;
  receiverUserName: string;
  receiverAvatarUrl: string | null;
  sentAt: string;
  message: string | null;
}

export type FriendRelation = 'None' | 'Friend' | 'RequestSent' | 'RequestReceived';

export interface UserSearchResult {
  userId: string;
  userName: string;
  avatarUrl: string | null;
  totalPoints: number;
  relation: FriendRelation;
  requestId: number | null;
}

// ---- Direct messages ----
export interface DirectMessage {
  id: number;
  senderId: string;
  senderUserName: string;
  receiverId: string;
  content: string;
  sentAt: string;
  isRead: boolean;
}

/** One inbox row from GET /api/messages/conversations. */
export interface Conversation {
  otherUserId: string;
  otherUserName: string;
  otherAvatarUrl: string | null;
  lastMessageId: number;
  lastMessage: string;
  lastSentAt: string;
  lastFromMe: boolean;
  unreadCount: number;
  isFriend: boolean;
}

// ---- Teams ----
export type TeamRole = 'Leader' | 'CoLeader' | 'Member';

export interface Team {
  id: number;
  name: string;
  description: string | null;
  avatarUrl: string | null;
  maxMembers: number;
  totalPoints: number;
  isActive: boolean;
  memberCount: number;
  createdAt: string;
  /** Your role in the team; null for guests and non-members. */
  myRole: TeamRole | null;
}

export interface TeamMember {
  userId: string;
  userName: string;
  avatarUrl: string | null;
  role: TeamRole;
  joinedAt: string;
  contributedPoints: number;
}

/** Body of POST /api/teams and PUT /api/teams/{id}. */
export interface TeamForm {
  name: string;
  description: string | null;
  maxMembers: number;
}

// ---- Weekly challenges ----
export type ChallengeStatus = 'Joined' | 'InProgress' | 'Completed' | 'Failed';

export interface WeeklyChallenge {
  id: number;
  title: string;
  description: string;
  startDate: string;
  endDate: string;
  targetExerciseCount: number;
  targetPoints: number;
  targetAccuracy: number | null;
  bonusPoints: number;
  maxParticipants: number | null;
  isActive: boolean;
  isTeamChallenge: boolean;
  imageUrl: string | null;
  participantCount: number;
  /** Players (or teams) who reached every target. */
  completedCount: number;
}

export interface MyChallenge {
  challenge: WeeklyChallenge;
  joinedAt: string;
  completedExercises: number;
  earnedPoints: number;
  currentAccuracy: number;
  status: ChallengeStatus;
  completedAt: string | null;
}

export interface ChallengeLeaderboardEntry {
  rank: number;
  userId: string;
  userName: string;
  earnedPoints: number;
  completedExercises: number;
  status: ChallengeStatus;
}

/** A team's row on a team challenge's board (GET /api/challenges/{id}/teams). */
export interface TeamChallengeStanding {
  rank: number;
  teamId: number;
  teamName: string;
  memberCount: number;
  totalPoints: number;
  status: ChallengeStatus;
  joinedAt: string;
  completedAt: string | null;
}

/** One team's entry in a team challenge, for the team page (GET /api/teams/{id}/challenges). */
export interface TeamChallengeEntry {
  challengeId: number;
  challengeTitle: string;
  startDate: string;
  endDate: string;
  targetPoints: number;
  bonusPoints: number;
  totalPoints: number;
  status: ChallengeStatus;
  joinedAt: string;
  completedAt: string | null;
  /** Place among the active teams in that challenge (tied teams share a place). */
  rank: number;
  teamCount: number;
}

/** A team challenge entry of one of your teams (GET /api/challenges/mine/teams). */
export interface MyTeamChallenge {
  challengeId: number;
  challengeTitle: string;
  startDate: string;
  endDate: string;
  teamId: number;
  teamName: string;
  myRole: TeamRole;
  totalPoints: number;
  status: ChallengeStatus;
  joinedAt: string;
  completedAt: string | null;
}

// ---- Training plans (GET /api/training-plans) ----
/** A game in a training plan. `id` is the plan-exercise id (used to remove it). */
export interface PlanExercise {
  id: number;
  exerciseId: number;
  exerciseTitle: string;
  durationMinutes: number;
  /** 0 = Sunday … 6 = Saturday, like Date.getDay(). */
  dayOfWeek: number;
  orderInDay: number;
}

export interface TrainingPlan {
  id: number;
  title: string;
  description: string | null;
  /** Calendar dates (midnight UTC); compare the first 10 characters. */
  startDate: string;
  endDate: string;
  isActive: boolean;
  createdAt: string;
  exerciseCount: number;
  exercises: PlanExercise[];
}

export interface TrainingPlanForm {
  title: string;
  description: string | null;
  startDate: string;
  endDate: string;
}

/** One finished game or exercise (GET /api/sessions/logs). */
export interface UserExerciseLog {
  id: number;
  exerciseId: number;
  exerciseTitle: string;
  completedAt: string;
  score: number;
  durationSeconds: number;
  accuracyPercent: number;
}
